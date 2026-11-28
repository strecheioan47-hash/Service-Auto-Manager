import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Edit3, Package, Plus, Trash2, X } from 'lucide-react';
import {
  getListPartsQueryKey,
  useCreatePart,
  useDeletePart,
  useListParts,
  useUpdatePart
} from '@workspace/api-client-react';
import type { Part, PartInput } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { AutocompleteInput } from '@/components/autocomplete-input';
import { consumablePartNames } from '@/data/parts-catalog';

function PartForm({ part, onClose, onSaved }: { part?: Part; onClose: () => void; onSaved: () => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreatePart();
  const update = useUpdatePart();
  const [form, setForm] = useState<PartInput>({
    name: part?.name || '',
    sku: part?.sku || '',
    quantity: part?.quantity ?? 0,
    reorderThreshold: part?.reorderThreshold ?? 5,
    unitPrice: part?.unitPrice ?? 0
  });
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) { setError(t('Numele piesei este obligatoriu.')); return; }
    const done = () => { queryClient.invalidateQueries({ queryKey: getListPartsQueryKey() }); onSaved(); };
    if (part) update.mutate({ id: part.id, data: form }, { onSuccess: done, onError: () => setError(t('Salvarea a eșuat. Încearcă din nou.')) });
    else create.mutate({ data: form }, { onSuccess: done, onError: () => setError(t('Adăugarea a eșuat. Încearcă din nou.')) });
  };
  const pending = create.isPending || update.isPending;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-part-form">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('STOC PIESE')}</p>
          <h2>{part ? t('Editează piesa') : t('Piesă nouă')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-part"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t('Denumire piesă *')}</span>
              <AutocompleteInput value={form.name} onChange={(value) => setForm({ ...form, name: value })} options={consumablePartNames} placeholder={t('ex. Plăcuțe de frână față')} testId="input-part-name" />
            </label>
            <label className="field">
              <span>{t('Cod piesă (SKU)')}</span>
              <input className="text-input" value={form.sku || ''} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder={t('Opțional')} data-testid="input-part-sku" />
            </label>
            <label className="field">
              <span>{t('Cantitate în stoc')}</span>
              <input className="text-input" type="number" min="0" value={form.quantity === 0 ? '' : form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} data-testid="input-part-quantity" />
            </label>
            <label className="field">
              <span>{t('Prag de reaprovizionare')}</span>
              <input className="text-input" type="number" min="0" value={form.reorderThreshold === 0 ? '' : form.reorderThreshold} onChange={(e) => setForm({ ...form, reorderThreshold: Number(e.target.value) })} data-testid="input-part-threshold" />
            </label>
            <label className="field">
              <span>{t('Preț unitar')}</span>
              <input className="text-input" type="number" min="0" step="0.01" value={form.unitPrice === 0 ? '' : form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} data-testid="input-part-price" />
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-part-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-part">{t('Anulează')}</button>
            <button className="button button-primary" disabled={pending} data-testid="button-save-part">
              {pending ? t('Se salvează...') : part ? t('Salvează modificările') : t('Adaugă în stoc')}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Inventory() {
  const { t, formatMoney } = useSettings();
  const queryClient = useQueryClient();
  const query = useListParts({ query: { queryKey: getListPartsQueryKey() } });
  const remove = useDeletePart();
  const [modal, setModal] = useState<'create' | Part | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Part | null>(null);
  const parts = query.data || [];
  const lowStockCount = parts.filter((part) => part.quantity <= part.reorderThreshold).length;

  const doDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ id: deleteTarget.id }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPartsQueryKey() }); setDeleteTarget(null); }
    });
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ATELIER / STOC')}</p>
          <h1>{t('Stoc piese')}</h1>
          <p className="page-description">{lowStockCount > 0 ? `${lowStockCount} ${t('piese sub pragul de reaprovizionare.')}` : t('Toate piesele sunt peste pragul minim.')}</p>
        </div>
        <button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-part"><Plus size={17} />{t('Piesă nouă')}</button>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-parts"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-parts"><div className="empty-icon danger"><AlertTriangle size={22} /></div><h3>{t('Nu am putut încărca stocul')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : parts.length === 0 ? (
        <div className="empty-panel" data-testid="empty-parts"><div className="empty-icon"><Package size={22} /></div><h3>{t('Nicio piesă în stoc')}</h3><p>{t('Adaugă prima piesă pentru a începe evidența stocului.')}</p><button className="button button-primary" onClick={() => setModal('create')} data-testid="button-empty-add-part"><Plus size={16} />{t('Adaugă piesă')}</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Denumire')}</th><th>SKU</th><th>{t('Cantitate')}</th><th>{t('Prag reaprovizionare')}</th><th>{t('Preț unitar')}</th><th /></tr></thead>
            <tbody>
              {parts.map((part) => (
                <tr key={part.id} data-testid={`row-part-${part.id}`}>
                  <td><strong>{part.name}</strong></td>
                  <td className="mono">{part.sku || '—'}</td>
                  <td>{part.quantity}{part.quantity <= part.reorderThreshold && <span className="low-stock-badge" data-testid={`badge-low-stock-${part.id}`}><AlertTriangle size={11} />{t('Stoc redus')}</span>}</td>
                  <td>{part.reorderThreshold}</td>
                  <td><strong className="cost-cell">{formatMoney(part.unitPrice)}</strong></td>
                  <td>
                    <div className="row-actions">
                      <button className="table-action" title={t('Editează')} onClick={() => setModal(part)} data-testid={`button-edit-part-${part.id}`}><Edit3 size={16} /></button>
                      <button className="table-action danger-action" title={t('Șterge')} onClick={() => setDeleteTarget(part)} data-testid={`button-delete-part-${part.id}`}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && <PartForm part={modal === 'create' ? undefined : modal} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">{t('ACȚIUNE IREVERSIBILĂ')}</p><h2>{t('Ștergi această piesă?')}</h2></div>
            <p className="modal-copy">{t('Piesa')} <strong>{deleteTarget.name}</strong> {t('va fi eliminată din stoc.')}</p>
            <div className="modal-actions">
              <button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete-part">{t('Renunță')}</button>
              <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete-part">{remove.isPending ? t('Se șterge...') : t('Șterge definitiv')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
