import { useMemo, useRef, useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CarFront,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  PenLine,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import {
  getEstimate,
  getGetEstimateQueryKey,
  getListEstimatesQueryKey,
  getListInvoicesQueryKey,
  getListVehiclesQueryKey,
  useCreateEstimate,
  useCreateInvoiceFromEstimate,
  useGetEstimate,
  useListEstimates,
  useListInvoices,
  useListVehicles,
  useUpdateEstimate,
  useUpdateInvoice
} from '@workspace/api-client-react';
import type {
  Estimate,
  EstimateInput,
  EstimateItem,
  EstimateItemInput,
  EstimateStatus,
  Invoice,
  Vehicle,
  WorkshopSettings
} from '@workspace/api-client-react';
import { Link } from 'wouter';
import { useSettings } from '@/lib/settings';

const estimateStatusLabels: Record<string, string> = {
  draft: 'Ciornă',
  sent: 'Trimis',
  approved: 'Aprobat',
  rejected: 'Respins',
  invoiced: 'Facturat'
};

const invoiceStatusLabels: Record<string, string> = {
  draft: 'Ciornă',
  issued: 'Emisă',
  paid: 'Achitată'
};

const estimateStatusTones: Record<string, string> = {
  draft: 'status-slate',
  sent: 'status-blue',
  approved: 'status-green',
  rejected: 'status-red',
  invoiced: 'status-orange'
};

const invoiceStatusTones: Record<string, string> = {
  draft: 'status-slate',
  issued: 'status-blue',
  paid: 'status-green'
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const printStyles = `
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; color: #1f2430; margin: 0; padding: 32px 40px; font-size: 13px; line-height: 1.5; }
  .doc-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1f2430; padding-bottom: 18px; margin-bottom: 24px; }
  .doc-brand-wrap { display: flex; align-items: center; gap: 14px; }
  .doc-logo { max-height: 56px; max-width: 140px; object-fit: contain; }
  .doc-brand { font-size: 22px; font-weight: 700; letter-spacing: 0.02em; text-transform: uppercase; }
  .doc-brand small { display: block; font-size: 10px; font-weight: 500; letter-spacing: 0.12em; color: #6b7280; margin-top: 2px; text-transform: uppercase; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0 0 4px; font-size: 20px; letter-spacing: 0.02em; }
  .doc-title span { display: block; font-size: 11px; color: #6b7280; }
  .doc-meta { display: flex; gap: 32px; margin-bottom: 24px; }
  .doc-meta div { flex: 1; }
  .doc-meta h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
  .doc-meta p { margin: 0; font-size: 13px; font-weight: 600; }
  table.doc-items { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  table.doc-items th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; border-bottom: 1px solid #d0d4dc; padding: 8px 6px; }
  table.doc-items td { padding: 9px 6px; border-bottom: 1px solid #eceef2; font-size: 12.5px; }
  table.doc-items td.num, table.doc-items th.num { text-align: right; }
  .doc-totals { margin-left: auto; width: 260px; }
  .doc-totals div { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; }
  .doc-totals .grand { border-top: 2px solid #1f2430; margin-top: 6px; padding-top: 10px; font-size: 15px; font-weight: 700; }
  .doc-notes { margin-top: 24px; padding: 14px 16px; background: #f5f6f8; font-size: 12px; }
  .doc-notes h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
  .doc-signature { margin-top: 24px; }
  .doc-signature h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
  .doc-signature img { display: block; max-width: 220px; max-height: 90px; border-bottom: 1px solid #d0d4dc; }
  .doc-signature span { display: block; margin-top: 4px; font-size: 10px; color: #9aa1ac; }
  .doc-footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid #eceef2; font-size: 10px; color: #9aa1ac; text-align: center; }
  @page { size: A4; margin: 14mm 14mm; }
  @media print { body { padding: 0; } }
`;

type Helpers = { t: (key: string) => string; money: (value: number) => string; date: (value: string | null | undefined) => string; workshop: WorkshopSettings | undefined };

function openPrintWindow(title: string, bodyHtml: string, alertMessage: string) {
  const win = window.open('', '_blank', 'width=860,height=1000');
  if (!win) { window.alert(alertMessage); return; }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title><style>${printStyles}</style></head><body>${bodyHtml}</body></html>`);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 300);
}

function estimateItemsRows(items: { description: string; type: string; quantity: number; unitPrice: number; total: number }[], h: Helpers) {
  return items.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${item.type === 'part' ? h.t('Piesă') : h.t('Manoperă')}</td><td class="num">${item.quantity}</td><td class="num">${h.money(item.unitPrice)}</td><td class="num">${h.money(item.total)}</td></tr>`).join('');
}

// The rate the document was actually computed with (it may differ from today's
// setting if the VAT rate changed since).
function docVatPercent(subtotal: number, vat: number, h: Helpers) {
  if (subtotal > 0) return Math.round((vat / subtotal) * 100);
  return h.workshop?.vatRate ?? 21;
}

function docBrandBlock(h: Helpers) {
  const name = h.workshop?.name || 'Tuscia Motors';
  const contact = [h.workshop?.address, h.workshop?.phone, h.workshop?.taxId ? `${h.t('CUI')} ${h.workshop.taxId}` : null]
    .filter(Boolean)
    .join(' · ');
  const logo = h.workshop?.logoDataUrl?.startsWith('data:image/') ? `<img class="doc-logo" src="${escapeHtml(h.workshop.logoDataUrl)}" alt="" />` : '';
  return `<div class="doc-brand-wrap">${logo}<div class="doc-brand">${escapeHtml(name)}<small>${contact ? escapeHtml(contact) : h.t('Service auto premium')}</small></div></div>`;
}

function estimateDocumentHtml(estimate: Estimate, h: Helpers) {
  return `
    <div class="doc-head">
      ${docBrandBlock(h)}
      <div class="doc-title"><h1>${h.t('Deviz')} DV-${String(estimate.id).padStart(4, '0')}</h1><span>${h.t('Data')}: ${h.date(estimate.date)}</span></div>
    </div>
    <div class="doc-meta">
      <div><h4>${h.t('Client')}</h4><p>${escapeHtml(estimate.customerName)}</p></div>
      <div><h4>${h.t('Autovehicul')}</h4><p>${escapeHtml(estimate.vehicleLabel)} · ${escapeHtml(estimate.plate)}</p></div>
      <div><h4>${h.t('Lucrare')}</h4><p>${escapeHtml(estimate.issue)}</p></div>
    </div>
    <table class="doc-items"><thead><tr><th>${h.t('Descriere')}</th><th>${h.t('Tip')}</th><th class="num">${h.t('Cant.')}</th><th class="num">${h.t('Preț unitar')}</th><th class="num">${h.t('Total')}</th></tr></thead><tbody>${estimateItemsRows(estimate.items, h)}</tbody></table>
    <div class="doc-totals">
      <div><span>${h.t('Subtotal')}</span><strong>${h.money(estimate.subtotal)}</strong></div>
      <div><span>${h.t('TVA')} ${docVatPercent(estimate.subtotal, estimate.vat, h)}%</span><strong>${h.money(estimate.vat)}</strong></div>
      <div class="grand"><span>${h.t('Total')}</span><strong>${h.money(estimate.total)}</strong></div>
    </div>
    ${estimate.notes ? `<div class="doc-notes"><h4>${h.t('Notițe')}</h4><p>${escapeHtml(estimate.notes)}</p></div>` : ''}
    ${estimate.signatureDataUrl ? `<div class="doc-signature"><h4>${h.t('Semnătură client')}</h4><img src="${estimate.signatureDataUrl}" alt="" /><span>${h.t('Semnat electronic')} · ${h.date(estimate.signedAt)}</span></div>` : ''}
    <div class="doc-footer">${h.t('Document generat electronic')} · ${escapeHtml(h.workshop?.name || 'Tuscia Motors')}</div>
  `;
}

function invoiceDocumentHtml(invoice: Invoice, items: EstimateItem[] | null, h: Helpers) {
  const rows = items && items.length
    ? estimateItemsRows(items, h)
    : `<tr><td colspan="5">${escapeHtml(invoice.vehicleLabel)}</td></tr>`;
  return `
    <div class="doc-head">
      ${docBrandBlock(h)}
      <div class="doc-title"><h1>${h.t('Factură')} ${escapeHtml(invoice.invoiceNumber)}</h1><span>${h.t('Emisă')}: ${h.date(invoice.issueDate)} · ${h.t('Scadentă')}: ${h.date(invoice.dueDate)}</span></div>
    </div>
    <div class="doc-meta">
      <div><h4>${h.t('Client')}</h4><p>${escapeHtml(invoice.customerName)}</p></div>
      <div><h4>${h.t('Autovehicul')}</h4><p>${escapeHtml(invoice.vehicleLabel)}</p></div>
      <div><h4>${h.t('Status')}</h4><p>${escapeHtml(h.t(invoiceStatusLabels[invoice.status] || invoice.status))}</p></div>
    </div>
    <table class="doc-items"><thead><tr><th>${h.t('Descriere')}</th><th>${h.t('Tip')}</th><th class="num">${h.t('Cant.')}</th><th class="num">${h.t('Preț unitar')}</th><th class="num">${h.t('Total')}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="doc-totals">
      <div><span>${h.t('Subtotal')}</span><strong>${h.money(invoice.subtotal)}</strong></div>
      <div><span>${h.t('TVA')} ${docVatPercent(invoice.subtotal, invoice.vat, h)}%</span><strong>${h.money(invoice.vat)}</strong></div>
      <div class="grand"><span>${h.t('Total de plată')}</span><strong>${h.money(invoice.total)}</strong></div>
    </div>
    <div class="doc-footer">${h.t('Document generat electronic')} · ${escapeHtml(h.workshop?.name || 'Tuscia Motors')}</div>
  `;
}

function BillingStatus({ status, invoice = false }: { status: string; invoice?: boolean }) {
  const { t } = useSettings();
  const labels = invoice ? invoiceStatusLabels : estimateStatusLabels;
  const tones = invoice ? invoiceStatusTones : estimateStatusTones;
  return (
    <span className={`status-badge ${tones[status] || 'status-slate'}`} data-testid={`status-${invoice ? 'invoice' : 'estimate'}-${status}`}>
      <span className="status-dot" />
      {t(labels[status] || status)}
    </span>
  );
}

function BillingModal({
  vehicles,
  onClose,
  onCreated
}: {
  vehicles: Vehicle[];
  onClose: () => void;
  onCreated: (estimate: Estimate) => void;
}) {
  const { t, formatMoney, workshop } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateEstimate();
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || 0);
  const [issue, setIssue] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<EstimateItemInput[]>([
    { type: 'part', description: '', quantity: 1, unitPrice: 0 }
  ]);
  const [error, setError] = useState('');

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [items]
  );
  const vatRate = (workshop?.vatRate ?? 19) / 100;
  const vat = subtotal * vatRate;
  const total = subtotal + vat;

  const updateItem = (index: number, key: keyof EstimateItemInput, value: string) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        if (key === 'type') return { ...item, type: value as EstimateItemInput['type'] };
        if (key === 'description') return { ...item, description: value };
        return { ...item, [key]: Number(value) };
      })
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!vehicleId || !issue.trim()) {
      setError(t('Selectează autovehiculul și descrie lucrarea.'));
      return;
    }
    if (!items.length || items.some((item) => !item.description.trim() || item.quantity <= 0 || item.unitPrice < 0)) {
      setError(t('Completează fiecare poziție cu descriere, cantitate și preț.'));
      return;
    }
    const data: EstimateInput = {
      vehicleId,
      issue: issue.trim(),
      status: 'draft',
      date,
      notes: notes.trim() || null,
      items
    };
    create.mutate({ data }, {
      onSuccess: (estimate) => {
        queryClient.invalidateQueries({ queryKey: getListEstimatesQueryKey() });
        onCreated(estimate);
      },
      onError: () => setError(t('Devizul nu a putut fi salvat. Încearcă din nou.'))
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-create-estimate">
      <div className="modal-card estimate-modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('REGISTRU FINANCIAR')}</p>
          <h2>{t('Deviz nou')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-estimate">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t('Autovehicul *')}</span>
              <select className="text-input select-input" value={vehicleId} onChange={(event) => setVehicleId(Number(event.target.value))} data-testid="select-estimate-vehicle">
                <option value={0}>{t('Selectează autovehiculul')}</option>
                {vehicles.map((vehicle) => (
                  <option value={vehicle.id} key={vehicle.id}>
                    {vehicle.make} {vehicle.model} · {vehicle.plate} · {vehicle.customerName}
                  </option>
                ))}
              </select>
            </label>
            <label className="field field-wide">
              <span>{t('Lucrare / problemă *')}</span>
              <input className="text-input" value={issue} onChange={(event) => setIssue(event.target.value)} placeholder={t('ex. Revizie cu schimb ulei și filtre')} data-testid="input-estimate-issue" />
            </label>
            <label className="field">
              <span>{t('Data devizului')}</span>
              <input className="text-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} data-testid="input-estimate-date" />
            </label>
            <label className="field">
              <span>{t('Notițe')}</span>
              <input className="text-input" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t('Opțional')} data-testid="input-estimate-notes" />
            </label>
          </div>

          <div className="estimate-items-head">
            <div>
              <p className="eyebrow">{t('POZIȚII DEVIZ')}</p>
              <h3>{t('Piese și manoperă')}</h3>
            </div>
            <button
              type="button"
              className="button button-secondary button-compact"
              onClick={() => setItems((current) => [...current, { type: 'part', description: '', quantity: 1, unitPrice: 0 }])}
              data-testid="button-add-estimate-item"
            >
              <Plus size={15} />{t('Adaugă poziție')}
            </button>
          </div>
          <div className="estimate-form-items">
            {items.map((item, index) => (
              <div className="estimate-form-item" key={`${index}-${item.type}`}>
                <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                <select className="text-input select-input item-type" value={item.type} onChange={(event) => updateItem(index, 'type', event.target.value)} aria-label={`${t('Tip poziție')} ${index + 1}`} data-testid={`select-estimate-item-type-${index}`}>
                  <option value="part">{t('Piesă')}</option>
                  <option value="labor">{t('Manoperă')}</option>
                </select>
                <input className="text-input item-description" value={item.description} onChange={(event) => updateItem(index, 'description', event.target.value)} placeholder={t('Descriere poziție')} aria-label={`${t('Descriere poziție')} ${index + 1}`} data-testid={`input-estimate-item-description-${index}`} />
                <input className="text-input item-quantity" type="number" min="0.01" step="0.01" value={item.quantity === 0 ? '' : item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} placeholder={t('Cant.')} aria-label={`${t('Cantitate')} ${index + 1}`} data-testid={`input-estimate-item-quantity-${index}`} />
                <input className="text-input item-price" type="number" min="0" step="0.01" value={item.unitPrice === 0 ? '' : item.unitPrice} onChange={(event) => updateItem(index, 'unitPrice', event.target.value)} placeholder={t('Preț')} aria-label={`${t('Preț unitar')} ${index + 1}`} data-testid={`input-estimate-item-price-${index}`} />
                <strong className="item-total">{formatMoney(item.quantity * item.unitPrice)}</strong>
                <button type="button" className="table-action danger-action" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} title={t('Elimină poziția')} data-testid={`button-remove-estimate-item-${index}`}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="estimate-total-box">
            <div><span>{t('Subtotal')}</span><strong data-testid="text-estimate-subtotal">{formatMoney(subtotal)}</strong></div>
            <div><span>{t('TVA')} <small>{workshop?.vatRate ?? 19}%</small></span><strong data-testid="text-estimate-vat">{formatMoney(vat)}</strong></div>
            <div className="estimate-grand-total"><span>{t('Total deviz')}</span><strong data-testid="text-estimate-total">{formatMoney(total)}</strong></div>
          </div>
          {error && <p className="form-error" data-testid="text-estimate-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-estimate">{t('Anulează')}</button>
            <button className="button button-primary" disabled={create.isPending} data-testid="button-save-estimate">
              {create.isPending ? t('Se salvează...') : t('Salvează deviz')}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SignaturePad({ onSave, onCancel }: { onSave: (dataUrl: string) => void; onCancel: () => void }) {
  const { t } = useSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const emptyRef = useRef(true);

  const getPos = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(event);
    ctx?.beginPath();
    ctx?.moveTo(x, y);
  };
  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(event);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#14181F';
    ctx.lineTo(x, y);
    ctx.stroke();
    emptyRef.current = false;
  };
  const stop = () => { drawingRef.current = false; };
  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    emptyRef.current = true;
  };
  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas || emptyRef.current) return;
    onSave(canvas.toDataURL('image/png'));
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-signature">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('APROBARE DEVIZ')}</p>
          <h2>{t('Semnătură client')}</h2>
          <button className="icon-button" onClick={onCancel} data-testid="button-close-signature"><X size={18} /></button>
        </div>
        <div className="modal-copy">
          <p>{t('Clientul semnează aici pentru a confirma aprobarea devizului.')}</p>
          <canvas
            ref={canvasRef}
            width={440}
            height={180}
            className="signature-canvas"
            onPointerDown={start}
            onPointerMove={draw}
            onPointerUp={stop}
            onPointerLeave={stop}
            data-testid="canvas-signature"
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={clear} data-testid="button-clear-signature"><Eraser size={16} />{t('Șterge')}</button>
          <button type="button" className="button button-primary" onClick={save} data-testid="button-save-signature"><PenLine size={16} />{t('Confirmă semnătura')}</button>
        </div>
      </div>
    </div>
  );
}

