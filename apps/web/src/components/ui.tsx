import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';
import { CircleAlert, LoaderCircle, Moon, Pencil, Search, Sun, Trash2 } from 'lucide-react';
import { STOCK_STATUS_LABELS, type StockStatus } from '@inv3d/core';
import { useTheme } from '../lib/theme';

/** Botón para pasar de tema claro a oscuro y al revés. */
export function ThemeToggle({ withLabel, className }: { withLabel?: boolean; className?: string }) {
  const { theme, toggle } = useTheme();
  const Icon = theme === 'dark' ? Sun : Moon;
  const label = theme === 'dark' ? 'Tema claro' : 'Tema oscuro';
  return (
    <button onClick={toggle} aria-label={label} title={label} className={className}>
      <Icon className="size-4.5" />
      {withLabel && label}
    </button>
  );
}

/**
 * primary: la acción principal de la pantalla. outline: agregar algo (borde y texto violeta),
 * para que "+ Agregar" se distinga sin competir con la principal. secondary y ghost: el resto.
 */
type ButtonVariant = 'primary' | 'outline' | 'secondary' | 'ghost' | 'danger';

/**
 * `loading`: hay una acción en curso. Muestra un indicador de carga, bloquea el botón para
 * evitar doble envío y lo anuncia a lectores de pantalla (aria-busy). Se mantiene legible,
 * a diferencia de `disabled`, que lo apaga.
 */
export function Button({
  variant = 'primary',
  className,
  loading,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors',
        loading ? 'cursor-progress' : 'disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-brand-500 text-on-brand shadow-[inset_0_-2px_0_rgb(0_0_0/0.14)] hover:bg-brand-600',
        variant === 'outline' && 'border border-brand-500 bg-surface text-brand-700 hover:bg-brand-50',
        variant === 'secondary' && 'border border-line bg-surface text-ink hover:border-ink/25 hover:bg-raised',
        variant === 'ghost' && 'font-medium text-muted hover:bg-raised hover:text-ink',
        variant === 'danger' && 'bg-danger text-surface hover:bg-danger/90',
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

/**
 * Botones de ícono para editar y eliminar, iguales en todo el panel: el lápiz siempre en el
 * color secundario y el tacho siempre en rojo. `label` es lo que leen los lectores de pantalla
 * y el tooltip (ej. "Editar pedido #12", "Quitar Popit estrella").
 */
export function EditButton({ label, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx('shrink-0 rounded-[10px] p-1.5 text-accent-text transition-colors hover:bg-accent-soft disabled:opacity-40', className)}
      {...props}
    >
      <Pencil className="size-4" />
    </button>
  );
}

export function DeleteButton({ label, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx('shrink-0 rounded-[10px] p-1.5 text-danger transition-colors hover:bg-danger-soft disabled:opacity-40', className)}
      {...props}
    >
      <Trash2 className="size-4" />
    </button>
  );
}

export function Input({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const input = (
    <input
      className={clsx(
        'w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70',
        'focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/20',
        className,
      )}
      {...props}
    />
  );
  if (!label) return input;
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {input}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('rounded-2xl border border-line bg-surface', className)}>{children}</div>;
}

/** Encabezado de una sección dentro de una Card: título, ayuda opcional y acción a la derecha. */
export function CardHeader({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[2rem] leading-[1.1] font-bold">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<StockStatus, string> = {
  ok: 'bg-success-soft text-success',
  low: 'bg-warning-soft text-warning',
  out_of_stock: 'bg-danger-soft text-danger',
  made_to_order: 'bg-info-soft text-info',
  review: 'bg-special-soft text-special',
};

export function StockBadge({ status }: { status: StockStatus }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2 pl-1.5 text-xs font-semibold whitespace-nowrap', STATUS_STYLES[status])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {STOCK_STATUS_LABELS[status]}
    </span>
  );
}

