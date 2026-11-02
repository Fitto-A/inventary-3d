export interface LocaleOptions {
  currency: string;
  locale: string;
}

export const DEFAULT_LOCALE: LocaleOptions = { currency: 'ARS', locale: 'es-AR' };

export function formatMoney(value: number | null | undefined, opts: LocaleOptions = DEFAULT_LOCALE): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(opts.locale, {
    style: 'currency',
    currency: opts.currency,
    maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
  }).format(value);
}

export function formatPercent(value: number | null | undefined, locale = DEFAULT_LOCALE.locale): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value);
}

export function formatNumber(value: number | null | undefined, locale = DEFAULT_LOCALE.locale): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

/** Minutos a "1 h 10 min". */
export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
