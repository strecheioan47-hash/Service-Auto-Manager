import { useEffect, useMemo, useRef, useState } from 'react';
import type * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClerkProvider, Show, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { publishableKeyFromHost } from '@clerk/react/internal';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Bell, CalendarDays, CarFront, Check, ChevronDown,
  CircleDollarSign, ClipboardList, Clock3, CreditCard, Edit3, Gauge, LayoutDashboard,
  Menu, MoreHorizontal, Phone, Plus, Search, Settings2, Trash2, UserRound, UsersRound, Wrench, X
} from 'lucide-react';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import {
  getGetDashboardQueryKey, getGetVehicleQueryKey, getListCustomersQueryKey, getListServiceVisitsQueryKey,
  getListVehiclesQueryKey, useCreateCustomer, useCreateServiceVisit, useCreateVehicle, useDeleteVehicle,
  useGetDashboard, useGetVehicle, useListCustomers, useListServiceVisits, useListVehicles, useUpdateVehicle
} from '@workspace/api-client-react';
import type {
  Customer, CustomerInput, ServiceVisit, ServiceVisitInput, Vehicle, VehicleInput, VehicleStatus
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import NotFound from '@/pages/not-found';
import Estimates from '@/pages/estimates';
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
    fontFamily: 'DM Sans, sans-serif',
    borderRadius: '0.5rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-2xl w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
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
const statusLabels: Record<string, string> = {
  in_service: 'În lucru', ready: 'Gata de ridicare', waiting_parts: 'Așteaptă piese', completed: 'Finalizat'
};
const statusTone: Record<string, string> = {
  in_service: 'status-orange', ready: 'status-green', waiting_parts: 'status-blue', completed: 'status-slate'
};
const money = (value: number) => `${new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(value)} lei`;
const dateLabel = (value: string | null | undefined) => value ? new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '—';
const vehicleLabel = (v: Pick<Vehicle, 'make' | 'model' | 'year'>) => `${v.make} ${v.model} · ${v.year}`;

function StatusBadge({ status }: { status: string }) {
  return <span data-testid={`status-${status}`} className={`status-badge ${statusTone[status] || 'status-slate'}`}><span className="status-dot" />{statusLabels[status] || status}</span>;
}

function IconMark() {
  return <div className="brand-mark" aria-hidden="true"><span>S</span><div className="brand-wheel" /></div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useUser();
  const { openUserProfile, signOut } = useClerk();
  const displayName = user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Administrator';
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const nav = [
    { href: '/', label: 'Panou de control', icon: LayoutDashboard },
    { href: '/vehicles', label: 'Autovehicule', icon: CarFront },
    { href: '/customers', label: 'Clienți', icon: UsersRound },
    { href: '/service-visits', label: 'Istoric service', icon: ClipboardList },
    { href: '/estimates', label: 'Devize & facturi', icon: CreditCard },
  ];
  return <div className="app-shell noise">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><IconMark /><div><strong>Tuscia Motors</strong><small>SERVICE AUTO</small></div></div>
      <div className="shop-status"><span className="live-pip" /> Atelier deschis <span className="shop-time">08:00—18:00</span></div>
      <nav className="main-nav" aria-label="Navigare principală">
        <p className="nav-kicker">WORKSHOP / 01</p>
        {nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`link-${label}`} className={`nav-link ${location === href ? 'active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{href === '/' && <span className="nav-pulse" />}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-rule" />
        <button className="nav-link muted-link" data-testid="button-settings"><Settings2 size={18} /><span>Setări atelier</span></button>
         <div className="profile-mini">
           <button className="profile-trigger" type="button" onClick={() => openUserProfile()} data-testid="button-account-profile" aria-label="Deschide contul">
             <span className="avatar avatar-amber">{initials}</span>
             <span><strong>{displayName}</strong><small>Cont atelier</small></span>
           </button>
           <button className="profile-logout" type="button" onClick={() => signOut({ redirectUrl: basePath || '/' })} title="Ieșire din cont" aria-label="Ieșire din cont" data-testid="button-logout"><MoreHorizontal size={17} /></button>
         </div>
      </div>
    </aside>
    <div className="main-column">
       <header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} data-testid="button-mobile-menu"><Menu size={20} /></button><div className="breadcrumb"><span>Tuscia Motors</span><span className="slash">/</span><strong>{location === '/user-portal' ? 'Panou de control' : location.startsWith('/vehicles') ? 'Autovehicule' : location.startsWith('/customers') ? 'Clienți' : location.startsWith('/estimates') ? 'Devize & facturi' : 'Istoric service'}</strong></div><div className="top-actions"><div className="top-date"><CalendarDays size={15} /> Joi, 24 octombrie 2024</div><button className="icon-button" title="Notificări" data-testid="button-notifications"><Bell size={18} /><span className="notification-dot" /></button><div className="top-avatar avatar">{initials}</div></div></header>
      <main className="page-wrap">{children}</main>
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
  return <div className="empty-panel" data-testid="error-state"><div className="empty-icon danger"><AlertTriangle size={22} /></div><h3>Nu am putut încărca datele</h3><p>Verifică conexiunea cu serverul și încearcă din nou.</p><button className="button button-secondary" onClick={onRetry} data-testid="button-retry">Reîncearcă</button></div>;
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
function AutocompleteInput({ value, onChange, options, placeholder, testId }: { value: string; onChange: (value: string) => void; options: string[]; placeholder?: string; testId?: string }) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const list = q ? options.filter(o => o.toLowerCase().includes(q)) : options;
    return list.slice(0, 200);
  }, [value, options]);
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => { if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);
  const pick = (opt: string) => { onChange(opt); setOpen(false); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || filtered.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlight(h => Math.min(h + 1, filtered.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(h => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { if (filtered[highlight]) { e.preventDefault(); pick(filtered[highlight]); } }
    else if (e.key === 'Escape') { setOpen(false); }
  };
  return <div className="autocomplete" ref={containerRef}>
    <TextInput value={value} onChange={e => { onChange(e.target.value); setOpen(true); setHighlight(0); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown} placeholder={placeholder} autoComplete="off" data-testid={testId} />
    {open && filtered.length > 0 && <ul className="autocomplete-list" role="listbox">{filtered.map((opt, i) => <li key={opt} role="option" aria-selected={i === highlight} className={`autocomplete-option ${i === highlight ? 'active' : ''}`} onMouseDown={e => { e.preventDefault(); pick(opt); }} onMouseEnter={() => setHighlight(i)}>{opt}</li>)}</ul>}
  </div>;
}

function VehicleForm({ vehicle, customers, onClose, onSaved }: { vehicle?: Vehicle; customers: Customer[]; onClose: () => void; onSaved: () => void }) {
  const create = useCreateVehicle(); const update = useUpdateVehicle();
  const [form, setForm] = useState<VehicleInput>({
    customerId: vehicle?.customerId || customers[0]?.id || 0, make: vehicle?.make || '', model: vehicle?.model || '',
    year: vehicle?.year || new Date().getFullYear(), plate: vehicle?.plate || '', vin: vehicle?.vin || '',
    mileage: vehicle?.mileage || 0, fuel: vehicle?.fuel || 'Benzină', status: vehicle?.status || 'in_service',
    issue: vehicle?.issue || '', estimatedCost: vehicle?.estimatedCost || 0
  });
  const [error, setError] = useState('');
  const set = (key: keyof VehicleInput, value: string) => setForm(prev => ({ ...prev, [key]: ['customerId', 'year', 'mileage', 'estimatedCost'].includes(key) ? Number(value) : value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault(); if (!form.customerId || !form.make || !form.model || !form.plate || !form.vin) { setError('Completează câmpurile obligatorii.'); return; }
    const done = () => { queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); onSaved(); };
    if (vehicle) update.mutate({ id: vehicle.id, data: form }, { onSuccess: done, onError: () => setError('Salvarea a eșuat. Încearcă din nou.') });
    else create.mutate({ data: form }, { onSuccess: done, onError: () => setError('Adăugarea a eșuat. Încearcă din nou.') });
  };
  const pending = create.isPending || update.isPending;
  return <Modal eyebrow={vehicle ? 'ACTUALIZARE FIȘĂ' : 'REGISTRU AUTO'} title={vehicle ? 'Editează autovehicul' : 'Adaugă autovehicul'} onClose={onClose}>
    <form onSubmit={submit}><div className="form-grid">
      <Field label="Client *"><SelectInput value={form.customerId} onChange={e => set('customerId', e.target.value)} data-testid="select-vehicle-customer"><option value={0}>Selectează clientul</option>{customers.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</SelectInput></Field>
      <Field label="Marcă *"><AutocompleteInput value={form.make} onChange={v => set('make', v)} options={vehicleMakes} placeholder="ex. Volkswagen" testId="input-vehicle-make" /></Field>
      <Field label="Model *"><AutocompleteInput value={form.model} onChange={v => set('model', v)} options={getVehicleModels(form.make)} placeholder="ex. Golf" testId="input-vehicle-model" /></Field>
      <Field label="An fabricație"><TextInput type="number" value={form.year} onChange={e => set('year', e.target.value)} data-testid="input-vehicle-year" /></Field>
      <Field label="Număr înmatriculare *"><TextInput value={form.plate} onChange={e => set('plate', e.target.value.toUpperCase())} placeholder="B 42 SAM" data-testid="input-vehicle-plate" /></Field>
      <Field label="VIN *"><TextInput value={form.vin} onChange={e => set('vin', e.target.value.toUpperCase())} placeholder="17 caractere" data-testid="input-vehicle-vin" /></Field>
      <Field label="Kilometraj"><TextInput type="number" value={form.mileage} onChange={e => set('mileage', e.target.value)} data-testid="input-vehicle-mileage" /></Field>
      <Field label="Combustibil"><SelectInput value={form.fuel} onChange={e => set('fuel', e.target.value)} data-testid="select-vehicle-fuel"><option>Benzină</option><option>Motorină</option><option>Hibrid</option><option>Electric</option><option>GPL</option></SelectInput></Field>
      <Field label="Status"><SelectInput value={form.status} onChange={e => set('status', e.target.value)} data-testid="select-vehicle-status"><option value="in_service">În lucru</option><option value="ready">Gata de ridicare</option><option value="waiting_parts">Așteaptă piese</option><option value="completed">Finalizat</option></SelectInput></Field>
      <Field label="Cost estimat (lei)"><TextInput type="number" value={form.estimatedCost} onChange={e => set('estimatedCost', e.target.value)} data-testid="input-vehicle-cost" /></Field>
      <Field label="Problemă raportată" wide><textarea value={form.issue || ''} onChange={e => set('issue', e.target.value)} className="text-input textarea" placeholder="Descrie pe scurt problema..." data-testid="textarea-vehicle-issue" /></Field>
    </div>{error && <p className="form-error" data-testid="text-form-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-vehicle">Anulează</button><button className="button button-primary" disabled={pending} data-testid="button-save-vehicle">{pending ? 'Se salvează...' : vehicle ? 'Salvează modificările' : 'Adaugă în registru'}<ArrowRight size={16} /></button></div></form>
  </Modal>;
}

function CustomerForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const create = useCreateCustomer(); const [form, setForm] = useState<CustomerInput>({ name: '', phone: '', email: '' }); const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!form.name || !form.phone) { setError('Numele și telefonul sunt obligatorii.'); return; } create.mutate({ data: form }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListCustomersQueryKey() }); onSaved(); }, onError: () => setError('Adăugarea a eșuat. Încearcă din nou.') }); };
  return <Modal eyebrow="REGISTRU CLIENȚI" title="Client nou" onClose={onClose}><form onSubmit={submit}><div className="form-grid"><Field label="Nume complet *"><TextInput autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="ex. Mihai Popescu" data-testid="input-customer-name" /></Field><Field label="Telefon *"><TextInput value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="07xx xxx xxx" data-testid="input-customer-phone" /></Field><Field label="Email"><TextInput type="email" value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="mihai@email.ro" data-testid="input-customer-email" /></Field></div>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-customer">Anulează</button><button className="button button-primary" disabled={create.isPending} data-testid="button-save-customer">{create.isPending ? 'Se salvează...' : 'Adaugă client'}<ArrowRight size={16} /></button></div></form></Modal>;
}

function VisitForm({ vehicles, onClose, onSaved }: { vehicles: Vehicle[]; onClose: () => void; onSaved: () => void }) {
  const create = useCreateServiceVisit(); const [form, setForm] = useState<ServiceVisitInput>({ vehicleId: vehicles[0]?.id || 0, issue: '', status: 'in_service', date: new Date().toISOString().slice(0, 10), total: 0 }); const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!form.vehicleId || !form.issue) { setError('Selectează un autovehicul și descrie lucrarea.'); return; } create.mutate({ data: form }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListServiceVisitsQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); onSaved(); }, onError: () => setError('Salvarea a eșuat. Încearcă din nou.') }); };
  return <Modal eyebrow="FIȘĂ DE SERVICE" title="Vizită nouă" onClose={onClose}><form onSubmit={submit}><div className="form-grid"><Field label="Autovehicul *" wide><SelectInput value={form.vehicleId} onChange={e => setForm({ ...form, vehicleId: Number(e.target.value) })} data-testid="select-visit-vehicle"><option value={0}>Selectează autovehiculul</option>{vehicles.map(v => <option value={v.id} key={v.id}>{vehicleLabel(v)} · {v.plate}</option>)}</SelectInput></Field><Field label="Data"><TextInput type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} data-testid="input-visit-date" /></Field><Field label="Status"><SelectInput value={form.status} onChange={e => setForm({ ...form, status: e.target.value as ServiceVisitInput['status'] })} data-testid="select-visit-status"><option value="in_service">În lucru</option><option value="ready">Gata de ridicare</option><option value="waiting_parts">Așteaptă piese</option><option value="completed">Finalizat</option></SelectInput></Field><Field label="Total (lei)"><TextInput type="number" value={form.total} onChange={e => setForm({ ...form, total: Number(e.target.value) })} data-testid="input-visit-total" /></Field><Field label="Lucrare / problemă *" wide><textarea value={form.issue} onChange={e => setForm({ ...form, issue: e.target.value })} className="text-input textarea" placeholder="ex. Revizie completă, schimb ulei și filtre..." data-testid="textarea-visit-issue" /></Field></div>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-visit">Anulează</button><button className="button button-primary" disabled={create.isPending} data-testid="button-save-visit">{create.isPending ? 'Se salvează...' : 'Salvează vizita'}<ArrowRight size={16} /></button></div></form></Modal>;
}

function Dashboard() {
  const dashboard = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } }); const [location, setLocation] = useLocation();
  if (dashboard.isLoading) return <><PageHeader eyebrow="TUSCIA MOTORS / 24 OCT" title="Panou de control" description="Imaginea de ansamblu a atelierului, într-un singur loc." /><LoadingPanel rows={5} /></>;
  if (dashboard.isError || !dashboard.data) return <ErrorPanel onRetry={() => dashboard.refetch()} />;
  const d = dashboard.data;
  return <div className="page-enter"><PageHeader eyebrow="TUSCIA MOTORS / 24 OCT" title="Panou de control" description="Imaginea de ansamblu a atelierului, într-un singur loc." action={<Link href="/vehicles" className="button button-primary" data-testid="link-dashboard-add-vehicle"><Plus size={17} />Adaugă autovehicul</Link>} />
    <section className="metric-grid">
      <Metric label="Autovehicule în registru" value={d.totalVehicles} detail="total activ" icon={<CarFront />} accent="amber" />
      <Metric label="În lucru acum" value={d.inService} detail="pe elevator / stand" icon={<Wrench />} accent="orange" />
      <Metric label="Gata de ridicare" value={d.readyForPickup} detail="clienți de contactat" icon={<Check />} accent="teal" />
      <Metric label="Probleme deschise" value={d.openIssues} detail="necesită atenție" icon={<AlertTriangle />} accent="red" />
    </section>
    <div className="dashboard-grid">
      <section className="surface attention-card"><div className="section-head"><div><p className="eyebrow">FLUX DE LUCRU</p><h2>Ce se întâmplă în atelier</h2></div><Link href="/vehicles" className="text-link" data-testid="link-view-all-vehicles">Vezi toate <ArrowRight size={15} /></Link></div><div className="flow-list"><FlowRow label="În lucru" count={d.inService} pct={Math.min(100, d.inService * 18 + 8)} tone="orange" /><FlowRow label="Gata de ridicare" count={d.readyForPickup} pct={Math.min(100, d.readyForPickup * 18 + 4)} tone="teal" /><FlowRow label="Așteaptă piese" count={Math.max(0, d.totalVehicles - d.inService - d.readyForPickup)} pct={38} tone="blue" /></div><div className="revenue-strip"><div><span>Încasări luna aceasta</span><strong>{money(d.monthlyRevenue)}</strong></div><div className="revenue-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><span className="trend-up">+12,4% <small>vs. luna trecută</small></span></div></section>
      <section className="surface visits-card"><div className="section-head"><div><p className="eyebrow">ACTIVITATE RECENTĂ</p><h2>Ultimele vizite</h2></div><Link href="/service-visits" className="text-link" data-testid="link-view-all-visits">Istoric complet <ArrowRight size={15} /></Link></div>{d.recentVisits.length === 0 ? <EmptyPanel title="Nicio vizită încă" description="Vizitele finalizate vor apărea aici." /> : <div className="visit-list">{d.recentVisits.slice(0, 5).map(v => <VisitRow visit={v} key={v.id} onClick={() => setLocation(`/vehicles/${v.vehicleId}`)} />)}</div>}</section>
    </div>
    <section className="quick-note blueprint-grid"><div className="quick-note-icon"><Gauge size={20} /></div><div><p className="eyebrow">SUGESTIE DE TURĂ</p><h3>Ține istoricul aproape de elevator</h3><p>Deschide o fișă de vehicul ca să vezi imediat problema raportată, VIN-ul și lucrările trecute.</p></div><Link href="/vehicles" className="button button-dark" data-testid="link-quick-vehicles">Deschide registrul <ArrowRight size={16} /></Link></section>
  </div>;
}
function Metric({ label, value, detail, icon, accent }: { label: string; value: number; detail: string; icon: React.ReactNode; accent: string }) {
  return <div className={`metric-card metric-${accent}`} data-testid={`metric-${accent}`}><div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div><strong>{value}</strong><small>{detail}</small><div className="metric-line" /></div>;
}
function FlowRow({ label, count, pct, tone }: { label: string; count: number; pct: number; tone: string }) { return <div className="flow-row"><div className={`flow-marker ${tone}`} /><span>{label}</span><strong>{count}</strong><div className="flow-track"><i className={tone} style={{ width: `${pct}%` }} /></div><span className="flow-pct">{pct}%</span></div>; }
function VisitRow({ visit, onClick }: { visit: ServiceVisit; onClick?: () => void }) { return <button className="visit-row" onClick={onClick} data-testid={`row-visit-${visit.id}`}><div className="visit-date">{dateLabel(visit.date)}<span>{visit.customerName}</span></div><div className="visit-car"><strong>{visit.vehicleLabel}</strong><span>{visit.issue}</span></div><StatusBadge status={visit.status} /><strong className="visit-total">{money(visit.total)}</strong><ArrowRight className="row-arrow" size={16} /></button>; }

function Vehicles() {
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('all'); const [modal, setModal] = useState<'create' | Vehicle | null>(null); const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const params = useMemo(() => ({ search: search || undefined, status: status === 'all' ? undefined : status as 'in_service' | 'ready' | 'waiting_parts' | 'completed' }), [search, status]);
  const query = useListVehicles(params, { query: { queryKey: getListVehiclesQueryKey(params) } }); const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const remove = useDeleteVehicle();
  const vehicles = query.data || [];
  const doDelete = () => { if (!deleteTarget) return; remove.mutate({ id: deleteTarget.id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); setDeleteTarget(null); } }); };
  return <div className="page-enter"><PageHeader eyebrow="REGISTRU / AUTOVEHICULE" title="Autovehicule" description={`${vehicles.length} fișe înregistrate în atelier.`} action={<button className="button button-primary" onClick={() => setModal('create')} data-testid="button-add-vehicle"><Plus size={17} />Adaugă autovehicul</button>} />
    <div className="toolbar surface"><div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Caută după număr, VIN, client..." data-testid="input-search-vehicles" /></div><div className="filter-wrap"><span>Filtrează:</span>{['all', 'in_service', 'ready', 'waiting_parts', 'completed'].map(s => <button key={s} className={`filter-button ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)} data-testid={`filter-vehicle-${s}`}>{s === 'all' ? 'Toate' : statusLabels[s]}</button>)}</div></div>
    {query.isLoading ? <LoadingPanel rows={6} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : vehicles.length === 0 ? <EmptyPanel title="Niciun autovehicul găsit" description={search ? 'Încearcă o altă căutare sau adaugă o fișă nouă.' : 'Registrul este gol. Adaugă primul autovehicul al atelierului.'} action={<button className="button button-primary" onClick={() => setModal('create')} data-testid="button-empty-add-vehicle"><Plus size={16} />Adaugă autovehicul</button>} /> : <div className="surface table-wrap"><table className="data-table"><thead><tr><th>Autovehicul</th><th>Client</th><th>Identificare</th><th>Status</th><th>Problemă</th><th>Cost estimat</th><th /></tr></thead><tbody>{vehicles.map(v => <tr key={v.id} data-testid={`row-vehicle-${v.id}`}><td><Link href={`/vehicles/${v.id}`} className="vehicle-cell" data-testid={`link-vehicle-${v.id}`}><div className="car-avatar"><CarFront size={18} /></div><div><strong>{v.make} {v.model}</strong><span>{v.year} · {v.plate}</span></div></Link></td><td><div className="person-cell"><div className="avatar avatar-sand">{v.customerName.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><span>{v.customerName}</span></div></td><td><span className="mono">{v.vin}</span><small className="table-sub">{new Intl.NumberFormat('ro-RO').format(v.mileage)} km</small></td><td><StatusBadge status={v.status} /></td><td><span className="issue-cell">{v.issue || 'Fără problemă notată'}</span></td><td><strong className="cost-cell">{money(v.estimatedCost)}</strong></td><td><div className="row-actions"><Link href={`/vehicles/${v.id}`} className="table-action" title="Deschide fișa" data-testid={`button-view-vehicle-${v.id}`}><ArrowRight size={16} /></Link><button className="table-action" title="Editează" onClick={() => setModal(v)} data-testid={`button-edit-vehicle-${v.id}`}><Edit3 size={16} /></button><button className="table-action danger-action" title="Șterge" onClick={() => setDeleteTarget(v)} data-testid={`button-delete-vehicle-${v.id}`}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>}
    {modal && customers.data && <VehicleForm vehicle={modal === 'create' ? undefined : modal} customers={customers.data} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
    {deleteTarget && <Modal eyebrow="ACȚIUNE IREVERSIBILĂ" title="Ștergi această fișă?" onClose={() => setDeleteTarget(null)}><p className="modal-copy">Fișa pentru <strong>{deleteTarget.make} {deleteTarget.model}</strong> și istoricul asociat vor fi eliminate din registru.</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-delete">Păstrează fișa</button><button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-delete">{remove.isPending ? 'Se șterge...' : 'Șterge definitiv'}<Trash2 size={16} /></button></div></Modal>}
  </div>;
}

function VehicleDetail() {
  const params = useParams<{ id: string }>(); const id = Number(params.id); const [modal, setModal] = useState(false); const [saved, setSaved] = useState(false);
  const vehicle = useGetVehicle(id, { query: { queryKey: getGetVehicleQueryKey(id) } }); const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const visits = useListServiceVisits({ query: { queryKey: getListServiceVisitsQueryKey() } }); const update = useUpdateVehicle();
  if (vehicle.isLoading) return <LoadingPanel rows={6} />; if (vehicle.isError || !vehicle.data) return <ErrorPanel onRetry={() => vehicle.refetch()} />;
  const v = vehicle.data; const history = (visits.data || []).filter(x => x.vehicleId === v.id);
  const changeStatus = (next: VehicleStatus) => update.mutate({ id: v.id, data: { status: next } }, { onSuccess: () => { queryClient.setQueryData(getGetVehicleQueryKey(v.id), (old: Vehicle | undefined) => old ? { ...old, status: next } : old); setSaved(true); setTimeout(() => setSaved(false), 2200); } });
  return <div className="page-enter"><Link href="/vehicles" className="back-link" data-testid="link-back-vehicles"><ArrowLeft size={16} />Înapoi la autovehicule</Link><div className="detail-head"><div><p className="eyebrow">FIȘĂ AUTOVEHICUL / #{String(v.id).padStart(4, '0')}</p><h1>{v.make} {v.model}</h1><div className="detail-meta"><span className="plate-chip">{v.plate}</span><span>{v.year}</span><span>·</span><span>{v.customerName}</span><StatusBadge status={v.status} /></div></div><div className="head-actions"><button className="button button-secondary" onClick={() => setModal(true)} data-testid="button-edit-detail"><Edit3 size={16} />Editează fișa</button><div className="status-menu"><select value={v.status} onChange={e => changeStatus(e.target.value as VehicleStatus)} data-testid="select-detail-status"><option value="in_service">În lucru</option><option value="ready">Gata de ridicare</option><option value="waiting_parts">Așteaptă piese</option><option value="completed">Finalizat</option></select><ChevronDown size={15} /></div></div></div>
    {saved && <div className="save-toast" data-testid="status-save-success"><Check size={16} />Status actualizat</div>}
    <div className="detail-layout"><div className="detail-main"><section className="surface vehicle-hero"><div className="vehicle-hero-top"><div className="large-car-avatar"><CarFront size={38} /></div><div><p className="eyebrow">IDENTITATE VEHICUL</p><h2>{v.make} {v.model}</h2><span className="mono">{v.vin}</span></div><div className="hero-cost"><span>Cost estimat</span><strong>{money(v.estimatedCost)}</strong></div></div><div className="spec-grid"><Spec label="Kilometraj" value={`${new Intl.NumberFormat('ro-RO').format(v.mileage)} km`} icon={<Gauge size={16} />} /><Spec label="Combustibil" value={v.fuel} icon={<CircleDollarSign size={16} />} /><Spec label="Ultima vizită" value={dateLabel(v.lastVisit)} icon={<CalendarDays size={16} />} /><Spec label="Client" value={v.customerName} icon={<UserRound size={16} />} /></div></section><section className="surface issue-card"><div className="section-head"><div><p className="eyebrow">NOTA MECANICULUI</p><h2>Problemă raportată</h2></div><span className="issue-priority">DESCHISĂ</span></div><p className="issue-large">{v.issue || 'Nu există o problemă notată pentru această fișă.'}</p></section><section className="surface"><div className="section-head"><div><p className="eyebrow">CRONOLOGIE</p><h2>Istoric service</h2></div><Link href="/service-visits" className="text-link" data-testid="link-detail-service-history">Vezi toate <ArrowRight size={15} /></Link></div>{history.length ? <div className="visit-list detail-visits">{history.map(x => <VisitRow visit={x} key={x.id} />)}</div> : <EmptyPanel title="Nicio vizită înregistrată" description="Adaugă prima lucrare pentru acest autovehicul din Istoric service." />}</section></div><aside className="detail-side"><section className="surface customer-card"><p className="eyebrow">PROPRIETAR</p><div className="customer-profile"><div className="avatar avatar-large avatar-amber">{v.customerName.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><div><h3>{v.customerName}</h3><span>Client #{String(v.customerId).padStart(4, '0')}</span></div></div><div className="contact-line"><Phone size={15} /><span>Contact client</span><ArrowRight size={14} /></div></section><section className="surface info-card"><p className="eyebrow">REPER IDENTIFICARE</p><div className="info-row"><span>VIN</span><strong className="mono">{v.vin}</strong></div><div className="info-row"><span>Număr</span><strong>{v.plate}</strong></div><div className="info-row"><span>An</span><strong>{v.year}</strong></div></section></aside></div>{modal && customers.data && <VehicleForm vehicle={v} customers={customers.data} onClose={() => setModal(false)} onSaved={() => { setModal(false); vehicle.refetch(); }} />}</div>;
}
function Spec({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div className="spec"><div>{icon}<span>{label}</span></div><strong>{value}</strong></div>; }

function Customers() {
  const query = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } }); const [search, setSearch] = useState(''); const [modal, setModal] = useState(false); const list = (query.data || []).filter(c => `${c.name} ${c.phone} ${c.email || ''}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="page-enter"><PageHeader eyebrow="REGISTRU / CLIENȚI" title="Clienți" description={`${list.length} clienți activi în baza atelierului.`} action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-customer"><Plus size={17} />Client nou</button>} /><div className="toolbar surface"><div className="search-wrap"><Search size={17} /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Caută după nume, telefon sau email..." data-testid="input-search-customers" /></div><div className="registry-summary"><UsersRound size={16} /> <strong>{list.reduce((sum, c) => sum + c.vehicleCount, 0)}</strong> autovehicule asociate</div></div>{query.isLoading ? <LoadingPanel rows={5} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : list.length === 0 ? <EmptyPanel title="Niciun client găsit" description="Adaugă primul client pentru a începe registrul." action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-customer"><Plus size={16} />Adaugă client</button>} /> : <div className="customer-grid">{list.map(c => <div className="surface customer-tile" key={c.id} data-testid={`card-customer-${c.id}`}><div className="customer-tile-top"><div className="avatar avatar-amber avatar-large">{c.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</div><button className="icon-button" data-testid={`button-customer-menu-${c.id}`}><MoreHorizontal size={18} /></button></div><h2>{c.name}</h2><div className="customer-contact"><span><Phone size={14} />{c.phone}</span><span><CreditCard size={14} />{c.email || 'Fără email'}</span></div><div className="customer-tile-foot"><span><CarFront size={15} />{c.vehicleCount} {c.vehicleCount === 1 ? 'autovehicul' : 'autovehicule'}</span><Link href={`/vehicles?customer=${c.id}`} className="text-link" data-testid={`link-customer-vehicles-${c.id}`}>Vezi fișe <ArrowRight size={14} /></Link></div></div>)}</div>}{modal && <CustomerForm onClose={() => setModal(false)} onSaved={() => setModal(false)} />}</div>;
}

function ServiceVisits() {
  const query = useListServiceVisits({ query: { queryKey: getListServiceVisitsQueryKey() } }); const vehicles = useListVehicles(undefined, { query: { queryKey: getListVehiclesQueryKey() } }); const [modal, setModal] = useState(false); const [status, setStatus] = useState('all'); const list = (query.data || []).filter(v => status === 'all' || v.status === status);
  return <div className="page-enter"><PageHeader eyebrow="REGISTRU / SERVICE" title="Istoric service" description="Fiecare lucrare, păstrată lângă povestea autovehiculului." action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-visit"><Plus size={17} />Vizită nouă</button>} /><div className="toolbar surface"><div className="filter-wrap"><span>Arată:</span>{['all', 'in_service', 'ready', 'waiting_parts', 'completed'].map(s => <button key={s} className={`filter-button ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)} data-testid={`filter-visit-${s}`}>{s === 'all' ? 'Toate vizitele' : statusLabels[s]}</button>)}</div><div className="registry-summary"><ClipboardList size={16} /><strong>{list.length}</strong> înregistrări</div></div>{query.isLoading ? <LoadingPanel rows={6} /> : query.isError ? <ErrorPanel onRetry={() => query.refetch()} /> : list.length === 0 ? <EmptyPanel title="Istoricul este gol" description="Înregistrează o vizită nouă pentru a păstra lucrările aproape." action={<button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-visit"><Plus size={16} />Vizită nouă</button>} /> : <div className="surface table-wrap"><table className="data-table visits-table"><thead><tr><th>Data</th><th>Autovehicul</th><th>Client</th><th>Lucrare</th><th>Status</th><th>Total</th><th /></tr></thead><tbody>{list.map(v => <tr key={v.id} data-testid={`row-service-visit-${v.id}`}><td className="mono">{dateLabel(v.date)}</td><td><Link href={`/vehicles/${v.vehicleId}`} className="table-car-link" data-testid={`link-visit-vehicle-${v.id}`}><CarFront size={16} />{v.vehicleLabel}</Link></td><td>{v.customerName}</td><td className="issue-cell">{v.issue}</td><td><StatusBadge status={v.status} /></td><td><strong>{money(v.total)}</strong></td><td><Link href={`/vehicles/${v.vehicleId}`} className="table-action" data-testid={`button-open-visit-${v.id}`}><ArrowRight size={16} /></Link></td></tr>)}</tbody></table></div>}{modal && vehicles.data && <VisitForm vehicles={vehicles.data} onClose={() => setModal(false)} onSaved={() => setModal(false)} />}</div>;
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
  return <div className="auth-page"><div className="auth-page-brand"><IconMark /><span>Tuscia Motors <small>SERVICE AUTO</small></span></div><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div>;
}

function SignUpPage() {
  return <div className="auth-page"><div className="auth-page-brand"><IconMark /><span>Tuscia Motors <small>SERVICE AUTO</small></span></div><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>;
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

function AuthenticatedRouter() {
  const [location] = useLocation();
  const { isLoaded, isSignedIn } = useUser();
  if (!isLoaded) return <div className="auth-loading">Se verifică sesiunea...</div>;
  if (!isSignedIn) return <Redirect to="/" />;
  return <ErrorBoundary resetKey={location}><Shell><Switch><Route path="/user-portal" component={Dashboard} /><Route path="/vehicles" component={Vehicles} /><Route path="/vehicles/:id" component={VehicleDetail} /><Route path="/customers" component={Customers} /><Route path="/service-visits" component={ServiceVisits} /><Route path="/estimates" component={Estimates} /><Route component={NotFound} /></Switch></Shell></ErrorBoundary>;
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
      <ClerkQueryClientCacheInvalidator />
      <Switch>
        <Route path="/" component={HomeRoute} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route component={AuthenticatedRouter} />
      </Switch>
    </QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  return <WouterRouter base={basePath}><ClerkProviderWithRoutes /></WouterRouter>;
}
export default App;