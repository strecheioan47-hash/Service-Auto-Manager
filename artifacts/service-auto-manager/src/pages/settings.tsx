import { useEffect, useState } from 'react';
import type * as React from 'react';
import { Building2, Check, Clock3, Coins, DatabaseBackup, Download, Globe2, Palette, Percent } from 'lucide-react';
import { downloadBackup } from '@workspace/api-client-react';
import { useSettings, THEME_COLORS, type Currency, type Locale, type ThemeColor } from '@/lib/settings';
import { LogoPicker } from '@/components/onboarding-wizard';
import { TabletConnectCard } from '@/components/tablet-connect';
import { resizeImageToDataUrl } from '@/lib/image';

const LANGUAGES: { value: Locale; label: string }[] = [
  { value: 'ro', label: 'Română' },
  { value: 'en', label: 'English' },
  { value: 'it', label: 'Italiano' },
];

const CURRENCIES: { value: Currency; label: string; hint: string }[] = [
  { value: 'RON', label: 'Lei (RON)', hint: 'lei' },
  { value: 'EUR', label: 'Euro (EUR)', hint: '€' },
  { value: 'GBP', label: 'Lire sterline (GBP)', hint: '£' },
];

const THEME_LABELS: Record<ThemeColor, string> = {
  turquoise: 'Turcoaz',
  blue: 'Albastru',
  green: 'Verde',
  amber: 'Auriu',
  red: 'Roșu'
};

