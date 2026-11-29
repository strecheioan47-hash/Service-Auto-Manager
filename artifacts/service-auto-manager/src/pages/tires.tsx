import { useMemo, useState } from 'react';
import type * as React from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CarFront, CircleDot, Edit3, Plus, Search, Trash2, Wrench, X } from 'lucide-react';
import {
  getListLatestTireRecordsQueryKey,
  getListTireServicesQueryKey,
  getListTiresQueryKey,
  useCreateTire,
  useCreateTireService,
  useDeleteTire,
  useDeleteTireService,
  useListLatestTireRecords,
  useListTireServices,
  useListTires,
  useUpdateTire,
  useUpdateTireService
} from '@workspace/api-client-react';
import type { Tire, TireInput, TireService } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { AutocompleteInput } from '@/components/autocomplete-input';
import { CONDITION_LABEL, SEASON_LABEL, TIRE_BRANDS, minTread, parseTireSize, tireSize, treadLevel } from '@/lib/tires';

type Tab = 'stock' | 'services' | 'sheets';

function ModalShell({ eyebrow, title, onClose, children, testId }: { eyebrow: string; title: string; onClose: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid={testId}>
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} data-testid="button-close-modal"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SeasonBadge({ season }: { season: string | null | undefined }) {
  const { t } = useSettings();
  if (!season) return <span className="muted-dash">—</span>;
  return <span className={`season-badge season-${season}`}>{t(SEASON_LABEL[season] ?? season)}</span>;
}

export function TreadValue({ mm, season }: { mm: number | null | undefined; season?: string | null }) {
  const { formatNumber } = useSettings();
  if (mm == null) return <span className="muted-dash">—</span>;
  return <span className={`tread-value tread-${treadLevel(mm, season)}`}>{formatNumber(mm)} mm</span>;
}

// ------------------------------------------------------------------ stock

const emptyTire: TireInput = {
  width: 205, profile: 55, rim: 16, loadSpeed: '', brand: '', model: '', season: 'summer', condition: 'new',
  dot: '', treadMm: null, quantity: 4, reorderThreshold: 4, unitPrice: 0
};

function TireForm({ tire, onClose }: { tire?: Tire; onClose: () => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateTire();
  const update = useUpdateTire();
  const [form, setForm] = useState<TireInput>(tire ? {
    width: tire.width, profile: tire.profile, rim: tire.rim, loadSpeed: tire.loadSpeed ?? '', brand: tire.brand, model: tire.model ?? '',
    season: tire.season, condition: tire.condition, dot: tire.dot ?? '', treadMm: tire.treadMm, quantity: tire.quantity,
    reorderThreshold: tire.reorderThreshold, unitPrice: tire.unitPrice
  } : emptyTire);
  const [quick, setQuick] = useState('');
  const [error, setError] = useState('');
  const set = <K extends keyof TireInput>(key: K, value: TireInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const pending = create.isPending || update.isPending;

  const applyQuick = (text: string) => {
    setQuick(text);
    const parsed = parseTireSize(text);
    if (parsed) setForm((f) => ({ ...f, width: parsed.width, profile: parsed.profile, rim: parsed.rim, loadSpeed: parsed.loadSpeed ?? f.loadSpeed }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim()) { setError(t('Scrie marca anvelopei.')); return; }
    if (form.width < 100 || form.width > 400 || form.profile < 20 || form.profile > 100 || form.rim < 10 || form.rim > 26) {
      setError(t('Verifică dimensiunea (ex. 205/55 R16).'));
      return;
    }
    const data: TireInput = { ...form, treadMm: form.condition === 'used' ? form.treadMm : null };
    const done = () => { queryClient.invalidateQueries({ queryKey: getListTiresQueryKey() }); onClose(); };
    const fail = () => setError(t('Salvarea a eșuat. Încearcă din nou.'));
    if (tire) update.mutate({ id: tire.id, data }, { onSuccess: done, onError: fail });
    else create.mutate({ data }, { onSuccess: done, onError: fail });
  };

  const num = (v: string) => (v === '' ? 0 : Number(v));
  return (
    <ModalShell eyebrow={t('STOC ANVELOPE')} title={tire ? t('Editează anvelopele') : t('Anvelope noi în stoc')} onClose={onClose} testId="dialog-tire-form">
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field field-wide">
            <span>{t('Scrie rapid dimensiunea (ca pe flancul anvelopei)')}</span>
            <input className="text-input" value={quick} onChange={(e) => applyQuick(e.target.value)} placeholder="ex. 205/55 R16 91V" data-testid="input-tire-quick-size" />
          </label>
          <label className="field"><span>{t('Lățime')}</span><input className="text-input" type="number" value={form.width || ''} onChange={(e) => set('width', num(e.target.value))} data-testid="input-tire-width" /></label>
          <label className="field"><span>{t('Profil (înălțime %)')}</span><input className="text-input" type="number" value={form.profile || ''} onChange={(e) => set('profile', num(e.target.value))} data-testid="input-tire-profile" /></label>
          <label className="field"><span>{t('Diametru jantă (R)')}</span><input className="text-input" type="number" value={form.rim || ''} onChange={(e) => set('rim', num(e.target.value))} data-testid="input-tire-rim" /></label>
          <label className="field"><span>{t('Indice sarcină / viteză')}</span><input className="text-input" value={form.loadSpeed ?? ''} onChange={(e) => set('loadSpeed', e.target.value)} placeholder="ex. 91V" data-testid="input-tire-loadspeed" /></label>
          <label className="field">
            <span>{t('Marcă *')}</span>
            <AutocompleteInput value={form.brand} onChange={(v) => set('brand', v)} options={TIRE_BRANDS} placeholder="ex. Michelin" testId="input-tire-brand" />
          </label>
          <label className="field"><span>{t('Model')}</span><input className="text-input" value={form.model ?? ''} onChange={(e) => set('model', e.target.value)} placeholder="ex. Primacy 4" data-testid="input-tire-model" /></label>
          <label className="field">
            <span>{t('Sezon')}</span>
            <select className="text-input select-input" value={form.season} onChange={(e) => set('season', e.target.value as TireInput['season'])} data-testid="select-tire-season">
              <option value="summer">{t('Vară')}</option><option value="winter">{t('Iarnă')}</option><option value="all_season">{t('All season')}</option>
            </select>
          </label>
          <label className="field">
            <span>{t('Stare')}</span>
            <select className="text-input select-input" value={form.condition} onChange={(e) => set('condition', e.target.value as TireInput['condition'])} data-testid="select-tire-condition">
              <option value="new">{t('Nouă')}</option><option value="used">{t('Second-hand')}</option>
            </select>
          </label>
          {form.condition === 'used' && (
            <label className="field"><span>{t('Profil rămas (mm)')}</span><input className="text-input" type="number" step="0.1" min="0" value={form.treadMm ?? ''} onChange={(e) => set('treadMm', e.target.value === '' ? null : Number(e.target.value))} placeholder="ex. 5.5" data-testid="input-tire-tread" /></label>
          )}
          <label className="field"><span>{t('DOT (săptămâna și anul fabricației)')}</span><input className="text-input" value={form.dot ?? ''} onChange={(e) => set('dot', e.target.value)} placeholder="ex. 2324" maxLength={8} data-testid="input-tire-dot" /></label>
          <label className="field"><span>{t('Bucăți în stoc')}</span><input className="text-input" type="number" min="0" value={form.quantity} onChange={(e) => set('quantity', num(e.target.value))} data-testid="input-tire-quantity" /></label>
          <label className="field"><span>{t('Avertizare sub (buc.)')}</span><input className="text-input" type="number" min="0" value={form.reorderThreshold} onChange={(e) => set('reorderThreshold', num(e.target.value))} data-testid="input-tire-threshold" /></label>
          <label className="field"><span>{t('Preț de vânzare / buc.')}</span><input className="text-input" type="number" min="0" step="0.01" value={form.unitPrice || ''} onChange={(e) => set('unitPrice', num(e.target.value))} data-testid="input-tire-price" /></label>
        </div>
        <p className="settings-note tire-size-preview">{t('Dimensiune')}: <strong className="mono">{tireSize(form)}</strong></p>
        {error && <p className="form-error" data-testid="text-tire-form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-tire">{t('Anulează')}</button>
          <button className="button button-primary" disabled={pending} data-testid="button-save-tire">{pending ? t('Se salvează...') : tire ? t('Salvează modificările') : t('Adaugă în stoc')}<ArrowRight size={16} /></button>
        </div>
      </form>
    </ModalShell>
  );
}

function StockTab() {
  const { t, formatMoney } = useSettings();
  const queryClient = useQueryClient();
  const query = useListTires({ query: { queryKey: getListTiresQueryKey() } });
  const remove = useDeleteTire();
  const [modal, setModal] = useState<'create' | Tire | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Tire | null>(null);
  const [search, setSearch] = useState('');
  const [season, setSeason] = useState<'all' | 'summer' | 'winter' | 'all_season'>('all');
  const tires = query.data ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s+/g, ' ');
    const qCompact = q.replace(/[\s/r-]/g, '');
    return tires.filter((tire) => {
      if (season !== 'all' && tire.season !== season) return false;
      if (!q) return true;
      const hay = `${tireSize(tire)} ${tire.brand} ${tire.model ?? ''} ${tire.dot ?? ''}`.toLowerCase();
      const compact = `${tire.width}${tire.profile}${tire.rim}`;
      return hay.includes(q) || (qCompact.length >= 3 && /^\d+$/.test(qCompact) && compact.startsWith(qCompact));
    });
  }, [tires, search, season]);

  const totalPieces = tires.reduce((s, x) => s + x.quantity, 0);
  const low = tires.filter((x) => x.quantity <= x.reorderThreshold).length;

  const doDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ id: deleteTarget.id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListTiresQueryKey() }); setDeleteTarget(null); } });
  };

  return (
    <>
      <div className="tires-tab-head">
        <p className="page-description">{totalPieces} {t('anvelope în stoc')}{low > 0 && <> · <span className="text-warning">{low} {t('dimensiuni aproape epuizate')}</span></>}</p>
        <button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-tire"><Plus size={17} />{t('Adaugă anvelope')}</button>
      </div>
      {tires.length > 0 && (
        <div className="surface toolbar">
          <div className="search-wrap"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Caută dimensiune sau marcă (ex. 2055516)')} data-testid="input-search-tires" /></div>
          <div className="filter-wrap">
            {(['all', 'summer', 'winter', 'all_season'] as const).map((s) => (
              <button key={s} className={`filter-button ${season === s ? 'active' : ''}`} onClick={() => setSeason(s)} data-testid={`filter-tire-season-${s}`}>{s === 'all' ? t('Toate') : t(SEASON_LABEL[s]!)}</button>
            ))}
          </div>
        </div>
      )}
      {query.isLoading ? (
        <div className="surface loading-panel"><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel"><div className="empty-icon danger"><AlertTriangle size={22} /></div><h3>{t('Nu am putut încărca stocul')}</h3><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : tires.length === 0 ? (
        <div className="empty-panel" data-testid="empty-tires"><div className="empty-icon"><CircleDot size={22} /></div><h3>{t('Nicio anvelopă în stoc')}</h3><p>{t('Adaugă anvelopele pe care le vinzi. Când le pui pe o fișă de lucru, stocul scade singur.')}</p><button className="button button-primary" onClick={() => setModal('create')}><Plus size={16} />{t('Adaugă anvelope')}</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Dimensiune')}</th><th>{t('Marcă / model')}</th><th>{t('Sezon')}</th><th>{t('Stare')}</th><th>DOT</th><th>{t('Bucăți')}</th><th>{t('Preț / buc.')}</th><th /></tr></thead>
            <tbody>
              {filtered.map((tire) => (
                <tr key={tire.id} data-testid={`row-tire-${tire.id}`}>
                  <td><strong className="mono tire-size-cell">{tireSize(tire)}</strong></td>
                  <td><strong>{tire.brand}</strong>{tire.model && <span className="table-sub">{tire.model}</span>}</td>
                  <td><SeasonBadge season={tire.season} /></td>
                  <td>{t(CONDITION_LABEL[tire.condition] ?? tire.condition)}{tire.condition === 'used' && <span className="table-sub"><TreadValue mm={tire.treadMm} season={tire.season} /></span>}</td>
                  <td className="mono">{tire.dot || '—'}</td>
                  <td>{tire.quantity}{tire.quantity <= tire.reorderThreshold && <span className="low-stock-badge"><AlertTriangle size={11} />{tire.quantity === 0 ? t('Epuizat') : t('Stoc redus')}</span>}</td>
                  <td><strong className="cost-cell">{formatMoney(tire.unitPrice)}</strong></td>
                  <td>
                    <div className="row-actions">
                      <button className="table-action" title={t('Editează')} onClick={() => setModal(tire)} data-testid={`button-edit-tire-${tire.id}`}><Edit3 size={16} /></button>
                      <button className="table-action danger-action" title={t('Șterge')} onClick={() => setDeleteTarget(tire)} data-testid={`button-delete-tire-${tire.id}`}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={8} className="settings-note">{t('Nicio anvelopă nu se potrivește căutării.')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {modal && <TireForm tire={modal === 'create' ? undefined : modal} onClose={() => setModal(null)} />}
      {deleteTarget && (
        <ModalShell eyebrow={t('ACȚIUNE IREVERSIBILĂ')} title={t('Ștergi aceste anvelope din stoc?')} onClose={() => setDeleteTarget(null)}>
          <p className="modal-copy"><strong>{deleteTarget.brand} {tireSize(deleteTarget)}</strong> · {deleteTarget.quantity} {t('buc.')}</p>
          <div className="modal-actions">
            <button className="button button-secondary" onClick={() => setDeleteTarget(null)}>{t('Renunță')}</button>
            <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete-tire">{remove.isPending ? t('Se șterge...') : t('Șterge definitiv')}</button>
          </div>
        </ModalShell>
      )}
    </>
  );
}

// ------------------------------------------------------------------ tyre-shop price list

function ServiceForm({ service, onClose }: { service?: TireService; onClose: () => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateTireService();
  const update = useUpdateTireService();
  const [name, setName] = useState(service?.name ?? '');
  const [price, setPrice] = useState(service?.price ?? 0);
  const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError(t('Scrie denumirea lucrării.')); return; }
    const done = () => { queryClient.invalidateQueries({ queryKey: getListTireServicesQueryKey() }); onClose(); };
    const fail = () => setError(t('Salvarea a eșuat. Încearcă din nou.'));
    const data = { name: name.trim(), price };
    if (service) update.mutate({ id: service.id, data }, { onSuccess: done, onError: fail });
    else create.mutate({ data }, { onSuccess: done, onError: fail });
  };
  return (
    <ModalShell eyebrow={t('VULCANIZARE')} title={service ? t('Editează lucrarea') : t('Lucrare nouă de vulcanizare')} onClose={onClose} testId="dialog-tire-service-form">
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field field-wide"><span>{t('Denumire *')}</span><input className="text-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex. Montaj + echilibrare (set 4 roți)')} data-testid="input-tire-service-name" /></label>
          <label className="field"><span>{t('Preț')}</span><input className="text-input" type="number" min="0" step="0.01" value={price || ''} onChange={(e) => setPrice(Number(e.target.value))} data-testid="input-tire-service-price" /></label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>{t('Anulează')}</button>
          <button className="button button-primary" disabled={create.isPending || update.isPending} data-testid="button-save-tire-service">{t('Salvează')}<ArrowRight size={16} /></button>
        </div>
      </form>
    </ModalShell>
  );
}

function ServicesTab() {
  const { t, formatMoney } = useSettings();
  const queryClient = useQueryClient();
  const query = useListTireServices({ query: { queryKey: getListTireServicesQueryKey() } });
  const remove = useDeleteTireService();
  const [modal, setModal] = useState<'create' | TireService | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TireService | null>(null);
  const services = query.data ?? [];
  return (
    <>
      <div className="tires-tab-head">
        <p className="page-description">{t('Prețurile tale pentru lucrările rapide. Pe fișa de lucru le adaugi dintr-un click, cu butonul „Vulcanizare”.')}</p>
        <button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-tire-service"><Plus size={17} />{t('Lucrare nouă')}</button>
      </div>
      {query.isLoading ? (
        <div className="surface loading-panel"><div className="skeleton-row" /></div>
      ) : services.length === 0 ? (
        <div className="empty-panel"><div className="empty-icon"><Wrench size={22} /></div><h3>{t('Nicio lucrare în listă')}</h3><button className="button button-primary" onClick={() => setModal('create')}><Plus size={16} />{t('Lucrare nouă')}</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table data-table-compact">
            <thead><tr><th>{t('Lucrare')}</th><th>{t('Preț')}</th><th /></tr></thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} data-testid={`row-tire-service-${s.id}`}>
                  <td><strong>{s.name}</strong></td>
                  <td><strong className="cost-cell">{formatMoney(s.price)}</strong></td>
                  <td>
                    <div className="row-actions">
                      <button className="table-action" title={t('Editează')} onClick={() => setModal(s)} data-testid={`button-edit-tire-service-${s.id}`}><Edit3 size={16} /></button>
                      <button className="table-action danger-action" title={t('Șterge')} onClick={() => setDeleteTarget(s)} data-testid={`button-delete-tire-service-${s.id}`}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {modal && <ServiceForm service={modal === 'create' ? undefined : modal} onClose={() => setModal(null)} />}
      {deleteTarget && (
        <ModalShell eyebrow={t('ACȚIUNE IREVERSIBILĂ')} title={t('Ștergi lucrarea din listă?')} onClose={() => setDeleteTarget(null)}>
          <p className="modal-copy"><strong>{deleteTarget.name}</strong></p>
          <div className="modal-actions">
            <button className="button button-secondary" onClick={() => setDeleteTarget(null)}>{t('Renunță')}</button>
            <button className="button button-danger" disabled={remove.isPending} onClick={() => remove.mutate({ id: deleteTarget.id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListTireServicesQueryKey() }); setDeleteTarget(null); } })} data-testid="button-confirm-delete-tire-service">{t('Șterge definitiv')}</button>
          </div>
        </ModalShell>
      )}
    </>
  );
}

// ------------------------------------------------------------------ tyre sheets of all cars

function SheetsTab() {
  const { t, formatDate, formatNumber } = useSettings();
  const query = useListLatestTireRecords({ query: { queryKey: getListLatestTireRecordsQueryKey() } });
  const [onlyWorn, setOnlyWorn] = useState(false);
  const rows = (query.data ?? [])
    .map((r) => ({ ...r, min: minTread(r.record.wheels) }))
    .sort((a, b) => (a.min ?? 99) - (b.min ?? 99));
  const visible = onlyWorn ? rows.filter((r) => ['warn', 'bad'].includes(treadLevel(r.min, r.record.season))) : rows;
  return (
    <>
      <div className="tires-tab-head">
        <p className="page-description">{t('Ce anvelope are fiecare mașină acum. Cele mai uzate sunt primele — sună clientul și propune-i anvelope noi.')}</p>
        <button className={`button button-secondary ${onlyWorn ? 'is-active' : ''}`} onClick={() => setOnlyWorn((v) => !v)} data-testid="button-filter-worn"><AlertTriangle size={15} />{onlyWorn ? t('Arată toate') : t('Doar cele uzate')}</button>
      </div>
      {query.isLoading ? (
        <div className="surface loading-panel"><div className="skeleton-row" /></div>
      ) : rows.length === 0 ? (
        <div className="empty-panel" data-testid="empty-tire-sheets"><div className="empty-icon"><CarFront size={22} /></div><h3>{t('Nicio fișă de anvelope încă')}</h3><p>{t('Deschide o mașină din Autovehicule și apasă „Anvelope montate” sau „Verificare anvelope”.')}</p><Link href="/vehicles" className="button button-primary">{t('Mergi la autovehicule')}<ArrowRight size={16} /></Link></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Autovehicul')}</th><th>{t('Client')}</th><th>{t('Dimensiune')}</th><th>{t('Sezon')}</th><th>{t('Profil minim')}</th><th>{t('Ultima notare')}</th><th /></tr></thead>
            <tbody>
              {visible.map((r) => {
                const front = r.record.wheels.find((w) => w.position === 'FL') ?? r.record.wheels[0];
                return (
                  <tr key={r.vehicleId} data-testid={`row-tire-sheet-${r.vehicleId}`}>
                    <td><Link href={`/vehicles/${r.vehicleId}`} className="table-car-link"><span className="car-avatar"><CarFront size={15} /></span><span><strong>{r.vehicleLabel}</strong><span className="table-sub">{r.plate}</span></span></Link></td>
                    <td>{r.customerName}</td>
                    <td className="mono">{front?.size || '—'}{front?.brand && <span className="table-sub">{front.brand}</span>}</td>
                    <td><SeasonBadge season={r.record.season} /></td>
                    <td><TreadValue mm={r.min} season={r.record.season} /></td>
                    <td>{formatDate(r.record.date)}{r.record.mileage != null && <span className="table-sub">{formatNumber(r.record.mileage)} km</span>}</td>
                    <td><Link href={`/vehicles/${r.vehicleId}`} className="table-action" title={t('Deschide')}><ArrowRight size={16} /></Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Tires() {
  const { t } = useSettings();
  const [tab, setTab] = useState<Tab>('stock');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'stock', label: 'Stoc anvelope' },
    { key: 'services', label: 'Vulcanizare' },
    { key: 'sheets', label: 'Fișe pe mașini' }
  ];
  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ATELIER / ANVELOPE')}</p>
          <h1>{t('Anvelope')}</h1>
        </div>
      </div>
      <div className="tires-tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x.key} role="tab" aria-selected={tab === x.key} className={`tires-tab ${tab === x.key ? 'active' : ''}`} onClick={() => setTab(x.key)} data-testid={`tab-tires-${x.key}`}>{t(x.label)}</button>
        ))}
      </div>
      {tab === 'stock' && <StockTab />}
      {tab === 'services' && <ServicesTab />}
      {tab === 'sheets' && <SheetsTab />}
    </div>
  );
}
