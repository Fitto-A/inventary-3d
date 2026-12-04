import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RotateCcw } from 'lucide-react';
import {
  applyReference,
  convertPrice,
  DEFAULT_FAILURE_PCT,
  DEFAULT_HOURS_PER_DAY,
  findReferenceModel,
  formatMoney,
  formatNumber,
  printerHourlyCost,
  usageStats,
  type PrinterDraft,
  type Tables,
} from '@inv3d/core';
import { Checkbox, Field, Modal, NumberInput, Segmented, Select, Textarea } from '../../components/forms';
import { ReferenceHint } from '../../components/ReferenceHint';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { friendlyError, tableApi, useSaveMutation, useTable } from '../../lib/data';
import { usePrinterModels } from '../../lib/references';
import { useBusiness } from '../../lib/session';
import { supabase } from '../../lib/supabase';

type FormState = PrinterDraft & {
  name: string;
  model_id: string;
  technology: 'fdm' | 'resin';
  is_default: boolean;
  active: boolean;
  notes: string;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

export function PrinterForm({
  printer,
  settings,
  onClose,
}: {
  printer: Tables<'printers'> | null;
  settings: Tables<'business_settings'>;
  onClose: () => void;
}) {
  const business = useBusiness();
  const models = usePrinterModels();
  const printers = useTable('printers');
  const usdBusiness = business.currency === 'USD';
  const usdRate = usdBusiness ? 1 : settings.usd_rate;

  const [v, setV] = useState<FormState>(() => ({
    name: printer?.name ?? '',
    model_id: printer?.model_id ?? '',
    technology: printer?.technology ?? 'fdm',
    priceMode: printer?.purchase_price_usd != null ? 'usd' : 'local',
    price: printer?.purchase_price_usd ?? printer?.purchase_price ?? 0,
    lifetimeHours: printer?.lifetime_hours ?? 5000,
    powerWatts: printer?.power_watts ?? 0,
    maintenancePerHour: printer?.maintenance_per_hour ?? 0,
    failurePct: printer?.failure_pct ?? DEFAULT_FAILURE_PCT,
    hoursPerDay: printer?.hours_per_day ?? DEFAULT_HOURS_PER_DAY,
    hourlyCostOverride: printer?.hourly_cost_override ?? null,
    is_default: printer?.is_default ?? !(printers.data ?? []).some((p) => p.is_default),
    active: printer?.active ?? true,
    notes: printer?.notes ?? '',
  }));

  // Una impresora nueva arranca con la genérica FDM, salvo que ya se haya tocado algún valor de costo.
  const costTouched = useRef(printer != null);
  useEffect(() => {
    if (costTouched.current || !models.data) return;
    const generic = findReferenceModel(models.data, null, 'fdm');
    if (!generic) return;
    costTouched.current = true;
    setV((prev) => ({ ...applyReference(prev, generic, business.currency, usdRate), model_id: generic.id }));
  }, [models.data, business.currency, usdRate]);

  const setCost = (changes: Partial<FormState>) => {
    costTouched.current = true;
    setV((prev) => ({ ...prev, ...changes }));
  };

  const reference = findReferenceModel(models.data ?? [], v.model_id || null, v.technology);
  const useOverride = v.hourlyCostOverride != null;
  const inUsd = v.priceMode === 'usd';
  const money = (value: number | null) => formatMoney(value, business);
  const dollars = (value: number) => formatMoney(value, { currency: 'USD', locale: business.locale });

  const preview = printerHourlyCost(
    {
      purchasePrice: inUsd ? 0 : v.price,
      purchasePriceUsd: inUsd ? v.price : null,
      lifetimeHours: v.lifetimeHours,
      powerWatts: v.powerWatts,
      maintenancePerHour: v.maintenancePerHour,
      failurePct: v.failurePct,
      hourlyCostOverride: v.hourlyCostOverride,
    },
    settings.kwh_price,
    usdRate,
  );
  const missingRate = preview.missingUsdRate;
  const usage = usageStats(v.hoursPerDay, v.lifetimeHours, preview.hourlyCost, v.powerWatts);

  // Referencias expresadas como se ven en el formulario.
  const refPriceUsd = reference?.reference_price_usd ?? null;
  const refPrice = refPriceUsd == null ? null : inUsd ? refPriceUsd : usdRate > 0 ? round2(refPriceUsd * usdRate) : null;
  const refMaintenance =
    reference?.maintenance_per_hour_usd != null && usdRate > 0 ? round2(reference.maintenance_per_hour_usd * usdRate) : null;

  const hint = (current: number, ref: number | null | undefined, label: (value: number) => string, restore: (value: number) => Partial<FormState>) =>
    ref != null && ref !== current ? <ReferenceHint label={label(ref)} onRestore={() => setCost(restore(ref))} /> : null;

  const chooseModel = (id: string) => {
    const model = models.data?.find((m) => m.id === id);
    costTouched.current = true;
    setV((prev) =>
      model
        ? {
            ...applyReference(prev, model, business.currency, usdRate),
            model_id: id,
            technology: model.technology,
            name: prev.name || `${model.brand} ${model.model}`,
          }
        : { ...prev, model_id: '' },
    );
  };

  const restore = () => {
    if (!reference) return;
    costTouched.current = true;
    setV((prev) => applyReference(prev, reference, business.currency, usdRate));
  };

  const save = useSaveMutation(async () => {
    if (!v.name.trim()) throw new Error('Poné un nombre.');
    if (v.lifetimeHours <= 0) throw new Error('La vida útil tiene que ser mayor a 0.');
    if (v.failurePct < 0 || v.failurePct > 100) throw new Error('Las fallas tienen que estar entre 0 y 100 %.');
    if (v.hoursPerDay < 0 || v.hoursPerDay > 24) throw new Error('Las horas por día tienen que estar entre 0 y 24.');
    if (missingRate) throw new Error('Cargá el dólar de costeo en Configuración → Parámetros.');
    const values = {
      name: v.name.trim(),
      model_id: v.model_id || null,
      technology: v.technology,
      purchase_price: inUsd ? 0 : v.price,
      purchase_price_usd: inUsd ? v.price : null,
      lifetime_hours: v.lifetimeHours,
      power_watts: v.powerWatts,
      maintenance_per_hour: v.maintenancePerHour,
      failure_pct: v.failurePct,
      hours_per_day: v.hoursPerDay,
      hourly_cost_override: v.hourlyCostOverride,
      is_default: v.is_default,
      active: v.active,
      notes: v.notes.trim() || null,
    };
    if (values.is_default) {
      let others = supabase.from('printers').update({ is_default: false }).eq('business_id', business.id).eq('is_default', true);
      if (printer) others = others.neq('id', printer.id);
      const { error } = await others;
      if (error) throw new Error(friendlyError(error.message));
    }
    const api = tableApi('printers', business.id);
    if (printer) await api.update(printer.id, values);
    else await api.insert(values);
  }, onClose);

  return (
    <Modal
      open
      size="lg"
      title={printer ? `Editar ${printer.name}` : 'Nueva impresora'}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm">
            Costo por hora: <span className="font-semibold">{missingRate && !useOverride ? '—' : money(preview.hourlyCost)}</span>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Modelo" hint="Carga valores de referencia que podés ajustar" className="sm:col-span-2">
          <Select value={v.model_id} onChange={(e) => chooseModel(e.target.value)}>
            <option value="">Otro / sin plantilla</option>
            {models.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.brand} {m.model} ({m.technology === 'resin' ? 'resina' : 'FDM'}, ~{m.power_watts} W)
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nombre">
          <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Tecnología">
          <Select value={v.technology} onChange={(e) => setV({ ...v, technology: e.target.value as 'fdm' | 'resin' })}>
            <option value="fdm">FDM (filamento)</option>
            <option value="resin">Resina</option>
          </Select>
        </Field>

        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink">Precio de compra</span>
            {!usdBusiness && (
              <Segmented
                label="Moneda del precio de compra"
                value={v.priceMode}
                onChange={(mode) => {
                  if (mode !== v.priceMode) setCost({ priceMode: mode, price: convertPrice(v.price, mode, usdRate) });
                }}
                options={[
                  { value: 'usd', label: 'USD' },
                  { value: 'local', label: business.currency },
                ]}
              />
            )}
          </div>
          <NumberInput aria-label="Precio de compra" min={0} value={v.price} onChange={(x) => setCost({ price: x ?? 0 })} />
          <div className="space-y-0.5 text-xs text-muted">
            {inUsd && usdRate > 0 && (
              <p>
                = {money(preview.purchasePriceLocal)} con dólar de costeo {money(usdRate)}
              </p>
            )}
            {missingRate && (
              <p className="font-semibold text-warning">
                Cargá el dólar de costeo en{' '}
                <Link to="/configuracion" className="underline">
                  Configuración → Parámetros
                </Link>
                .
              </p>
            )}
            <p>Amortización: {money(preview.amortizationPerHour)}/h. Sumá acá accesorios como el AMS si los compraste aparte.</p>
            {hint(v.price, refPrice, inUsd ? dollars : money, (price) => ({ price }))}
          </div>
        </div>

        <Field label="Vida útil (horas)" hint={hint(v.lifetimeHours, reference?.lifetime_hours, formatNumber, (lifetimeHours) => ({ lifetimeHours }))}>
          <NumberInput min={1} value={v.lifetimeHours} onChange={(x) => setCost({ lifetimeHours: x ?? 5000 })} />
        </Field>
        <Field
          label="Consumo promedio (W)"
          hint={
            <>
              Energía: {money(preview.energyPerHour)}/h con kWh a {money(settings.kwh_price)}
              {hint(v.powerWatts, reference?.power_watts, (w) => `${formatNumber(w)} W`, (powerWatts) => ({ powerWatts }))}
            </>
          }
        >
          <NumberInput min={0} value={v.powerWatts} onChange={(x) => setCost({ powerWatts: x ?? 0 })} />
        </Field>
        <Field
          label="Mantenimiento por hora"
          hint={
            <>
              Picos, correas, PEI… prorrateado
              {hint(v.maintenancePerHour, refMaintenance, money, (maintenancePerHour) => ({ maintenancePerHour }))}
            </>
          }
        >
          <NumberInput min={0} value={v.maintenancePerHour} onChange={(x) => setCost({ maintenancePerHour: x ?? 0 })} />
        </Field>
        <Field label="Fallas de impresión (%)" hint={`Recargo: ${money(preview.failurePerHour)}/h`}>
          <NumberInput min={0} max={100} value={v.failurePct} onChange={(x) => setCost({ failurePct: x ?? 0 })} />
        </Field>
        <Field label="Horas de uso por día" hint="Informativo: no cambia el costo por hora" className="sm:col-span-2">
          <NumberInput min={0} max={24} value={v.hoursPerDay} onChange={(x) => setCost({ hoursPerDay: x ?? 0 })} />
        </Field>
        <p className="rounded-xl bg-raised px-3 py-2 text-xs text-muted sm:col-span-2">
          {formatNumber(usage.hoursPerMonth)} h/mes
          {usage.lifetimeYears != null && ` · ${formatNumber(Math.round(usage.lifetimeYears * 10) / 10)} años de vida útil`}
          {!(missingRate && !useOverride) && ` · ${money(usage.monthlyCost)} de máquina por mes`}
          {` · ${formatNumber(Math.round(usage.monthlyKwh))} kWh/mes`}
        </p>

        <div className="space-y-2 sm:col-span-2">
          <Button variant="secondary" onClick={restore} disabled={!reference}>
            <RotateCcw className="size-4" />
            Restaurar valores de referencia
          </Button>
          <Checkbox
            label="Usar un costo por hora fijo en lugar de calcularlo"
            checked={useOverride}
            onChange={(on) => setCost({ hourlyCostOverride: on ? round2(preview.hourlyCost) : null })}
          />
          {useOverride && (
            <NumberInput min={0} aria-label="Costo por hora fijo" value={v.hourlyCostOverride} onChange={(x) => setCost({ hourlyCostOverride: x ?? 0 })} />
          )}
        </div>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
        <Checkbox label="Impresora por defecto" checked={v.is_default} onChange={(is_default) => setV({ ...v, is_default })} />
        <Checkbox label="Activa" checked={v.active} onChange={(active) => setV({ ...v, active })} />
        <div className="sm:col-span-2">
          <ErrorMessage error={save.error} />
        </div>
      </div>
    </Modal>
  );
}
