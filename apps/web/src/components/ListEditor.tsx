import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, formatNumber, type Database, type Tables } from '@inv3d/core';
import { tableApi, useSaveMutation, useTable } from '../lib/data';
import { useBusiness } from '../lib/session';
import { ColorSwatch } from '../routes/catalog/VariantForm';
import { Checkbox, Field, Modal, NumberInput, TableShell, Td, Th } from './forms';
import { Button, Card, ErrorMessage, Input } from './ui';

type TableName = keyof Database['public']['Tables'];

export interface Column {
  key: string;
  label: string;
  type: 'text' | 'code' | 'number' | 'percent' | 'money' | 'boolean' | 'color';
  hint?: string;
  required?: boolean;
  /** Sólo en el formulario, no como columna. */
  formOnly?: boolean;
}

type Row = Record<string, unknown> & { id: string };

/**
 * Tabla editable para listas simples (insumos, canales, medios de pago, ubicaciones,
 * categorías, colores, etiquetas). `exclusive` es un campo booleano que sólo puede estar
 * activo en una fila (ej.: ubicación por defecto).
 */
export function ListEditor<T extends TableName>({
  table,
  title,
  description,
  columns,
  defaults = {},
  order = 'name',
  exclusive,
}: {
  table: T;
  title: string;
  description?: string;
  columns: Column[];
  defaults?: Partial<Tables<T>>;
  order?: string;
  exclusive?: string;
}) {
  const business = useBusiness();
  const list = useTable(table, order);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const canDelete = business.role === 'owner' || business.role === 'admin';
  const api = tableApi(table, business.id);

  const remove = useSaveMutation((id: string) => api.remove(id));
  const rows = (list.data ?? []) as unknown as Row[];
  const visibleColumns = columns.filter((c) => !c.formOnly);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        <Button variant="secondary" onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          Agregar
        </Button>
      </div>
      <ErrorMessage error={list.error ?? remove.error} />
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">Sin registros.</p>
      ) : (
        <TableShell
          head={
            <>
              {visibleColumns.map((c) => (
                <Th key={c.key} align={['number', 'percent', 'money'].includes(c.type) ? 'right' : c.type === 'boolean' ? 'center' : 'left'}>
                  {c.label}
                </Th>
              ))}
              <Th />
            </>
          }
        >
          {rows.map((row) => (
            <tr key={row.id} className={clsx('hover:bg-raised', row.active === false && 'opacity-60')}>
              {visibleColumns.map((c) => (
                <Td key={c.key} align={['number', 'percent', 'money'].includes(c.type) ? 'right' : c.type === 'boolean' ? 'center' : 'left'}>
                  <CellView column={c} value={row[c.key]} />
                </Td>
              ))}
              <Td align="right">
                <span className="flex justify-end gap-1">
                  <Button variant="ghost" className="px-2 py-1" aria-label="Editar" onClick={() => setEditing(row)}>
                    <Pencil className="size-4" />
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      className="px-2 py-1"
                      aria-label="Borrar"
                      onClick={() => window.confirm(`¿Borrar "${String(row.name ?? '')}"?`) && remove.mutate(row.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </span>
              </Td>
            </tr>
          ))}
        </TableShell>
      )}
      {editing && (
        <RowForm
          title={title}
          columns={columns}
          row={editing === 'new' ? null : editing}
          defaults={defaults as Record<string, unknown>}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            if (exclusive && values[exclusive] === true) {
              for (const other of rows.filter((r) => r[exclusive] === true && r.id !== (editing === 'new' ? '' : editing.id))) {
                await api.update(other.id, { [exclusive]: false } as never);
              }
            }
            if (editing === 'new') await api.insert(values as never);
            else await api.update(editing.id, values as never);
          }}
        />
      )}
    </Card>
  );
}

function CellView({ column, value }: { column: Column; value: unknown }) {
  const business = useBusiness();
  switch (column.type) {
    case 'boolean':
      return value ? <span className="text-success">Sí</span> : <span className="text-muted">No</span>;
    case 'money':
      return <>{formatMoney(value as number, business)}</>;
    case 'percent':
      return <>{value ? `${formatNumber(value as number)} %` : '—'}</>;
    case 'number':
      return <>{formatNumber(value as number)}</>;
    case 'color':
      return (
        <span className="inline-flex items-center gap-2">
          <ColorSwatch hex={(value as string) ?? null} />
          <span className="text-xs tracking-wide text-muted">{(value as string) ?? '—'}</span>
        </span>
      );
    case 'code':
      return <span className="text-xs tracking-wide">{String(value ?? '')}</span>;
    default:
      return <>{value == null || value === '' ? '—' : String(value)}</>;
  }
}

function RowForm({
  title,
  columns,
  row,
  defaults,
  onClose,
  onSave,
}: {
  title: string;
  columns: Column[];
  row: Row | null;
  defaults: Record<string, unknown>;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      columns.map((c) => [c.key, row ? row[c.key] : (defaults[c.key] ?? (c.type === 'boolean' ? c.key === 'active' : ['number', 'percent', 'money'].includes(c.type) ? 0 : ''))]),
    ),
  );
  const set = (key: string, value: unknown) => setValues((v) => ({ ...v, [key]: value }));

  const save = useSaveMutation(async () => {
    const missing = columns.find((c) => c.required && !String(values[c.key] ?? '').trim());
    if (missing) throw new Error(`Completá "${missing.label}".`);
    const clean = Object.fromEntries(
      columns.map((c) => {
        const v = values[c.key];
        if (c.type === 'text' || c.type === 'color') return [c.key, typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim() : v];
        if (c.type === 'code') return [c.key, String(v ?? '').trim().toUpperCase()];
        return [c.key, v];
      }),
    );
    await onSave(clean);
  }, onClose);

  return (
    <Modal
      open
      title={`${row ? 'Editar' : 'Agregar'} · ${title}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {columns.map((c) => {
          const v = values[c.key];
          if (c.type === 'boolean') return <Checkbox key={c.key} label={c.label} checked={Boolean(v)} onChange={(x) => set(c.key, x)} />;
          if (['number', 'percent', 'money'].includes(c.type)) {
            return (
              <Field key={c.key} label={c.type === 'percent' ? `${c.label} (%)` : c.label} hint={c.hint}>
                <NumberInput min={0} value={(v as number) ?? 0} onChange={(x) => set(c.key, x ?? 0)} />
              </Field>
            );
          }
          if (c.type === 'color') {
            return (
              <Field key={c.key} label={c.label} hint={c.hint}>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    aria-label={c.label}
                    value={(v as string) || '#cccccc'}
                    onChange={(e) => set(c.key, e.target.value.toUpperCase())}
                    className="h-9 w-12 cursor-pointer rounded border border-line"
                  />
                  <Input value={(v as string) ?? ''} onChange={(e) => set(c.key, e.target.value)} placeholder="#RRGGBB o vacío" className="font-mono" />
                </div>
              </Field>
            );
          }
          return (
            <Field key={c.key} label={c.label} hint={c.hint}>
              <Input
                value={(v as string) ?? ''}
                className={c.type === 'code' ? 'font-mono uppercase' : undefined}
                onChange={(e) => set(c.key, e.target.value)}
              />
            </Field>
          );
        })}
        <ErrorMessage error={save.error} />
      </div>
    </Modal>
  );
}