/** Número chico para la navegación y las pestañas: cuántas cosas esperan atención. */
export function CountBadge({ count, tone = 'neutral' }: { count: number; tone?: 'neutral' | 'brand' | 'warning' }) {
  if (!count) return null;
  return (
    <span
      className={clsx(
        'ml-auto inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums',
        tone === 'neutral' && 'bg-raised text-muted ring-1 ring-line',
        tone === 'brand' && 'bg-brand-500 text-on-brand',
        tone === 'warning' && 'bg-warning-soft text-warning',
      )}
    >
      {count}
    </span>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-4 rounded-xl bg-raised p-3 text-muted ring-1 ring-line">{icon}</div>}
      <h3 className="font-semibold">{title}</h3>
      {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-[10px] bg-danger-soft px-3 py-2 text-sm text-danger">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function ColorSwatch({ hex, className = 'size-4' }: { hex: string | null; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ring-1 ring-inset ring-ink/15 ${className}`}
      // hex es el color real del filamento (dato); sin color se muestra un rayado con los tokens.
      style={{ background: hex ?? 'repeating-linear-gradient(45deg,var(--c-line) 0 3px,var(--c-surface) 3px 6px)' }}
    />
  );
}

/** Buscador con lupa, para filtrar listas. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={clsx('relative w-full sm:w-80', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-surface py-2.5 pr-3 pl-10 text-[15px] text-ink placeholder:text-muted/70 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none"
      />
    </div>
  );
}

/** Varias cifras en una sola tarjeta, separadas por líneas. */
export function Figures({ cols = 4, className, children }: { cols?: 3 | 4; className?: string; children: ReactNode }) {
  return (
    <Card
      className={clsx(
        'grid divide-line max-sm:divide-y sm:divide-x',
        cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4 sm:max-xl:[&>*:nth-child(-n+2)]:border-b sm:max-xl:[&>*:nth-child(3)]:border-l-0',
        className,
      )}
    >
      {children}
    </Card>
  );
}

export function Figure({ label, value, hint, valueClassName }: { label: string; value: ReactNode; hint?: ReactNode; valueClassName?: string }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={clsx('mt-1 font-display text-[1.65rem] leading-tight font-bold tabular-nums', valueClassName)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Filtro rápido con cantidad: "Sin precio 3". */
export function FilterChip({
  active,
  onClick,
  count,
  tone = 'neutral',
  children,
}: {
  active: boolean;
  onClick: () => void;
  count?: number;
  tone?: 'neutral' | 'warning' | 'danger';
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'inline-flex items-center gap-2 rounded-full border py-1.5 pr-1.5 pl-3.5 text-sm font-semibold whitespace-nowrap transition-colors',
        count == null && 'pr-3.5',
        active ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-ink hover:border-ink/25 hover:bg-raised',
      )}
    >
      {children}
      {count != null && (
        <span
          className={clsx(
            'min-w-6 rounded-full px-1.5 py-px text-center text-xs tabular-nums',
            active && 'bg-surface/15',
            !active && tone === 'neutral' && 'bg-raised text-muted',
            !active && tone === 'warning' && 'bg-warning-soft text-warning',
            !active && tone === 'danger' && 'bg-danger-soft text-danger',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** Margen bajo (< 30 %), justo (< 50 %) o sano. */
export const LOW_MARGIN = 0.3;

export function marginTone(margin: number | null | undefined) {
  if (margin == null) return 'text-muted';
  if (margin < LOW_MARGIN) return 'text-danger';
  if (margin < 0.5) return 'text-warning';
  return 'text-success';
}

const MARGIN_PILL: Record<string, string> = {
  'text-danger': 'bg-danger-soft text-danger',
  'text-warning': 'bg-warning-soft text-warning',
  'text-success': 'bg-success-soft text-success',
};

export function MarginPill({ margin, format }: { margin: number | null | undefined; format: (m: number) => string }) {
  if (margin == null) return <span className="text-muted">—</span>;
  return <span className={clsx('inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', MARGIN_PILL[marginTone(margin)])}>{format(margin)}</span>;
}

/** Partes del costo, en el orden fijo de la paleta de series. */
export const COST_PARTS = [
  { key: 'material', label: 'Material', className: 'bg-series-1' },
  { key: 'machine', label: 'Máquina', className: 'bg-series-2' },
  { key: 'supplies', label: 'Insumos', className: 'bg-series-3' },
  { key: 'other', label: 'Otros', className: 'bg-series-4' },
] as const;

export type CostSplit = Record<(typeof COST_PARTS)[number]['key'], number>;

/**
 * Barra fina: cuánto del precio se lleva cada parte del costo. Lo que queda sin pintar
 * (gris) es la ganancia. Sin precio, la barra muestra sólo la composición del costo.
 */
export function CostSplitBar({ split, price, className }: { split: CostSplit; price: number | null; className?: string }) {
  const cost = COST_PARTS.reduce((s, p) => s + Math.max(split[p.key], 0), 0);
  const rest = price != null ? Math.max(price - cost, 0) : 0;
  if (cost + rest <= 0) return null;
  return (
    <div className={clsx('flex h-2 gap-0.5 overflow-hidden rounded-full', className)} aria-hidden>
      {COST_PARTS.map((p) =>
        split[p.key] > 0 ? <span key={p.key} className={p.className} style={{ flex: `${split[p.key]} 1 0` }} /> : null,
      )}
      {rest > 0 && <span className="bg-line" style={{ flex: `${rest} 1 0` }} />}
    </div>
  );
}

export function LegendSwatch({ className }: { className: string }) {
  return <span className={clsx('inline-block size-2.5 shrink-0 rounded-full', className)} aria-hidden />;
}

/** Composición del costo a partir de una fila de la vista recipe_costs. */
export function costSplit(r: {
  material_cost: number | null;
  machine_cost: number | null;
  supplies_cost: number | null;
  labor_cost: number | null;
  extra_cost: number | null;
}): CostSplit {
  return {
    material: r.material_cost ?? 0,
    machine: r.machine_cost ?? 0,
    supplies: r.supplies_cost ?? 0,
    other: (r.labor_cost ?? 0) + (r.extra_cost ?? 0),
  };
}

/** Barra de composición con su leyenda: cada parte con su monto y su parte del precio. */
export function CostBreakdown({ split, price, format }: { split: CostSplit; price: number | null; format: (v: number) => string }) {
  const cost = COST_PARTS.reduce((s, p) => s + split[p.key], 0);
  const whole = price && price > 0 ? price : cost;
  const share = (v: number) => (whole > 0 ? `${Math.round((v / whole) * 100)} %` : '');
  const profit = price != null ? price - cost : null;
  return (
    <div>
      <CostSplitBar split={split} price={price} />
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {COST_PARTS.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <LegendSwatch className={p.className} />
            <span className="text-muted">{p.label}</span>
            <span className="font-semibold tabular-nums">{format(split[p.key])}</span>
            <span className="text-xs text-muted tabular-nums">{share(split[p.key])}</span>
          </li>
        ))}
        {profit != null && (
          <li className="flex items-center gap-2">
            <LegendSwatch className="bg-line" />
            <span className="text-muted">{profit >= 0 ? 'Ganancia' : 'Pérdida'}</span>
            <span className={clsx('font-semibold tabular-nums', profit < 0 && 'text-danger')}>{format(profit)}</span>
            <span className="text-xs text-muted tabular-nums">{profit >= 0 ? share(profit) : ''}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
