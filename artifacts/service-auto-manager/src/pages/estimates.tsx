import { useMemo, useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CarFront,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X
} from 'lucide-react';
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
  useUpdateEstimate
} from '@workspace/api-client-react';
import type {
  Estimate,
  EstimateInput,
  EstimateItemInput,
  EstimateStatus,
  Invoice,
  Vehicle
} from '@workspace/api-client-react';
import { Link } from 'wouter';

const VAT_RATE = 0.19;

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

const money = (value: number) =>
  `${new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(value)} lei`;

const dateLabel = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value))
    : '—';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const printStyles = `
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; color: #1f2430; margin: 0; padding: 32px 40px; font-size: 13px; line-height: 1.5; }
  .doc-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1f2430; padding-bottom: 18px; margin-bottom: 24px; }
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
  .doc-footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid #eceef2; font-size: 10px; color: #9aa1ac; text-align: center; }
  @page { size: A4; margin: 14mm 14mm; }
  @media print { body { padding: 0; } }
`;

function openPrintWindow(title: string, bodyHtml: string) {
  const win = window.open('', '_blank', 'width=860,height=1000');
  if (!win) { window.alert('Permite ferestrele pop-up în browser ca să poți descărca sau tipări documentul.'); return; }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title><style>${printStyles}</style></head><body>${bodyHtml}</body></html>`);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 300);
}

function estimateItemsRows(items: { description: string; type: string; quantity: number; unitPrice: number; total: number }[]) {
  return items.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${item.type === 'part' ? 'Piesă' : 'Manoperă'}</td><td class="num">${item.quantity}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${money(item.total)}</td></tr>`).join('');
}

function estimateDocumentHtml(estimate: Estimate) {
  return `
    <div class="doc-head">
      <div class="doc-brand">Service auto<small>Manager · Atelier Nord</small></div>
      <div class="doc-title"><h1>Deviz DV-${String(estimate.id).padStart(4, '0')}</h1><span>Data: ${dateLabel(estimate.date)}</span></div>
    </div>
    <div class="doc-meta">
      <div><h4>Client</h4><p>${escapeHtml(estimate.customerName)}</p></div>
      <div><h4>Autovehicul</h4><p>${escapeHtml(estimate.vehicleLabel)} · ${escapeHtml(estimate.plate)}</p></div>
      <div><h4>Lucrare</h4><p>${escapeHtml(estimate.issue)}</p></div>
    </div>
    <table class="doc-items"><thead><tr><th>Descriere</th><th>Tip</th><th class="num">Cant.</th><th class="num">Preț unitar</th><th class="num">Total</th></tr></thead><tbody>${estimateItemsRows(estimate.items)}</tbody></table>
    <div class="doc-totals">
      <div><span>Subtotal</span><strong>${money(estimate.subtotal)}</strong></div>
      <div><span>TVA 19%</span><strong>${money(estimate.vat)}</strong></div>
      <div class="grand"><span>Total</span><strong>${money(estimate.total)}</strong></div>
    </div>
    ${estimate.notes ? `<div class="doc-notes"><h4>Notițe</h4><p>${escapeHtml(estimate.notes)}</p></div>` : ''}
    <div class="doc-footer">Document generat electronic · Service Auto Manager</div>
  `;
}

function invoiceDocumentHtml(invoice: Invoice, items: EstimateItem[] | null) {
  const rows = items && items.length
    ? estimateItemsRows(items)
    : `<tr><td colspan="5">${escapeHtml(invoice.vehicleLabel)}</td></tr>`;
  return `
    <div class="doc-head">
      <div class="doc-brand">Service auto<small>Manager · Atelier Nord</small></div>
      <div class="doc-title"><h1>Factură ${escapeHtml(invoice.invoiceNumber)}</h1><span>Emisă: ${dateLabel(invoice.issueDate)} · Scadentă: ${dateLabel(invoice.dueDate)}</span></div>
    </div>
    <div class="doc-meta">
      <div><h4>Client</h4><p>${escapeHtml(invoice.customerName)}</p></div>
      <div><h4>Autovehicul</h4><p>${escapeHtml(invoice.vehicleLabel)}</p></div>
      <div><h4>Status</h4><p>${escapeHtml(invoiceStatusLabels[invoice.status] || invoice.status)}</p></div>
    </div>
    <table class="doc-items"><thead><tr><th>Descriere</th><th>Tip</th><th class="num">Cant.</th><th class="num">Preț unitar</th><th class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="doc-totals">
      <div><span>Subtotal</span><strong>${money(invoice.subtotal)}</strong></div>
      <div><span>TVA 19%</span><strong>${money(invoice.vat)}</strong></div>
      <div class="grand"><span>Total de plată</span><strong>${money(invoice.total)}</strong></div>
    </div>
    <div class="doc-footer">Document generat electronic · Service Auto Manager</div>
  `;
}

