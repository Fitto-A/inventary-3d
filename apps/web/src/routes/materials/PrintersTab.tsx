import { useState } from 'react';
import { Link } from 'react-router';
import { Plus, Star } from 'lucide-react';
import clsx from 'clsx';
import { formatMoney, needsRateAlert, type Tables } from '@inv3d/core';
import { Notice } from '../../components/forms';
import { Button, Card, EditButton } from '../../components/ui';
import { useSettings, useTable, useView } from '../../lib/data';
import { useOfficialUsdRate } from '../../lib/references';
import { useBusiness } from '../../lib/session';
import { PrinterForm } from './PrinterForm';

export function PrintersTab() {
  const business = useBusiness();
  const printers = useTable('printers');
  const costs = useView('printer_hourly_costs');
  const settings = useSettings();
  const official = useOfficialUsdRate().data;
  const [editing, setEditing] = useState<Tables<'printers'> | 'new' | null>(null);
  const costOf = new Map((costs.data ?? []).map((c) => [c.printer_id, c]));
  const money = (v: number | null | undefined) => formatMoney(v, business);
  const usdRate = settings.data?.usd_rate ?? 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Precio del kWh: <span className="font-medium text-ink">{money(settings.data?.kwh_price ?? 0)}</span>
          {business.currency !== 'USD' && (
            <>
              {' · '}Dólar de costeo: <span className="font-medium text-ink">{usdRate > 0 ? money(usdRate) : 'sin cargar'}</span>
            </>
          )}{' '}
          (se cambian en <Link to="/configuracion" className="underline">Configuración → Parámetros</Link>).
        </p>
        <Button onClick={() => setEditing('new')} disabled={!settings.data}>
          <Plus className="size-4" />
          Nueva impresora
        </Button>
      </div>
      {official && needsRateAlert(usdRate, official) && (
        <div className="mb-4">
          <Notice tone="info">
            <span>
              El dólar oficial hoy está en {money(official)} y tu dólar de costeo en {money(usdRate)}.{' '}
              <Link to="/configuracion" className="underline">Revisalo en Parámetros</Link>.
            </span>
          </Notice>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {printers.data?.map((p) => {
          const c = costOf.get(p.id);
          const missingRate = c?.missing_usd_rate && !c.is_overridden;
          return (
            <Card key={p.id} className={clsx('p-5', !p.active && 'opacity-60')}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    {p.name}
                    {p.is_default && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                        <Star className="size-3" />
                        Por defecto
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted">{p.technology === 'resin' ? 'Resina' : 'FDM'}</p>
                </div>
                <EditButton label={`Editar ${p.name}`} onClick={() => setEditing(p)} />
              </div>
              {missingRate ? (
                <p className="mt-3 text-sm font-semibold text-warning">
                  Falta el dólar de costeo: cargalo en Parámetros para calcular el costo por hora.
                </p>
              ) : (
                <p className="mt-3 font-display text-[1.65rem] leading-tight font-bold tabular-nums">
                  {money(c?.hourly_cost)}
                  <span className="font-sans text-sm font-normal text-muted"> / hora</span>
                </p>
              )}
              {c?.is_overridden ? (
                <p className="mt-1 text-xs text-warning">Valor fijo cargado a mano. Completá los datos y desactivalo para que se calcule.</p>
              ) : (
                !missingRate && (
                  <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-raised px-3 py-2 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-muted">Amortización</dt>
                      <dd className="tabular-nums">{money(c?.amortization_per_hour)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Energía</dt>
                      <dd className="tabular-nums">{money(c?.energy_per_hour)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Mantenimiento</dt>
                      <dd className="tabular-nums">{money(c?.maintenance_per_hour)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Fallas</dt>
                      <dd className="tabular-nums">{money(c?.failure_per_hour)}</dd>
                    </div>
                  </dl>
                )
              )}
            </Card>
          );
        })}
      </div>
      {editing && settings.data && (
        <PrinterForm printer={editing === 'new' ? null : editing} settings={settings.data} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
