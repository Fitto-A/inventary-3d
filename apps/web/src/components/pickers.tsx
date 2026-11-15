import { useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, Palette, Plus, Search, UserPlus } from 'lucide-react';
import {
  choiceFromVariant,
  formatMoney,
  normalizeText,
  resolveCombination,
  slotLabel,
  type VariantChoice,
  type VariantStockRow,
} from '@inv3d/core';
import { useTable, useVariantStock } from '../lib/data';
import { useBusiness } from '../lib/session';
import { Segmented, Select } from './forms';
import { Button, ColorSwatch, StockBadge } from './ui';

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
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted" />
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
        className="w-full rounded-xl border border-line bg-surface py-3 pr-3 pl-10 text-[15px] placeholder:text-muted/70 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none"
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

export interface ComboboxItem {
  id: string;
  label: string;
  /** Dato secundario, a la derecha de la opción. */
  hint?: string;
  /** Texto extra por el que también se puede buscar (código, SKU…). */
  keywords?: string;
}

/** Select con buscador: muestra todas las opciones y las filtra a medida que se escribe. */
export function Combobox({
  label,
  items,
  value,
  onChange,
  placeholder = 'Elegí una opción…',
}: {
  label: string;
  items: ComboboxItem[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  // query null = no se está escribiendo: el campo muestra la opción elegida.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const selected = items.find((i) => i.id === value);
  const results = useMemo(() => {
    const q = normalizeText(query ?? '');
    if (!q) return items;
    const words = q.split(' ');
    return items.filter((i) => {
      const haystack = normalizeText(`${i.label} ${i.keywords ?? ''}`);
      return words.every((w) => haystack.includes(w));
    });
  }, [items, query]);

  const close = () => {
    setOpen(false);
    setQuery(null);
  };
  const show = () => {
    setOpen(true);
    setActive(Math.max(0, query === null ? items.findIndex((i) => i.id === value) : 0));
  };
  const pick = (item: ComboboxItem) => {
    onChange(item.id);
    close();
  };

  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${listId}-${results[active].id}` : undefined}
          autoComplete="off"
          value={query ?? selected?.label ?? ''}
          placeholder={placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={(e) => {
            e.target.select();
            show();
          }}
          onClick={() => !open && show()}
          onBlur={close}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              if (!open) show();
              else setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
            else if (e.key === 'Enter' && open && results[active]) pick(results[active]);
            else if (e.key === 'Escape' && open) close();
            else return;
            e.preventDefault();
          }}
          className="w-full rounded-[10px] border border-line bg-surface py-2 pr-9 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none"
        />
        <ChevronDown
          className={clsx('pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted transition-transform', open && 'rotate-180')}
        />
        {open && (
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            // Sin esto, el clic en la lista le saca el foco al campo y la cierra antes de elegir.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-[10px] border border-line bg-surface py-1 shadow-lg"
          >
            {results.length === 0 && <li className="px-3 py-2 text-sm text-muted">Ningún producto coincide con “{query}”.</li>}
            {results.map((item, i) => (
              <li
                key={item.id}
                id={`${listId}-${item.id}`}
                role="option"
                aria-selected={item.id === value}
                ref={i === active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                onClick={() => pick(item)}
                onMouseMove={() => setActive(i)}
                className={clsx('flex cursor-pointer items-center gap-3 px-3 py-2 text-sm', i === active && 'bg-raised')}
              >
                <span className={clsx('min-w-0 flex-1 truncate', item.id === value && 'font-semibold')}>{item.label}</span>
                {item.hint && <span className="shrink-0 text-xs text-muted">{item.hint}</span>}
                <Check className={clsx('size-4 shrink-0 text-brand-700', item.id !== value && 'invisible')} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * Elegir producto y colores en lugar de buscar el SKU. Si la combinación ya existe se usa
 * esa variante; si no, se marca como nueva y la base la crea al guardar.
 */
export function CombinationPicker({ onPick, actionLabel = 'Agregar' }: { onPick: (choice: VariantChoice) => void; actionLabel?: string }) {
  const { data: stock = [] } = useVariantStock();
  const products = useTable('products');
  const colors = useTable('colors');
  const [productId, setProductId] = useState('');
  const [slots, setSlots] = useState<(string | null)[]>([]);
  /** Producto de varios colores impreso entero de un color: el mismo color va a todas las partes. */
  const [single, setSingle] = useState(false);

  const product = products.data?.find((p) => p.id === productId);
  const activeColors = (colors.data ?? []).filter((c) => c.active);
  const complete = !!product && slots.length === product.color_slots && slots.every(Boolean);
  const choice = complete ? resolveCombination(stock, product, slots as string[], colors.data ?? []) : null;

  const productItems = useMemo<ComboboxItem[]>(
    () =>
      (products.data ?? [])
        .filter((p) => p.active)
        .map((p) => ({
          id: p.id,
          label: p.name,
          keywords: p.code,
          hint: p.color_slots > 0 ? `${p.color_slots} ${p.color_slots === 1 ? 'color' : 'colores'}` : undefined,
        })),
    [products.data],
  );

  const selectProduct = (id: string) => {
    setProductId(id);
    setSingle(false);
    const p = products.data?.find((x) => x.id === id);
    setSlots(Array.from({ length: p?.color_slots ?? 0 }, () => null));
  };

  return (
    <div className="space-y-3 rounded-lg border border-line bg-canvas/50 p-4">
      <Combobox label="Producto" items={productItems} value={productId} onChange={selectProduct} placeholder="Elegí o buscá un producto…" />

      {product && product.color_slots > 1 && (
        <Segmented
          label="Cómo se imprimió"
          value={single ? 'single' : 'parts'}
          onChange={(v) => {
            const next = v === 'single';
            setSingle(next);
            // Al pasar a un solo color se conserva el de la primera parte, si ya estaba elegido.
            if (next) setSlots((prev) => prev.map(() => prev[0] ?? null));
          }}
          options={[
            { value: 'parts', label: `${product.color_slots} colores` },
            { value: 'single', label: 'Todo de un color' },
          ]}
        />
      )}

      {product &&
        (single ? slots.slice(0, 1) : slots).map((picked, i) => (
          <div key={i}>
            <p className="mb-1.5 text-xs font-medium text-muted">{single ? 'Color' : slotLabel(product, i)}</p>
            <div className="flex flex-wrap gap-1.5">
              {activeColors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={picked === c.id}
                  onClick={() => setSlots((prev) => prev.map((x, j) => (single || j === i ? c.id : x)))}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs ring-1',
                    picked === c.id ? 'bg-brand-50 font-medium text-ink ring-brand-500' : 'text-muted ring-line hover:bg-surface hover:text-ink',
                  )}
                >
                  <ColorSwatch hex={c.hex} className="size-3.5" />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        ))}

      {product && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="text-sm">
            {choice ? (
              <>
                <span className="text-xs tracking-wide">{choice.sku}</span>
                <span className="ml-2 text-xs text-muted">
                  {choice.variant_id ? `ya existe · stock ${choice.on_hand}` : 'combinación nueva: se crea al guardar'}
                </span>
              </>
            ) : (
              <span className="text-xs text-muted">{single ? 'Elegí el color.' : 'Elegí un color para cada parte.'}</span>
            )}
          </p>
          <Button
            variant="secondary"
            disabled={!choice}
            onClick={() => {
              if (!choice) return;
              onPick(choice);
              setSlots((prev) => prev.map(() => null));
            }}
          >
            <Plus className="size-4" />
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Buscador de variantes + botón para armar una combinación nueva de producto y colores. */
export function VariantOrCombinationPicker({ onPick, placeholder }: { onPick: (choice: VariantChoice) => void; placeholder?: string }) {
  const [combining, setCombining] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="flex-1">
          <VariantPicker placeholder={placeholder} onPick={(v) => onPick(choiceFromVariant(v))} />
        </div>
        <Button variant={combining ? 'primary' : 'secondary'} onClick={() => setCombining((x) => !x)} aria-expanded={combining}>
          <Palette className="size-4" />
          Producto + colores
        </Button>
      </div>
      {combining && <CombinationPicker onPick={onPick} />}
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
            className="w-full rounded-xl border border-line bg-surface py-3 pr-3 pl-10 text-[15px] placeholder:text-muted/70 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none"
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
