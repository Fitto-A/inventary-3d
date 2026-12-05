import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { formatMoney, formatPercent, needsRateAlert, rateDifference, type Tables } from '@inv3d/core';
import { ListEditor } from '../../components/ListEditor';
import { ReferenceHint } from '../../components/ReferenceHint';
import { Field, NumberInput, Notice, Select, Tabs } from '../../components/forms';
import { Button, Card, ErrorMessage, Input, PageHeader } from '../../components/ui';
import { friendlyError, useSaveMutation, useSettings } from '../../lib/data';
import { useCostReference, useOfficialUsdRate } from '../../lib/references';
import { useBusiness, useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { ImportCard } from './ImportCard';

type Tab = 'business' | 'lists' | 'colors' | 'team' | 'import';

export function SettingsPage() {
  const business = useBusiness();
  const [tab, setTab] = useState<Tab>('business');
  return (
    <>
      <PageHeader title="Configuración" description={`${business.name} · ${business.currency}`} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'business', label: 'Negocio y costos' },
          { value: 'lists', label: 'Listas' },
          { value: 'colors', label: 'Colores y etiquetas' },
          { value: 'team', label: 'Equipo' },
          { value: 'import', label: 'Importar' },
        ]}
      />
      <div className="max-w-4xl space-y-6">
        {tab === 'business' && (
          <>
            <BusinessCard />
            <ParametersCard />
          </>
        )}
        {tab === 'lists' && (
          <>
            <ListEditor
              table="payment_methods"
              title="Medios de pago"
              description="La comisión se descuenta de la ganancia de cada venta."
              order="sort_order"
              defaults={{ active: true }}
              columns={[
                { key: 'name', label: 'Nombre', type: 'text', required: true },
                { key: 'fee_pct', label: 'Comisión', type: 'percent' },
                { key: 'fee_fixed', label: 'Costo fijo por venta', type: 'money' },
                { key: 'sort_order', label: 'Orden', type: 'number', formOnly: true },
                { key: 'active', label: 'Activo', type: 'boolean' },
              ]}
            />
            <ListEditor
              table="sales_channels"
              title="Canales de venta"
              description="Local, feria, online, marketplace… con su comisión si la tiene."
              order="sort_order"
              defaults={{ active: true }}
              columns={[
                { key: 'name', label: 'Nombre', type: 'text', required: true },
                { key: 'fee_pct', label: 'Comisión', type: 'percent' },
                { key: 'fee_fixed', label: 'Costo fijo por venta', type: 'money' },
                { key: 'sort_order', label: 'Orden', type: 'number', formOnly: true },
                { key: 'active', label: 'Activo', type: 'boolean' },
              ]}
            />
            <ListEditor
              table="locations"
              title="Ubicaciones de stock"
              exclusive="is_default"
              defaults={{ active: true }}
              columns={[
                { key: 'name', label: 'Nombre', type: 'text', required: true },
                { key: 'is_default', label: 'Principal', type: 'boolean' },
                { key: 'active', label: 'Activa', type: 'boolean' },
              ]}
            />
            <ListEditor
              table="categories"
              title="Categorías de producto"
              order="sort_order"
              defaults={{ active: true }}
              columns={[
                { key: 'name', label: 'Nombre', type: 'text', required: true },
                { key: 'sort_order', label: 'Orden', type: 'number', formOnly: true },
                { key: 'active', label: 'Activa', type: 'boolean' },
              ]}
            />
          </>
        )}
        {tab === 'colors' && (
          <>
            <ListEditor
              table="colors"
              title="Colores"
              description="El código (3 letras) se usa para armar el SKU: LIZ-NEG-ROJ."
              defaults={{ active: true }}
              columns={[
                { key: 'name', label: 'Nombre', type: 'text', required: true },
                { key: 'code', label: 'Código', type: 'code', required: true, hint: 'Hasta 6 letras o números' },
                { key: 'hex', label: 'Muestra', type: 'color', hint: 'Opcional, para verlo en pantalla' },
                { key: 'active', label: 'Activo', type: 'boolean' },
              ]}
            />
            <ListEditor
              table="tags"
              title="Etiquetas"
              description="Agrupadas: por ejemplo grupo Edad con +1, +3, +5; o Temática, Colección…"
              order="tag_group"
              defaults={{ tag_group: 'General' }}
              columns={[
                { key: 'tag_group', label: 'Grupo', type: 'text', required: true },
                { key: 'name', label: 'Etiqueta', type: 'text', required: true },
                { key: 'sort_order', label: 'Orden', type: 'number', formOnly: true },
              ]}
            />
          </>
        )}
        {tab === 'team' && <TeamCard />}
        {tab === 'import' && <ImportCard />}
      </div>
    </>
  );
}