function BillingStatus({ status, invoice = false }: { status: string; invoice?: boolean }) {
  const labels = invoice ? invoiceStatusLabels : estimateStatusLabels;
  const tones = invoice ? invoiceStatusTones : estimateStatusTones;
  return (
    <span className={`status-badge ${tones[status] || 'status-slate'}`} data-testid={`status-${invoice ? 'invoice' : 'estimate'}-${status}`}>
      <span className="status-dot" />
      {labels[status] || status}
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
  const vat = subtotal * VAT_RATE;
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
      setError('Selectează autovehiculul și descrie lucrarea.');
      return;
    }
    if (!items.length || items.some((item) => !item.description.trim() || item.quantity <= 0 || item.unitPrice < 0)) {
      setError('Completează fiecare poziție cu descriere, cantitate și preț.');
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
      onError: () => setError('Devizul nu a putut fi salvat. Încearcă din nou.')
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-create-estimate">
      <div className="modal-card estimate-modal-card">
        <div className="modal-head">
          <p className="eyebrow">REGISTRU FINANCIAR</p>
          <h2>Deviz nou</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-estimate">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>Autovehicul *</span>
              <select className="text-input select-input" value={vehicleId} onChange={(event) => setVehicleId(Number(event.target.value))} data-testid="select-estimate-vehicle">
                <option value={0}>Selectează autovehiculul</option>
                {vehicles.map((vehicle) => (
                  <option value={vehicle.id} key={vehicle.id}>
                    {vehicle.make} {vehicle.model} · {vehicle.plate} · {vehicle.customerName}
                  </option>
                ))}
              </select>
            </label>
            <label className="field field-wide">
              <span>Lucrare / problemă *</span>
              <input className="text-input" value={issue} onChange={(event) => setIssue(event.target.value)} placeholder="ex. Revizie cu schimb ulei și filtre" data-testid="input-estimate-issue" />
            </label>
            <label className="field">
              <span>Data devizului</span>
              <input className="text-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} data-testid="input-estimate-date" />
            </label>
            <label className="field">
              <span>Notițe</span>
              <input className="text-input" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Opțional" data-testid="input-estimate-notes" />
            </label>
          </div>

          <div className="estimate-items-head">
            <div>
              <p className="eyebrow">POZIȚII DEVIZ</p>
              <h3>Piese și manoperă</h3>
            </div>
            <button
              type="button"
              className="button button-secondary button-compact"
              onClick={() => setItems((current) => [...current, { type: 'part', description: '', quantity: 1, unitPrice: 0 }])}
              data-testid="button-add-estimate-item"
            >
              <Plus size={15} />Adaugă poziție
            </button>
          </div>
          <div className="estimate-form-items">
            {items.map((item, index) => (
              <div className="estimate-form-item" key={`${index}-${item.type}`}>
                <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                <select className="text-input select-input item-type" value={item.type} onChange={(event) => updateItem(index, 'type', event.target.value)} aria-label={`Tip poziție ${index + 1}`} data-testid={`select-estimate-item-type-${index}`}>
                  <option value="part">Piesă</option>
                  <option value="labor">Manoperă</option>
                </select>
                <input className="text-input item-description" value={item.description} onChange={(event) => updateItem(index, 'description', event.target.value)} placeholder="Descriere poziție" aria-label={`Descriere poziție ${index + 1}`} data-testid={`input-estimate-item-description-${index}`} />
                <input className="text-input item-quantity" type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} aria-label={`Cantitate ${index + 1}`} data-testid={`input-estimate-item-quantity-${index}`} />
                <input className="text-input item-price" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => updateItem(index, 'unitPrice', event.target.value)} aria-label={`Preț unitar ${index + 1}`} data-testid={`input-estimate-item-price-${index}`} />
                <strong className="item-total">{money(item.quantity * item.unitPrice)}</strong>
                <button type="button" className="table-action danger-action" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} title="Elimină poziția" data-testid={`button-remove-estimate-item-${index}`}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="estimate-total-box">
            <div><span>Subtotal</span><strong data-testid="text-estimate-subtotal">{money(subtotal)}</strong></div>
            <div><span>TVA <small>19%</small></span><strong data-testid="text-estimate-vat">{money(vat)}</strong></div>
            <div className="estimate-grand-total"><span>Total deviz</span><strong data-testid="text-estimate-total">{money(total)}</strong></div>
          </div>
          {error && <p className="form-error" data-testid="text-estimate-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-estimate">Anulează</button>
            <button className="button button-primary" disabled={create.isPending} data-testid="button-save-estimate">
              {create.isPending ? 'Se salvează...' : 'Salvează deviz'}<ArrowRight size={16} />
            </button>
          </div>
        </form>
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
  const queryClient = useQueryClient();
  const estimateQuery = useGetEstimate(estimateId, {
    query: { enabled: !!estimateId, queryKey: getGetEstimateQueryKey(estimateId) }
  });
  const update = useUpdateEstimate();
  const createInvoice = useCreateInvoiceFromEstimate();
  const [actionError, setActionError] = useState('');
  const estimate = estimateQuery.data;

  const changeStatus = (status: EstimateStatus) => {
    setActionError('');
    update.mutate({ id: estimateId, data: { status } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListEstimatesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEstimateQueryKey(estimateId) });
      },
      onError: () => setActionError('Statusul nu a putut fi actualizat.')
    });
  };

  const generateInvoice = () => {
    setActionError('');
    createInvoice.mutate({ id: estimateId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListEstimatesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEstimateQueryKey(estimateId) });
      },
      onError: () => setActionError('Factura nu a putut fi generată. Verifică dacă devizul este deja facturat.')
    });
  };

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" data-testid="drawer-estimate-detail">
      <aside className="detail-drawer">
        <div className="drawer-head">
          <div>
            <p className="eyebrow">FIȘĂ DEVIZ / #{String(estimateId).padStart(4, '0')}</p>
            <h2>{estimate ? estimate.issue : 'Se încarcă devizul'}</h2>
          </div>
          <button className="icon-button" onClick={onClose} data-testid="button-close-estimate-drawer"><X size={18} /></button>
        </div>
        {estimateQuery.isLoading ? (
          <div className="drawer-loading"><div /><div /><div /><div /></div>
        ) : estimateQuery.isError || !estimate ? (
          <div className="drawer-error"><p>Devizul nu a putut fi încărcat.</p><button className="button button-secondary" onClick={() => estimateQuery.refetch()} data-testid="button-retry-estimate">Reîncearcă</button></div>
        ) : (
          <div className="drawer-content">
            <div className="drawer-context">
              <div><span>Client</span><strong>{estimate.customerName}</strong></div>
              <div><span>Autovehicul</span><strong>{estimate.vehicleLabel} <em>{estimate.plate}</em></strong></div>
              <div><span>Data</span><strong>{dateLabel(estimate.date)}</strong></div>
              <BillingStatus status={estimate.status} />
            </div>
            <div className="drawer-section">
              <div className="section-head drawer-section-head"><div><p className="eyebrow">POZIȚII</p><h3>Detaliu costuri</h3></div></div>
              <div className="drawer-items">
                {estimate.items.map((item) => (
                  <div className="drawer-item" key={item.id} data-testid={`drawer-estimate-item-${item.id}`}>
                    <div className={`line-type ${item.type}`}>{item.type === 'part' ? 'P' : 'M'}</div>
                    <div><strong>{item.description}</strong><span>{item.type === 'part' ? 'Piesă' : 'Manoperă'} · {item.quantity} × {money(item.unitPrice)}</span></div>
                    <b>{money(item.total)}</b>
                  </div>
                ))}
              </div>
              <div className="drawer-totals">
                <div><span>Subtotal</span><strong>{money(estimate.subtotal)}</strong></div>
                <div><span>TVA 19%</span><strong>{money(estimate.vat)}</strong></div>
                <div><span>Total</span><strong>{money(estimate.total)}</strong></div>
              </div>
            </div>
            {estimate.notes && <div className="drawer-note"><p className="eyebrow">NOTIȚE</p><p>{estimate.notes}</p></div>}
            <div className="drawer-section drawer-actions-section">
              <p className="eyebrow">ACȚIUNI DEVIZ</p>
              <label className="field">
                <span>Schimbă statusul</span>
                <div className="status-menu drawer-status-menu">
                  <select value={estimate.status} onChange={(event) => changeStatus(event.target.value as EstimateStatus)} disabled={update.isPending} data-testid="select-estimate-status">
                    <option value="draft">Ciornă</option>
                    <option value="sent">Trimis</option>
                    <option value="approved">Aprobat</option>
                    <option value="rejected">Respins</option>
                    <option value="invoiced">Facturat</option>
                  </select>
                  <ChevronDown size={15} />
                </div>
              </label>
              <button className="button button-primary drawer-invoice-button" disabled={createInvoice.isPending || estimate.status === 'invoiced'} onClick={generateInvoice} data-testid="button-generate-invoice">
                <ReceiptText size={16} />{createInvoice.isPending ? 'Se generează...' : estimate.status === 'invoiced' ? 'Factura a fost generată' : 'Generează factura'}
              </button>
              <button type="button" className="button button-secondary drawer-print-button" onClick={() => openPrintWindow(`Deviz DV-${String(estimate.id).padStart(4, '0')}`, estimateDocumentHtml(estimate))} data-testid="button-print-estimate">
                <Download size={16} />Descarcă / printează devizul
              </button>
              {actionError && <p className="form-error">{actionError}</p>}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function EstimatesTable({ estimates, onOpen }: { estimates: Estimate[]; onOpen: (id: number) => void }) {
  return (
    <div className="surface table-wrap">
      <table className="data-table estimates-table">
        <thead>
          <tr><th>Deviz</th><th>Client / autovehicul</th><th>Problemă</th><th>Data</th><th>Status</th><th>Total</th><th /></tr>
        </thead>
        <tbody>
          {estimates.map((estimate) => (
            <tr key={estimate.id} data-testid={`row-estimate-${estimate.id}`}>
              <td><button className="table-document" onClick={() => onOpen(estimate.id)} data-testid={`button-open-estimate-${estimate.id}`}><span className="document-icon"><FileText size={15} /></span><span><strong>DV-{String(estimate.id).padStart(4, '0')}</strong><small>{estimate.items.length} poziții</small></span></button></td>
              <td><div className="estimate-party"><strong>{estimate.customerName}</strong><Link href={`/vehicles/${estimate.vehicleId}`} data-testid={`link-estimate-vehicle-${estimate.id}`}><CarFront size={13} />{estimate.vehicleLabel} · {estimate.plate}</Link></div></td>
              <td><span className="issue-cell estimate-issue">{estimate.issue}</span></td>
              <td className="mono">{dateLabel(estimate.date)}</td>
              <td><BillingStatus status={estimate.status} /></td>
              <td><strong className="cost-cell">{money(estimate.total)}</strong></td>
              <td><div className="row-actions"><button className="table-action" onClick={() => openPrintWindow(`Deviz DV-${String(estimate.id).padStart(4, '0')}`, estimateDocumentHtml(estimate))} title="Descarcă / printează devizul" data-testid={`button-print-estimate-${estimate.id}`}><Download size={16} /></button><button className="table-action" onClick={() => onOpen(estimate.id)} title="Deschide devizul" data-testid={`button-view-estimate-${estimate.id}`}><ArrowRight size={16} /></button></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InvoicesTable({ invoices }: { invoices: Invoice[] }) {
  const [printingId, setPrintingId] = useState<number | null>(null);
  const handlePrint = async (invoice: Invoice) => {
    setPrintingId(invoice.id);
    try {
      const estimate = await getEstimate(invoice.estimateId);
      openPrintWindow(invoice.invoiceNumber, invoiceDocumentHtml(invoice, estimate.items));
    } catch {
      openPrintWindow(invoice.invoiceNumber, invoiceDocumentHtml(invoice, null));
    } finally {
      setPrintingId(null);
    }
  };
  return (
    <div className="surface table-wrap">
      <table className="data-table invoices-table">
        <thead>
          <tr><th>Factură</th><th>Client</th><th>Autovehicul</th><th>Status</th><th>Scadență</th><th>Total</th><th /></tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} data-testid={`row-invoice-${invoice.id}`}>
              <td><div className="table-document"><span className="document-icon invoice-document"><ReceiptText size={15} /></span><span><strong data-testid={`text-invoice-number-${invoice.id}`}>{invoice.invoiceNumber}</strong><small>Emisă {dateLabel(invoice.issueDate)}</small></span></div></td>
              <td><strong>{invoice.customerName}</strong></td>
              <td><div className="table-car-link" data-testid={`text-invoice-vehicle-${invoice.id}`}><CarFront size={15} />{invoice.vehicleLabel}</div></td>
              <td><BillingStatus status={invoice.status} invoice /></td>
              <td className="mono">{dateLabel(invoice.dueDate)}</td>
              <td><strong className="cost-cell">{money(invoice.total)}</strong></td>
              <td><button className="table-action" onClick={() => handlePrint(invoice)} disabled={printingId === invoice.id} title="Descarcă / printează factura" data-testid={`button-print-invoice-${invoice.id}`}><Download size={16} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Estimates() {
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

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">REGISTRU / FINANCIAR</p>
          <h1>Devize &amp; facturi</h1>
          <p className="page-description">Construiește oferta, urmărește aprobarea și transformă lucrările în facturi.</p>
        </div>
        {tab === 'estimates' && <button className="button button-primary" onClick={() => setModalOpen(true)} data-testid="button-add-estimate"><Plus size={17} />Deviz nou</button>}
      </div>

      <div className="billing-tabs surface" role="tablist">
        <button className={`billing-tab ${tab === 'estimates' ? 'active' : ''}`} onClick={() => { setTab('estimates'); setStatus('all'); }} role="tab" aria-selected={tab === 'estimates'} data-testid="tab-estimates"><ClipboardList size={16} />Devize <strong>{estimateQuery.data?.length || 0}</strong></button>
        <button className={`billing-tab ${tab === 'invoices' ? 'active' : ''}`} onClick={() => { setTab('invoices'); setStatus('all'); }} role="tab" aria-selected={tab === 'invoices'} data-testid="tab-invoices"><ReceiptText size={16} />Facturi <strong>{invoiceQuery.data?.length || 0}</strong></button>
      </div>

      <div className="toolbar surface billing-toolbar">
        <div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === 'estimates' ? 'Caută după client, număr sau lucrare...' : 'Caută după număr, client sau autovehicul...'} data-testid="input-search-billing" /></div>
        {tab === 'estimates' ? (
          <div className="filter-wrap"><span>Arată:</span>{['all', 'draft', 'sent', 'approved', 'rejected', 'invoiced'].map((value) => <button key={value} className={`filter-button ${status === value ? 'active' : ''}`} onClick={() => setStatus(value)} data-testid={`filter-estimate-${value}`}>{value === 'all' ? 'Toate' : estimateStatusLabels[value]}</button>)}</div>
        ) : <div className="registry-summary"><FilePlus2 size={16} /><strong>{invoices.length}</strong> facturi generate</div>}
      </div>

      {loading ? (
        <div className="surface loading-panel" data-testid="loading-billing"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : error ? (
        <div className="empty-panel" data-testid="error-billing"><div className="empty-icon danger"><FileText size={22} /></div><h3>Nu am putut încărca registrul</h3><p>Verifică conexiunea cu serverul și încearcă din nou.</p><button className="button button-secondary" onClick={retry} data-testid="button-retry-billing">Reîncearcă</button></div>
      ) : tab === 'estimates' ? (
        estimates.length ? <EstimatesTable estimates={estimates} onOpen={setSelectedEstimateId} /> : <div className="empty-panel" data-testid="empty-estimates"><div className="empty-icon"><FileText size={22} /></div><h3>Niciun deviz găsit</h3><p>{search || status !== 'all' ? 'Încearcă o altă căutare sau un alt filtru.' : 'Creează primul deviz pentru o lucrare din atelier.'}</p><button className="button button-primary" onClick={() => setModalOpen(true)} data-testid="button-empty-add-estimate"><Plus size={16} />Creează deviz</button></div>
      ) : invoices.length ? (
        <InvoicesTable invoices={invoices} />
      ) : <div className="empty-panel" data-testid="empty-invoices"><div className="empty-icon"><ReceiptText size={22} /></div><h3>Nicio factură generată</h3><p>Facturile apar aici după ce transformi un deviz aprobat.</p><button className="button button-secondary" onClick={() => setTab('estimates')} data-testid="button-go-to-estimates">Vezi devizele<ArrowRight size={16} /></button></div>}

      {modalOpen && <BillingModal vehicles={vehiclesQuery.data || []} onClose={() => setModalOpen(false)} onCreated={(estimate) => { setModalOpen(false); setSelectedEstimateId(estimate.id); }} />}
      {selectedEstimateId !== null && <EstimateDrawer estimateId={selectedEstimateId} onClose={() => setSelectedEstimateId(null)} />}
    </div>
  );
}