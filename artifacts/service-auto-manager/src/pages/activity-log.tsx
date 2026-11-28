import { ClipboardList } from 'lucide-react';
import { getListActivityLogQueryKey, useListActivityLog } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

export default function ActivityLog() {
  const { t, intlLocale } = useSettings();
  const query = useListActivityLog({ query: { queryKey: getListActivityLogQueryKey() } });
  const entries = query.data || [];

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('JURNAL / ACTIVITATE')}</p>
          <h1>{t('Jurnal de activitate')}</h1>
          <p className="page-description">{t('Istoricul acțiunilor din aplicație.')}</p>
        </div>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-activity-log"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-activity-log"><div className="empty-icon danger"><ClipboardList size={22} /></div><h3>{t('Nu am putut încărca jurnalul')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : entries.length === 0 ? (
        <div className="empty-panel" data-testid="empty-activity-log"><div className="empty-icon"><ClipboardList size={22} /></div><h3>{t('Nicio activitate înregistrată încă.')}</h3><p>{t('Activitatea va apărea aici pe măsură ce echipa folosește aplicația.')}</p></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Data și ora')}</th><th>{t('Membru')}</th><th>{t('Acțiune')}</th></tr></thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} data-testid={`row-activity-${entry.id}`}>
                  <td className="mono">{new Date(entry.createdAt).toLocaleString(intlLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{entry.actorName || entry.actorEmail}</td>
                  <td>{entry.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
