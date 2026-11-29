import { useEffect, useMemo, useRef, useState } from 'react';
import type * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClerkProvider, Show, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { publishableKeyFromHost } from '@clerk/react/internal';
import {
  AlertTriangle, ArrowLeft, ArrowRight, BarChart3, Bell, CalendarClock, CalendarDays, CarFront, Camera, Check, ChevronDown,
  CircleDollarSign, CircleDot, ClipboardList, Clock3, CreditCard, Download, Edit3, Gauge, History, ImageOff, LayoutDashboard, Link2,
  LogOut, Menu, MoreHorizontal, Package, Pencil, Phone, Plus, PrinterCheck, Search, Send, Settings2, ShieldCheck, Trash2, UserCog, UserRound,
  UsersRound, Wrench, X
} from 'lucide-react';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import {
  getGetDashboardQueryKey, getGetVehicleQueryKey, getListCustomersQueryKey, getListServiceVisitPhotosQueryKey,
  getListServiceVisitsQueryKey, getListTechniciansQueryKey, getListTiresQueryKey, getListVehiclesQueryKey, useAddServiceVisitPhoto,
  useCreateCustomer, useUpdateCustomer, useDeleteCustomer, useCreateServiceVisit, useCreateVehicle, useDeleteVehicle, useGetCustomerShareLink, useGetDashboard,
  useGetVehicle, useListCustomers, useListServiceVisitPhotos, useListServiceVisits, useListTechnicians, useListVehicles,
  useRemoveServiceVisitPhoto, useSendReminders, useUpdateServiceVisit, useUpdateVehicle
} from '@workspace/api-client-react';
import type {
  ChecklistItem, Customer, CustomerInput, ServiceVisit, ServiceVisitInput, ServiceVisitItemInput, Technician, Vehicle,
  VehicleInput, VehicleStatus
} from '@workspace/api-client-react';
import { resizeImageToDataUrl } from '@/lib/image';
import { ErrorBoundary } from '@/components/error-boundary';
import { AutocompleteInput } from '@/components/autocomplete-input';
import { NotificationBell } from '@/components/notification-bell';
import { OnboardingGate } from '@/components/onboarding-wizard';
import { UpdateBanner } from '@/components/update-banner';
import { VehiclePhotosSection } from '@/components/vehicle-photos';
import { VehicleTiresSection } from '@/components/vehicle-tires';
import { TireServicePicker, TireStockPicker } from '@/components/visit-tire-pickers';
import Tires from '@/pages/tires';
import NotFound from '@/pages/not-found';
import Estimates from '@/pages/estimates';
import Technicians from '@/pages/technicians';
import Appointments, { appointmentStatusLabels, appointmentStatusTones } from '@/pages/appointments';
import Inventory from '@/pages/inventory';
import Reports from '@/pages/reports';
import SettingsPage from '@/pages/settings';
import Team from '@/pages/team';
import ActivityLog from '@/pages/activity-log';
import PublicPortal from '@/pages/portal';
import { SettingsProvider, useSettings } from '@/lib/settings';
import { PermissionsProvider, usePermissions, type PermissionArea } from '@/lib/permissions';
import { downloadCsv } from '@/lib/csv';
import { getVehicleModels, vehicleMakes } from '@/data/vehicle-catalog';
import './index.css';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

if (!clerkPubKey) {
  throw new Error('Lipsește cheia publică Clerk VITE_CLERK_PUBLISHABLE_KEY.');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#0E8074',
    colorForeground: '#14181F',
    colorMutedForeground: '#667085',
    colorDanger: '#bf3b31',
    colorBackground: '#ffffff',
    colorInput: '#ffffff',
    colorInputForeground: '#14181F',
    colorNeutral: '#E2E5EA',
    // The shadcn theme reads the app's CSS vars (--muted, --ring…), which hold bare
    // HSL triples here, not colors — Clerk falls back to black. Set them explicitly.
    colorMuted: '#F3F4F6',
    colorPrimaryForeground: '#ffffff',
    colorRing: '#0E8074',
    colorModalBackdrop: 'rgba(17, 21, 28, 0.55)',
    fontFamily: 'DM Sans, sans-serif',
    borderRadius: '0.5rem',
  },
  elements: {
    headerTitle: 'text-[#14181F]',
    headerSubtitle: 'text-[#667085]',
    socialButtonsBlockButtonText: 'text-[#14181F]',
    formFieldLabel: 'text-[#14181F]',
    footerActionLink: 'text-[#0B6D62]',
    footerActionText: 'text-[#667085]',
    dividerText: 'text-[#667085]',
    formButtonPrimary: 'bg-[#0E8074] hover:bg-[#0B6659] text-white',
    formFieldInput: 'border-[#E2E5EA] bg-white text-[#14181F]',
    socialButtonsBlockButton: 'border-[#E2E5EA] bg-white',
    dividerLine: 'bg-[#E2E5EA]',
    alert: 'border-[#f0c4a4] bg-[#fff4eb]',
    alertText: 'text-[#8b3f15]',
    otpCodeFieldInput: 'border-[#E2E5EA] bg-white text-[#14181F]',
  },
};
// Layout overrides for the standalone sign-in / sign-up pages only. Kept out of the
// global appearance so they don't squash Clerk's account (UserProfile) modal.
const authPageAppearance = {
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-2xl w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
  },
};
const statusLabels: Record<string, string> = {
  received: 'Recepționat', diagnosis: 'În diagnoză', awaiting_approval: 'Așteaptă aprobare',
  in_service: 'În lucru', waiting_parts: 'Așteaptă piese', quality_check: 'Control calitate',
  ready: 'Gata de ridicare', completed: 'Finalizat'
};
const statusTone: Record<string, string> = {
  received: 'status-neutral', diagnosis: 'status-purple', awaiting_approval: 'status-amber',
  in_service: 'status-orange', waiting_parts: 'status-blue', quality_check: 'status-indigo',
  ready: 'status-green', completed: 'status-slate'
};
const statusOrder = ['received', 'diagnosis', 'awaiting_approval', 'in_service', 'waiting_parts', 'quality_check', 'ready', 'completed'];
function StatusSelectOptions() {
  const { t } = useSettings();
  return <>{statusOrder.map((s) => <option value={s} key={s}>{t(statusLabels[s])}</option>)}</>;
}
const vehicleLabel = (v: Pick<Vehicle, 'make' | 'model' | 'year'>) => `${v.make} ${v.model} · ${v.year}`;

function StatusBadge({ status }: { status: string }) {
  const { t } = useSettings();
  return <span data-testid={`status-${status}`} className={`status-badge ${statusTone[status] || 'status-slate'}`}><span className="status-dot" />{t(statusLabels[status] || status)}</span>;
}

