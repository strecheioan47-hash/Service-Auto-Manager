import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useSettings } from '@/lib/settings';

const SCRIPT_RE = /\/assets\/index-[\w-]+\.js/;

/** The hashed bundle this page is running (production builds only). */
function currentBundle(): string | null {
  for (const s of Array.from(document.scripts)) {
    const m = SCRIPT_RE.exec(s.src);
    if (m) return m[0];
  }
  return null;
}

/**
 * When a new version of the app is built on the workshop PC, pages that were
 * already open keep running the old code. Every minute (and when the window
 * regains focus) we compare our bundle name with the one the server now serves
 * and offer a one-click reload.
 */
export function UpdateBanner() {
  const { t } = useSettings();
  const [outdated, setOutdated] = useState(false);

  useEffect(() => {
    const mine = currentBundle();
    if (!mine) return; // dev server: no hashed bundle, nothing to compare
    let stopped = false;
    const check = async () => {
      try {
        const html = await fetch(`${import.meta.env.BASE_URL}?v=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text());
        const served = SCRIPT_RE.exec(html)?.[0];
        if (!stopped && served && served !== mine) setOutdated(true);
      } catch {
        /* offline / server restarting: try again later */
      }
    };
    const timer = window.setInterval(check, 60_000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  if (!outdated) return null;
  return (
    <div className="update-banner" role="status" data-testid="banner-update">
      <span>{t('Este disponibilă o versiune nouă a aplicației.')}</span>
      <button type="button" className="button button-primary button-compact" onClick={() => window.location.reload()} data-testid="button-reload-update">
        <RefreshCw size={14} />{t('Reîncarcă acum')}
      </button>
    </div>
  );
}
