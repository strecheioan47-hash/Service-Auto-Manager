import { createContext, useContext, useEffect, useMemo } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetSettingsQueryKey, useGetSettings, useUpdateSettings } from '@workspace/api-client-react';
import type { WorkshopSettings, WorkshopSettingsUpdate } from '@workspace/api-client-react';
import { translations } from './translations';

export type Locale = 'ro' | 'en' | 'it';
export type Currency = 'RON' | 'EUR' | 'GBP';

// Approximate, illustrative conversion rates (not live market rates).
const CURRENCY_LOCALE: Record<Currency, string> = { RON: 'ro-RO', EUR: 'it-IT', GBP: 'en-GB' };
/** Money in the given currency with 2 decimals (e.g. 1.234,50 lei / 1.234,50 € / £1,234.50). */
export function formatCurrency(value: number, currency: Currency): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export const LOCALE_TAG: Record<Locale, string> = { ro: 'ro-RO', en: 'en-US', it: 'it-IT' };

export const THEME_COLORS = {
  turquoise: { primary: '174 80% 28%', primaryHover: '174 80% 22%', sidebarPrimary: '174 75% 42%', swatch: '#0E8074' },
  blue: { primary: '217 80% 40%', primaryHover: '217 80% 32%', sidebarPrimary: '217 75% 55%', swatch: '#1D5FD6' },
  green: { primary: '152 55% 28%', primaryHover: '152 55% 22%', sidebarPrimary: '152 55% 42%', swatch: '#1E7A4D' },
  amber: { primary: '38 80% 38%', primaryHover: '38 80% 30%', sidebarPrimary: '38 80% 50%', swatch: '#C77F11' },
  red: { primary: '4 70% 42%', primaryHover: '4 70% 34%', sidebarPrimary: '4 70% 55%', swatch: '#C5402E' }
} as const;
export type ThemeColor = keyof typeof THEME_COLORS;

interface SettingsContextValue {
  locale: Locale;
  currency: Currency;
  intlLocale: string;
  workshop: WorkshopSettings | undefined;
  t: (key: string) => string;
  formatMoney: (value: number) => string;
  formatDate: (value: string | null | undefined) => string;
  formatNumber: (value: number) => string;
  updateSettings: (data: WorkshopSettingsUpdate) => void;
  isUpdating: boolean;
  isLoaded: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const query = useGetSettings({ query: { queryKey: getGetSettingsQueryKey() } });
  const update = useUpdateSettings();

  const locale: Locale = (query.data?.locale as Locale) || 'ro';
  const currency: Currency = (query.data?.currency as Currency) || 'RON';
  const themeColor: ThemeColor = (query.data?.themeColor as ThemeColor) || 'turquoise';

  useEffect(() => {
    const theme = THEME_COLORS[themeColor] || THEME_COLORS.turquoise;
    const root = document.documentElement;
    root.style.setProperty('--primary', theme.primary);
    root.style.setProperty('--primary-hover', theme.primaryHover);
    root.style.setProperty('--ring', theme.primary);
    root.style.setProperty('--sidebar-primary', theme.sidebarPrimary);
    root.style.setProperty('--sidebar-ring', theme.sidebarPrimary);
    root.style.setProperty('--chart-1', theme.primary);
  }, [themeColor]);

  const t = useMemo(() => {
    const dict = translations[locale] || {};
    return (key: string) => dict[key] ?? key;
  }, [locale]);

  const intlLocale = LOCALE_TAG[locale];

  const formatMoney = useMemo(() => {
    // Amounts are stored and shown in the workshop's own currency — no conversion.
    return (value: number) => formatCurrency(value, currency);
  }, [currency]);

  const formatDate = useMemo(() => {
    return (value: string | null | undefined) =>
      value
        ? new Intl.DateTimeFormat(intlLocale, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value))
        : '—';
  }, [intlLocale]);

  const formatNumber = useMemo(() => {
    return (value: number) => new Intl.NumberFormat(intlLocale).format(value);
  }, [intlLocale]);

  const updateSettings = (data: WorkshopSettingsUpdate) => {
    update.mutate(
      { data },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() }) }
    );
  };

  const value: SettingsContextValue = {
    locale,
    currency,
    intlLocale,
    workshop: query.data,
    t,
    formatMoney,
    formatDate,
    formatNumber,
    updateSettings,
    isUpdating: update.isPending,
    isLoaded: !query.isLoading
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
