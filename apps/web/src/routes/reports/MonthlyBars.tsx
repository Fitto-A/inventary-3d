import { useState } from 'react';
import clsx from 'clsx';

// Columnas de facturación por mes: una sola serie, sin leyenda (el título la nombra),
// columnas finas con borde redondeado arriba, grilla de 1px y tooltip por columna.

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * exp >= value) ?? 10;
  return step * exp;
}

function compact(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function MonthlyBars({
  data,
  locale,
  format,
}: {
  data: { month: string; value: number; detail?: string }[];
  locale: string;
  format: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const ticks = [max, max / 2, 0];
  const best = data.reduce((b, d, i) => (d.value > (data[b]?.value ?? -1) ? i : b), 0);
  const label = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { month: 'short', year: '2-digit' });

  return (
    <div className="flex gap-3">
      <div className="flex h-48 flex-col justify-between pb-6 text-right text-xs tabular-nums text-muted">
        {ticks.map((t) => (
          <span key={t} className="-translate-y-1/2 leading-none">
            {compact(t, locale)}
          </span>
        ))}
      </div>
      <div className="relative flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-42 flex flex-col justify-between">
          {ticks.map((t) => (
            <div key={t} className="h-px bg-line" />
          ))}
        </div>
        <div className="relative flex h-48 items-stretch">
          {data.map((d, i) => {
            const pct = (d.value / max) * 100;
            const showValue = i === best || i === data.length - 1;
            return (
              <div
                key={d.month}
                className="group relative flex flex-1 flex-col items-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <div className="relative flex h-42 w-full items-end justify-center">
                  {showValue && d.value > 0 && hover === null && (
                    <span className="absolute text-xs font-medium tabular-nums text-ink" style={{ bottom: `calc(${pct}% + 4px)` }}>
                      {compact(d.value, locale)}
                    </span>
                  )}
                  <div
                    className={clsx('w-full max-w-6 rounded-t bg-brand-600 transition-opacity', hover !== null && hover !== i && 'opacity-40')}
                    style={{ height: `${Math.max(pct, d.value > 0 ? 1 : 0)}%` }}
                  />
                  {hover === i && (
                    <div className="absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-surface shadow-lg">
                      <p className="font-medium">{label(d.month)}</p>
                      <p className="tabular-nums">{format(d.value)}</p>
                      {d.detail && <p className="text-surface/70">{d.detail}</p>}
                    </div>
                  )}
                </div>
                <span className="mt-1.5 text-xs text-muted">{label(d.month)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
