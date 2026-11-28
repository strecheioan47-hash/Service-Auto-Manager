import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { ArrowLeft, ArrowRight, Building2, Check, ImagePlus, Receipt, Trash2, UsersRound } from 'lucide-react';
import { getGetSettingsQueryKey, useUpdateSettings } from '@workspace/api-client-react';
import type { WorkshopSettingsUpdate } from '@workspace/api-client-react';
import { useSettings, type Currency, type Locale } from '@/lib/settings';
import { usePermissions } from '@/lib/permissions';
import { resizeImageToDataUrl } from '@/lib/image';

const DEFAULT_NEW_NAME = 'Atelierul meu';

/**
 * First-run setup for a brand-new workshop: company details (shown on
 * estimates and invoices), billing preferences, then the team. Shown to the
 * administrator until it is finished; existing workshops are marked as done.
 */
export function OnboardingGate() {
  const { workshop, isLoaded } = useSettings();
  const { me } = usePermissions();
  if (!isLoaded || !workshop || workshop.onboardingCompleted || me?.role !== 'admin') return null;
  return <OnboardingWizard />;
}

function OnboardingWizard() {
  const { t, workshop } = useSettings();
  const queryClient = useQueryClient();
  const update = useUpdateSettings();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [company, setCompany] = useState({
    name: workshop?.name && workshop.name !== DEFAULT_NEW_NAME ? workshop.name : '',
    taxId: workshop?.taxId ?? '',
    address: workshop?.address ?? '',
    phone: workshop?.phone ?? '',
    logoDataUrl: workshop?.logoDataUrl ?? null as string | null,
  });
  const [prefs, setPrefs] = useState({
    vatRate: String(workshop?.vatRate ?? 21),
    currency: (workshop?.currency ?? 'RON') as Currency,
    locale: (workshop?.locale ?? 'ro') as Locale,
    openTime: workshop?.openTime ?? '08:00',
    closeTime: workshop?.closeTime ?? '18:00',
  });

  const save = async (data: WorkshopSettingsUpdate) => {
    setError('');
    try {
      await update.mutateAsync({ data });
      await queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      return true;
    } catch (err) {
      const message = (err as { data?: { error?: string } })?.data?.error;
      setError(message ?? t('Salvarea a eșuat. Încearcă din nou.'));
      return false;
    }
  };

  const onLogo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setCompany((c) => ({ ...c, logoDataUrl: null }));
      const dataUrl = await resizeImageToDataUrl(file, 400, 0.9, 'image/png');
      setCompany((c) => ({ ...c, logoDataUrl: dataUrl }));
    } catch {
      setError(t('Imaginea nu a putut fi citită. Încearcă un fișier PNG sau JPG.'));
    }
  };

  const nextFromCompany = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!company.name.trim()) { setError(t('Scrie numele atelierului.')); return; }
    const ok = await save({
      name: company.name.trim(),
      taxId: company.taxId.trim() || null,
      address: company.address.trim() || null,
      phone: company.phone.trim() || null,
      logoDataUrl: company.logoDataUrl,
    });
    if (ok) setStep(1);
  };

  const nextFromPrefs = async (event: React.FormEvent) => {
    event.preventDefault();
    const vat = Number(prefs.vatRate);
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) { setError(t('Cota de TVA trebuie să fie între 0 și 100.')); return; }
    const ok = await save({ vatRate: Math.round(vat), currency: prefs.currency, locale: prefs.locale, openTime: prefs.openTime, closeTime: prefs.closeTime });
    if (ok) setStep(2);
  };

  const finish = async (goToTeam: boolean) => {
    const ok = await save({ onboardingCompleted: true });
    if (ok) setLocation(goToTeam ? '/team' : '/user-portal');
  };

  const steps = [
    { icon: Building2, label: t('Firma') },
    { icon: Receipt, label: t('Facturare') },
    { icon: UsersRound, label: t('Echipa') },
  ];

  return (
    <div className="modal-backdrop onboarding-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboarding-title" data-testid="dialog-onboarding">
      <div className="modal-card onboarding-card">
        <div className="onboarding-head">
          <p className="eyebrow">{t('BUN VENIT')} · {t('PASUL')} {step + 1} / 3</p>
          <h2 id="onboarding-title">{[t('Datele atelierului'), t('Facturare și preferințe'), t('Echipa ta')][step]}</h2>
          <ol className="onboarding-steps">
            {steps.map(({ icon: Icon, label }, i) => (
              <li key={label} className={i < step ? 'done' : i === step ? 'current' : ''}>
                <span>{i < step ? <Check size={14} /> : <Icon size={14} />}</span>{label}
              </li>
            ))}
          </ol>
        </div>

        {step === 0 && (
          <form onSubmit={nextFromCompany}>
            <p className="onboarding-intro">{t('Aceste date apar pe devize și facturi. Le poți schimba oricând din Setări.')}</p>
            <div className="form-grid">
              <label className="field field-wide">
                <span>{t('Numele atelierului *')}</span>
                <input className="text-input" autoFocus value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} placeholder={t('ex. Service Auto Popescu SRL')} data-testid="input-onboarding-name" />
              </label>
              <label className="field">
                <span>{t('CUI')}</span>
                <input className="text-input" value={company.taxId} onChange={(e) => setCompany({ ...company, taxId: e.target.value })} placeholder="RO12345678" data-testid="input-onboarding-taxid" />
              </label>
              <label className="field">
                <span>{t('Telefon')}</span>
                <input className="text-input" value={company.phone} onChange={(e) => setCompany({ ...company, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-onboarding-phone" />
              </label>
              <label className="field field-wide">
                <span>{t('Adresă')}</span>
                <input className="text-input" value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })} placeholder={t('Stradă, număr, oraș')} data-testid="input-onboarding-address" />
              </label>
              <div className="field field-wide">
                <span>{t('Logo (opțional)')}</span>
                <LogoPicker value={company.logoDataUrl} onPick={onLogo} onRemove={() => setCompany({ ...company, logoDataUrl: null })} />
              </div>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button className="button button-primary" disabled={update.isPending} data-testid="button-onboarding-next-1">{update.isPending ? t('Se salvează...') : t('Continuă')}<ArrowRight size={16} /></button>
            </div>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={nextFromPrefs}>
            <div className="form-grid">
              <label className="field">
                <span>{t('Cota de TVA (%)')}</span>
                <input className="text-input" type="number" min="0" max="100" value={prefs.vatRate} onChange={(e) => setPrefs({ ...prefs, vatRate: e.target.value })} data-testid="input-onboarding-vat" />
              </label>
              <label className="field">
                <span>{t('Moneda')}</span>
                <select className="text-input select-input" value={prefs.currency} onChange={(e) => setPrefs({ ...prefs, currency: e.target.value as Currency })} data-testid="select-onboarding-currency">
                  <option value="RON">Lei (RON)</option>
                  <option value="EUR">Euro (EUR)</option>
                  <option value="GBP">Lire sterline (GBP)</option>
                </select>
              </label>
              <label className="field">
                <span>{t('Limba aplicației')}</span>
                <select className="text-input select-input" value={prefs.locale} onChange={(e) => setPrefs({ ...prefs, locale: e.target.value as Locale })} data-testid="select-onboarding-locale">
                  <option value="ro">Română</option>
                  <option value="en">English</option>
                  <option value="it">Italiano</option>
                </select>
              </label>
              <div className="field">
                <span>{t('Program de lucru')}</span>
                <div className="time-range">
                  <input className="text-input" type="time" value={prefs.openTime} onChange={(e) => setPrefs({ ...prefs, openTime: e.target.value })} aria-label={t('Deschidere')} />
                  <span>—</span>
                  <input className="text-input" type="time" value={prefs.closeTime} onChange={(e) => setPrefs({ ...prefs, closeTime: e.target.value })} aria-label={t('Închidere')} />
                </div>
              </div>
            </div>
            <p className="form-hint">{t('În România cota standard de TVA este 21% (din august 2025). Verifică cu contabilul dacă se aplică altă cotă firmei tale.')}</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => { setError(''); setStep(0); }}><ArrowLeft size={16} />{t('Înapoi')}</button>
              <button className="button button-primary" disabled={update.isPending} data-testid="button-onboarding-next-2">{update.isPending ? t('Se salvează...') : t('Continuă')}<ArrowRight size={16} /></button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div>
            <div className="onboarding-team">
              <p>{t('Fă conturi pentru mecanici și recepție. Fiecare primește un utilizator și o parolă — nu au nevoie de email.')}</p>
              <ul>
                <li><strong>{t('Mecanic')}</strong> — {t('vizite de service, mașini, stoc piese')}</li>
                <li><strong>{t('Recepție')}</strong> — {t('clienți, mașini, programări, devize și facturi')}</li>
                <li><strong>{t('Administrator')}</strong> — {t('acces complet, ca tine')}</li>
              </ul>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => finish(false)} disabled={update.isPending} data-testid="button-onboarding-later">{t('Mai târziu')}</button>
              <button type="button" className="button button-primary" onClick={() => finish(true)} disabled={update.isPending} data-testid="button-onboarding-team">{t('Fac conturile acum')}<ArrowRight size={16} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function LogoPicker({ value, onPick, onRemove }: { value: string | null; onPick: (e: React.ChangeEvent<HTMLInputElement>) => void; onRemove: () => void }) {
  const { t } = useSettings();
  return (
    <div className="logo-picker">
      <div className="logo-preview">{value ? <img src={value} alt={t('Logo atelier')} /> : <ImagePlus size={22} />}</div>
      <label className="button button-secondary">
        <ImagePlus size={15} />{value ? t('Schimbă logo-ul') : t('Alege imaginea')}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPick} hidden data-testid="input-logo-file" />
      </label>
      {value && <button type="button" className="table-action danger-action" onClick={onRemove} title={t('Elimină logo-ul')} aria-label={t('Elimină logo-ul')} data-testid="button-remove-logo"><Trash2 size={15} /></button>}
    </div>
  );
}