export default function SettingsPage() {
  const { t, locale, currency, workshop, updateSettings, isUpdating, isLoaded } = useSettings();

  const [profile, setProfile] = useState({ name: '', address: '', phone: '', taxId: '' });
  const [hours, setHours] = useState({ openTime: '08:00', closeTime: '18:00' });
  const [vatRate, setVatRate] = useState('19');
  const [reminders, setReminders] = useState({ reminderDays: '30', reminderMileage: '1000' });
  const [savedSection, setSavedSection] = useState<string | null>(null);
  const [backupState, setBackupState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');

  const runBackup = async () => {
    setBackupState('working');
    try {
      const backup = await downloadBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup-tuscia-motors_${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupState('done');
      setTimeout(() => setBackupState((current) => (current === 'done' ? 'idle' : current)), 3000);
    } catch {
      setBackupState('error');
    }
  };

  useEffect(() => {
    if (!workshop) return;
    setProfile({ name: workshop.name, address: workshop.address || '', phone: workshop.phone || '', taxId: workshop.taxId || '' });
    setHours({ openTime: workshop.openTime, closeTime: workshop.closeTime });
    setVatRate(String(workshop.vatRate));
    setReminders({ reminderDays: String(workshop.reminderDays), reminderMileage: String(workshop.reminderMileage) });
  }, [workshop]);

  const flashSaved = (section: string) => {
    setSavedSection(section);
    setTimeout(() => setSavedSection((current) => (current === section ? null : current)), 2000);
  };

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ name: profile.name.trim() || 'Tuscia Motors', address: profile.address.trim() || null, phone: profile.phone.trim() || null, taxId: profile.taxId.trim() || null });
    flashSaved('profile');
  };
  const saveHours = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ openTime: hours.openTime, closeTime: hours.closeTime });
    flashSaved('hours');
  };
  const saveVat = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ vatRate: Math.max(0, Math.min(100, Number(vatRate) || 0)) });
    flashSaved('vat');
  };
  const saveReminders = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ reminderDays: Math.max(0, Number(reminders.reminderDays) || 0), reminderMileage: Math.max(0, Number(reminders.reminderMileage) || 0) });
    flashSaved('reminders');
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ATELIER / CONFIGURARE')}</p>
          <h1>{t('Setări atelier')}</h1>
          <p className="page-description">{t('Configurarea generală a atelierului.')}</p>
        </div>
      </div>

      {!isLoaded ? (
        <div className="surface loading-panel" data-testid="loading-settings"><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : (
        <div className="settings-grid">
          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('DATE ATELIER')}</p>
                <h2><Building2 size={17} className="settings-heading-icon" />{t('Numele și datele atelierului')}</h2>
              </div>
            </div>
            <form onSubmit={saveProfile}>
              <div className="form-grid" style={{ padding: '0 22px' }}>
                <label className="field field-wide">
                  <span>{t('Nume atelier')}</span>
                  <input className="text-input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} data-testid="input-workshop-name" />
                </label>
                <label className="field field-wide">
                  <span>{t('Adresă')}</span>
                  <input className="text-input" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} placeholder={t('Opțional')} data-testid="input-workshop-address" />
                </label>
                <label className="field">
                  <span>{t('Telefon')}</span>
                  <input className="text-input" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-workshop-phone" />
                </label>
                <label className="field">
                  <span>{t('CUI')}</span>
                  <input className="text-input" value={profile.taxId} onChange={(e) => setProfile({ ...profile, taxId: e.target.value })} placeholder={t('Opțional')} data-testid="input-workshop-taxid" />
                </label>
                <div className="field field-wide">
                  <span>{t('Logo (apare pe devize și facturi)')}</span>
                  <LogoPicker
                    value={workshop?.logoDataUrl ?? null}
                    onPick={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        updateSettings({ logoDataUrl: await resizeImageToDataUrl(file, 400, 0.9, 'image/png') });
                        flashSaved('profile');
                      } catch { /* unreadable image: ignore */ }
                    }}
                    onRemove={() => { updateSettings({ logoDataUrl: null }); flashSaved('profile'); }}
                  />
                </div>
              </div>
              <div className="modal-actions" style={{ borderTop: 0, paddingTop: 4 }}>
                {savedSection === 'profile' && <span className="settings-saved"><Check size={14} />{t('Salvat')}</span>}
                <button className="button button-primary" disabled={isUpdating} data-testid="button-save-profile">{t('Salvează')}</button>
              </div>
            </form>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('PROGRAM')}</p>
                <h2><Clock3 size={17} className="settings-heading-icon" />{t('Programul de lucru')}</h2>
              </div>
            </div>
            <form onSubmit={saveHours}>
              <div className="form-grid" style={{ padding: '0 22px' }}>
                <label className="field">
                  <span>{t('Deschidere')}</span>
                  <input className="text-input" type="time" value={hours.openTime} onChange={(e) => setHours({ ...hours, openTime: e.target.value })} data-testid="input-open-time" />
                </label>
                <label className="field">
                  <span>{t('Închidere')}</span>
                  <input className="text-input" type="time" value={hours.closeTime} onChange={(e) => setHours({ ...hours, closeTime: e.target.value })} data-testid="input-close-time" />
                </label>
              </div>
              <div className="modal-actions" style={{ borderTop: 0, paddingTop: 4 }}>
                {savedSection === 'hours' && <span className="settings-saved"><Check size={14} />{t('Salvat')}</span>}
                <button className="button button-primary" disabled={isUpdating} data-testid="button-save-hours">{t('Salvează')}</button>
              </div>
            </form>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('FACTURARE')}</p>
                <h2><Percent size={17} className="settings-heading-icon" />{t('Cota de TVA implicită')}</h2>
              </div>
            </div>
            <form onSubmit={saveVat}>
              <div className="form-grid" style={{ padding: '0 22px' }}>
                <label className="field">
                  <span>{t('TVA')} (%)</span>
                  <input className="text-input" type="number" min="0" max="100" value={vatRate === '0' ? '' : vatRate} onChange={(e) => setVatRate(e.target.value)} data-testid="input-vat-rate" />
                </label>
              </div>
              <p className="settings-note">{t('Se aplică automat pe devizele noi.')}</p>
              <div className="modal-actions" style={{ borderTop: 0, paddingTop: 4 }}>
                {savedSection === 'vat' && <span className="settings-saved"><Check size={14} />{t('Salvat')}</span>}
                <button className="button button-primary" disabled={isUpdating} data-testid="button-save-vat">{t('Salvează')}</button>
              </div>
            </form>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('REMINDER')}</p>
                <h2><Clock3 size={17} className="settings-heading-icon" />{t('Praguri pentru reminder de revizie')}</h2>
              </div>
            </div>
            <form onSubmit={saveReminders}>
              <div className="form-grid" style={{ padding: '0 22px' }}>
                <label className="field">
                  <span>{t('Cu câte zile înainte')}</span>
                  <input className="text-input" type="number" min="0" value={reminders.reminderDays === '0' ? '' : reminders.reminderDays} onChange={(e) => setReminders({ ...reminders, reminderDays: e.target.value })} data-testid="input-reminder-days" />
                </label>
                <label className="field">
                  <span>{t('Cu câți km înainte')}</span>
                  <input className="text-input" type="number" min="0" value={reminders.reminderMileage === '0' ? '' : reminders.reminderMileage} onChange={(e) => setReminders({ ...reminders, reminderMileage: e.target.value })} data-testid="input-reminder-mileage" />
                </label>
              </div>
              <div className="modal-actions" style={{ borderTop: 0, paddingTop: 4 }}>
                {savedSection === 'reminders' && <span className="settings-saved"><Check size={14} />{t('Salvat')}</span>}
                <button className="button button-primary" disabled={isUpdating} data-testid="button-save-reminders">{t('Salvează')}</button>
              </div>
            </form>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('LIMBĂ')}</p>
                <h2><Globe2 size={17} className="settings-heading-icon" />{t('Limba aplicației')}</h2>
              </div>
            </div>
            <div className="settings-options">
              {LANGUAGES.map((option) => (
                <button key={option.value} type="button" className={`settings-option ${locale === option.value ? 'active' : ''}`} onClick={() => updateSettings({ locale: option.value })} disabled={isUpdating} data-testid={`button-locale-${option.value}`}>
                  <span>{option.label}</span>
                  {locale === option.value && <Check size={16} />}
                </button>
              ))}
            </div>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('MONEDĂ')}</p>
                <h2><Coins size={17} className="settings-heading-icon" />{t('Moneda afișată')}</h2>
              </div>
            </div>
            <div className="settings-options">
              {CURRENCIES.map((option) => (
                <button key={option.value} type="button" className={`settings-option ${currency === option.value ? 'active' : ''}`} onClick={() => updateSettings({ currency: option.value })} disabled={isUpdating} data-testid={`button-currency-${option.value}`}>
                  <span><strong>{option.label}</strong><small>{option.hint}</small></span>
                  {currency === option.value && <Check size={16} />}
                </button>
              ))}
            </div>
            <p className="settings-note">{t('Prețurile se introduc și apar pe devize și facturi în moneda aleasă. Schimbarea monedei nu convertește sumele deja introduse.')}</p>
          </section>

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('TEMĂ')}</p>
                <h2><Palette size={17} className="settings-heading-icon" />{t('Tema de culori')}</h2>
              </div>
            </div>
            <div className="theme-swatch-row">
              {(Object.keys(THEME_COLORS) as ThemeColor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`theme-swatch ${workshop?.themeColor === key ? 'active' : ''}`}
                  style={{ background: THEME_COLORS[key].swatch }}
                  onClick={() => updateSettings({ themeColor: key })}
                  disabled={isUpdating}
                  title={t(THEME_LABELS[key])}
                  data-testid={`button-theme-${key}`}
                >
                  {workshop?.themeColor === key && <Check size={16} color="#fff" />}
                </button>
              ))}
            </div>
          </section>

          <TabletConnectCard />

          <section className="surface settings-card">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t('SIGURANȚĂ')}</p>
                <h2><DatabaseBackup size={17} className="settings-heading-icon" />{t('Backup complet')}</h2>
              </div>
            </div>
            <div className="backup-body">
              <p>{t('Descarcă într-un singur fișier toate datele atelierului: clienți, mașini, vizite, poze, devize, facturi, stoc și jurnal. Păstrează fișierul pe un stick sau în cloud, ca plasă de siguranță.')}</p>
              <div className="backup-actions">
                <button type="button" className="button button-primary" onClick={runBackup} disabled={backupState === 'working'} data-testid="button-download-backup">
                  <Download size={15} />{backupState === 'working' ? t('Se pregătește…') : t('Descarcă backup')}
                </button>
                {backupState === 'done' && <span className="settings-saved"><Check size={14} />{t('Backup descărcat')}</span>}
                {backupState === 'error' && <span className="backup-error">{t('Backup-ul nu a reușit. Încearcă din nou.')}</span>}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
