import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ClipboardCheck, CircleDot, History, Trash2, X } from 'lucide-react';
import {
  getListLatestTireRecordsQueryKey,
  getListVehicleTireRecordsQueryKey,
  useAddVehicleTireRecord,
  useDeleteVehicleTireRecord,
  useListVehicleTireRecords
} from '@workspace/api-client-react';
import type { TireWheel, VehicleTireRecord, VehicleTireRecordInput } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { AutocompleteInput } from '@/components/autocomplete-input';
import { SEASON_LABEL, TIRE_BRANDS, WHEEL_LABEL, minTread, treadLevel } from '@/lib/tires';

const POSITIONS: TireWheel['position'][] = ['FL', 'FR', 'RL', 'RR'];

function Tread({ mm, season }: { mm: number | null; season: string | null }) {
  const { formatNumber } = useSettings();
  if (mm == null) return <span className="muted-dash">—</span>;
  return <span className={`tread-value tread-${treadLevel(mm, season)}`}>{formatNumber(mm)} mm</span>;
}

function WheelBox({ wheel, season }: { wheel: TireWheel; season: string | null }) {
  const { t, formatNumber } = useSettings();
  return (
    <div className={`wheel-box tread-border-${treadLevel(wheel.treadMm, season)}`} data-testid={`wheel-${wheel.position}`}>
      <span className="wheel-pos">{t(WHEEL_LABEL[wheel.position])}</span>
      <strong className="mono">{wheel.size || '—'}</strong>
      <span className="wheel-brand">{wheel.brand || ''}{wheel.dot ? ` · DOT ${wheel.dot}` : ''}</span>
      <span className="wheel-stats"><Tread mm={wheel.treadMm} season={season} />{wheel.pressureBar != null && <span>{formatNumber(wheel.pressureBar)} bar</span>}</span>
    </div>
  );
}

type WheelDraft = { size: string; brand: string; dot: string; treadMm: string; pressureBar: string };

