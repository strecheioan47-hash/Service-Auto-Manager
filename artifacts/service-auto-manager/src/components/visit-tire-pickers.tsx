import { useMemo, useState } from 'react';
import type * as React from 'react';
import { CircleDot, Plus, Search, Wrench, X } from 'lucide-react';
import {
  getListTireServicesQueryKey,
  getListTiresQueryKey,
  getListVehicleTireRecordsQueryKey,
  useListTireServices,
  useListTires,
  useListVehicleTireRecords
} from '@workspace/api-client-react';
import type { ServiceVisitItemInput, Tire } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { SEASON_LABEL, parseTireSize, tireSize } from '@/lib/tires';

function PickerShell({ title, eyebrow, onClose, children, testId }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode; testId: string }) {
  return (
    <div className="modal-backdrop picker-backdrop" role="dialog" aria-modal="true" data-testid={testId}>
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} data-testid="button-close-picker"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Pick tyres from the tyre stock for a work order. When the car already has a
 * tyre sheet, its size is pre-filled in the search so matching tyres show first.
 * `reserved` = pieces of each tyre already on this work order (not yet saved).
 */
export function TireStockPicker({ vehicleId, reserved, onAdd, onClose }: { vehicleId: number; reserved: Record<number, number>; onAdd: (item: ServiceVisitItemInput) => void; onClose: () => void }) {
  const { t, formatMoney } = useSettings();
  const tires = useListTires({ query: { queryKey: getListTiresQueryKey() } });
  const records = useListVehicleTireRecords(vehicleId, { query: { queryKey: getListVehicleTireRecordsQueryKey(vehicleId), enabled: vehicleId > 0 } });
  const carSize = records.data?.[0]?.wheels.find((w) => w.position === 'FL')?.size ?? '';
  const parsedCar = parseTireSize(carSize);
  const [search, setSearch] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const q = (search ?? (parsedCar ? `${parsedCar.width}/${parsedCar.profile} R${parsedCar.rim}` : '')).trim().toLowerCase();

  const list = useMemo(() => {
    const all = (tires.data ?? []).map((tire) => ({ tire, free: tire.quantity - (reserved[tire.id] ?? 0) }));
    const qCompact = q.replace(/[\s/r-]/g, '');
    return all.filter(({ tire }) => {
      if (!q) return true;
      const hay = `${tireSize(tire)} ${tire.brand} ${tire.model ?? ''}`.toLowerCase();
      return hay.includes(q) || (/^\d{3,}$/.test(qCompact) && `${tire.width}${tire.profile}${tire.rim}`.startsWith(qCompact));
    });
  }, [tires.data, q, reserved]);

  const add = (tire: Tire, free: number) => {
    const n = Math.min(qty[tire.id] ?? Math.min(4, free), free);
    if (n <= 0) return;
    onAdd({
      type: 'part',
      description: `${t('Anvelopă')} ${tire.brand}${tire.model ? ` ${tire.model}` : ''} ${tireSize(tire)} (${t(SEASON_LABEL[tire.season] ?? tire.season).toLowerCase()})`,
      quantity: n,
      unitPrice: tire.unitPrice,
      tireId: tire.id
    });
    onClose();
  };

  return (
    <PickerShell eyebrow={t('ANVELOPE DIN STOC')} title={t('Alege anvelopele')} onClose={onClose} testId="dialog-tire-picker">
      <div className="picker-search"><Search size={15} /><input autoFocus value={search ?? q} onChange={(e) => setSearch(e.target.value)} placeholder={t('Caută dimensiune sau marcă (ex. 2055516)')} data-testid="input-tire-picker-search" /></div>
      {parsedCar && search === null && <p className="settings-note picker-hint">{t('Am pus dimensiunea de pe fișa mașinii')}: <strong className="mono">{carSize}</strong></p>}
      <div className="picker-list">
        {tires.isLoading ? <p className="settings-note">{t('Se încarcă...')}</p> : list.length === 0 ? (
          <p className="settings-note" data-testid="tire-picker-empty">{(tires.data ?? []).length === 0 ? t('Nu ai anvelope în stoc. Adaugă-le din meniul Anvelope.') : t('Nicio anvelopă nu se potrivește căutării.')}</p>
        ) : list.map(({ tire, free }) => (
          <div className={`picker-row ${free <= 0 ? 'is-disabled' : ''}`} key={tire.id} data-testid={`tire-picker-row-${tire.id}`}>
            <CircleDot size={18} />
            <div className="picker-row-main">
              <strong className="mono">{tireSize(tire)}</strong>
              <span>{tire.brand}{tire.model ? ` ${tire.model}` : ''} · {t(SEASON_LABEL[tire.season] ?? tire.season)}{tire.condition === 'used' ? ` · ${t('Second-hand')}` : ''}</span>
            </div>
            <span className="picker-stock">{free > 0 ? `${free} ${t('buc.')}` : t('Epuizat')}</span>
            <strong className="cost-cell">{formatMoney(tire.unitPrice)}</strong>
            <input className="text-input picker-qty" type="number" min="1" max={Math.max(free, 1)} step="1" disabled={free <= 0} value={qty[tire.id] ?? Math.min(4, Math.max(free, 0))} onChange={(e) => setQty((c) => ({ ...c, [tire.id]: Math.max(1, Math.floor(Number(e.target.value) || 1)) }))} aria-label={t('Cantitate')} data-testid={`input-tire-picker-qty-${tire.id}`} />
            <button type="button" className="button button-primary button-compact" disabled={free <= 0} onClick={() => add(tire, free)} data-testid={`button-tire-picker-add-${tire.id}`}><Plus size={14} />{t('Adaugă')}</button>
          </div>
        ))}
      </div>
    </PickerShell>
  );
}

export function TireServicePicker({ onAdd, onClose }: { onAdd: (item: ServiceVisitItemInput) => void; onClose: () => void }) {
  const { t, formatMoney } = useSettings();
  const services = useListTireServices({ query: { queryKey: getListTireServicesQueryKey() } });
  return (
    <PickerShell eyebrow={t('VULCANIZARE')} title={t('Adaugă o lucrare de vulcanizare')} onClose={onClose} testId="dialog-tire-service-picker">
      <div className="picker-list">
        {services.isLoading ? <p className="settings-note">{t('Se încarcă...')}</p> : (services.data ?? []).map((s) => (
          <button type="button" className="picker-row picker-row-button" key={s.id} onClick={() => { onAdd({ type: 'labor', description: s.name, quantity: 1, unitPrice: s.price }); onClose(); }} data-testid={`button-tire-service-pick-${s.id}`}>
            <Wrench size={17} />
            <div className="picker-row-main"><strong>{s.name}</strong></div>
            <strong className="cost-cell">{formatMoney(s.price)}</strong>
            <Plus size={16} />
          </button>
        ))}
      </div>
      <p className="settings-note picker-hint">{t('Prețurile le schimbi din meniul Anvelope → Vulcanizare.')}</p>
    </PickerShell>
  );
}
