import { useCallback, useEffect, useState, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import clsx from 'clsx';
import { CircleCheck, Info, Trash2, X } from 'lucide-react';

const control =
  'w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/20 disabled:bg-raised disabled:text-muted';

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block space-y-1.5', className)}>
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={clsx(control, 'pr-8', className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={2} className={clsx(control, className)} {...props} />;
}

export function NumberInput({
  value,
  onChange,
  className,
  allowEmpty,
  ...props
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  allowEmpty?: boolean;
  className?: string;
  min?: number;
  max?: number;
  step?: number | 'any';
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      step={props.step ?? 'any'}
      className={clsx(control, 'tabular-nums', className)}
      value={value ?? ''}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === '') onChange(allowEmpty ? null : 0);
        else onChange(Number(raw));
      }}
      {...props}
    />
  );
}

export function Checkbox({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border-line accent-brand-500"
      />
      {label}
    </label>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-backdrop" onClick={onClose} />
      <div
        className={clsx(
          'relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-line bg-surface shadow-2xl sm:rounded-2xl',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-2xl',
          size === 'xl' && 'sm:max-w-4xl',
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button aria-label="Cerrar" onClick={onClose} className="rounded-lg p-1 text-muted hover:bg-raised hover:text-ink">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export interface ConfirmRequest {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
}

/**
 * Confirmación propia en lugar de `window.confirm`. Se usa con `useConfirm()`:
 * `confirm({ title, onConfirm })` y se renderiza `dialog` en cualquier parte del componente.
 */
export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  // En captura y frenando la propagación: si el diálogo se abrió sobre otro modal,
  // Escape cierra sólo este.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="absolute inset-0 bg-backdrop" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
            <Trash2 className="size-5" />
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 id="confirm-title" className="font-display text-base leading-snug font-bold break-words">
              {request.title}
            </h2>
            <p className="mt-1.5 text-sm text-muted">{request.message ?? 'Esta acción no se puede deshacer.'}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="rounded-[10px] border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-ink/25 hover:bg-raised focus-visible:ring-3 focus-visible:ring-brand-500/30 focus-visible:outline-none"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              request.onConfirm();
            }}
            className="rounded-[10px] bg-danger px-4 py-2 text-sm font-semibold text-surface hover:bg-danger/90 focus-visible:ring-3 focus-visible:ring-danger/30 focus-visible:outline-none"
          >
            {request.confirmLabel ?? 'Borrar'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const close = useCallback(() => setRequest(null), []);
  return { confirm: setRequest, dialog: request ? <ConfirmDialog request={request} onClose={close} /> : null };
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" className="mb-6 inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={clsx(
            'rounded-lg px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors',
            value === t.value ? 'bg-ink text-surface' : 'text-muted hover:bg-raised hover:text-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'success', children }: { tone?: 'success' | 'info'; children: ReactNode }) {
  return (
    <p
      role="status"
      className={clsx(
        'flex items-start gap-2 rounded-[10px] px-3 py-2 text-sm font-medium',
        tone === 'success' ? 'bg-success-soft text-success' : 'bg-info-soft text-info',
      )}
    >
      {tone === 'success' ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
      {children}
    </p>
  );
}

/** Minutos ↔ horas y minutos, para tiempos de impresión. */
export function DurationInput({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  return (
    <div className="flex items-center gap-2">
      <NumberInput aria-label="Horas" value={h} min={0} step={1} onChange={(v) => onChange((v ?? 0) * 60 + m)} className="w-20" />
      <span className="text-sm text-muted">h</span>
      <NumberInput aria-label="Minutos" value={m} min={0} max={59} step={1} onChange={(v) => onChange(h * 60 + (v ?? 0))} className="w-20" />
      <span className="text-sm text-muted">min</span>
    </div>
  );
}

const ALIGN = { left: 'text-left', right: 'text-right tabular-nums', center: 'text-center' } as const;

export function Th({ children, align = 'left', className }: { children?: ReactNode; align?: keyof typeof ALIGN; className?: string }) {
  return <th className={clsx('px-3 py-3 font-medium first:pl-5 last:pr-5', ALIGN[align], className)}>{children}</th>;
}

export function Td({ children, align = 'left', className }: { children?: ReactNode; align?: keyof typeof ALIGN; className?: string }) {
  return <td className={clsx('px-3 py-3 first:pl-5 last:pr-5', ALIGN[align], className)}>{children}</td>;
}

export function TableShell({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-raised text-xs text-muted">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

/** Botones de opción única siempre visibles (período, vista…). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors',
            value === o.value ? 'bg-ink text-surface' : 'text-muted hover:bg-raised hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