function TireRecordForm({ vehicleId, mileage, kind, last, onClose }: { vehicleId: number; mileage: number; kind: 'mounted' | 'check'; last?: VehicleTireRecord; onClose: () => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const add = useAddVehicleTireRecord();
  const lastWheel = (p: TireWheel['position']) => last?.wheels.find((w) => w.position === p);
  const initialWheel = (p: TireWheel['position']): WheelDraft => {
    const w = lastWheel(p);
    // a check keeps the same tyres (only tread/pressure are new); a mounting starts with the old size as a hint
    return { size: w?.size ?? '', brand: w?.brand ?? '', dot: kind === 'check' ? w?.dot ?? '' : '', treadMm: '', pressureBar: '' };
  };
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [km, setKm] = useState(mileage ? String(mileage) : '');
  const [season, setSeason] = useState<string>(last?.season ?? 'summer');
  const [note, setNote] = useState('');
  const [same, setSame] = useState(() => {
    if (!last) return true;
    const ws = last.wheels.filter((w) => w.position !== 'SPARE');
    return ws.every((w) => w.size === ws[0]?.size && w.brand === ws[0]?.brand);
  });
  const [common, setCommon] = useState<WheelDraft>(initialWheel('FL'));
  const [wheels, setWheels] = useState<Record<string, WheelDraft>>(() => Object.fromEntries([...POSITIONS, 'SPARE'].map((p) => [p, initialWheel(p as TireWheel['position'])])));
  const [withSpare, setWithSpare] = useState(!!lastWheel('SPARE'));
  const [error, setError] = useState('');

  const setWheel = (p: string, key: keyof WheelDraft, value: string) => setWheels((cur) => ({ ...cur, [p]: { ...cur[p]!, [key]: value } }));
  const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const positions = withSpare ? [...POSITIONS, 'SPARE' as const] : POSITIONS;
    const list: TireWheel[] = positions.map((p) => {
      const own = wheels[p]!;
      const base = same && p !== 'SPARE' ? common : own;
      return { position: p, size: base.size.trim(), brand: base.brand.trim() || null, dot: base.dot.trim() || null, treadMm: numOrNull(own.treadMm), pressureBar: numOrNull(own.pressureBar) };
    });
    if (list.some((w) => !w.size)) { setError(t('Scrie dimensiunea anvelopelor (ex. 205/55 R16).')); return; }
    if (list.some((w) => (w.treadMm != null && (isNaN(w.treadMm) || w.treadMm < 0 || w.treadMm > 20)) || (w.pressureBar != null && (isNaN(w.pressureBar) || w.pressureBar < 0 || w.pressureBar > 6)))) {
      setError(t('Profilul se scrie în mm (0–20), presiunea în bar (ex. 2.3).'));
      return;
    }
    const data: VehicleTireRecordInput = { date, mileage: km ? Number(km) : null, kind, season, note: note.trim() || null, wheels: list };
    add.mutate({ id: vehicleId, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListVehicleTireRecordsQueryKey(vehicleId) });
        queryClient.invalidateQueries({ queryKey: getListLatestTireRecordsQueryKey() });
        onClose();
      },
      onError: () => setError(t('Salvarea a eșuat. Încearcă din nou.'))
    });
  };

  const sizeFields = (d: WheelDraft, onChange: (k: keyof WheelDraft, v: string) => void, prefix: string) => (
    <>
      <label className="field"><span>{t('Dimensiune *')}</span><input className="text-input mono" value={d.size} onChange={(e) => onChange('size', e.target.value)} placeholder="205/55 R16 91V" data-testid={`input-${prefix}-size`} /></label>
      <label className="field"><span>{t('Marcă')}</span><AutocompleteInput value={d.brand} onChange={(v) => onChange('brand', v)} options={TIRE_BRANDS} placeholder="Michelin" testId={`input-${prefix}-brand`} /></label>
      <label className="field"><span>DOT</span><input className="text-input" value={d.dot} onChange={(e) => onChange('dot', e.target.value)} placeholder="2324" maxLength={8} data-testid={`input-${prefix}-dot`} /></label>
    </>
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-tire-record">
      <div className="modal-card modal-wide">
        <div className="modal-head">
          <p className="eyebrow">{t('FIȘA ANVELOPELOR')}</p>
          <h2>{kind === 'mounted' ? t('Anvelope montate') : t('Verificare anvelope')}</h2>
          <button type="button" className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field"><span>{t('Data')}</span><input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="field"><span>{t('Kilometraj')}</span><input className="text-input" type="number" min="0" value={km} onChange={(e) => setKm(e.target.value)} data-testid="input-tire-record-km" /></label>
            <label className="field">
              <span>{t('Sezon')}</span>
              <select className="text-input select-input" value={season} onChange={(e) => setSeason(e.target.value)} data-testid="select-tire-record-season">
                {Object.entries(SEASON_LABEL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
              </select>
            </label>
          </div>
          <label className="checkbox-line"><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} data-testid="checkbox-tire-same" /> {t('Aceeași anvelopă pe toate cele 4 roți')}</label>
          {same && <div className="form-grid">{sizeFields(common, (k, v) => setCommon((c) => ({ ...c, [k]: v })), 'tire-common')}</div>}
          <div className="wheel-form-grid">
            {[...POSITIONS, ...(withSpare ? ['SPARE' as const] : [])].map((p) => (
              <fieldset key={p} className="wheel-fieldset">
                <legend>{t(WHEEL_LABEL[p])}</legend>
                {(!same || p === 'SPARE') && <div className="form-grid">{sizeFields(wheels[p]!, (k, v) => setWheel(p, k, v), `tire-${p}`)}</div>}
                <div className="form-grid">
                  <label className="field"><span>{t('Profil (mm)')}</span><input className="text-input" inputMode="decimal" value={wheels[p]!.treadMm} onChange={(e) => setWheel(p, 'treadMm', e.target.value)} placeholder="ex. 6.5" data-testid={`input-tire-${p}-tread`} /></label>
                  <label className="field"><span>{t('Presiune (bar)')}</span><input className="text-input" inputMode="decimal" value={wheels[p]!.pressureBar} onChange={(e) => setWheel(p, 'pressureBar', e.target.value)} placeholder="ex. 2.3" data-testid={`input-tire-${p}-pressure`} /></label>
                </div>
              </fieldset>
            ))}
          </div>
          <label className="checkbox-line"><input type="checkbox" checked={withSpare} onChange={(e) => setWithSpare(e.target.checked)} /> {t('Notez și roata de rezervă')}</label>
          <div className="form-grid">
            <label className="field field-wide"><span>{t('Observații')}</span><input className="text-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('ex. uzură neuniformă pe interior — verifică geometria')} data-testid="input-tire-record-note" /></label>
          </div>
          {error && <p className="form-error" data-testid="text-tire-record-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>{t('Anulează')}</button>
            <button className="button button-primary" disabled={add.isPending} data-testid="button-save-tire-record">{add.isPending ? t('Se salvează...') : t('Salvează')}<ArrowRight size={16} /></button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function VehicleTiresSection({ vehicleId, mileage }: { vehicleId: number; mileage: number }) {
  const { t, formatDate, formatNumber } = useSettings();
  const queryClient = useQueryClient();
  const query = useListVehicleTireRecords(vehicleId, { query: { queryKey: getListVehicleTireRecordsQueryKey(vehicleId) } });
  const remove = useDeleteVehicleTireRecord();
  const [form, setForm] = useState<'mounted' | 'check' | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<VehicleTireRecord | null>(null);
  const records = query.data ?? [];
  const current = records[0];
  const level = current ? treadLevel(minTread(current.wheels), current.season) : 'unknown';

  const doDelete = () => {
    if (!confirmDelete) return;
    remove.mutate({ recordId: confirmDelete.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListVehicleTireRecordsQueryKey(vehicleId) });
        queryClient.invalidateQueries({ queryKey: getListLatestTireRecordsQueryKey() });
        setConfirmDelete(null);
      }
    });
  };

  return (
    <section className="surface vehicle-tires" data-testid="section-vehicle-tires">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t('ANVELOPE')}</p>
          <h2>{t('Anvelopele mașinii')}</h2>
        </div>
        <div className="page-header-actions">
          <button type="button" className="button button-secondary" onClick={() => setForm('check')} disabled={!current} title={!current ? t('Notează întâi anvelopele montate') : undefined} data-testid="button-tire-check"><ClipboardCheck size={16} />{t('Verificare anvelope')}</button>
          <button type="button" className="button button-primary" onClick={() => setForm('mounted')} data-testid="button-tire-mounted"><CircleDot size={16} />{t('Anvelope montate')}</button>
        </div>
      </div>
      {query.isLoading ? (
        <p className="settings-note" style={{ padding: '0 22px 20px' }}>{t('Se încarcă...')}</p>
      ) : !current ? (
        <div className="vehicle-photos-empty" data-testid="empty-vehicle-tires"><CircleDot size={20} /><span>{t('Nu ai notat încă anvelopele acestei mașini. Apasă „Anvelope montate” și scrie dimensiunea, marca și profilul.')}</span></div>
      ) : (
        <div className="vehicle-tires-body">
          <p className="tire-current-meta">
            <span className={`season-badge season-${current.season ?? 'none'}`}>{current.season ? t(SEASON_LABEL[current.season] ?? current.season) : '—'}</span>
            {current.kind === 'mounted' ? t('Montate la') : t('Verificate la')} {formatDate(current.date)}{current.mileage != null && <> · {formatNumber(current.mileage)} km</>}
            {level === 'bad' && <span className="tread-alert tread-bad">{t('Sub limita legală (1,6 mm) — trebuie schimbate!')}</span>}
            {level === 'warn' && <span className="tread-alert tread-warn">{t('Uzate — recomandă clientului anvelope noi.')}</span>}
          </p>
          <div className="wheel-grid">
            {POSITIONS.map((p) => { const w = current.wheels.find((x) => x.position === p); return w ? <WheelBox key={p} wheel={w} season={current.season} /> : <div key={p} className="wheel-box wheel-empty">{t(WHEEL_LABEL[p])}</div>; })}
          </div>
          {current.wheels.some((w) => w.position === 'SPARE') && <div className="wheel-grid wheel-grid-spare"><WheelBox wheel={current.wheels.find((w) => w.position === 'SPARE')!} season={current.season} /></div>}
          {current.note && <p className="settings-note">{t('Observații')}: {current.note}</p>}
          {records.length > 0 && (
            <button type="button" className="text-link tire-history-toggle" onClick={() => setShowHistory((v) => !v)} data-testid="button-tire-history"><History size={14} />{showHistory ? t('Ascunde istoricul') : `${t('Istoric anvelope')} (${records.length})`}</button>
          )}
          {showHistory && (
            <div className="table-wrap">
              <table className="data-table data-table-compact">
                <thead><tr><th>{t('Data')}</th><th>{t('Ce s-a făcut')}</th><th>{t('Sezon')}</th><th>{t('Dimensiune')}</th><th>{t('Profil minim')}</th><th>{t('Kilometraj')}</th><th /></tr></thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.id} data-testid={`row-tire-record-${r.id}`}>
                      <td>{formatDate(r.date)}</td>
                      <td>{r.kind === 'mounted' ? t('Montaj') : t('Verificare')}{r.note && <span className="table-sub">{r.note}</span>}</td>
                      <td>{r.season ? t(SEASON_LABEL[r.season] ?? r.season) : '—'}</td>
                      <td className="mono">{r.wheels[0]?.size ?? '—'}{r.wheels[0]?.brand && <span className="table-sub">{r.wheels[0].brand}</span>}</td>
                      <td><Tread mm={minTread(r.wheels)} season={r.season} /></td>
                      <td>{r.mileage != null ? `${formatNumber(r.mileage)} km` : '—'}</td>
                      <td><button type="button" className="table-action danger-action" title={t('Șterge')} onClick={() => setConfirmDelete(r)} data-testid={`button-delete-tire-record-${r.id}`}><Trash2 size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {form && <TireRecordForm vehicleId={vehicleId} mileage={mileage} kind={form} last={current} onClose={() => setForm(null)} />}
      {confirmDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">{t('ACȚIUNE IREVERSIBILĂ')}</p><h2>{t('Ștergi această notare?')}</h2></div>
            <p className="modal-copy">{formatDate(confirmDelete.date)} · {confirmDelete.kind === 'mounted' ? t('Montaj') : t('Verificare')}</p>
            <div className="modal-actions">
              <button className="button button-secondary" onClick={() => setConfirmDelete(null)}>{t('Renunță')}</button>
              <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete-tire-record">{t('Șterge definitiv')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
