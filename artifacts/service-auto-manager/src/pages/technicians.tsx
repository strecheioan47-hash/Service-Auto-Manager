import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MoreHorizontal, Phone, Plus, UserCog, Wrench, X } from 'lucide-react';
import {
  getListBaysQueryKey,
  getListTechniciansQueryKey,
  useCreateBay,
  useCreateTechnician,
  useDeleteBay,
  useDeleteTechnician,
  useListBays,
  useListTechnicians,
  useUpdateTechnician
} from '@workspace/api-client-react';
import type { Bay, Technician, TechnicianInput } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

function BaysManager() {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const query = useListBays({ query: { queryKey: getListBaysQueryKey() } });
  const create = useCreateBay();
  const remove = useDeleteBay();
  const [name, setName] = useState('');
  const bays = query.data || [];

  const addBay = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    create.mutate({ data: { name: name.trim() } }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListBaysQueryKey() }); setName(''); }
    });
  };

  // Deleting a bay unassigns its technicians, so ask first (an ✕ is easy to tap by mistake on a tablet).
  const [bayToDelete, setBayToDelete] = useState<Bay | null>(null);
  const confirmRemoveBay = () => {
    if (!bayToDelete) return;
    remove.mutate({ id: bayToDelete.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListBaysQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
        setBayToDelete(null);
      }
    });
  };

  return (
    <section className="surface bays-manager">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t('ATELIER / PUNȚI')}</p>
          <h2>{t('Punți de lucru')}</h2>
        </div>
      </div>
      <div className="bays-chip-row">
        {bays.map((bay) => (
          <span className="bay-chip" key={bay.id} data-testid={`chip-bay-${bay.id}`}>
            {bay.name}
            <button type="button" onClick={() => setBayToDelete(bay)} title={t('Șterge puntea')} aria-label={t('Șterge puntea')} data-testid={`button-delete-bay-${bay.id}`}><X size={13} /></button>
          </span>
        ))}
        {bays.length === 0 && !query.isLoading && <span className="bays-empty-note">{t('Nicio punte adăugată încă.')}</span>}
      </div>
      <form className="bays-add-form" onSubmit={addBay}>
        <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex. Punte 5')} data-testid="input-new-bay-name" />
        <button className="button button-secondary button-compact" type="submit" disabled={create.isPending || !name.trim()} data-testid="button-add-bay"><Plus size={15} />{t('Adaugă punte')}</button>
      </form>
      {bayToDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-delete-bay">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">{t('CONFIRMARE')}</p><h2>{t('Ștergi puntea?')}</h2></div>
            <p className="modal-copy"><strong>{bayToDelete.name}</strong> {t('va fi ștearsă, iar tehnicienii de pe ea vor rămâne fără punte.')}</p>
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => setBayToDelete(null)} data-testid="button-cancel-delete-bay">{t('Renunță')}</button>
              <button type="button" className="button button-danger" onClick={confirmRemoveBay} disabled={remove.isPending} data-testid="button-confirm-delete-bay">{remove.isPending ? t('Se șterge...') : t('Șterge puntea')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function TechnicianForm({
  technician,
  bays,
  onClose,
  onSaved
}: {
  technician?: Technician;
  bays: Bay[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateTechnician();
  const update = useUpdateTechnician();
  const [form, setForm] = useState<TechnicianInput>({
    name: technician?.name || '',
    phone: technician?.phone || '',
    specialization: technician?.specialization || '',
    active: technician?.active ?? true,
    bayId: technician?.bayId ?? null
  });
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError(t('Numele este obligatoriu.'));
      return;
    }
    const done = () => {
      queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
      onSaved();
    };
    if (technician) {
      update.mutate({ id: technician.id, data: form }, { onSuccess: done, onError: () => setError(t('Salvarea a eșuat. Încearcă din nou.')) });
    } else {
      create.mutate({ data: form }, { onSuccess: done, onError: () => setError(t('Adăugarea a eșuat. Încearcă din nou.')) });
    }
  };
  const pending = create.isPending || update.isPending;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-technician-form">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('ECHIPA ATELIERULUI')}</p>
          <h2>{technician ? t('Editează tehnician') : t('Tehnician nou')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-technician"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t('Nume complet *')}</span>
              <input className="text-input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('ex. Andrei Ionescu')} data-testid="input-technician-name" />
            </label>
            <label className="field">
              <span>{t('Telefon')}</span>
              <input className="text-input" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-technician-phone" />
            </label>
            <label className="field">
              <span>{t('Specializare')}</span>
              <input className="text-input" value={form.specialization || ''} onChange={(e) => setForm({ ...form, specialization: e.target.value })} placeholder={t('ex. Motor / Electronică')} data-testid="input-technician-specialization" />
            </label>
            <label className="field">
              <span>{t('Status')}</span>
              <select className="text-input select-input" value={form.active ? '1' : '0'} onChange={(e) => setForm({ ...form, active: e.target.value === '1' })} data-testid="select-technician-active">
                <option value="1">{t('Activ')}</option>
                <option value="0">{t('Inactiv')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('Punte')}</span>
              <select className="text-input select-input" value={form.bayId ?? ''} onChange={(e) => setForm({ ...form, bayId: e.target.value ? Number(e.target.value) : null })} data-testid="select-technician-bay">
                <option value="">{t('Neasignat')}</option>
                {bays.map((bay) => <option value={bay.id} key={bay.id}>{bay.name}</option>)}
              </select>
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-technician-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-technician">{t('Anulează')}</button>
            <button className="button button-primary" disabled={pending} data-testid="button-save-technician">
              {pending ? t('Se salvează...') : technician ? t('Salvează modificările') : t('Adaugă tehnician')}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Technicians() {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const query = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } });
  const baysQuery = useListBays({ query: { queryKey: getListBaysQueryKey() } });
  const remove = useDeleteTechnician();
  const [modal, setModal] = useState<'create' | Technician | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Technician | null>(null);
  const technicians = query.data || [];
  const bays = baysQuery.data || [];

  const doDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
        setDeleteTarget(null);
      }
    });
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ECHIPA / TEHNICIENI')}</p>
          <h1>{t('Tehnicieni')}</h1>
          <p className="page-description">{t('Mecanicii atelierului și încărcarea lor curentă.')}</p>
        </div>
        <button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-technician"><Plus size={17} />{t('Tehnician nou')}</button>
      </div>

      <BaysManager />

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-technicians"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-technicians"><div className="empty-icon danger"><UserCog size={22} /></div><h3>{t('Nu am putut încărca echipa')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : technicians.length === 0 ? (
        <div className="empty-panel" data-testid="empty-technicians"><div className="empty-icon"><Wrench size={22} /></div><h3>{t('Niciun tehnician adăugat')}</h3><p>{t('Adaugă primul mecanic al atelierului ca să poți repartiza lucrările.')}</p><button className="button button-primary" onClick={() => setModal('create')} data-testid="button-empty-add-technician"><Plus size={16} />{t('Adaugă tehnician')}</button></div>
      ) : (
        <div className="customer-grid">
          {technicians.map((technician) => (
            <div className="surface customer-tile" key={technician.id} data-testid={`card-technician-${technician.id}`}>
              <div className="customer-tile-top">
                <div className="avatar avatar-amber avatar-large">{technician.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>
                <button className="icon-button" onClick={() => setModal(technician)} data-testid={`button-technician-menu-${technician.id}`}><MoreHorizontal size={18} /></button>
              </div>
              <h2>{technician.name}</h2>
              <div className="customer-contact">
                <span><Phone size={14} />{technician.phone || t('Fără telefon')}</span>
                <span><UserCog size={14} />{technician.specialization || t('Generalist')}</span>
              </div>
              <div className="customer-tile-foot">
                <span className="bay-pill" data-testid={`text-technician-bay-${technician.id}`}>{technician.bayName || t('Neasignat')}</span>
                <span className={`technician-load ${technician.activeVehicleCount > 0 ? 'busy' : ''}`}>{technician.activeVehicleCount} {t(technician.activeVehicleCount === 1 ? 'lucrare activă' : 'lucrări active')}</span>
                <button type="button" className="text-link" onClick={() => setDeleteTarget(technician)} data-testid={`button-delete-technician-${technician.id}`}>{t('Șterge')}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && <TechnicianForm technician={modal === 'create' ? undefined : modal} bays={bays} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">{t('ACȚIUNE IREVERSIBILĂ')}</p><h2>{t('Ștergi acest tehnician?')}</h2></div>
            <p className="modal-copy">{t('Tehnicianul')} <strong>{deleteTarget.name}</strong> {t('va fi eliminat. Mașinile asignate rămân în registru, dar fără tehnician.')}</p>
            <div className="modal-actions">
              <button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete-technician">{t('Renunță')}</button>
              <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete-technician">{remove.isPending ? t('Se șterge...') : t('Șterge definitiv')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
