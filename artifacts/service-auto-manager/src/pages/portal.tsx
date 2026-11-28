import { AlertTriangle, CarFront, Gauge } from 'lucide-react';
import { useParams } from 'wouter';
import { getGetPublicPortalQueryKey, useGetPublicPortal } from '@workspace/api-client-react';

const statusLabels: Record<string, string> = {
  received: 'Recepționat', diagnosis: 'În diagnoză', awaiting_approval: 'Așteaptă aprobare',
  in_service: 'În lucru', waiting_parts: 'Așteaptă piese', quality_check: 'Control calitate',
  ready: 'Gata de ridicare', completed: 'Finalizat'
};

const formatMoney = (value: number) => new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 0 }).format(value);
const formatDate = (value: string | null | undefined) => value ? new Intl.DateTimeFormat('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '—';

export default function PublicPortal() {
  const params = useParams<{ token: string }>();
  const query = useGetPublicPortal(params.token, { query: { enabled: !!params.token, queryKey: getGetPublicPortalQueryKey(params.token) } });

  if (query.isLoading) {
    return <div className="portal-page"><div className="portal-shell"><p>Se încarcă...</p></div></div>;
  }
  if (query.isError || !query.data) {
    return (
      <div className="portal-page">
        <div className="portal-shell portal-empty">
          <AlertTriangle size={28} />
          <h2>Link invalid sau expirat</h2>
          <p>Cere atelierului un link nou pentru a-ți vedea autovehiculele.</p>
        </div>
      </div>
    );
  }

  const data = query.data;
  return (
    <div className="portal-page">
      <div className="portal-shell">
        <div className="portal-head">
          <p className="eyebrow">{data.workshopName}</p>
          <h1>Bună, {data.customerName}</h1>
          <p>Aici poți vedea statusul și istoricul autovehiculelor tale.</p>
        </div>
        {data.vehicles.length === 0 ? (
          <div className="surface portal-empty">Niciun autovehicul înregistrat momentan.</div>
        ) : (
          data.vehicles.map((vehicle) => (
            <div className="surface portal-vehicle-card" key={vehicle.id}>
              <div className="portal-vehicle-head">
                <div>
                  <p className="eyebrow"><CarFront size={13} /> {vehicle.plate}</p>
                  <h2>{vehicle.make} {vehicle.model} · {vehicle.year}</h2>
                </div>
                <span className={`status-badge status-slate`}><span className="status-dot" />{statusLabels[vehicle.status] || vehicle.status}</span>
              </div>
              <p><Gauge size={14} /> {vehicle.mileage.toLocaleString('ro-RO')} km {vehicle.nextServiceDate ? `· următoarea revizie: ${formatDate(vehicle.nextServiceDate)}` : ''}</p>
              {vehicle.visits.length === 0 ? (
                <p className="portal-empty">Nicio vizită înregistrată încă.</p>
              ) : (
                vehicle.visits.map((visit, index) => (
                  <div className="portal-visit-row" key={index}>
                    <div><strong>{formatDate(visit.date)}</strong><span> · {visit.issue}</span></div>
                    <div><span className={`status-badge status-slate`}>{statusLabels[visit.status] || visit.status}</span> <strong>{formatMoney(visit.total)}</strong></div>
                  </div>
                ))
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