function EstimateDrawer({
  estimateId,
  onClose
}: {
  estimateId: number;
  onClose: () => void;
}) {
  const { t, formatMoney, formatDate, workshop } = useSettings();
  const queryClient = useQueryClient();
  const estimateQuery = useGetEstimate(estimateId, {
    query: { enabled: !!estimateId, queryKey: getGetEstimateQueryKey(estimateId) }
  });
  const update = useUpdateEstimate();
  const createInvoice = useCreateInvoiceFromEstimate();
  const [actionError, setActionError] = useState('');
  const [signing, setSigning] = useState(false);
  const estimate = estimateQuery.data;

  const changeStatus = (status: EstimateStatus, signatureDataUrl?: string) => {
    setActionError('');
    update.mutate({ id: estimateId, data: signatureDataUrl ? { status, signatureDataUrl } : { status } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEstimatesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEstimateQueryKey(estimateId) });
      },
      onError: () => setActionError(t('Statusul nu a putut fi actualizat.'))
    });
  };

  const handleStatusChange = (status: EstimateStatus) => {
    if (status === 'approved' && !estimate?.signatureDataUrl) { setSigning(true); return; }
    changeStatus(status);
  };

  const submitSignature = (dataUrl: string) => {
    setSigning(false);
    changeStatus('approved', dataUrl);
  };

  const generateInvoice = () => {
    setActionError('');
    createInvoice.mutate({ id: estimateId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListEstimatesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEstimateQueryKey(estimateId) });
      },
      onError: () => setActionError(t('Factura nu a putut fi generată. Verifică dacă devizul este deja facturat.'))
    });
  };

  const printEstimate = () => {
    if (!estimate) return;
    openPrintWindow(
      `${t('Deviz')} DV-${String(estimate.id).padStart(4, '0')}`,
      estimateDocumentHtml(estimate, { t, money: formatMoney, date: formatDate, workshop }),
      t('Permite ferestrele pop-up în browser ca să poți descărca sau tipări documentul.')
    );
  };

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" data-testid="drawer-estimate-detail">
      <aside className="detail-drawer">
        <div className="drawer-head">
          <div>
            <p className="eyebrow">{t('FIȘĂ DEVIZ')} / #{String(estimateId).padStart(4, '0')}</p>
            <h2>{estimate ? estimate.issue : t('Se încarcă devizul')}</h2>
          </div>
          <button className="icon-button" onClick={onClose} data-testid="button-close-estimate-drawer"><X size={18} /></button>
        </div>
        {estimateQuery.isLoading ? (
          <div className="drawer-loading"><div /><div /><div /><div /></div>
        ) : estimateQuery.isError || !estimate ? (
          <div className="drawer-error"><p>{t('Devizul nu a putut fi încărcat.')}</p><button className="button button-secondary" onClick={() => estimateQuery.refetch()} data-testid="button-retry-estimate">{t('Reîncearcă')}</button></div>
        ) : (
          <div className="drawer-content">
            <div className="drawer-context">
              <div><span>{t('Client')}</span><strong>{estimate.customerName}</strong></div>
              <div><span>{t('Autovehicul')}</span><strong>{estimate.vehicleLabel} <em>{estimate.plate}</em></strong></div>
              <div><span>{t('Data')}</span><strong>{formatDate(estimate.date)}</strong></div>
              <BillingStatus status={estimate.status} />
            </div>
            <div className="drawer-section">
              <div className="section-head drawer-section-head"><div><p className="eyebrow">{t('POZIȚII')}</p><h3>{t('Detaliu costuri')}</h3></div></div>
              <div className="drawer-items">
                {estimate.items.map((item) => (
                  <div className="drawer-item" key={item.id} data-testid={`drawer-estimate-item-${item.id}`}>
                    <div className={`line-type ${item.type}`}>{item.type === 'part' ? 'P' : 'M'}</div>
                    <div><strong>{item.description}</strong><span>{item.type === 'part' ? t('Piesă') : t('Manoperă')} · {item.quantity} × {formatMoney(item.unitPrice)}</span></div>
                    <b>{formatMoney(item.total)}</b>
                  </div>
                ))}
              </div>
              <div className="drawer-totals">
                <div><span>{t('Subtotal')}</span><strong>{formatMoney(estimate.subtotal)}</strong></div>
                <div><span>{t('TVA')} {docVatPercent(estimate.subtotal, estimate.vat, { t, money: formatMoney, date: formatDate, workshop })}%</span><strong>{formatMoney(estimate.vat)}</strong></div>
                <div><span>{t('Total')}</span><strong>{formatMoney(estimate.total)}</strong></div>
              </div>
            </div>
            {estimate.notes && <div className="drawer-note"><p className="eyebrow">{t('NOTIȚE')}</p><p>{estimate.notes}</p></div>}
            <div className="drawer-section drawer-actions-section">
              <p className="eyebrow">{t('ACȚIUNI DEVIZ')}</p>
              <label className="field">
                <span>{t('Schimbă statusul')}</span>
                <div className="status-menu drawer-status-menu">
                  <select value={estimate.status} onChange={(event) => handleStatusChange(event.target.value as EstimateStatus)} disabled={update.isPending} data-testid="select-estimate-status">
                    <option value="draft">{t('Ciornă')}</option>
                    <option value="sent">{t('Trimis')}</option>
                    <option value="approved">{t('Aprobat')}</option>
                    <option value="rejected">{t('Respins')}</option>
                    <option value="invoiced">{t('Facturat')}</option>
                  </select>
                  <ChevronDown size={15} />
                </div>
              </label>
              {estimate.signatureDataUrl && (
                <div className="signature-preview" data-testid="signature-preview">
                  <img src={estimate.signatureDataUrl} alt={t('Semnătură client')} />
                  <span>{t('Semnat electronic')} · {formatDate(estimate.signedAt)}</span>
                </div>
              )}
              <button className="button button-primary drawer-invoice-button" disabled={createInvoice.isPending || estimate.status === 'invoiced'} onClick={generateInvoice} data-testid="button-generate-invoice">
                <ReceiptText size={16} />{createInvoice.isPending ? t('Se generează...') : estimate.status === 'invoiced' ? t('Factura a fost generată') : t('Generează factura')}
              </button>
              <button type="button" className="button button-secondary drawer-print-button" onClick={printEstimate} data-testid="button-print-estimate">
                <Download size={16} />{t('Descarcă / printează devizul')}
              </button>
              {actionError && <p className="form-error">{actionError}</p>}
            </div>
          </div>
        )}
      </aside>
      {signing && <SignaturePad onSave={submitSignature} onCancel={() => setSigning(false)} />}
    </div>
  );
}