function useCanEdit() {
  const business = useBusiness();
  return business.role === 'owner' || business.role === 'admin';
}

function BusinessCard() {
  const business = useBusiness();
  const canEdit = useCanEdit();
  const [v, setV] = useState({ name: business.name, currency: business.currency, locale: business.locale, timezone: business.timezone });
  const [saved, setSaved] = useState(false);

  const save = useSaveMutation(async () => {
    if (!v.name.trim()) throw new Error('Poné el nombre del negocio.');
    const { error } = await supabase
      .from('businesses')
      .update({ ...v, name: v.name.trim(), currency: v.currency.toUpperCase() })
      .eq('id', business.id);
    if (error) throw new Error(friendlyError(error.message));
  }, () => setSaved(true));

  return (
    <Card className="p-5">
      <h2 className="mb-4 font-semibold">Negocio</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" className="sm:col-span-2">
          <Input disabled={!canEdit} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Moneda" hint={`Así se ven los importes: ${formatMoney(12345.5, { currency: /^[A-Z]{3}$/i.test(v.currency) ? v.currency.toUpperCase() : 'ARS', locale: v.locale })}`}>
          <Select disabled={!canEdit} value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })}>
            {['ARS', 'USD', 'UYU', 'CLP', 'MXN', 'COP', 'PEN', 'BRL', 'EUR'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Formato regional">
          <Select disabled={!canEdit} value={v.locale} onChange={(e) => setV({ ...v, locale: e.target.value })}>
            {[
              ['es-AR', 'Español (Argentina)'],
              ['es-UY', 'Español (Uruguay)'],
              ['es-CL', 'Español (Chile)'],
              ['es-MX', 'Español (México)'],
              ['es-CO', 'Español (Colombia)'],
              ['es-ES', 'Español (España)'],
              ['pt-BR', 'Português (Brasil)'],
              ['en-US', 'English (US)'],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-4 space-y-3">
        <ErrorMessage error={save.error} />
        {saved && <Notice>Datos guardados.</Notice>}
        {canEdit ? (
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar
          </Button>
        ) : (
          <p className="text-sm text-muted">Sólo el dueño o un administrador pueden cambiar estos datos.</p>
        )}
      </div>
    </Card>
  );
}

function ParametersCard() {
  const business = useBusiness();
  const settings = useSettings();
  if (!settings.data) return null;
  return <ParametersForm key={settings.data.updated_at} settings={settings.data} currencyHint={(v) => formatMoney(v, business)} />;
}

function ParametersForm({ settings, currencyHint }: { settings: Tables<'business_settings'>; currencyHint: (v: number) => string }) {
  const business = useBusiness();
  const canEdit = useCanEdit();
  const [v, setV] = useState({
    kwh_price: settings.kwh_price,
    usd_rate: settings.usd_rate,
    labor_hour_cost: settings.labor_hour_cost,
    target_margin_pct: Math.round(settings.target_margin * 1000) / 10,
    default_low_stock: settings.default_low_stock,
    default_waste_pct: settings.default_waste_pct,
    default_labor_minutes: settings.default_labor_minutes,
  });
  const [saved, setSaved] = useState(false);
  const reference = useCostReference().data;
  const official = useOfficialUsdRate().data;
  const usesUsdRate = business.currency !== 'USD';
  const difference = official ? rateDifference(v.usd_rate, official) : null;

  const save = useSaveMutation(async () => {
    if (v.target_margin_pct < 0 || v.target_margin_pct >= 100) throw new Error('El margen objetivo tiene que estar entre 0 y 99 %.');
    const { error } = await supabase
      .from('business_settings')
      .update({
        kwh_price: v.kwh_price,
        ...(usesUsdRate && { usd_rate: v.usd_rate }),
        labor_hour_cost: v.labor_hour_cost,
        target_margin: v.target_margin_pct / 100,
        default_low_stock: Math.round(v.default_low_stock),
        default_waste_pct: v.default_waste_pct,
        default_labor_minutes: v.default_labor_minutes,
      })
      .eq('business_id', business.id);
    if (error) throw new Error(friendlyError(error.message));
  }, () => setSaved(true));

  return (
    <Card className="p-5">
      <h2 className="font-semibold">Parámetros de costo</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">Valores por defecto que usan las recetas, las impresoras y las alertas. Ajustalos a tu realidad.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Precio del kWh"
          hint={
            <>
              Energía de una impresora de 120 W: {currencyHint(0.12 * v.kwh_price)} por hora
              {reference && reference.kwh_price !== v.kwh_price && (
                <ReferenceHint
                  label={`${currencyHint(reference.kwh_price)} (${reference.kwh_note})`}
                  onRestore={canEdit ? () => setV({ ...v, kwh_price: reference.kwh_price }) : undefined}
                />
              )}
            </>
          }
        >
          <NumberInput disabled={!canEdit} min={0} value={v.kwh_price} onChange={(x) => setV({ ...v, kwh_price: x ?? 0 })} />
        </Field>
        {usesUsdRate && (
          <div className="space-y-1.5">
            <Field
              label="Dólar de costeo"
              hint={
                settings.usd_rate_updated_at
                  ? `Actualizado el ${new Date(settings.usd_rate_updated_at).toLocaleDateString(business.locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}`
                  : 'Convierte los precios de impresoras cargados en USD'
              }
            >
              <NumberInput disabled={!canEdit} min={0} value={v.usd_rate} onChange={(x) => setV({ ...v, usd_rate: x ?? 0 })} />
            </Field>
            {official && (
              <p className={clsx('flex flex-wrap items-center gap-x-2 text-xs', needsRateAlert(v.usd_rate, official) ? 'font-semibold text-warning' : 'text-muted')}>
                <span>
                  Oficial hoy: {currencyHint(official)}
                  {difference != null && difference !== 0 && ` ${difference > 0 ? '▲' : '▼'} ${formatPercent(Math.abs(difference), business.locale)}`}
                </span>
                {canEdit && official !== v.usd_rate && (
                  <button type="button" className="font-semibold text-brand-700 underline" onClick={() => setV({ ...v, usd_rate: official })}>
                    Usar este valor
                  </button>
                )}
              </p>
            )}
          </div>
        )}
        <Field label="Costo de mano de obra por hora" hint="Para post-procesado y armado en las recetas">
          <NumberInput disabled={!canEdit} min={0} value={v.labor_hour_cost} onChange={(x) => setV({ ...v, labor_hour_cost: x ?? 0 })} />
        </Field>
        <Field label="Margen objetivo (%)" hint="Se usa para el precio sugerido">
          <NumberInput disabled={!canEdit} min={0} max={99} value={v.target_margin_pct} onChange={(x) => setV({ ...v, target_margin_pct: x ?? 0 })} />
        </Field>
        <Field label="Merma por defecto (%)" hint="Filamento extra en las recetas nuevas">
          <NumberInput disabled={!canEdit} min={0} value={v.default_waste_pct} onChange={(x) => setV({ ...v, default_waste_pct: x ?? 0 })} />
        </Field>
        <Field label="Mano de obra por defecto (min)" hint="Por unidad, en las recetas nuevas">
          <NumberInput disabled={!canEdit} min={0} value={v.default_labor_minutes} onChange={(x) => setV({ ...v, default_labor_minutes: x ?? 0 })} />
        </Field>
        <Field label="Aviso de stock bajo por defecto" hint="Para variantes nuevas (0 = a pedido)">
          <NumberInput disabled={!canEdit} min={0} step={1} value={v.default_low_stock} onChange={(x) => setV({ ...v, default_low_stock: x ?? 0 })} />
        </Field>
      </div>
      <div className="mt-4 space-y-3">
        <ErrorMessage error={save.error} />
        {saved && <Notice>Parámetros guardados. Los costos ya están recalculados.</Notice>}
        {canEdit && (
          <Button loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Guardar parámetros
          </Button>
        )}
      </div>
    </Card>
  );
}

const ROLE_LABEL = { owner: 'Dueño', admin: 'Administrador', operator: 'Operador' } as const;

function TeamCard() {
  const business = useBusiness();
  const { session } = useSession();
  const members = useQuery({
    queryKey: ['members', business.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('memberships').select('user_id, role, created_at').eq('business_id', business.id).order('created_at');
      if (error) throw error;
      return data;
    },
  });
  return (
    <Card className="p-5">
      <h2 className="font-semibold">Equipo</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">
        Dueño y administradores configuran el negocio y pueden borrar; los operadores venden, producen y gestionan pedidos.
      </p>
      <ul className="divide-y divide-line">
        {members.data?.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between py-2.5 text-sm">
            <span>{m.user_id === session?.user.id ? `${session.user.email} (vos)` : `Usuario ${m.user_id.slice(0, 8)}`}</span>
            <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-medium ring-1 ring-line">{ROLE_LABEL[m.role]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-lg bg-canvas px-3 py-2 text-xs text-muted">
        Invitar personas por email llega en una próxima etapa (necesita una función del servidor para enviar la invitación).
      </p>
    </Card>
  );
}
