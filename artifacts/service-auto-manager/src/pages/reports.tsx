import type * as React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CircleDollarSign, ClipboardList, UsersRound, Wrench } from 'lucide-react';
import { getGetReportsOverviewQueryKey, useGetReportsOverview } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

function Metric({ label, value, detail, icon, accent }: { label: string; value: string; detail: string; icon: React.ReactNode; accent: string }) {
  return (
    <div className={`metric-card metric-${accent}`} data-testid={`metric-report-${accent}`}>
      <div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div>
      <strong>{value}</strong>
      <small>{detail}</small>
      <div className="metric-line" />
    </div>
  );
}

function RevenueTooltip({ active, payload, label, formatMoney }: { active?: boolean; payload?: { value: number }[]; label?: string; formatMoney: (value: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--popover-border))', boxShadow: 'var(--shadow-lg)', padding: '8px 11px', fontSize: 11 }}>
      <div style={{ color: 'hsl(var(--muted-foreground))', marginBottom: 4 }}>{label}</div>
      <strong style={{ fontFamily: 'var(--font-mono)' }}>{formatMoney(payload[0].value)}</strong>
    </div>
  );
}

function RankRow({ label, detail, value, pct }: { label: string; detail?: string; value: string; pct: number }) {
  return (
    <div className="flow-row" data-testid={`rank-row-${label}`}>
      <div className="flow-marker orange" />
      <span>{label}{detail && <><br /><small style={{ color: 'hsl(var(--muted-foreground))', fontSize: 10 }}>{detail}</small></>}</span>
      <strong>{value}</strong>
      <div className="flow-track"><i className="orange" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default function Reports() {
  const { t, formatMoney } = useSettings();
  const query = useGetReportsOverview({ query: { queryKey: getGetReportsOverviewQueryKey() } });

  if (query.isLoading) {
    return (
      <div className="page-enter">
        <div className="page-header"><div><p className="eyebrow">{t('RAPOARTE / ANALIZĂ')}</p><h1>{t('Rapoarte')}</h1></div></div>
        <div className="surface loading-panel" data-testid="loading-reports"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div className="page-enter">
        <div className="page-header"><div><p className="eyebrow">{t('RAPOARTE / ANALIZĂ')}</p><h1>{t('Rapoarte')}</h1></div></div>
        <div className="empty-panel" data-testid="error-reports"><div className="empty-icon danger"><BarChart3 size={22} /></div><h3>{t('Nu am putut încărca rapoartele')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      </div>
    );
  }

  const d = query.data;
  const maxIssueCount = Math.max(1, ...d.topIssues.map((i) => i.count));
  const maxCustomerSpend = Math.max(1, ...d.topCustomers.map((c) => c.totalSpent));
  const compactMoney = (value: number) => formatMoney(value).replace(/\.00$|,00$/, '');

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('RAPOARTE / ANALIZĂ')}</p>
          <h1>{t('Rapoarte')}</h1>
          <p className="page-description">{t('Performanța atelierului, dintr-o privire.')}</p>
        </div>
      </div>

      <section className="metric-grid">
        <Metric label={t('Venituri totale')} value={formatMoney(d.totalRevenue)} detail={t('din toate vizitele')} icon={<CircleDollarSign />} accent="orange" />
        <Metric label={t('Vizite totale')} value={String(d.totalVisits)} detail={t('lucrări înregistrate')} icon={<ClipboardList />} accent="teal" />
        <Metric label={t('Bon mediu')} value={formatMoney(d.avgTicket)} detail={t('per vizită')} icon={<Wrench />} accent="amber" />
        <Metric label={t('Clienți activi')} value={String(d.activeCustomers)} detail={t('cu cel puțin o vizită')} icon={<UsersRound />} accent="neutral" />
      </section>

      <section className="surface" style={{ marginBottom: 18 }}>
        <div className="section-head"><div><p className="eyebrow">{t('TENDINȚĂ')}</p><h2>{t('Venituri lunare')}</h2></div></div>
        <div style={{ padding: '0 12px 20px', height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.monthlyRevenue} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => compactMoney(v)} />
              <Tooltip content={<RevenueTooltip formatMoney={formatMoney} />} cursor={{ fill: 'hsl(var(--muted))' }} />
              <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="surface">
          <div className="section-head"><div><p className="eyebrow">{t('FRECVENȚĂ')}</p><h2>{t('Probleme frecvente')}</h2></div></div>
          {d.topIssues.length === 0 ? (
            <div className="empty-panel" data-testid="empty-top-issues"><div className="empty-icon"><Wrench size={22} /></div><h3>{t('Fără date încă')}</h3><p>{t('Problemele frecvente vor apărea aici după primele vizite.')}</p></div>
          ) : (
            <div className="flow-list">
              {d.topIssues.map((issue) => (
                <RankRow key={issue.issue} label={issue.issue} value={`${issue.count}×`} pct={Math.max(8, (issue.count / maxIssueCount) * 100)} />
              ))}
            </div>
          )}
        </section>
        <section className="surface">
          <div className="section-head"><div><p className="eyebrow">{t('FIDELITATE')}</p><h2>{t('Clienți de top')}</h2></div></div>
          {d.topCustomers.length === 0 ? (
            <div className="empty-panel" data-testid="empty-top-customers"><div className="empty-icon"><UsersRound size={22} /></div><h3>{t('Fără date încă')}</h3><p>{t('Cei mai valoroși clienți vor apărea aici.')}</p></div>
          ) : (
            <div className="flow-list">
              {d.topCustomers.map((customer) => (
                <RankRow key={customer.customerId} label={customer.customerName} detail={`${customer.visitCount} ${t(customer.visitCount === 1 ? 'vizită' : 'vizite')}`} value={formatMoney(customer.totalSpent)} pct={Math.max(8, (customer.totalSpent / maxCustomerSpend) * 100)} />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="surface" style={{ marginTop: 18 }}>
        <div className="section-head"><div><p className="eyebrow">{t('ECHIPĂ')}</p><h2>{t('Performanța tehnicienilor')}</h2></div></div>
        {d.technicianPerformance.length === 0 ? (
          <div className="empty-panel" data-testid="empty-technician-performance"><div className="empty-icon"><UsersRound size={22} /></div><h3>{t('Fără date încă')}</h3><p>{t('Atribuie tehnicieni la vizite ca să vezi performanța lor aici.')}</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>{t('Tehnician')}</th><th>{t('Vizite')}</th><th>{t('Venit generat')}</th></tr></thead>
              <tbody>
                {d.technicianPerformance.map((tech) => (
                  <tr key={tech.technicianId} data-testid={`row-technician-performance-${tech.technicianId}`}>
                    <td><strong>{tech.technicianName}</strong></td>
                    <td>{tech.visitCount}</td>
                    <td><strong className="cost-cell">{formatMoney(tech.totalRevenue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