function EstimatesTable({ estimates, onOpen }: { estimates: Estimate[]; onOpen: (id: number) => void }) {
  const { t, formatMoney, formatDate, workshop } = useSettings();
  return (
    <div className="surface table-wrap">
      <table className="data-table estimates-table">
        <thead>
          <tr><th>{t('Deviz')}</th><th>{t('Client / autovehicul')}</th><th>{t('Problemă')}</th><th>{t('Data')}</th><th>{t('Status')}</th><th>{t('Total')}</th><th /></tr>
        </thead>
        <tbody>
          {estimates.map((estimate) => (
            <tr key={estimate.id} data-testid={`row-estimate-${estimate.id}`}>
              <td><button className="table-document" onClick={() => onOpen(estimate.id)} data-testid={`button-open-estimate-${estimate.id}`}><span className="document-icon"><FileText size={15} /></span><span><strong>DV-{String(estimate.id).padStart(4, '0')}</strong><small>{estimate.items.length} {t('poziții')}</small></span></button></td>
              <td><div className="estimate-party"><strong>{estimate.customerName}</strong><Link href={`/vehicles/${estimate.vehicleId}`} data-testid={`link-estimate-vehicle-${estimate.id}`}><CarFront size={13} />{estimate.vehicleLabel} · {estimate.plate}</Link></div></td>
              <td><span className="issue-cell estimate-issue">{estimate.issue}</span></td>
              <td className="mono">{formatDate(estimate.date)}</td>
              <td><BillingStatus status={estimate.status} /></td>
              <td><strong className="cost-cell">{formatMoney(estimate.total)}</strong></td>
              <td><div className="row-actions"><button className="table-action" onClick={() => openPrintWindow(`${t('Deviz')} DV-${String(estimate.id).padStart(4, '0')}`, estimateDocumentHtml(estimate, { t, money: formatMoney, date: formatDate, workshop }), t('Permite ferestrele pop-up în browser ca să poți descărca sau tipări documentul.'))} title={t('Descarcă / printează devizul')} data-testid={`button-print-estimate-${estimate.id}`}><Download size={16} /></button><button className="table-action" onClick={() => onOpen(estimate.id)} title={t('Deschide devizul')} data-testid={`button-view-estimate-${estimate.id}`}><ArrowRight size={16} /></button></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InvoicesTable({ invoices }: { invoices: Invoice[] }) {
  const { t, formatMoney, formatDate, workshop } = useSettings();
  const [printingId, setPrintingId] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const updateInvoice = useUpdateInvoice();
  const changeStatus = (invoice: Invoice, status: Invoice['status']) =>
    updateInvoice.mutate(
      { id: invoice.id, data: { status } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() }) },
    );
  const handlePrint = async (invoice: Invoice) => {
    setPrintingId(invoice.id);
    const alertMessage = t('Permite ferestrele pop-up în browser ca să poți descărca sau tipări documentul.');
    try {
      const estimate = await getEstimate(invoice.estimateId);
      openPrintWindow(invoice.invoiceNumber, invoiceDocumentHtml(invoice, estimate.items, { t, money: formatMoney, date: formatDate, workshop }), alertMessage);
    } catch {
      openPrintWindow(invoice.invoiceNumber, invoiceDocumentHtml(invoice, null, { t, money: formatMoney, date: formatDate, workshop }), alertMessage);
    } finally {
      setPrintingId(null);
    }
  };
  return (
    <div className="surface table-wrap">
      <table className="data-table invoices-table">
        <thead>
          <tr><th>{t('Factură')}</th><th>{t('Client')}</th><th>{t('Autovehicul')}</th><th>{t('Status')}</th><th>{t('Scadență')}</th><th>{t('Total')}</th><th /></tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} data-testid={`row-invoice-${invoice.id}`}>
              <td><div className="table-document"><span className="document-icon invoice-document"><ReceiptText size={15} /></span><span><strong data-testid={`text-invoice-number-${invoice.id}`}>{invoice.invoiceNumber}</strong><small>{t('Emisă')} {formatDate(invoice.issueDate)}</small></span></div></td>
              <td><strong>{invoice.customerName}</strong></td>
              <td><div className="table-car-link" data-testid={`text-invoice-vehicle-${invoice.id}`}><CarFront size={15} />{invoice.vehicleLabel}</div></td>
              <td>
                <div className="status-menu invoice-status-menu">
                  <BillingStatus status={invoice.status} invoice />
                  <select
                    value={invoice.status}
                    onChange={(event) => changeStatus(invoice, event.target.value as Invoice['status'])}
                    disabled={updateInvoice.isPending}
                    aria-label={t('Schimbă statusul')}
                    title={t('Schimbă statusul')}
                    data-testid={`select-invoice-status-${invoice.id}`}
                  >
                    <option value="draft">{t('Ciornă')}</option>
                    <option value="issued">{t('Emisă')}</option>
                    <option value="paid">{t('Achitată')}</option>
                  </select>
                </div>
              </td>
              <td className="mono">{formatDate(invoice.dueDate)}</td>
              <td><strong className="cost-cell">{formatMoney(invoice.total)}</strong></td>
              <td><button className="table-action" onClick={() => handlePrint(invoice)} disabled={printingId === invoice.id} title={t('Descarcă / printează factura')} data-testid={`button-print-invoice-${invoice.id}`}><Download size={16} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Estimates() {
  const { t, formatMoney, formatDate } = useSettings();
  const estimateQuery = useListEstimates({ query: { queryKey: getListEstimatesQueryKey() } });
  const invoiceQuery = useListInvoices({ query: { queryKey: getListInvoicesQueryKey() } });
  const vehiclesQuery = useListVehicles(undefined, { query: { queryKey: getListVehiclesQueryKey() } });
  const [tab, setTab] = useState<'estimates' | 'invoices'>('estimates');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedEstimateId, setSelectedEstimateId] = useState<number | null>(null);

  const estimates = useMemo(() => {
    const normalized = search.toLowerCase().trim();
    return (estimateQuery.data || []).filter((estimate) => {
      const matchesStatus = status === 'all' || estimate.status === status;
      const matchesSearch = !normalized || `${estimate.customerName} ${estimate.vehicleLabel} ${estimate.plate} ${estimate.issue}`.toLowerCase().includes(normalized);
      return matchesStatus && matchesSearch;
    });
  }, [estimateQuery.data, search, status]);

  const invoices = useMemo(() => {
    const normalized = search.toLowerCase().trim();
    return (invoiceQuery.data || []).filter((invoice) => !normalized || `${invoice.invoiceNumber} ${invoice.customerName} ${invoice.vehicleLabel}`.toLowerCase().includes(normalized));
  }, [invoiceQuery.data, search]);

  const loading = tab === 'estimates' ? estimateQuery.isLoading : invoiceQuery.isLoading;
  const error = tab === 'estimates' ? estimateQuery.isError : invoiceQuery.isError;
  const retry = () => (tab === 'estimates' ? estimateQuery.refetch() : invoiceQuery.refetch());

  const exportCsv = () => {
    if (tab === 'estimates') {
      downloadCsv(
        'devize.csv',
        [t('Deviz'), t('Client'), t('Autovehicul'), t('Problemă'), t('Data'), t('Status'), t('Total')],
        estimates.map((e) => [`DV-${String(e.id).padStart(4, '0')}`, e.customerName, `${e.vehicleLabel} · ${e.plate}`, e.issue, formatDate(e.date), t(estimateStatusLabels[e.status] || e.status), formatMoney(e.total)]),
      );
    } else {
      downloadCsv(
        'facturi.csv',
        [t('Factură'), t('Client'), t('Autovehicul'), t('Status'), t('Scadentă'), t('Total')],
        invoices.map((i) => [i.invoiceNumber, i.customerName, i.vehicleLabel, t(invoiceStatusLabels[i.status] || i.status), formatDate(i.dueDate), formatMoney(i.total)]),
      );
    }
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('REGISTRU / FINANCIAR')}</p>
          <h1>{t('Devize & facturi')}</h1>
          <p className="page-description">{t('Construiește oferta, urmărește aprobarea și transformă lucrările în facturi.')}</p>
        </div>
        <div className="page-header-actions">
          <button className="button button-secondary" onClick={exportCsv} data-testid="button-export-billing"><Download size={16} />{t('Exportă CSV')}</button>
          {tab === 'estimates' && <button className="button button-primary" onClick={() => setModalOpen(true)} data-testid="button-add-estimate"><Plus size={17} />{t('Deviz nou')}</button>}
        </div>
      </div>

      <div className="billing-tabs surface" role="tablist">
        <button className={`billing-tab ${tab === 'estimates' ? 'active' : ''}`} onClick={() => { setTab('estimates'); setStatus('all'); }} role="tab" aria-selected={tab === 'estimates'} data-testid="tab-estimates"><ClipboardList size={16} />{t('Devize')} <strong>{estimateQuery.data?.length || 0}</strong></button>
        <button className={`billing-tab ${tab === 'invoices' ? 'active' : ''}`} onClick={() => { setTab('invoices'); setStatus('all'); }} role="tab" aria-selected={tab === 'invoices'} data-testid="tab-invoices"><ReceiptText size={16} />{t('Facturi')} <strong>{invoiceQuery.data?.length || 0}</strong></button>
      </div>

      <div className="toolbar surface billing-toolbar">
        <div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === 'estimates' ? t('Caută după client, număr sau lucrare...') : t('Caută după număr, client sau autovehicul...')} data-testid="input-search-billing" /></div>
        {tab === 'estimates' ? (
          <div className="filter-wrap"><span>{t('Arată:')}</span>{['all', 'draft', 'sent', 'approved', 'rejected', 'invoiced'].map((value) => <button key={value} className={`filter-button ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)} data-testid={`filter-estimate-${value}`}>{value === 'all' ? t('Toate') : t(estimateStatusLabels[value])}</button>)}</div>
        ) : <div className="registry-summary"><FilePlus2 size={16} /><strong>{invoices.length}</strong> {t('facturi generate')}</div>}
      </div>

      {loading ? (
        <div className="surface loading-panel" data-testid="loading-billing"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : error ? (
        <div className="empty-panel" data-testid="error-billing"><div className="empty-icon danger"><FileText size={22} /></div><h3>{t('Nu am putut încărca registrul')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={retry} data-testid="button-retry-billing">{t('Reîncearcă')}</button></div>
      ) : tab === 'estimates' ? (
        estimates.length ? <EstimatesTable estimates={estimates} onOpen={setSelectedEstimateId} /> : <div className="empty-panel" data-testid="empty-estimates"><div className="empty-icon"><FileText size={22} /></div><h3>{t('Niciun deviz găsit')}</h3><p>{search || status !== 'all' ? t('Încearcă o altă căutare sau un alt filtru.') : t('Creează primul deviz pentru o lucrare din atelier.')}</p><button className="button button-primary" onClick={() => setModalOpen(true)} data-testid="button-empty-add-estimate"><Plus size={16} />{t('Creează deviz')}</button></div>
      ) : invoices.length ? (
        <InvoicesTable invoices={invoices} />
      ) : <div className="empty-panel" data-testid="empty-invoices"><div className="empty-icon"><ReceiptText size={22} /></div><h3>{t('Nicio factură generată')}</h3><p>{t('Facturile apar aici după ce transformi un deviz aprobat.')}</p><button className="button button-secondary" onClick={() => setTab('estimates')} data-testid="button-go-to-estimates">{t('Vezi devizele')}<ArrowRight size={16} /></button></div>}

      {modalOpen && <BillingModal vehicles={vehiclesQuery.data || []} onClose={() => setModalOpen(false)} onCreated={(estimate) => { setModalOpen(false); setSelectedEstimateId(estimate.id); }} />}
      {selectedEstimateId !== null && <EstimateDrawer estimateId={selectedEstimateId} onClose={() => setSelectedEstimateId(null)} />}
    </div>
  );
}
