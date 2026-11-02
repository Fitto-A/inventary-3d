import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Search, UserPlus } from 'lucide-react';
import { formatMoney, normalizeText, type VariantStockRow } from '@inv3d/core';
import { useTable, useVariantStock } from '../lib/data';
import { useBusiness } from '../lib/session';
import { Select } from './forms';
import { StockBadge } from './ui';

export function matchesVariant(v: VariantStockRow, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const haystack = normalizeText(`${v.product_name} ${v.sku} ${v.colors ?? ''} ${v.product_code}`);
  return q.split(' ').every((word) => haystack.includes(word));
}

/** Buscador de variantes con lista desplegable. */
export function VariantPicker({
  onPick,
  placeholder = 'Buscar producto, color o SKU…',
  autoFocus,
}: {
  onPick: (v: VariantStockRow) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const business = useBusiness();
  const { data = [] } = useVariantStock();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => data.filter((v) => v.active && matchesVariant(v, query)).slice(0, 12), [data, query]);

  const pick = (v: VariantStockRow) => {
    onPick(v);
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        autoFocus={autoFocus}
        value={query}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter' && results[active]) {
            e.preventDefault();
            pick(results[active]);
          } else return;
          e.preventDefault();
        }}
        className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
      {open && query && (
        <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-muted">Sin resultados</li>}
          {results.map((v, i) => (
            <li key={v.variant_id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(v)}
                onMouseEnter={() => setActive(i)}
                className={clsx('flex w-full items-center justify-between gap-3 px-3 py-2 text-left', i === active && 'bg-canvas')}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{v.product_name}</span>
                  <span className="block truncate text-xs text-muted">
                    {v.sku}
                    {v.colors && ` · ${v.colors}`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="tabular-nums text-muted">{formatMoney(v.list_price, business)}</span>
                  <span className="w-10 text-right tabular-nums">{v.on_hand} u.</span>
                  <StockBadge status={v.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const NEW_CUSTOMER = '__new__';

/**
 * Selector de cliente con opción de cargar uno nuevo. `value` es un id, '' (sin cliente)
 * o NEW_CUSTOMER; en ese caso el nombre nuevo va en `newName`.
 */
export function CustomerField({
  value,
  newName,
  onChange,
}: {
  value: string;
  newName: string;
  onChange: (value: string, newName: string) => void;
}) {
  const customers = useTable('customers');
  return (
    <div className="space-y-2">
      <Select value={value} onChange={(e) => onChange(e.target.value, newName)}>
        <option value="">Sin cliente</option>
        {customers.data?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        <option value={NEW_CUSTOMER}>+ Nuevo cliente…</option>
      </Select>
      {value === NEW_CUSTOMER && (
        <div className="relative">
          <UserPlus className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={newName}
            onChange={(e) => onChange(value, e.target.value)}
            placeholder="Nombre del cliente"
            className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
      )}
    </div>
  );
}

/** Opciones de un <Select> a partir de una lista {id, name, active}. */
export function Options({ items, empty }: { items: { id: string; name: string; active?: boolean }[] | undefined; empty?: string }) {
  return (
    <>
      {empty !== undefined && <option value="">{empty}</option>}
      {items
        ?.filter((i) => i.active !== false)
        .map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
    </>
  );
}
