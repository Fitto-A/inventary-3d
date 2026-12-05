import clsx from 'clsx';
import { formatMoney } from '@inv3d/core';
import { Field, NumberInput } from '../../components/forms';
import { useBusiness } from '../../lib/session';

/** Precio de lista: avisa cuando falta y ofrece el sugerido según costo y margen objetivo. */
export function PriceField({
  value,
  onChange,
  suggested,
  missing,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  suggested: number | null;
  /** Qué falta para poder sugerir un precio. */
  missing: string;
}) {
  const business = useBusiness();
  const empty = value == null;
  return (
    <div className="space-y-1">
      <Field label="Precio de lista" hint={empty && <span className="font-medium text-warning">El artículo quedará sin precio</span>}>
        <NumberInput allowEmpty min={0} value={value} onChange={onChange} className={clsx(empty && 'border-warning! bg-warning-soft!')} />
      </Field>
      {suggested != null && suggested > 0 ? (
        <p className="text-xs text-muted">
          Sugerido: <span className="tabular-nums">{formatMoney(suggested, business)}</span>{' '}
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => onChange(Math.round(suggested * 100) / 100)}>
            Usar
          </button>
        </p>
      ) : (
        <p className="text-xs text-muted">{missing}</p>
      )}
    </div>
  );
}
