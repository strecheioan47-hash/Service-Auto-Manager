import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, Bell, CalendarClock, CarFront, CheckCheck, FileText, FileWarning, Package, Wrench } from 'lucide-react';
import { getListNotificationsQueryKey, useListNotifications, type Notification } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

// Notifications are computed live on the server from the current data (no
// separate table). "Read" state is remembered per browser, by notification id:
// ids include the relevant values (date, quantity…), so a changed situation
// shows up again as new.
const SEEN_KEY = 'tuscia-seen-notifications';

function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveSeen(ids: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids]));
  } catch {
    /* storage unavailable: dot simply stays until next refresh */
  }
}

const KIND_ICON: Record<Notification['kind'], typeof Bell> = {
  appointment_today: CalendarClock,
  vehicle_ready: CarFront,
  awaiting_approval: AlertTriangle,
  waiting_parts: Wrench,
  estimate_pending: FileText,
  low_stock: Package,
  service_due: Wrench,
  document_expiring: FileWarning,
};

export function NotificationBell() {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(loadSeen);
  const rootRef = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError } = useListNotifications({
    query: { queryKey: getListNotificationsQueryKey(), refetchInterval: 60_000, refetchOnWindowFocus: true },
  });
  const items = data ?? [];
  const unread = useMemo(() => items.filter((item) => !seen.has(item.id)).length, [items, seen]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markAllRead = () => {
    // Keep only ids that still exist so the stored list doesn't grow forever.
    const next = new Set(items.map((item) => item.id));
    setSeen(next);
    saveSeen(next);
  };

  return (
    <div className="notif-root" ref={rootRef}>
      <button
        className="icon-button"
        title={t('Notificări')}
        aria-label={t('Notificări')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="button-notifications"
      >
        <Bell size={18} />
        {unread > 0 && <span className="notif-count" data-testid="text-notification-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif-panel surface" role="dialog" aria-label={t('Notificări')} data-testid="panel-notifications">
          <div className="notif-head">
            <strong>{t('Notificări')}</strong>
            {unread > 0 && (
              <button type="button" className="notif-mark" onClick={markAllRead} data-testid="button-mark-all-read">
                <CheckCheck size={14} />
                {t('Marchează ca citite')}
              </button>
            )}
          </div>
          <div className="notif-list">
            {isLoading && <p className="notif-empty">{t('Se încarcă…')}</p>}
            {isError && <p className="notif-empty">{t('Nu am putut încărca notificările.')}</p>}
            {!isLoading && !isError && items.length === 0 && (
              <p className="notif-empty">{t('Totul e în regulă — nicio notificare acum.')}</p>
            )}
            {items.map((item) => {
              const Icon = KIND_ICON[item.kind];
              const isNew = !seen.has(item.id);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`notif-item ${item.severity === 'warning' ? 'notif-warning' : ''} ${isNew ? 'notif-new' : ''}`}
                  onClick={() => {
                    const next = new Set(seen).add(item.id);
                    setSeen(next);
                    saveSeen(next);
                    setOpen(false);
                  }}
                  data-testid={`notification-${item.id}`}
                >
                  <span className="notif-icon"><Icon size={15} /></span>
                  <span className="notif-text">
                    <strong>{t(item.title)}</strong>
                    <small>{item.detail}</small>
                  </span>
                  {isNew && <span className="notif-new-dot" aria-label={t('Nou')} />}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
