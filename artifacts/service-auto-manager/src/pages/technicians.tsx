import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, MoreHorizontal, Phone, Plus, UserCog, Wrench, X } from 'lucide-react';
import {
  getListTechniciansQueryKey,
  useCreateTechnician,
  useDeleteTechnician,
  useListTechnicians,
  useUpdateTechnician
} from '@workspace/api-client-react';
import type { Technician, TechnicianInput } from '@workspace/api-client-react';

function TechnicianForm({
  technician,
  onClose,
  onSaved
}: {
  technician?: Technician;
  onClose: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const create = useCreateTechnician();
  const update = useUpdateTechnician();
  const [form, setForm] = useState<TechnicianInput>({
    name: technician?.name || '',
    phone: technician?.phone || '',
    specialization: technician?.specialization || '',
    active: technician?.active ?? true
  });
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Numele este obligatoriu.');
      return;
    }
    const done = () => {
      queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
      onSaved();
    };
    if (technician) {
      update.mutate({ id: technician.id, data: form }, { onSuccess: done, onError: () => setError('Salvarea a eșuat. Încearcă din nou.') });
    } else {
      create.mutate({ data: form }, { onSuccess: done, onError: () => setError('Adăugarea a eșuat. Încearcă din nou.') });
    }
  };
  const pending = create.isPending || update.isPending;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-technician-form">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">ECHIPA ATELIERULUI</p>
          <h2>{technician ? 'Editează tehnician' : 'Tehnician nou'}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-technician"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>Nume complet *</span>
              <input className="text-input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ex. Andrei Ionescu" data-testid="input-technician-name" />
            </label>
            <label className="field">
              <span>Telefon</span>
              <input className="text-input" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-technician-phone" />
            </label>
            <label className="field">
              <span>Specializare</span>
              <input className="text-input" value={form.specialization || ''} onChange={(e) => setForm({ ...form, specialization: e.target.value })} placeholder="ex. Motor / Electronică" data-testid="input-technician-specialization" />
            </label>
            <label className="field">
              <span>Status</span>
              <select className="text-input select-input" value={form.active ? '1' : '0'} onChange={(e) => setForm({ ...form, active: e.target.value === '1' })} data-testid="select-technician-active">
                <option value="1">Activ</option>
                <option value="0">Inactiv</option>
              </select>
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-technician-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-technician">Anulează</button>
            <button className="button button-primary" disabled={pending} data-testid="button-save-technician">
              {pending ? 'Se salvează...' : technician ? 'Salvează modificările' : 'Adaugă tehnician'}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Technicians() {
  const queryClient = useQueryClient();
  const query = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } });
  const remove = useDeleteTechnician();
  const [modal, setModal] = useState<'create' | Technician | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Technician | null>(null);
  const technicians = query.data || [];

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
          <p className="eyebrow">ECHIPA / TEHNICIENI</p>
          <h1>Tehnicieni</h1>
          <p className="page-description">Mecanicii atelierului și încărcarea lor curentă.</p>
        </div>
        <button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-technician"><Plus size={17} />Tehnician nou</button>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-technicians"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-technicians"><div className="empty-icon danger"><UserCog size={22} /></div><h3>Nu am putut încărca echipa</h3><p>Verifică conexiunea cu serverul și încearcă din nou.</p><button className="button button-secondary" onClick={() => query.refetch()}>Reîncearcă</button></div>
      ) : technicians.length === 0 ? (
        <div className="empty-panel" data-testid="empty-technicians"><div className="empty-icon"><Wrench size={22} /></div><h3>Niciun tehnician adăugat</h3><p>Adaugă primul mecanic al atelierului ca să poți repartiza lucrările.</p><button className="button button-primary" onClick={() => setModal('create')} data-testid="button-empty-add-technician"><Plus size={16} />Adaugă tehnician</button></div>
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
                <span><Phone size={14} />{technician.phone || 'Fără telefon'}</span>
                <span><UserCog size={14} />{technician.specialization || 'Generalist'}</span>
              </div>
              <div className="customer-tile-foot">
                <span className={`technician-load ${technician.activeVehicleCount > 0 ? 'busy' : ''}`}>{technician.activeVehicleCount} {technician.activeVehicleCount === 1 ? 'lucrare activă' : 'lucrări active'}</span>
                <button type="button" className="text-link" onClick={() => setDeleteTarget(technician)} data-testid={`button-delete-technician-${technician.id}`}>Șterge</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && <TechnicianForm technician={modal === 'create' ? undefined : modal} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">ACȚIUNE IREVERSIBILĂ</p><h2>Ștergi acest tehnician?</h2></div>
            <p className="modal-copy">Tehnicianul <strong>{deleteTarget.name}</strong> va fi eliminat. Mașinile asignate rămân în registru, dar fără tehnician.</p>
            <div className="modal-actions">
              <button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete-technician">Renunță</button>
              <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete-technician">{remove.isPending ? 'Se șterge...' : 'Șterge definitiv'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
