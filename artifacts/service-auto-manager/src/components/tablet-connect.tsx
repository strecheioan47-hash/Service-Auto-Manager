import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { TabletSmartphone } from 'lucide-react';
import { getGetNetworkInfoQueryKey, useGetNetworkInfo } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';

/**
 * Settings card: the address of this PC on the local Wi-Fi as a QR code, so a
 * tablet can open the app by scanning it (then "Add to Home screen").
 */
export function TabletConnectCard() {
  const { t } = useSettings();
  const query = useGetNetworkInfo({ query: { queryKey: getGetNetworkInfoQueryKey() } });
  const urls = query.data?.urls ?? [];
  const [selected, setSelected] = useState(0);
  const url = urls[selected] ?? urls[0];
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!url) { setQr(null); return; }
    QRCode.toDataURL(url, { width: 220, margin: 1, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(null));
  }, [url]);

  return (
    <section className="surface settings-card" data-testid="card-tablet-connect">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t('TABLETĂ')}</p>
          <h2><TabletSmartphone size={17} className="settings-heading-icon" />{t('Conectează tableta')}</h2>
        </div>
      </div>
      <div className="tablet-connect">
        {query.isLoading ? (
          <p className="settings-note">{t('Se caută adresa calculatorului…')}</p>
        ) : !url ? (
          <p className="settings-note">{t('Calculatorul nu pare conectat la o rețea WiFi sau prin cablu.')}</p>
        ) : (
          <>
            {qr && <img className="tablet-qr" src={qr} alt={url} data-testid="img-tablet-qr" />}
            <div className="tablet-steps">
              <strong className="tablet-url" data-testid="text-tablet-url">{url}</strong>
              {urls.length > 1 && (
                <select className="text-input select-input" value={selected} onChange={(e) => setSelected(Number(e.target.value))} aria-label={t('Rețea')}>
                  {urls.map((u, i) => <option key={u} value={i}>{u}</option>)}
                </select>
              )}
              <ol>
                <li>{t('Tableta trebuie să fie pe aceeași rețea WiFi ca acest calculator.')}</li>
                <li>{t('Scanează codul cu camera tabletei și deschide linkul.')}</li>
                <li>{t('În browser alege „Adaugă pe ecranul principal”, ca să apară ca o aplicație.')}</li>
              </ol>
              <p className="settings-note">{t('Dacă adresa se schimbă după repornirea routerului, rezervă-i calculatorului o adresă fixă din setările routerului (DHCP reservation).')}</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
