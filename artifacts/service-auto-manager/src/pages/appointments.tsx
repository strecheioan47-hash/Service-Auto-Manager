import { useMemo, useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, Plus, Trash2, X } from 'lucide-react';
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
      setError('Selectează clientul și descrie motivul programării.');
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
      onError: () => setError('Programarea nu a putut fi salvată. Încearcă din nou.')
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-appointment-form">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">CALENDAR ATELIER</p>
          <h2>Programare nouă</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-appointment"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field">
              <span>Client *</span>
              <select className="text-input select-input" value={customerId} onChange={(e) => { setCustomerId(Number(e.target.value)); setVehicleId(null); }} data-testid="select-appointment-customer">
                <option value={0}>Selectează clientul</option>
                {customers.map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Autovehicul</span>
              <select className="text-input select-input" value={vehicleId ?? ''} onChange={(e) => setVehicleId(e.target.value ? Number(e.target.value) : null)} data-testid="select-appointment-vehicle">
                <option value="">Fără autovehicul asociat</option>
                {customerVehicles.map((v) => <option value={v.id} key={v.id}>{v.make} {v.model} · {v.plate}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Tehnician</span>
              <select className="text-input select-input" value={technicianId ?? ''} onChange={(e) => setTechnicianId(e.target.value ? Number(e.target.value) : null)} data-testid="select-appointment-technician">
                <option value="">Neasignat</option>
                {technicians.map((t) => <option value={t.id} key={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Data</span>
              <input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="input-appointment-date" />
            </label>
            <label className="field">
              <span>Ora</span>
              <input className="text-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-appointment-time" />
            </label>
            <label className="field field-wide">
              <span>Motiv *</span>
              <input className="text-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex. Revizie 60.000 km" data-testid="input-appointment-reason" />
            </label>
            <label className="field field-wide">
              <span>Notițe</span>
              <input className="text-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opțional" data-testid="input-appointment-notes" />
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-appointment-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-appointment">Anulează</button>
            <button className="button button-primary" disabled={create.isPending} data-testid="button-save-appointment">
              {create.isPending ? 'Se salvează...' : 'Salvează programarea'}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Appointments() {
  const queryClient = useQueryClient();
  const query = useListAppointments({ query: { queryKey: getListAppointmentsQueryKey() } });
  const customers = useListCustomers({ query: { queryKey: getListCustomersQueryKey() } });
  const vehicles = useListVehicles(undefined, { query: { queryKey: getListVehiclesQueryKey() } });
  const technicians = useListTechnicians({ query: { queryKey: getListTechniciansQueryKey() } });
  const updateStatus = useUpdateAppointment();
  const remove = useDeleteAppointment();
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');

  const appointments = useMemo(() => {
    const list = query.data || [];
    return filter === 'all' ? list : list.filter((a) => a.status === filter);
  }, [query.data, filter]);

  const changeStatus = (appointment: Appointment, status: AppointmentStatus) => {
    updateStatus.mutate({ id: appointment.id, data: { status } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      }
    });
  };

  const cancelAppointment = (appointment: Appointment) => {
    remove.mutate({ id: appointment.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      }
    });
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">CALENDAR / PROGRAMĂRI</p>
          <h1>Programări</h1>
          <p className="page-description">Rezervările atelierului, în ordine cronologică.</p>
        </div>
        <button className="button button-primary" onClick={() => setModal(true)} data-testid="button-add-appointment"><Plus size={17} />Programare nouă</button>
      </div>

      <div className="toolbar surface">
        <div className="filter-wrap">
          <span>Arată:</span>
          {['all', 'scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].map((value) => (
            <button key={value} className={`filter-button ${filter === value ? 'active' : ''}`} onClick={() => setFilter(value)} data-testid={`filter-appointment-${value}`}>
              {value === 'all' ? 'Toate' : appointmentStatusLabels[value]}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-appointments"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-appointments"><div className="empty-icon danger"><CalendarClock size={22} /></div><h3>Nu am putut încărca programările</h3><p>Verifică conexiunea cu serverul și încearcă din nou.</p><button className="button button-secondary" onClick={() => query.refetch()}>Reîncearcă</button></div>
      ) : appointments.length === 0 ? (
        <div className="empty-panel" data-testid="empty-appointments"><div className="empty-icon"><CalendarClock size={22} /></div><h3>Nicio programare găsită</h3><p>Adaugă o programare nouă pentru un client al atelierului.</p><button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-add-appointment"><Plus size={16} />Programare nouă</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>Data</th><th>Ora</th><th>Client</th><th>Autovehicul</th><th>Tehnician</th><th>Motiv</th><th>Status</th><th /></tr></thead>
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
                        <option value="scheduled">Programată</option>
                        <option value="confirmed">Confirmată</option>
                        <option value="completed">Finalizată</option>
                        <option value="cancelled">Anulată</option>
                        <option value="no_show">Neprezentare</option>
                      </select>
                    </div>
                  </td>
                  <td><button className="table-action danger-action" onClick={() => cancelAppointment(appointment)} title="Șterge programarea" data-testid={`button-delete-appointment-${appointment.id}`}><Trash2 size={16} /></button></td>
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
    </div>
  );
}