function IconMark() {
  return <div className="brand-mark" aria-hidden="true"><span>TSM</span><div className="brand-wheel" /></div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const { t, locale, workshop } = useSettings();
  const workshopName = workshop?.name || 'Tuscia Motors';
  const { can } = usePermissions();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  useEffect(() => {
    if (!profileMenu) return;
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.profile-menu')) setProfileMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [profileMenu]);
  const { user } = useUser();
  const { openUserProfile, signOut } = useClerk();
  const displayName = user?.fullName || user?.primaryEmailAddress?.emailAddress || t('Administrator');
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const allNav: { href: string; label: string; icon: typeof LayoutDashboard; area: PermissionArea }[] = [
    { href: '/', label: 'Panou de control', icon: LayoutDashboard, area: 'dashboard' },
    { href: '/vehicles', label: 'Autovehicule', icon: CarFront, area: 'vehicles' },
    { href: '/customers', label: 'Clienți', icon: UsersRound, area: 'customers' },
    { href: '/technicians', label: 'Tehnicieni', icon: UserCog, area: 'technicians' },
    { href: '/appointments', label: 'Programări', icon: CalendarClock, area: 'appointments' },
    { href: '/service-visits', label: 'Istoric service', icon: ClipboardList, area: 'serviceVisits' },
    { href: '/inventory', label: 'Stoc piese', icon: Package, area: 'inventory' },
    { href: '/tires', label: 'Anvelope', icon: CircleDot, area: 'inventory' },
    { href: '/estimates', label: 'Devize & facturi', icon: CreditCard, area: 'billing' },
    { href: '/reports', label: 'Rapoarte', icon: BarChart3, area: 'reports' },
    { href: '/activity-log', label: 'Jurnal de activitate', icon: History, area: 'reports' },
    { href: '/team', label: 'Echipă', icon: ShieldCheck, area: 'team' },
  ];
  const nav = allNav.filter((item) => can(item.area));
  const pageTitle = location === '/user-portal' ? 'Panou de control'
    : location.startsWith('/vehicles') ? 'Autovehicule'
    : location.startsWith('/customers') ? 'Clienți'
    : location.startsWith('/technicians') ? 'Tehnicieni'
    : location.startsWith('/appointments') ? 'Programări'
    : location.startsWith('/inventory') ? 'Stoc piese'
    : location.startsWith('/tires') ? 'Anvelope'
    : location.startsWith('/estimates') ? 'Devize & facturi'
    : location.startsWith('/reports') ? 'Rapoarte'
    : location.startsWith('/settings') ? 'Setări atelier'
    : location.startsWith('/team') ? 'Echipă'
    : location.startsWith('/activity-log') ? 'Jurnal de activitate'
    : 'Istoric service';
  const intlLocale = locale === 'en' ? 'en-US' : locale === 'it' ? 'it-IT' : 'ro-RO';
  const todayLabel = new Date().toLocaleDateString(intlLocale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return <div className="app-shell noise">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><IconMark /><div><strong>{workshopName}</strong><small>SERVICE AUTO</small></div></div>
      <div className="shop-status"><span className="live-pip" /> {t('Atelier deschis')} <span className="shop-time">{workshop?.openTime || '08:00'}—{workshop?.closeTime || '18:00'}</span></div>
      <nav className="main-nav" aria-label={t('Navigare principală')}>
        <p className="nav-kicker">WORKSHOP / 01</p>
        {nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`link-${label}`} className={`nav-link ${location === href ? 'active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={18} strokeWidth={1.8} /><span>{t(label)}</span>{href === '/' && <span className="nav-pulse" />}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-rule" />
        {can('settings') && <Link href="/settings" className={`nav-link muted-link ${location === '/settings' ? 'active' : ''}`} data-testid="button-settings" onClick={() => setMobileOpen(false)}><Settings2 size={18} /><span>{t('Setări atelier')}</span></Link>}
         <div className="profile-mini">
           <button className="profile-trigger" type="button" onClick={() => openUserProfile()} data-testid="button-account-profile" aria-label={t('Deschide contul')}>
             <span className="avatar avatar-amber">{initials}</span>
             <span><strong>{displayName}</strong><small>{t('Cont atelier')}</small></span>
           </button>
           <div className="profile-menu">
             <button className="profile-logout" type="button" onClick={() => setProfileMenu((v) => !v)} title={t('Opțiuni cont')} aria-label={t('Opțiuni cont')} aria-expanded={profileMenu} data-testid="button-profile-menu"><MoreHorizontal size={17} /></button>
             {profileMenu && <div className="profile-menu-panel" role="menu">
               <button type="button" role="menuitem" onClick={() => { setProfileMenu(false); openUserProfile(); }} data-testid="button-my-account"><UserRound size={14} />{t('Contul meu')}</button>
               <button type="button" role="menuitem" className="danger" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-logout"><LogOut size={14} />{t('Ieșire din cont')}</button>
             </div>}
           </div>
         </div>
      </div>
    </aside>
    <div className="main-column">
       <header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} data-testid="button-mobile-menu"><Menu size={20} /></button><div className="breadcrumb"><span>{workshopName}</span><span className="slash">/</span><strong>{t(pageTitle)}</strong></div><div className="top-actions"><div className="top-date"><CalendarDays size={15} /> {todayLabel}</div><NotificationBell /><div className="top-avatar avatar">{initials}</div></div></header>
      <main className="page-wrap">{children}</main>
      <OnboardingGate />
      <UpdateBanner />
    </div>
  </div>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="page-header page-enter"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="page-description">{description}</p>}</div>{action}</div>;
}

function LoadingPanel({ rows = 4 }: { rows?: number }) {
  return <div className="surface loading-panel" data-testid="loading-state">{Array.from({ length: rows }).map((_, i) => <div className="skeleton-row" key={i}><span /><span /><span /></div>)}</div>;
}
function ErrorPanel({ onRetry }: { onRetry: () => void }) {
  const { t } = useSettings();
  return <div className="empty-panel" data-testid="error-state"><div className="empty-icon danger"><AlertTriangle size={22} /></div><h3>{t('Nu am putut încărca datele')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={onRetry} data-testid="button-retry">{t('Reîncearcă')}</button></div>;
}
function EmptyPanel({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="empty-panel" data-testid="empty-state"><div className="empty-icon"><Wrench size={22} /></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

function Modal({ title, eyebrow, children, onClose }: { title: string; eyebrow?: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card"><div className="modal-head">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2><button className="icon-button" onClick={onClose} data-testid="button-close-modal"><X size={18} /></button></div>{children}</div></div>;
}

function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={`field ${wide ? 'field-wide' : ''}`}><span>{label}</span>{children}</label>;
}
function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`text-input ${props.className || ''}`} />;
}
function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`text-input select-input ${props.className || ''}`} />;
}
const fuelTypes = ['Benzină', 'Motorină', 'Hibrid', 'Electric', 'GPL'];

function VehicleForm({ vehicle, customers, technicians, onClose, onSaved }: { vehicle?: Vehicle; customers: Customer[]; technicians: Technician[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useSettings();
  const create = useCreateVehicle(); const update = useUpdateVehicle();
  const [form, setForm] = useState<VehicleInput>({
    customerId: vehicle?.customerId || customers[0]?.id || 0, technicianId: vehicle?.technicianId ?? null,
    make: vehicle?.make || '', model: vehicle?.model || '',
    year: vehicle?.year || new Date().getFullYear(), plate: vehicle?.plate || '', vin: vehicle?.vin || '',
    mileage: vehicle?.mileage || 0, fuel: vehicle?.fuel || 'Benzină', status: vehicle?.status || 'received',
    issue: vehicle?.issue || '', estimatedCost: vehicle?.estimatedCost || 0,
    nextServiceDate: vehicle?.nextServiceDate ?? null, nextServiceMileage: vehicle?.nextServiceMileage ?? null,
    itpExpiry: vehicle?.itpExpiry ?? null, rcaExpiry: vehicle?.rcaExpiry ?? null, vignetteExpiry: vehicle?.vignetteExpiry ?? null
  });
  const [error, setError] = useState('');
  const set = (key: keyof VehicleInput, value: string) => setForm(prev => ({ ...prev, [key]: ['customerId', 'year', 'mileage', 'estimatedCost'].includes(key) ? Number(value) : value }));
  const setTechnician = (value: string) => setForm(prev => ({ ...prev, technicianId: value ? Number(value) : null }));
  const setNextServiceDate = (value: string) => setForm(prev => ({ ...prev, nextServiceDate: value || null }));
  const setDocDate = (key: 'itpExpiry' | 'rcaExpiry' | 'vignetteExpiry', value: string) => setForm(prev => ({ ...prev, [key]: value || null }));
  const setNextServiceMileage = (value: string) => setForm(prev => ({ ...prev, nextServiceMileage: value ? Number(value) : null }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault(); if (!form.customerId || !form.make || !form.model || !form.plate || !form.vin) { setError(t('Completează câmpurile obligatorii.')); return; }
    const done = () => { queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); onSaved(); };
    if (vehicle) update.mutate({ id: vehicle.id, data: form }, { onSuccess: done, onError: () => setError(t('Salvarea a eșuat. Încearcă din nou.')) });
    else create.mutate({ data: form }, { onSuccess: done, onError: () => setError(t('Adăugarea a eșuat. Încearcă din nou.')) });
  };
  const pending = create.isPending || update.isPending;
  return <Modal eyebrow={vehicle ? t('ACTUALIZARE FIȘĂ') : t('REGISTRU AUTO')} title={vehicle ? t('Editează autovehicul') : t('Adaugă autovehicul')} onClose={onClose}>
    <form onSubmit={submit}><div className="form-grid">
      <Field label={t('Client *')}><SelectInput value={form.customerId} onChange={e => set('customerId', e.target.value)} data-testid="select-vehicle-customer"><option value={0}>{t('Selectează clientul')}</option>{customers.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</SelectInput></Field>
      <Field label={t('Tehnician responsabil')}><SelectInput value={form.technicianId ?? ''} onChange={e => setTechnician(e.target.value)} data-testid="select-vehicle-technician"><option value="">{t('Neasignat')}</option>{technicians.map(tech => <option value={tech.id} key={tech.id}>{tech.name}</option>)}</SelectInput></Field>
      <Field label={t('Marcă *')}><AutocompleteInput value={form.make} onChange={v => set('make', v)} options={vehicleMakes} placeholder={t('ex. Volkswagen')} testId="input-vehicle-make" /></Field>
      <Field label={t('Model *')}><AutocompleteInput value={form.model} onChange={v => set('model', v)} options={getVehicleModels(form.make)} placeholder={t('ex. Golf')} testId="input-vehicle-model" /></Field>
      <Field label={t('An fabricație')}><TextInput type="number" value={form.year === 0 ? '' : form.year} onChange={e => set('year', e.target.value)} data-testid="input-vehicle-year" /></Field>
      <Field label={t('Număr înmatriculare *')}><TextInput value={form.plate} onChange={e => set('plate', e.target.value.toUpperCase())} placeholder="B 42 SAM" data-testid="input-vehicle-plate" /></Field>
      <Field label={t('VIN *')}><TextInput value={form.vin} onChange={e => set('vin', e.target.value.toUpperCase())} placeholder={t('17 caractere')} data-testid="input-vehicle-vin" /></Field>
      <Field label={t('Kilometraj')}><TextInput type="number" value={form.mileage === 0 ? '' : form.mileage} onChange={e => set('mileage', e.target.value)} data-testid="input-vehicle-mileage" /></Field>
      <Field label={t('Combustibil')}><SelectInput value={form.fuel} onChange={e => set('fuel', e.target.value)} data-testid="select-vehicle-fuel">{fuelTypes.map(f => <option value={f} key={f}>{t(f)}</option>)}</SelectInput></Field>
      <Field label={t('Status')}><SelectInput value={form.status} onChange={e => set('status', e.target.value)} data-testid="select-vehicle-status"><StatusSelectOptions /></SelectInput></Field>
      <Field label={t('Cost estimat')}><TextInput type="number" value={form.estimatedCost === 0 ? '' : form.estimatedCost} onChange={e => set('estimatedCost', e.target.value)} data-testid="input-vehicle-cost" /></Field>
      <Field label={t('Revizie următoare (dată)')}><TextInput type="date" value={form.nextServiceDate || ''} onChange={e => setNextServiceDate(e.target.value)} data-testid="input-vehicle-next-service-date" /></Field>
      <Field label={t('Revizie următoare (km)')}><TextInput type="number" value={form.nextServiceMileage ? form.nextServiceMileage : ''} onChange={e => setNextServiceMileage(e.target.value)} placeholder="ex. 90000" data-testid="input-vehicle-next-service-mileage" /></Field>
      <p className="form-section-title field-wide">{t('Documente auto — primești reamintire înainte de expirare')}</p>
      <Field label={t('ITP valabil până la')}><TextInput type="date" value={form.itpExpiry || ''} onChange={e => setDocDate('itpExpiry', e.target.value)} data-testid="input-vehicle-itp" /></Field>
      <Field label={t('RCA valabil până la')}><TextInput type="date" value={form.rcaExpiry || ''} onChange={e => setDocDate('rcaExpiry', e.target.value)} data-testid="input-vehicle-rca" /></Field>
      <Field label={t('Rovinieta valabilă până la')}><TextInput type="date" value={form.vignetteExpiry || ''} onChange={e => setDocDate('vignetteExpiry', e.target.value)} data-testid="input-vehicle-vignette" /></Field>
      <Field label={t('Problemă raportată')} wide><textarea value={form.issue || ''} onChange={e => set('issue', e.target.value)} className="text-input textarea" placeholder={t('Descrie pe scurt problema...')} data-testid="textarea-vehicle-issue" /></Field>
    </div>{error && <p className="form-error" data-testid="text-form-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-vehicle">{t('Anulează')}</button><button className="button button-primary" disabled={pending} data-testid="button-save-vehicle">{pending ? t('Se salvează...') : vehicle ? t('Salvează modificările') : t('Adaugă în registru')}<ArrowRight size={16} /></button></div></form>
  </Modal>;
}

function CustomerForm({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved: () => void }) {
  const { t } = useSettings();
  const create = useCreateCustomer(); const update = useUpdateCustomer();
  const [form, setForm] = useState<CustomerInput>({ name: customer?.name ?? '', phone: customer?.phone ?? '', email: customer?.email ?? '' }); const [error, setError] = useState('');
  const isPending = create.isPending || update.isPending;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.phone) { setError(t('Numele și telefonul sunt obligatorii.')); return; }
    const data = { ...form, email: form.email?.trim() || null };
    const handlers = { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListCustomersQueryKey() }); queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() }); onSaved(); }, onError: () => setError(t(customer ? 'Salvarea a eșuat. Încearcă din nou.' : 'Adăugarea a eșuat. Încearcă din nou.')) };
    if (customer) update.mutate({ id: customer.id, data }, handlers); else create.mutate({ data }, handlers);
  };
  return <Modal eyebrow={t('REGISTRU CLIENȚI')} title={t(customer ? 'Editează clientul' : 'Client nou')} onClose={onClose}><form onSubmit={submit}><div className="form-grid"><Field label={t('Nume complet *')}><TextInput autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="ex. Mihai Popescu" data-testid="input-customer-name" /></Field><Field label={t('Telefon *')}><TextInput value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-customer-phone" /></Field><Field label={t('Email')}><TextInput type="email" value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="mihai@email.ro" data-testid="input-customer-email" /></Field></div>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-customer">{t('Anulează')}</button><button className="button button-primary" disabled={isPending} data-testid="button-save-customer">{isPending ? t('Se salvează...') : t(customer ? 'Salvează' : 'Adaugă client')}<ArrowRight size={16} /></button></div></form></Modal>;
}

function VisitForm({ vehicles, technicians, onClose, onSaved }: { vehicles: Vehicle[]; technicians: Technician[]; onClose: () => void; onSaved: () => void }) {
  const { t, formatMoney } = useSettings();
  const { can } = usePermissions();
  const create = useCreateServiceVisit();
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || 0);
  const [technicianId, setTechnicianId] = useState<number | null>(null);
  const [issue, setIssue] = useState('');
  const [status, setStatus] = useState<ServiceVisitInput['status']>('received');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<ServiceVisitItemInput[]>([{ type: 'part', description: '', quantity: 1, unitPrice: 0 }]);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<'tires' | 'tireServices' | null>(null);
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  // pieces of each stock tyre already on this (unsaved) work order
  const reservedTires = items.reduce<Record<number, number>>((acc, item) => { if (item.tireId) acc[item.tireId] = (acc[item.tireId] ?? 0) + item.quantity; return acc; }, {});
  // replaces the first empty line, otherwise appends
  const addPickedItem = (item: ServiceVisitItemInput) => setItems(current => {
    const emptyIndex = current.findIndex(x => !x.description.trim() && !x.unitPrice);
    return emptyIndex >= 0 ? current.map((x, i) => (i === emptyIndex ? item : x)) : [...current, item];
  });
  const updateItem = (index: number, key: keyof ServiceVisitItemInput, value: string) => {
    setItems(current => current.map((item, i) => {
      if (i !== index) return item;
      if (key === 'type') return { ...item, type: value as ServiceVisitItemInput['type'] };
      if (key === 'description') return { ...item, description: value };
      return { ...item, [key]: Number(value) };
    }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId || !issue.trim()) { setError(t('Selectează un autovehicul și descrie lucrarea.')); return; }
    if (!items.length || items.some(item => !item.description.trim() || item.quantity <= 0 || item.unitPrice < 0)) { setError(t('Completează fiecare poziție cu descriere, cantitate și preț.')); return; }
    const data: ServiceVisitInput = { vehicleId, technicianId, issue: issue.trim(), status, date, items };
    if (items.some(item => item.tireId && !Number.isInteger(item.quantity))) { setError(t('Anvelopele din stoc se pun pe fișă doar în bucăți întregi.')); return; }
    create.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListServiceVisitsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        if (items.some(item => item.tireId)) queryClient.invalidateQueries({ queryKey: getListTiresQueryKey() });
        onSaved();
      },
      onError: (err) => {
        const code = (err as { data?: { code?: string } } | null)?.data?.code;
        if (code === 'tire_stock') { queryClient.invalidateQueries({ queryKey: getListTiresQueryKey() }); setError(t('Nu mai sunt destule anvelope în stoc pentru această fișă. Verifică stocul și cantitățile.')); }
        else setError(t('Salvarea a eșuat. Încearcă din nou.'));
      }
    });
  };
  return <Modal eyebrow={t('FIȘĂ DE SERVICE')} title={t('Vizită nouă')} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="form-grid">
        <Field label={t('Autovehicul *')}><SelectInput value={vehicleId} onChange={e => setVehicleId(Number(e.target.value))} data-testid="select-visit-vehicle"><option value={0}>{t('Selectează autovehiculul')}</option>{vehicles.map(v => <option value={v.id} key={v.id}>{vehicleLabel(v)} · {v.plate}</option>)}</SelectInput></Field>
        <Field label={t('Tehnician')}><SelectInput value={technicianId ?? ''} onChange={e => setTechnicianId(e.target.value ? Number(e.target.value) : null)} data-testid="select-visit-technician"><option value="">{t('Neasignat')}</option>{technicians.map(tech => <option value={tech.id} key={tech.id}>{tech.name}</option>)}</SelectInput></Field>
        <Field label={t('Data')}><TextInput type="date" value={date} onChange={e => setDate(e.target.value)} data-testid="input-visit-date" /></Field>
        <Field label={t('Status')}><SelectInput value={status} onChange={e => setStatus(e.target.value as ServiceVisitInput['status'])} data-testid="select-visit-status"><StatusSelectOptions /></SelectInput></Field>
        <Field label={t('Lucrare / problemă *')} wide><textarea value={issue} onChange={e => setIssue(e.target.value)} className="text-input textarea" placeholder={t('ex. Revizie completă, schimb ulei și filtre...')} data-testid="textarea-visit-issue" /></Field>
      </div>
      <div className="estimate-items-head">
        <div><p className="eyebrow">{t('POZIȚII VIZITĂ')}</p><h3>{t('Piese și manoperă')}</h3></div>
        <div className="page-header-actions">
          {can('inventory') && <button type="button" className="button button-secondary button-compact" onClick={() => setPicker('tireServices')} data-testid="button-visit-tire-service"><Wrench size={15} />{t('Vulcanizare')}</button>}
          {can('inventory') && <button type="button" className="button button-secondary button-compact" onClick={() => setPicker('tires')} disabled={!vehicleId} title={!vehicleId ? t('Alege întâi autovehiculul') : undefined} data-testid="button-visit-tire-stock"><CircleDot size={15} />{t('Anvelope din stoc')}</button>}
          <button type="button" className="button button-secondary button-compact" onClick={() => setItems(current => [...current, { type: 'part', description: '', quantity: 1, unitPrice: 0 }])} data-testid="button-add-visit-item"><Plus size={15} />{t('Adaugă poziție')}</button>
        </div>
      </div>
      <div className="estimate-form-items">
        {items.map((item, index) => (
          <div className="estimate-form-item" key={index}>
            <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
            <select className="text-input select-input item-type" value={item.type} onChange={e => updateItem(index, 'type', e.target.value)} aria-label={`${t('Tip poziție')} ${index + 1}`} data-testid={`select-visit-item-type-${index}`}>
              <option value="part">{t('Piesă')}</option>
              <option value="labor">{t('Manoperă')}</option>
            </select>
            <input className="text-input item-description" value={item.description} onChange={e => updateItem(index, 'description', e.target.value)} placeholder={t('Descriere poziție')} aria-label={`${t('Descriere poziție')} ${index + 1}`} title={item.tireId ? t('Din stocul de anvelope — stocul scade la salvare') : undefined} data-testid={`input-visit-item-description-${index}`} />
            <input className="text-input item-quantity" type="number" min="0.01" step="0.01" value={item.quantity === 0 ? '' : item.quantity} onChange={e => updateItem(index, 'quantity', e.target.value)} placeholder={t('Cant.')} aria-label={`${t('Cantitate')} ${index + 1}`} data-testid={`input-visit-item-quantity-${index}`} />
            <input className="text-input item-price" type="number" min="0" step="0.01" value={item.unitPrice === 0 ? '' : item.unitPrice} onChange={e => updateItem(index, 'unitPrice', e.target.value)} placeholder={t('Preț')} aria-label={`${t('Preț unitar')} ${index + 1}`} data-testid={`input-visit-item-price-${index}`} />
            <strong className="item-total">{formatMoney(item.quantity * item.unitPrice)}</strong>
            <button type="button" className="table-action danger-action" disabled={items.length === 1} onClick={() => setItems(current => current.filter((_, i) => i !== index))} title={t('Elimină poziția')} data-testid={`button-remove-visit-item-${index}`}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      {items.some(item => item.tireId) && <p className="settings-note visit-tire-note"><CircleDot size={13} /> {t('Anvelopele luate din stoc se scad automat din stoc când salvezi vizita.')}</p>}
      {picker === 'tires' && <TireStockPicker vehicleId={vehicleId} reserved={reservedTires} onAdd={addPickedItem} onClose={() => setPicker(null)} />}
      {picker === 'tireServices' && <TireServicePicker onAdd={addPickedItem} onClose={() => setPicker(null)} />}
      <div className="estimate-total-box"><div className="estimate-grand-total"><span>{t('Total vizită')}</span><strong data-testid="text-visit-total">{formatMoney(total)}</strong></div></div>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-visit">{t('Anulează')}</button><button className="button button-primary" disabled={create.isPending} data-testid="button-save-visit">{create.isPending ? t('Se salvează...') : t('Salvează vizita')}<ArrowRight size={16} /></button></div>
    </form>
  </Modal>;
}

function Dashboard() {
  const { t, formatMoney, formatNumber, formatDate } = useSettings();
  const dashboard = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } }); const [location, setLocation] = useLocation();
  const sendReminders = useSendReminders();
  const [reminderResult, setReminderResult] = useState<{ total: number; sent: number; skippedNoEmail: number } | null>(null);
  const doSendReminders = () => {
    setReminderResult(null);
    sendReminders.mutate(undefined, { onSuccess: (data) => setReminderResult(data) });
  };
  if (dashboard.isLoading) return <><PageHeader eyebrow="TUSCIA MOTORS" title={t('Panou de control')} description={t('Imaginea de ansamblu a atelierului, într-un singur loc.')} /><LoadingPanel rows={5} /></>;
  if (dashboard.isError || !dashboard.data) return <ErrorPanel onRetry={() => dashboard.refetch()} />;
  const d = dashboard.data;
  return <div className="page-enter"><PageHeader eyebrow="TUSCIA MOTORS" title={t('Panou de control')} description={t('Imaginea de ansamblu a atelierului, într-un singur loc.')} action={<Link href="/vehicles" className="button button-primary" data-testid="link-dashboard-add-vehicle"><Plus size={17} />{t('Adaugă autovehicul')}</Link>} />
    <section className="metric-grid">
      <Metric label={t('Autovehicule în registru')} value={d.totalVehicles} detail={t('total activ')} icon={<CarFront />} accent="amber" />
      <Metric label={t('În lucru acum')} value={d.inService} detail={t('pe elevator / stand')} icon={<Wrench />} accent="orange" />
      <Metric label={t('Gata de ridicare')} value={d.readyForPickup} detail={t('clienți de contactat')} icon={<Check />} accent="teal" />
      <Metric label={t('Probleme deschise')} value={d.openIssues} detail={t('necesită atenție')} icon={<AlertTriangle />} accent="red" />
    </section>
    <div className="dashboard-grid">
      <section className="surface attention-card"><div className="section-head"><div><p className="eyebrow">{t('FLUX DE LUCRU')}</p><h2>{t('Ce se întâmplă în atelier')}</h2></div><Link href="/vehicles" className="text-link" data-testid="link-view-all-vehicles">{t('Vezi toate')} <ArrowRight size={15} /></Link></div><div className="flow-list"><FlowRow label={t('În lucru')} count={d.inService} pct={Math.min(100, d.inService * 18 + 8)} tone="orange" /><FlowRow label={t('Gata de ridicare')} count={d.readyForPickup} pct={Math.min(100, d.readyForPickup * 18 + 4)} tone="teal" /><FlowRow label={t('Așteaptă piese')} count={Math.max(0, d.totalVehicles - d.inService - d.readyForPickup)} pct={38} tone="blue" /></div><div className="revenue-strip"><div><span>{t('Încasări luna aceasta')}</span><strong>{formatMoney(d.monthlyRevenue)}</strong></div><div className="revenue-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><span className="trend-up">+12,4% <small>{t('vs. luna trecută')}</small></span></div></section>
      <section className="surface visits-card"><div className="section-head"><div><p className="eyebrow">{t('ACTIVITATE RECENTĂ')}</p><h2>{t('Ultimele vizite')}</h2></div><Link href="/service-visits" className="text-link" data-testid="link-view-all-visits">{t('Istoric complet')} <ArrowRight size={15} /></Link></div>{d.recentVisits.length === 0 ? <EmptyPanel title={t('Nicio vizită încă')} description={t('Vizitele finalizate vor apărea aici.')} /> : <div className="visit-list">{d.recentVisits.slice(0, 5).map(v => <VisitRow visit={v} key={v.id} onClick={() => setLocation(`/vehicles/${v.vehicleId}`)} />)}</div>}</section>
    </div>
    <div className="dashboard-grid">
      <section className="surface"><div className="section-head"><div><p className="eyebrow">{t('CONTACTEAZĂ CLIENȚII')}</p><h2>{t('Reminder revizie')}</h2></div><button type="button" className="button button-secondary button-compact" onClick={doSendReminders} disabled={sendReminders.isPending} data-testid="button-send-reminders"><Send size={14} />{sendReminders.isPending ? t('Se trimite...') : t('Trimite remindere acum')}</button></div>{reminderResult && <p className="settings-note" data-testid="text-reminder-result">{t('Trimise')}: {reminderResult.sent} / {reminderResult.total} · {t('fără email')}: {reminderResult.skippedNoEmail}</p>}{d.upcomingServices.length === 0 ? <EmptyPanel title={t('Nimic de urmărit')} description={t('Nicio mașină nu are revizie apropiată setată.')} /> : <div className="reminder-list">{d.upcomingServices.map(r => <button key={r.vehicleId} className="reminder-row" onClick={() => setLocation(`/vehicles/${r.vehicleId}`)} data-testid={`row-reminder-${r.vehicleId}`}><div><strong>{r.vehicleLabel} · {r.plate}</strong><span>{r.customerName}{r.customerPhone ? ` · ${r.customerPhone}` : ''}</span></div><span className="reminder-due">{r.reason === 'date' ? formatDate(r.dueDate) : `${formatNumber(r.dueMileage || 0)} km`}</span></button>)}</div>}<Link href="/vehicles" className="text-link" data-testid="link-view-reminders">{t('Toate autovehiculele')} <ArrowRight size={15} /></Link></section>
      <section className="surface"><div className="section-head"><div><p className="eyebrow">{t('PROGRAM ASTĂZI')}</p><h2>{t('Programări')}</h2></div><Link href="/appointments" className="text-link" data-testid="link-view-appointments">{t('Toate programările')} <ArrowRight size={15} /></Link></div>{d.todayAppointments.length === 0 ? <EmptyPanel title={t('Nicio programare azi')} description={t('Programările de azi vor apărea aici.')} /> : <div className="appt-list">{d.todayAppointments.map(a => <div key={a.id} className="appt-row" data-testid={`row-appointment-${a.id}`}><span className="appt-time">{new Date(a.scheduledAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}</span><div><strong>{a.customerName}</strong><span>{a.vehicleLabel || a.reason}{a.technicianName ? ` · ${a.technicianName}` : ''}</span></div><span className={`status-badge ${appointmentStatusTones[a.status] || 'status-slate'}`}><span className="status-dot" />{t(appointmentStatusLabels[a.status] || a.status)}</span></div>)}</div>}</section>
    </div>
    <section className="quick-note blueprint-grid"><div className="quick-note-icon"><Gauge size={20} /></div><div><p className="eyebrow">{t('SUGESTIE DE TURĂ')}</p><h3>{t('Ține istoricul aproape de elevator')}</h3><p>{t('Deschide o fișă de vehicul ca să vezi imediat problema raportată, VIN-ul și lucrările trecute.')}</p></div><Link href="/vehicles" className="button button-dark" data-testid="link-quick-vehicles">{t('Deschide registrul')} <ArrowRight size={16} /></Link></section>
  </div>;
}
function Metric({ label, value, detail, icon, accent }: { label: string; value: number; detail: string; icon: React.ReactNode; accent: string }) {
  return <div className={`metric-card metric-${accent}`} data-testid={`metric-${accent}`}><div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div><strong>{value}</strong><small>{detail}</small><div className="metric-line" /></div>;
}
function FlowRow({ label, count, pct, tone }: { label: string; count: number; pct: number; tone: string }) { return <div className="flow-row"><div className={`flow-marker ${tone}`} /><span>{label}</span><strong>{count}</strong><div className="flow-track"><i className={tone} style={{ width: `${pct}%` }} /></div><span className="flow-pct">{pct}%</span></div>; }
function VisitRow({ visit, onClick }: { visit: ServiceVisit; onClick?: () => void }) {
  const { formatMoney, formatDate } = useSettings();
  return <button className="visit-row" onClick={onClick} data-testid={`row-visit-${visit.id}`}><div className="visit-date">{formatDate(visit.date)}<span>{visit.customerName}</span></div><div className="visit-car"><strong>{visit.vehicleLabel}</strong><span>{visit.issue}</span></div><StatusBadge status={visit.status} /><strong className="visit-total">{formatMoney(visit.total)}</strong><ArrowRight className="row-arrow" size={16} /></button>;
}

function VisitPhotosModal({ visit, onClose }: { visit: ServiceVisit; onClose: () => void }) {
  const { t, formatDate } = useSettings();
  const query = useListServiceVisitPhotos(visit.id, { query: { queryKey: getListServiceVisitPhotosQueryKey(visit.id) } });
  const add = useAddServiceVisitPhoto();
  const remove = useRemoveServiceVisitPhoto();
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const photos = query.data || [];

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setError('');
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await resizeImageToDataUrl(file);
        await add.mutateAsync({ id: visit.id, data: { dataUrl, caption: null } });
      }
      queryClient.invalidateQueries({ queryKey: getListServiceVisitPhotosQueryKey(visit.id) });
    } catch {
      setError(t('Poza nu a putut fi încărcată. Încearcă din nou.'));
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = (photoId: number) => {
    remove.mutate({ photoId }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListServiceVisitPhotosQueryKey(visit.id) }) });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-visit-photos">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{formatDate(visit.date)} · {visit.vehicleLabel}</p>
          <h2>{t('Poze vizită')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-visit-photos"><X size={18} /></button>
        </div>
        <div className="modal-copy">
          <label className="button button-secondary" style={{ display: 'inline-flex', cursor: uploading ? 'wait' : 'pointer' }}>
            <Camera size={16} />{uploading ? t('Se încarcă...') : t('Adaugă poze')}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => handleFiles(e.target.files)} data-testid="input-upload-visit-photo" />
          </label>
          {error && <p className="form-error">{error}</p>}
        </div>
        <div className="visit-photo-grid">
          {query.isLoading ? (
            <p className="modal-copy">{t('Se încarcă...')}</p>
          ) : photos.length === 0 ? (
            <div className="empty-panel" data-testid="empty-visit-photos"><div className="empty-icon"><ImageOff size={20} /></div><h3>{t('Nicio poză adăugată')}</h3><p>{t('Adaugă poze cu problema sau reparația pentru această vizită.')}</p></div>
          ) : (
            photos.map((photo) => (
              <div className="visit-photo-tile" key={photo.id} data-testid={`visit-photo-${photo.id}`}>
                <img src={photo.dataUrl} alt="" />
                <button className="visit-photo-remove" onClick={() => deletePhoto(photo.id)} title={t('Șterge poza')} data-testid={`button-remove-visit-photo-${photo.id}`}><Trash2 size={14} /></button>
              </div>
            ))
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-close-photos">{t('Închide')}</button>
        </div>
      </div>
    </div>
  );
}

function escapeHtmlLocal(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function printWorkOrder(visit: ServiceVisit, workshopName: string, t: (key: string) => string, formatDate: (value: string | null | undefined) => string, logoDataUrl?: string | null) {
  const logo = logoDataUrl?.startsWith('data:image/') ? `<img src="${escapeHtmlLocal(logoDataUrl)}" alt="" style="max-height:48px;max-width:120px;object-fit:contain" />` : '';
  const win = window.open('', '_blank', 'width=800,height=1000');
  if (!win) { window.alert(t('Permite ferestrele pop-up în browser ca să poți descărca sau tipări documentul.')); return; }
  const itemsRows = visit.items.map((item) => `<tr><td>${escapeHtmlLocal(item.description)}</td><td>${item.type === 'part' ? t('Piesă') : t('Manoperă')}</td><td>${item.quantity}</td></tr>`).join('');
  const checklistRows = visit.checklist.map((item) => `<li>${item.checked ? '☑' : '☐'} ${escapeHtmlLocal(t(item.label))}</li>`).join('');
  const html = `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8" /><title>${escapeHtmlLocal(t('Fișă de lucru'))}</title><style>
    * { box-sizing: border-box; } body { font-family: Arial, sans-serif; color: #1f2430; margin: 0; padding: 32px 40px; font-size: 13px; line-height: 1.5; }
    h1 { font-size: 20px; margin: 0 0 4px; } .wo-head { border-bottom: 2px solid #1f2430; padding-bottom: 14px; margin-bottom: 18px; }
    .wo-meta { display: flex; gap: 32px; margin-bottom: 18px; } .wo-meta div { flex: 1; font-size: 12.5px; }
    .wo-meta h4 { margin: 0 0 4px; font-size: 10px; text-transform: uppercase; color: #6b7280; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; } th, td { text-align: left; padding: 6px; border-bottom: 1px solid #e2e5ea; font-size: 12px; }
    ul { list-style: none; padding: 0; margin: 0; columns: 2; } li { padding: 4px 0; font-size: 12.5px; }
    @page { size: A4; margin: 14mm; }
  </style></head><body>
    <div class="wo-head" style="display:flex;align-items:center;gap:14px">${logo}<div><h1>${escapeHtmlLocal(workshopName)}</h1><span>${escapeHtmlLocal(t('Fișă de lucru'))} · ${escapeHtmlLocal(formatDate(visit.date))}</span></div></div>
    <div class="wo-meta">
      <div><h4>${escapeHtmlLocal(t('Client'))}</h4><p>${escapeHtmlLocal(visit.customerName)}</p></div>
      <div><h4>${escapeHtmlLocal(t('Autovehicul'))}</h4><p>${escapeHtmlLocal(visit.vehicleLabel)}</p></div>
      <div><h4>${escapeHtmlLocal(t('Tehnician'))}</h4><p>${escapeHtmlLocal(visit.technicianName || t('Neasignat'))}</p></div>
    </div>
    <p><strong>${escapeHtmlLocal(t('Lucrare'))}:</strong> ${escapeHtmlLocal(visit.issue)}</p>
    <table><thead><tr><th>${escapeHtmlLocal(t('Descriere'))}</th><th>${escapeHtmlLocal(t('Tip'))}</th><th>${escapeHtmlLocal(t('Cant.'))}</th></tr></thead><tbody>${itemsRows}</tbody></table>
    <h4>${escapeHtmlLocal(t('Checklist inspecție pre-livrare'))}</h4>
    <ul>${checklistRows}</ul>
  </body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 300);
}

function VisitDetailModal({ visit, technicians, onClose }: { visit: ServiceVisit; technicians: Technician[]; onClose: () => void }) {
  const { t, formatDate, workshop } = useSettings();
  const update = useUpdateServiceVisit();
  const [laborHours, setLaborHours] = useState(visit.laborHours ? String(visit.laborHours) : '');
  const [saved, setSaved] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListServiceVisitsQueryKey() });

  const toggleChecklistItem = (item: ChecklistItem) => {
    update.mutate({ id: visit.id, data: { checklist: [{ key: item.key, checked: !item.checked }] } }, { onSuccess: refresh });
  };
  const changeTechnician = (value: string) => {
    update.mutate({ id: visit.id, data: { technicianId: value ? Number(value) : null } }, { onSuccess: refresh });
  };
  const changeStatus = (value: string) => {
    update.mutate({ id: visit.id, data: { status: value as ServiceVisitInput['status'] } }, { onSuccess: refresh });
  };
  const saveLaborHours = () => {
    update.mutate({ id: visit.id, data: { laborHours: Number(laborHours) || 0 } }, {
      onSuccess: () => { refresh(); setSaved(true); setTimeout(() => setSaved(false), 1800); }
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-visit-detail">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{formatDate(visit.date)} · {visit.vehicleLabel}</p>
          <h2>{t('Detalii vizită')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-visit-detail"><X size={18} /></button>
        </div>
        <div className="form-grid" style={{ padding: '0 24px' }}>
          <Field label={t('Tehnician')}>
            <SelectInput value={visit.technicianId ?? ''} onChange={(e) => changeTechnician(e.target.value)} data-testid="select-visit-detail-technician">
              <option value="">{t('Neasignat')}</option>
              {technicians.map((tech) => <option value={tech.id} key={tech.id}>{tech.name}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('Status')}>
            <SelectInput value={visit.status} onChange={(e) => changeStatus(e.target.value)} data-testid="select-visit-detail-status"><StatusSelectOptions /></SelectInput>
          </Field>
        </div>
        <div className="labor-hours-field">
          <span>{t('Ore de manoperă')}</span>
          <input className="text-input" type="number" min="0" step="0.25" value={laborHours} onChange={(e) => setLaborHours(e.target.value)} data-testid="input-labor-hours" />
          <button type="button" className="button button-secondary button-compact" onClick={saveLaborHours} disabled={update.isPending} data-testid="button-save-labor-hours">{saved ? <Check size={15} /> : t('Salvează')}</button>
        </div>
        <div className="section-head" style={{ padding: '0 24px' }}><div><p className="eyebrow">{t('CONTROL CALITATE')}</p><h3>{t('Checklist inspecție pre-livrare')}</h3></div></div>
        <div className="checklist-grid">
          {visit.checklist.map((item) => (
            <label key={item.key} className={`checklist-item ${item.checked ? 'checked' : ''}`} data-testid={`checklist-item-${item.key}`}>
              <input type="checkbox" checked={item.checked} onChange={() => toggleChecklistItem(item)} />
              {t(item.label)}
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={() => printWorkOrder(visit, workshop?.name || 'Tuscia Motors', t, formatDate, workshop?.logoDataUrl)} data-testid="button-print-work-order"><PrinterCheck size={16} />{t('Printează fișă de lucru')}</button>
          <button type="button" className="button button-primary" onClick={onClose} data-testid="button-close-visit-detail-footer">{t('Închide')}</button>
        </div>
      </div>
    </div>
  );
}

function Vehicles() {
  const { t, formatMoney, formatNumber } = useSettings();
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('all'); const [modal, setModal] = useState<'create' | Vehicle | null>(null); const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const params = useMemo(() => ({ search: search || undefined, status: status === 'all' ? undefined : status as VehicleStatus }), [search, status]);
  const query = useListVehicles(params, { query: { queryKey: getListVehiclesQueryKey(params) } }); const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const technicians = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } }); const remove = useDeleteVehicle();
  const vehicles = query.data || [];
  const doDelete = () => { if (!deleteTarget) return; remove.mutate({ id: deleteTarget.id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); setDeleteTarget(null); } }); };
  const exportCsv = () => downloadCsv(
    'autovehicule.csv',
    [t('Marcă'), t('Model'), t('An fabricație'), t('Număr'), 'VIN', t('Client'), t('Tehnician'), t('Status'), t('Kilometraj'), t('Combustibil'), t('Problemă'), t('Cost estimat'), 'ITP', 'RCA', t('Rovinieta')],
    vehicles.map(v => [v.make, v.model, v.year, v.plate, v.vin, v.customerName, v.technicianName || '', t(statusLabels[v.status] || v.status), v.mileage, t(v.fuel), v.issue || '', v.estimatedCost, v.itpExpiry || '', v.rcaExpiry || '', v.vignetteExpiry || '']),
  );
  return <div className="page-enter"><PageHeader eyebrow={t('REGISTRU / AUTOVEHICULE')} title={t('Autovehicule')} description={`${vehicles.length} ${t('fișe înregistrate în atelier.')}`} action={<div className="page-header-actions"><button className="button button-secondary" onClick={exportCsv} data-testid="button-export-vehicles"><Download size={16} />{t('Exportă CSV')}</button><button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-vehicle"><Plus size={17} />{t('Adaugă autovehicul')}</button></div>} />
    <div className="toolbar surface"><div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Caută după număr, VIN, client...')} data-testid="input-search-vehicles" /></div><div className="filter-wrap"><span>{t('Filtrează:')}</span>{['all', ...statusOrder].map(s => <button key={s} className={`filter-button ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)} data-testid={`filter-vehicle-${s}`}>{s === 'all' ? t('Toate') : t(statusLabels[s])}</button>)}</div></div>
    {query.isLoading ? <LoadingPanel rows={6} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : vehicles.length === 0 ? <EmptyPanel title={t('Niciun autovehicul găsit')} description={search ? t('Încearcă o altă căutare sau adaugă o fișă nouă.') : t('Registrul este gol. Adaugă primul autovehicul al atelierului.')} action={<button className="button button-primary" onClick={() => setModal('create')} data-testid="button-empty-add-vehicle"><Plus size={16} />{t('Adaugă autovehicul')}</button>} /> : <div className="surface table-wrap"><table className="data-table"><thead><tr><th>{t('Autovehicul')}</th><th>{t('Client')}</th><th>{t('Identificare')}</th><th>{t('Tehnician')}</th><th>{t('Status')}</th><th>{t('Problemă')}</th><th>{t('Cost estimat')}</th><th /></tr></thead><tbody>{vehicles.map(v => <tr key={v.id} data-testid={`row-vehicle-${v.id}`}><td><Link href={`/vehicles/${v.id}`} className="vehicle-cell" data-testid={`link-vehicle-${v.id}`}><div className="car-avatar"><CarFront size={18} /></div><div><strong>{v.make} {v.model}</strong><span>{v.year} · {v.plate}</span></div></Link></td><td><div className="person-cell"><div className="avatar avatar-sand">{v.customerName.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><span>{v.customerName}</span></div></td><td><span className="mono">{v.vin}</span><small className="table-sub">{formatNumber(v.mileage)} km</small></td><td><span className="table-sub">{v.technicianName || t('Neasignat')}</span></td><td><StatusBadge status={v.status} /></td><td><span className="issue-cell">{v.issue || t('Fără problemă notată')}</span></td><td><strong className="cost-cell">{formatMoney(v.estimatedCost)}</strong></td><td><div className="row-actions"><Link href={`/vehicles/${v.id}`} className="table-action" title={t('Deschide fișa')} data-testid={`button-view-vehicle-${v.id}`}><ArrowRight size={16} /></Link><button className="table-action" title={t('Editează')} onClick={() => setModal(v)} data-testid={`button-edit-vehicle-${v.id}`}><Edit3 size={16} /></button><button className="table-action danger-action" title={t('Șterge')} onClick={() => setDeleteTarget(v)} data-testid={`button-delete-vehicle-${v.id}`}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>}
    {modal && customers.data && <VehicleForm vehicle={modal === 'create' ? undefined : modal} customers={customers.data} technicians={technicians.data || []} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
    {deleteTarget && <Modal eyebrow={t('ACȚIUNE IREVERSIBILĂ')} title={t('Ștergi această fișă?')} onClose={() => setDeleteTarget(null)}><p className="modal-copy">{t('Fișa pentru')} <strong>{deleteTarget.make} {deleteTarget.model}</strong> {t('și istoricul asociat vor fi eliminate din registru.')}</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete">{t('Păstrează fișa')}</button><button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete">{remove.isPending ? t('Se șterge...') : t('Șterge definitiv')}<Trash2 size={16} /></button></div></Modal>}
  </div>;
}

function VehicleDetail() {
  const { t, formatMoney, formatNumber, formatDate } = useSettings();
  const params = useParams<{ id: string }>(); const id = Number(params.id); const [modal, setModal] = useState(false); const [saved, setSaved] = useState(false);
  const vehicle = useGetVehicle(id, { query: { queryKey: getGetVehicleQueryKey(id) } }); const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const technicians = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } }); const visits = useListServiceVisits({ query: { queryKey: getListServiceVisitsQueryKey() } }); const update = useUpdateVehicle();
  if (vehicle.isLoading) return <LoadingPanel rows={6} />; if (vehicle.isError || !vehicle.data) return <ErrorPanel onRetry={() => vehicle.refetch()} />;
  const v = vehicle.data; const history = (visits.data || []).filter(x => x.vehicleId === v.id);
  const changeStatus = (next: VehicleStatus) => update.mutate({ id: v.id, data: { status: next } }, { onSuccess: () => { queryClient.setQueryData(getGetVehicleQueryKey(v.id), (old: Vehicle | undefined) => old ? { ...old, status: next } : old); setSaved(true); setTimeout(() => setSaved(false), 2200); } });
  return <div className="page-enter"><Link href="/vehicles" className="back-link" data-testid="link-back-vehicles"><ArrowLeft size={16} />{t('Înapoi la autovehicule')}</Link><div className="detail-head"><div><p className="eyebrow">{t('FIȘĂ AUTOVEHICUL')} / #{String(v.id).padStart(4, '0')}</p><h1>{v.make} {v.model}</h1><div className="detail-meta"><span className="plate-chip">{v.plate}</span><span>{v.year}</span><span>·</span><span>{v.customerName}</span><StatusBadge status={v.status} /></div></div><div className="head-actions"><button className="button button-secondary" onClick={() => setModal(true)} data-testid="button-edit-detail"><Edit3 size={16} />{t('Editează fișa')}</button><div className="status-menu"><select value={v.status} onChange={e => changeStatus(e.target.value as VehicleStatus)} data-testid="select-detail-status"><StatusSelectOptions /></select><ChevronDown size={15} /></div></div></div>
    {saved && <div className="save-toast" data-testid="status-save-success"><Check size={16} />{t('Status actualizat')}</div>}
    <div className="detail-layout"><div className="detail-main"><section className="surface vehicle-hero"><div className="vehicle-hero-top"><div className="large-car-avatar"><CarFront size={38} /></div><div><p className="eyebrow">{t('IDENTITATE VEHICUL')}</p><h2>{v.make} {v.model}</h2><span className="mono">{v.vin}</span></div><div className="hero-cost"><span>{t('Cost estimat')}</span><strong>{formatMoney(v.estimatedCost)}</strong></div></div><div className="spec-grid"><Spec label={t('Kilometraj')} value={`${formatNumber(v.mileage)} km`} icon={<Gauge size={16} />} /><Spec label={t('Combustibil')} value={t(v.fuel)} icon={<CircleDollarSign size={16} />} /><Spec label={t('Ultima vizită')} value={formatDate(v.lastVisit)} icon={<CalendarDays size={16} />} /><Spec label={t('Client')} value={v.customerName} icon={<UserRound size={16} />} /></div></section><VehicleDocuments vehicle={v} /><VehicleTiresSection vehicleId={v.id} mileage={v.mileage} /><VehiclePhotosSection vehicleId={v.id} /><section className="surface issue-card"><div className="section-head"><div><p className="eyebrow">{t('NOTA MECANICULUI')}</p><h2>{t('Problemă raportată')}</h2></div><span className="issue-priority">{t('DESCHISĂ')}</span></div><p className="issue-large">{v.issue || t('Nu există o problemă notată pentru această fișă.')}</p></section><section className="surface"><div className="section-head"><div><p className="eyebrow">{t('CRONOLOGIE')}</p><h2>{t('Istoric service')}</h2></div><Link href="/service-visits" className="text-link" data-testid="link-detail-service-history">{t('Vezi toate')} <ArrowRight size={15} /></Link></div>{history.length ? <div className="visit-list detail-visits">{history.map(x => <VisitRow visit={x} key={x.id} />)}</div> : <EmptyPanel title={t('Nicio vizită înregistrată')} description={t('Adaugă prima lucrare pentru acest autovehicul din Istoric service.')} />}</section></div><aside className="detail-side"><section className="surface customer-card"><p className="eyebrow">{t('PROPRIETAR')}</p><div className="customer-profile"><div className="avatar avatar-large avatar-amber">{v.customerName.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><div><h3>{v.customerName}</h3><span>{t('Client')} #{String(v.customerId).padStart(4, '0')}</span></div></div><div className="contact-line"><Phone size={15} /><span>{t('Contact client')}</span><ArrowRight size={14} /></div></section><section className="surface info-card"><p className="eyebrow">{t('REPER IDENTIFICARE')}</p><div className="info-row"><span>VIN</span><strong className="mono">{v.vin}</strong></div><div className="info-row"><span>{t('Număr')}</span><strong>{v.plate}</strong></div><div className="info-row"><span>{t('An')}</span><strong>{v.year}</strong></div><div className="info-row"><span>{t('Tehnician')}</span><strong>{v.technicianName || t('Neasignat')}</strong></div><div className="info-row"><span>{t('Revizie următoare')}</span><strong>{v.nextServiceDate ? formatDate(v.nextServiceDate) : v.nextServiceMileage ? `${formatNumber(v.nextServiceMileage)} km` : t('Nesetată')}</strong></div></section></aside></div>{modal && customers.data && <VehicleForm vehicle={v} customers={customers.data} technicians={technicians.data || []} onClose={() => setModal(false)} onSaved={() => { setModal(false); vehicle.refetch(); }} />}</div>;
}
function VehicleDocuments({ vehicle }: { vehicle: Vehicle }) {
  const { t, formatDate, workshop } = useSettings();
  const windowDays = workshop?.reminderDays ?? 30;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const rows = [
    { key: 'itp', label: 'ITP', value: vehicle.itpExpiry },
    { key: 'rca', label: 'RCA', value: vehicle.rcaExpiry },
    { key: 'vignette', label: t('Rovinieta'), value: vehicle.vignetteExpiry },
  ];
  return <section className="surface vehicle-docs" data-testid="section-vehicle-documents"><div className="section-head"><div><p className="eyebrow">{t('DOCUMENTE AUTO')}</p><h2>{t('ITP, RCA, rovinietă')}</h2></div></div>
    <div className="docs-grid">{rows.map(({ key, label, value }) => {
      const days = value ? Math.round((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / 86400000) : null;
      const tone = days == null ? 'status-slate' : days < 0 ? 'status-red' : days <= windowDays ? 'status-amber' : 'status-green';
      const text = days == null ? t('Necompletat') : days < 0 ? t('Expirat') : days === 0 ? t('Expiră azi') : days <= windowDays ? `${t('Expiră în')} ${days} ${t(days === 1 ? 'zi' : 'zile')}` : t('Valabil');
      return <div className="doc-tile" key={key} data-testid={`doc-${key}`}><span className="doc-name">{label}</span><strong>{value ? formatDate(value) : '—'}</strong><span className={`status-badge ${tone}`}><span className="status-dot" />{text}</span></div>;
    })}</div></section>;
}
function Spec({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div className="spec"><div>{icon}<span>{label}</span></div><strong>{value}</strong></div>; }

function Customers() {
  const { t } = useSettings();
  const query = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const [search, setSearch] = useState(''); const [modal, setModal] = useState(false); const list = (query.data || []).filter(c => `${c.name} ${c.phone} ${c.email || ''}`.toLowerCase().includes(search.toLowerCase()));
  const shareLink = useGetCustomerShareLink();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editTarget, setEditTarget] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const remove = useDeleteCustomer();
  const [exportingId, setExportingId] = useState<number | null>(null);
  // ZIP with the printable history (istoric.html) and every photo of the customer's cars.
  const downloadHistory = async (c: Customer) => {
    setMenuId(null);
    setExportingId(c.id);
    try {
      const res = await fetch(`${basePath}/api/customers/${c.id}/export`, { credentials: 'include' });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `istoric-${c.id}.zip`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = name;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      window.alert(t('Istoricul nu a putut fi descărcat. Încearcă din nou.'));
    } finally {
      setExportingId(null);
    }
  };
  useEffect(() => {
    if (menuId == null) return;
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.customer-menu')) setMenuId(null); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuId]);
  const confirmDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ id: deleteTarget.id }, { onSuccess: () => {
      for (const key of [getListCustomersQueryKey(), getListVehiclesQueryKey(), getListServiceVisitsQueryKey(), getGetDashboardQueryKey()]) queryClient.invalidateQueries({ queryKey: key });
      setDeleteTarget(null);
    } });
  };
  const copyShareLink = (customerId: number) => {
    shareLink.mutate({ id: customerId }, {
      onSuccess: (data) => {
        const url = `${window.location.origin}${basePath}/portal/${data.token}`;
        navigator.clipboard?.writeText(url).catch(() => {});
        setCopiedId(customerId);
        setTimeout(() => setCopiedId((current) => (current === customerId ? null : current)), 2200);
      }
    });
  };
  const exportCsv = () => downloadCsv(
    'clienti.csv',
    [t('Nume complet'), t('Telefon'), t('Email'), t('autovehicule asociate')],
    list.map(c => [c.name, c.phone, c.email || '', c.vehicleCount]),
  );
  return <div className="page-enter"><PageHeader eyebrow={t('REGISTRU / CLIENȚI')} title={t('Clienți')} description={`${list.length} ${t('clienți activi în baza atelierului.')}`} action={<div className="page-header-actions"><button className="button button-secondary" onClick={exportCsv} data-testid="button-export-customers"><Download size={16} />{t('Exportă CSV')}</button><button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-customer"><Plus size={17} />{t('Client nou')}</button></div>} /><div className="toolbar surface"><div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Caută după nume, telefon sau email...')} data-testid="input-search-customers" /></div><div className="registry-summary"><UsersRound size={16} /> <strong>{list.reduce((sum, c) => sum + c.vehicleCount, 0)}</strong> {t('autovehicule asociate')}</div></div>{query.isLoading ? <LoadingPanel rows={5} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : list.length === 0 ? <EmptyPanel title={t('Niciun client găsit')} description={t('Adaugă primul client pentru a începe registrul.')} action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-customer"><Plus size={16} />{t('Adaugă client')}</button>} /> : <div className="customer-grid">{list.map(c => <div className="surface customer-tile" key={c.id} data-testid={`card-customer-${c.id}`}><div className="customer-tile-top"><div className="avatar avatar-amber avatar-large">{c.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><div className="customer-menu"><button className="icon-button" onClick={() => setMenuId(menuId === c.id ? null : c.id)} aria-label={t('Opțiuni client')} aria-expanded={menuId === c.id} data-testid={`button-customer-menu-${c.id}`}><MoreHorizontal size={18} /></button>{menuId === c.id && <div className="customer-menu-panel surface" role="menu"><button type="button" role="menuitem" onClick={() => downloadHistory(c)} data-testid={`button-export-customer-${c.id}`}><Download size={14} />{t('Descarcă istoric și poze')}</button><button type="button" role="menuitem" onClick={() => { setEditTarget(c); setMenuId(null); }} data-testid={`button-edit-customer-${c.id}`}><Pencil size={14} />{t('Editează')}</button><button type="button" role="menuitem" className="danger" onClick={() => { setDeleteTarget(c); setMenuId(null); }} data-testid={`button-delete-customer-${c.id}`}><Trash2 size={14} />{t('Șterge')}</button></div>}</div></div><h2>{c.name}</h2>{exportingId === c.id && <p className="settings-note" data-testid={`text-exporting-${c.id}`}>{t('Se pregătește arhiva cu istoricul și pozele…')}</p>}<div className="customer-contact"><span><Phone size={14} />{c.phone}</span><span><CreditCard size={14} />{c.email || t('Fără email')}</span></div><div className="customer-tile-foot"><span><CarFront size={15} />{c.vehicleCount} {t(c.vehicleCount === 1 ? 'autovehicul' : 'autovehicule')}</span><button type="button" className="text-link" onClick={() => copyShareLink(c.id)} data-testid={`button-copy-portal-${c.id}`}>{copiedId === c.id ? <><Check size={14} />{t('Copiat')}</> : <><Link2 size={14} />{t('Link client')}</>}</button><Link href={`/vehicles?customer=${c.id}`} className="text-link" data-testid={`link-customer-vehicles-${c.id}`}>{t('Vezi fișe')} <ArrowRight size={14} /></Link></div></div>)}</div>}{modal && <CustomerForm onClose={() => setModal(false)} onSaved={() => setModal(false)} />}{editTarget && <CustomerForm customer={editTarget} onClose={() => setEditTarget(null)} onSaved={() => setEditTarget(null)} />}{deleteTarget && <Modal eyebrow={t('ACȚIUNE IREVERSIBILĂ')} title={t('Ștergi acest client?')} onClose={() => setDeleteTarget(null)}><p className="modal-copy"><strong>{deleteTarget.name}</strong> {deleteTarget.vehicleCount > 0 ? `${t('va fi eliminat împreună cu')} ${deleteTarget.vehicleCount} ${t(deleteTarget.vehicleCount === 1 ? 'autovehicul' : 'autovehicule')} ${t('și tot istoricul lor (vizite, devize, facturi, programări).')}` : t('va fi eliminat din registru.')}</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete-customer">{t('Anulează')}</button><button className="button button-danger" onClick={confirmDelete} disabled={remove.isPending} data-testid="button-confirm-delete-customer">{remove.isPending ? t('Se șterge...') : t('Șterge clientul')}</button></div></Modal>}</div>;
}

function ServiceVisits() {
  const { t, formatMoney, formatDate } = useSettings();
  const query = useListServiceVisits({ query: { queryKey: getListServiceVisitsQueryKey() } }); const vehicles = useListVehicles(undefined, { query: { queryKey: getListVehiclesQueryKey() } }); const technicians = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } }); const [modal, setModal] = useState(false); const [status, setStatus] = useState('all'); const [photosVisit, setPhotosVisit] = useState<ServiceVisit | null>(null); const [detailVisitId, setDetailVisitId] = useState<number | null>(null); const list = (query.data || []).filter(v => status === 'all' || v.status === status); const detailVisit = detailVisitId != null ? (query.data || []).find(v => v.id === detailVisitId) ?? null : null;
  const exportCsv = () => downloadCsv(
    'istoric-service.csv',
    [t('Data'), t('Autovehicul'), t('Client'), t('Tehnician'), t('Lucrare'), t('Status'), t('Total')],
    list.map(v => [formatDate(v.date), v.vehicleLabel, v.customerName, v.technicianName || '', v.issue, t(statusLabels[v.status] || v.status), v.total]),
  );
  return <div className="page-enter"><PageHeader eyebrow={t('REGISTRU / SERVICE')} title={t('Istoric service')} description={t('Fiecare lucrare, păstrată lângă povestea autovehiculului.')} action={<div className="page-header-actions"><button className="button button-secondary" onClick={exportCsv} data-testid="button-export-visits"><Download size={16} />{t('Exportă CSV')}</button><button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-visit"><Plus size={17} />{t('Vizită nouă')}</button></div>} /><div className="toolbar surface"><div className="filter-wrap"><span>{t('Arată:')}</span>{['all', ...statusOrder].map(s => <button key={s} className={`filter-button ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)} data-testid={`filter-visit-${s}`}>{s === 'all' ? t('Toate vizitele') : t(statusLabels[s])}</button>)}</div><div className="registry-summary"><ClipboardList size={16} /><strong>{list.length}</strong> {t('înregistrări')}</div></div>{query.isLoading ? <LoadingPanel rows={6} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : list.length === 0 ? <EmptyPanel title={t('Istoricul este gol')} description={t('Înregistrează o vizită nouă pentru a păstra lucrările aproape.')} action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-visit"><Plus size={16} />{t('Vizită nouă')}</button>} /> : <div className="surface table-wrap"><table className="data-table visits-table"><thead><tr><th>{t('Data')}</th><th>{t('Autovehicul')}</th><th>{t('Client')}</th><th>{t('Tehnician')}</th><th>{t('Lucrare')}</th><th>{t('Status')}</th><th>{t('Total')}</th><th /></tr></thead><tbody>{list.map(v => <tr key={v.id} data-testid={`row-service-visit-${v.id}`}><td className="mono">{formatDate(v.date)}</td><td><Link href={`/vehicles/${v.vehicleId}`} className="table-car-link" data-testid={`link-visit-vehicle-${v.id}`}><CarFront size={16} />{v.vehicleLabel}</Link></td><td>{v.customerName}</td><td>{v.technicianName || '—'}</td><td className="issue-cell">{v.issue}</td><td><StatusBadge status={v.status} /></td><td><strong>{formatMoney(v.total)}</strong></td><td><div className="row-actions"><button className="table-action" title={t('Detalii / checklist')} onClick={() => setDetailVisitId(v.id)} data-testid={`button-visit-detail-${v.id}`}><ClipboardList size={16} /></button><button className="table-action" title={t('Poze vizită')} onClick={() => setPhotosVisit(v)} data-testid={`button-visit-photos-${v.id}`}><Camera size={16} /></button><Link href={`/vehicles/${v.vehicleId}`} className="table-action" data-testid={`button-open-visit-${v.id}`}><ArrowRight size={16} /></Link></div></td></tr>)}</tbody></table></div>}{modal && vehicles.data && <VisitForm vehicles={vehicles.data} technicians={technicians.data || []} onClose={() => setModal(false)} onSaved={() => setModal(false)} />}{photosVisit && <VisitPhotosModal visit={photosVisit} onClose={() => setPhotosVisit(null)} />}{detailVisit && <VisitDetailModal visit={detailVisit} technicians={technicians.data || []} onClose={() => setDetailVisitId(null)} />}</div>;
}

function stripBase(path: string) {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

function PublicLanding() {
  return <main className="auth-landing noise">
    <section className="auth-landing-card">
      <div className="auth-brand"><IconMark /><div><strong>Tuscia Motors</strong><small>SERVICE AUTO</small></div></div>
      <p className="eyebrow">TUSCIA MOTORS / WORKSHOP 01</p>
      <h1>Ține atelierul sub control.</h1>
      <p className="auth-lead">Clienți, autovehicule, lucrări, devize și facturi — organizate într-un singur loc.</p>
      <div className="auth-actions">
        <Link href="/sign-in" className="button button-primary" data-testid="link-sign-in">Intră în cont <ArrowRight size={16} /></Link>
        <Link href="/sign-up" className="button button-secondary" data-testid="link-sign-up">Creează cont</Link>
      </div>
      <div className="auth-feature-row"><span><Check size={14} /> Istoric service</span><span><Check size={14} /> Devize & facturi</span><span><Check size={14} /> Acces securizat</span></div>
    </section>
  </main>;
}

function SignInPage() {
  return <div className="auth-page"><div className="auth-page-brand"><IconMark /><span>Tuscia Motors <small>SERVICE AUTO</small></span></div><SignIn appearance={authPageAppearance} routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div>;
}

function SignUpPage() {
  return <div className="auth-page"><div className="auth-page-brand"><IconMark /><span>Tuscia Motors <small>SERVICE AUTO</small></span></div><SignUp appearance={authPageAppearance} routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>;
}

function HomeRoute() {
  return <><Show when="signed-in"><Redirect to="/user-portal" /></Show><Show when="signed-out"><PublicLanding /></Show></>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener]);

  return null;
}

function Protected({ area, component: Component }: { area: PermissionArea; component: React.ComponentType }) {
  const { t } = useSettings();
  const { can, isLoaded } = usePermissions();
  if (!isLoaded) return <LoadingPanel rows={4} />;
  if (!can(area)) {
    return <div className="page-enter"><div className="empty-panel" data-testid="no-access"><div className="empty-icon danger"><ShieldCheck size={22} /></div><h3>{t('Acces restricționat')}</h3><p>{t('Nu ai permisiunea de a vedea această pagină. Contactează administratorul atelierului dacă ai nevoie de acces.')}</p></div></div>;
  }
  return <Component />;
}

function DisabledGate({ children }: { children: React.ReactNode }) {
  const { isDisabled } = usePermissions();
  const { t } = useSettings();
  const { signOut } = useClerk();
  if (!isDisabled) return <>{children}</>;
  return <div className="auth-page"><div className="auth-page-brand"><IconMark /><span>Tuscia Motors <small>SERVICE AUTO</small></span></div><div className="empty-panel surface" data-testid="account-disabled" style={{ maxWidth: 460, margin: '80px auto' }}><div className="empty-icon danger"><ShieldCheck size={22} /></div><h3>{t('Contul tău a fost dezactivat')}</h3><p>{t('Administratorul atelierului ți-a oprit accesul. Dacă e o greșeală, vorbește cu el.')}</p><button className="button button-secondary" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-disabled-logout">{t('Ieșire din cont')}</button></div></div>;
}

function AuthenticatedRouter() {
  const [location] = useLocation();
  const { isLoaded, isSignedIn } = useUser();
  if (!isLoaded) return <div className="auth-loading">Se verifică sesiunea...</div>;
  if (!isSignedIn) return <Redirect to="/" />;
  return <DisabledGate><ErrorBoundary resetKey={location}><Shell><Switch>
    <Route path="/user-portal" component={() => <Protected area="dashboard" component={Dashboard} />} />
    <Route path="/vehicles" component={() => <Protected area="vehicles" component={Vehicles} />} />
    <Route path="/vehicles/:id" component={() => <Protected area="vehicles" component={VehicleDetail} />} />
    <Route path="/customers" component={() => <Protected area="customers" component={Customers} />} />
    <Route path="/technicians" component={() => <Protected area="technicians" component={Technicians} />} />
    <Route path="/appointments" component={() => <Protected area="appointments" component={Appointments} />} />
    <Route path="/service-visits" component={() => <Protected area="serviceVisits" component={ServiceVisits} />} />
    <Route path="/inventory" component={() => <Protected area="inventory" component={Inventory} />} />
    <Route path="/tires" component={() => <Protected area="inventory" component={Tires} />} />
    <Route path="/estimates" component={() => <Protected area="billing" component={Estimates} />} />
    <Route path="/reports" component={() => <Protected area="reports" component={Reports} />} />
    <Route path="/settings" component={() => <Protected area="settings" component={SettingsPage} />} />
    <Route path="/team" component={() => <Protected area="team" component={Team} />} />
    <Route path="/activity-log" component={() => <Protected area="reports" component={ActivityLog} />} />
    <Route component={NotFound} />
  </Switch></Shell></ErrorBoundary></DisabledGate>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    localization={{
      signIn: { start: { title: 'Intră în cont', subtitle: 'Accesează spațiul de lucru al atelierului.' } },
      signUp: { start: { title: 'Creează contul atelierului', subtitle: 'Configurează accesul pentru echipa ta.' } },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <PermissionsProvider>
          <ClerkQueryClientCacheInvalidator />
          <Switch>
            <Route path="/" component={HomeRoute} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route path="/portal/:token" component={PublicPortal} />
            <Route component={AuthenticatedRouter} />
          </Switch>
        </PermissionsProvider>
      </SettingsProvider>
    </QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  return <WouterRouter base={basePath}><ClerkProviderWithRoutes /></WouterRouter>;
}
export default App;
