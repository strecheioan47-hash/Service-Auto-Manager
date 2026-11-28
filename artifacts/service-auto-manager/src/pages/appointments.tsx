import { useMemo, useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, ChevronLeft, ChevronRight, LayoutList, Plus, Trash2, X } from 'lucide-react';
import {
  getGetDashboardQueryKey,
  getListAppointmentsQueryKey,
  getListCustomersQueryKey,
  getListTechniciansQueryKey,
  getListVehiclesQueryKey,
  useCreateAppointment,
  useDeleteAppointment,
  useListAppointments,
  useListCustomers,
  useListTechnicians,
  useListVehicles,
  useUpdateAppointment
} from '@workspace/api-client-react';
import type { Appointment, AppointmentInput, AppointmentStatus, Customer, Technician, Vehicle } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

export const appointmentStatusLabels: Record<string, string> = {
  scheduled: 'Programată',
  confirmed: 'Confirmată',
  completed: 'Finalizată',
  cancelled: 'Anulată',
  no_show: 'Neprezentare'
};

export const appointmentStatusTones: Record<string, string> = {
  scheduled: 'status-blue',
  confirmed: 'status-purple',
  completed: 'status-green',
  cancelled: 'status-slate',
  no_show: 'status-red'
};

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });

function AppointmentForm({
  customers,
  vehicles,
  technicians,
  onClose,
  onSaved
}: {
  customers: Customer[];
  vehicles: Vehicle[];
  technicians: Technician[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateAppointment();
  const [customerId, setCustomerId] = useState(customers[0]?.id || 0);
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [technicianId, setTechnicianId] = useState<number | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('09:00');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const customerVehicles = vehicles.filter((v) => v.customerId === customerId);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!customerId || !reason.trim()) {
      setError(t('Selectează clientul și descrie motivul programării.'));
      return;
    }
    const scheduledAt = new Date(`${date}T${time}:00`).toISOString();
    const data: AppointmentInput = {
      customerId,
      vehicleId,
      technicianId,
      scheduledAt,
      reason: reason.trim(),
      status: 'scheduled',
      notes: notes.trim() || null
    };
    create.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        onSaved();
      },
      onError: () => setError(t('Programarea nu a putut fi salvată. Încearcă din nou.'))
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-appointment-form">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('CALENDAR ATELIER')}</p>
          <h2>{t('Programare nouă')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-appointment"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field">
              <span>{t('Client *')}</span>
              <select className="text-input select-input" value={customerId} onChange={(e) => { setCustomerId(Number(e.target.value)); setVehicleId(null); }} data-testid="select-appointment-customer">
                <option value={0}>{t('Selectează clientul')}</option>
                {customers.map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Autovehicul')}</span>
              <select className="text-input select-input" value={vehicleId ?? ''} onChange={(e) => setVehicleId(e.target.value ? Number(e.target.value) : null)} data-testid="select-appointment-vehicle">
                <option value="">{t('Fără autovehicul asociat')}</option>
                {customerVehicles.map((v) => <option value={v.id} key={v.id}>{v.make} {v.model} · {v.plate}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Tehnician')}</span>
              <select className="text-input select-input" value={technicianId ?? ''} onChange={(e) => setTechnicianId(e.target.value ? Number(e.target.value) : null)} data-testid="select-appointment-technician">
                <option value="">{t('Neasignat')}</option>
                {technicians.map((tech) => <option value={tech.id} key={tech.id}>{tech.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('Data')}</span>
              <input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="input-appointment-date" />
            </label>
            <label className="field">
              <span>{t('Ora')}</span>
              <input className="text-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-appointment-time" />
            </label>
            <label className="field field-wide">
              <span>{t('Motiv *')}</span>
              <input className="text-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('ex. Revizie 60.000 km')} data-testid="input-appointment-reason" />
            </label>
            <label className="field field-wide">
              <span>{t('Notițe')}</span>
              <input className="text-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Opțional')} data-testid="input-appointment-notes" />
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-appointment-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-appointment">{t('Anulează')}</button>
            <button className="button button-primary" disabled={create.isPending} data-testid="button-save-appointment">
              {create.isPending ? t('Se salvează...') : t('Salvează programarea')}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Default visible range; widened to the workshop hours and to any appointment
// in the shown week, so nothing is ever placed outside the grid.
const CALENDAR_DEFAULT_START = 8;
const CALENDAR_DEFAULT_END = 19;
const hourOf = (time: string | undefined, fallback: number) => {
  const h = Number(time?.split(":")[0]);
  return Number.isFinite(h) ? h : fallback;
};
const CALENDAR_ROW_HEIGHT = 48;

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function CalendarView({
  appointments,
  weekStart,
  onShiftWeek,
  onOpen,
  intlLocale
}: {
  appointments: Appointment[];
  weekStart: Date;
  onShiftWeek: (days: number) => void;
  onOpen: (appointment: Appointment) => void;
  intlLocale: string;
}) {
  const { t, workshop } = useSettings();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
  const weekAppointments = appointments.filter((a) => days.some((day) => sameDay(new Date(a.scheduledAt), day)));
  const CALENDAR_HOUR_START = Math.min(
    CALENDAR_DEFAULT_START,
    hourOf(workshop?.openTime, CALENDAR_DEFAULT_START),
    ...weekAppointments.map((a) => new Date(a.scheduledAt).getHours()),
  );
  const closeTime = workshop?.closeTime;
  const closeHour = hourOf(closeTime, CALENDAR_DEFAULT_END) + (closeTime && !closeTime.endsWith(":00") ? 1 : 0);
  const CALENDAR_HOUR_END = Math.min(24, Math.max(
    CALENDAR_DEFAULT_END,
    closeHour,
    ...weekAppointments.map((a) => new Date(a.scheduledAt).getHours() + 1),
  ));
  const hours = Array.from({ length: CALENDAR_HOUR_END - CALENDAR_HOUR_START }, (_, i) => CALENDAR_HOUR_START + i);
  const weekEnd = days[6]!;

  return (
    <div className="surface calendar-card">
      <div className="calendar-nav">
        <button className="icon-button" onClick={() => onShiftWeek(-7)} data-testid="button-calendar-prev-week"><ChevronLeft size={17} /></button>
        <strong>{weekStart.toLocaleDateString(intlLocale, { day: '2-digit', month: 'short' })} – {weekEnd.toLocaleDateString(intlLocale, { day: '2-digit', month: 'short', year: 'numeric' })}</strong>
        <button className="icon-button" onClick={() => onShiftWeek(7)} data-testid="button-calendar-next-week"><ChevronRight size={17} /></button>
      </div>
      <div className="calendar-body">
        <div className="calendar-hours-col">
          <div className="calendar-day-head" />
          {hours.map((h) => <div className="calendar-hour-slot" key={h}>{String(h).padStart(2, '0')}:00</div>)}
        </div>
        {days.map((day) => {
          const dayAppointments = appointments.filter((a) => sameDay(new Date(a.scheduledAt), day));
          return (
            <div className="calendar-day-col" key={day.toISOString()}>
              <div className="calendar-day-head">
                <span>{day.toLocaleDateString(intlLocale, { weekday: 'short' })}</span>
                <strong>{day.getDate()}</strong>
              </div>
              <div className="calendar-day-body" style={{ height: hours.length * CALENDAR_ROW_HEIGHT }}>
                {hours.map((h) => <div className="calendar-hour-slot" key={h} />)}
                {dayAppointments.map((a) => {
                  const dt = new Date(a.scheduledAt);
                  const hourFrac = dt.getHours() + dt.getMinutes() / 60;
                  const top = Math.max(0, (hourFrac - CALENDAR_HOUR_START) * CALENDAR_ROW_HEIGHT);
                  return (
                    <button
                      key={a.id}
                      className={`calendar-appt ${appointmentStatusTones[a.status] || 'status-slate'}`}
                      style={{ top }}
                      onClick={() => onOpen(a)}
                      data-testid={`calendar-appointment-${a.id}`}
                    >
                      <strong>{timeLabel(a.scheduledAt)}</strong> {a.customerName}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {appointments.length === 0 && <p className="calendar-empty-note">{t('Nicio programare în această săptămână.')}</p>}
    </div>
  );
}

function AppointmentDetailModal({ appointment, onClose, onChangeStatus, onDelete, isDeleting }: {
  appointment: Appointment;
  onClose: () => void;
  onChangeStatus: (status: AppointmentStatus) => void;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  const { t, formatDate } = useSettings();
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-appointment-detail">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{dateLabel(appointment.scheduledAt)} · {timeLabel(appointment.scheduledAt)}</p>
          <h2>{appointment.customerName}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-appointment-detail"><X size={18} /></button>
        </div>
        <div className="modal-copy">
          <p><strong>{t('Motiv')}:</strong> {appointment.reason}</p>
          <p><strong>{t('Autovehicul')}:</strong> {appointment.vehicleLabel || '—'}</p>
          <p><strong>{t('Tehnician')}:</strong> {appointment.technicianName || '—'}</p>
          {appointment.notes && <p><strong>{t('Notițe')}:</strong> {appointment.notes}</p>}
        </div>
        <div className="form-grid" style={{ padding: '0 24px' }}>
          <label className="field field-wide">
            <span>{t('Status')}</span>
            <select className="text-input select-input" value={appointment.status} onChange={(e) => onChangeStatus(e.target.value as AppointmentStatus)} data-testid="select-appointment-detail-status">
              <option value="scheduled">{t('Programată')}</option>
              <option value="confirmed">{t('Confirmată')}</option>
              <option value="completed">{t('Finalizată')}</option>
              <option value="cancelled">{t('Anulată')}</option>
              <option value="no_show">{t('Neprezentare')}</option>
            </select>
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-close-detail">{t('Anulează')}</button>
          <button className="button button-danger" onClick={onDelete} disabled={isDeleting} data-testid="button-delete-appointment-detail">{isDeleting ? t('Se șterge...') : t('Șterge programarea')}<Trash2 size={16} /></button>
        </div>
      </div>
    </div>
  );
}

export default function Appointments() {
  const { t, intlLocale } = useSettings();
  const queryClient = useQueryClient();
  const query = useListAppointments({ query: { queryKey: getListAppointmentsQueryKey() } });
  const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } });
  const vehicles = useListVehicles(undefined, { query: { queryKey: getListVehiclesQueryKey() } });
  const technicians = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } });
  const updateStatus = useUpdateAppointment();
  const remove = useDeleteAppointment();
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState<'list' | 'calendar'>('calendar');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selected, setSelected] = useState<Appointment | null>(null);

  const appointments = useMemo(() => {
    const list = query.data || [];
    return filter === 'all' ? list : list.filter((a) => a.status === filter);
  }, [query.data, filter]);

  const changeStatus = (appointment: Appointment, status: AppointmentStatus) => {
    updateStatus.mutate({ id: appointment.id, data: { status } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        setSelected((current) => (current && current.id === appointment.id ? { ...current, status } : current));
      }
    });
  };

  const cancelAppointment = (appointment: Appointment) => {
    remove.mutate({ id: appointment.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        setSelected(null);
      }
    });
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('CALENDAR / PROGRAMĂRI')}</p>
          <h1>{t('Programări')}</h1>
          <p className="page-description">{t('Rezervările atelierului, în ordine cronologică.')}</p>
        </div>
        <div className="page-header-actions">
          <button className="button button-secondary" onClick={() => setView(view === 'calendar' ? 'list' : 'calendar')} data-testid="button-toggle-view">
            {view === 'calendar' ? <LayoutList size={16} /> : <CalendarClock size={16} />}
            {view === 'calendar' ? t('Listă') : t('Calendar')}
          </button>
          <button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-appointment"><Plus size={17} />{t('Programare nouă')}</button>
        </div>
      </div>

      <div className="toolbar surface">
        <div className="filter-wrap">
          <span>{t('Arată:')}</span>
          {['all', 'scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].map((value) => (
            <button key={value} className={`filter-button ${filter === value ? 'active' : ''}`} onClick={() => setFilter(value)} data-testid={`filter-appointment-${value}`}>
              {value === 'all' ? t('Toate') : t(appointmentStatusLabels[value])}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-appointments"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-appointments"><div className="empty-icon danger"><CalendarClock size={22} /></div><h3>{t('Nu am putut încărca programările')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : appointments.length === 0 ? (
        <div className="empty-panel" data-testid="empty-appointments"><div className="empty-icon"><CalendarClock size={22} /></div><h3>{t('Nicio programare găsită')}</h3><p>{t('Adaugă o programare nouă pentru un client al atelierului.')}</p><button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-appointment"><Plus size={16} />{t('Programare nouă')}</button></div>
      ) : view === 'calendar' ? (
        <CalendarView
          appointments={appointments}
          weekStart={weekStart}
          onShiftWeek={(days) => setWeekStart((current) => { const d = new Date(current); d.setDate(d.getDate() + days); return d; })}
          onOpen={setSelected}
          intlLocale={intlLocale}
        />
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Data')}</th><th>{t('Ora')}</th><th>{t('Client')}</th><th>{t('Autovehicul')}</th><th>{t('Tehnician')}</th><th>{t('Motiv')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>
              {appointments.map((appointment) => (
                <tr key={appointment.id} data-testid={`row-appointment-${appointment.id}`}>
                  <td className="mono">{dateLabel(appointment.scheduledAt)}</td>
                  <td className="mono">{timeLabel(appointment.scheduledAt)}</td>
                  <td>{appointment.customerName}</td>
                  <td>{appointment.vehicleLabel || '—'}</td>
                  <td>{appointment.technicianName || '—'}</td>
                  <td className="issue-cell">{appointment.reason}</td>
                  <td>
                    <div className="status-menu">
                      <select value={appointment.status} onChange={(e) => changeStatus(appointment, e.target.value as AppointmentStatus)} data-testid={`select-appointment-status-${appointment.id}`}>
                        <option value="scheduled">{t('Programată')}</option>
                        <option value="confirmed">{t('Confirmată')}</option>
                        <option value="completed">{t('Finalizată')}</option>
                        <option value="cancelled">{t('Anulată')}</option>
                        <option value="no_show">{t('Neprezentare')}</option>
                      </select>
                    </div>
                  </td>
                  <td><button className="table-action danger-action" onClick={() => cancelAppointment(appointment)} title={t('Șterge programarea')} data-testid={`button-delete-appointment-${appointment.id}`}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <AppointmentForm
          customers={customers.data || []}
          vehicles={vehicles.data || []}
          technicians={technicians.data || []}
          onClose={() => setModal(false)}
          onSaved={() => setModal(false)}
        />
      )}
      {selected && (
        <AppointmentDetailModal
          appointment={selected}
          onClose={() => setSelected(null)}
          onChangeStatus={(status) => changeStatus(selected, status)}
          onDelete={() => cancelAppointment(selected)}
          isDeleting={remove.isPending}
        />
      )}
    </div>
  );
}
