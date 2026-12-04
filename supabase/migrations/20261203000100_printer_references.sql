-- Valores de referencia para el costo por hora: precio de compra en USD con un
-- "dólar de costeo" por negocio, porcentaje de fallas, horas de uso por día,
-- catálogo de modelos con precios locales y kWh de referencia por moneda.

-- Impresoras ---------------------------------------------------------------------

-- Las impresoras ya cargadas quedan con 0 % de fallas para que su costo no cambie;
-- las nuevas arrancan con 5 %.
alter table public.printers
  add column purchase_price_usd numeric(14, 2) check (purchase_price_usd >= 0),
  add column failure_pct numeric(5, 2) not null default 0 check (failure_pct >= 0 and failure_pct <= 100),
  add column hours_per_day numeric(4, 2) not null default 6 check (hours_per_day >= 0 and hours_per_day <= 24);
alter table public.printers alter column failure_pct set default 5;

-- Parámetros del negocio ---------------------------------------------------------

alter table public.business_settings
  add column usd_rate numeric(14, 4) not null default 0 check (usd_rate >= 0),
  add column usd_rate_updated_at timestamptz;

update public.business_settings s
set usd_rate = 1
from public.businesses b
where b.id = s.business_id and b.currency = 'USD';

-- Referencias por moneda ---------------------------------------------------------

create table public.cost_references (
  currency char(3) primary key,
  kwh_price numeric(14, 4) not null check (kwh_price >= 0),
  kwh_note text not null,
  updated_on date not null
);

alter table public.cost_references enable row level security;
create policy "todos leen las referencias de costo" on public.cost_references
  for select to authenticated using (true);

insert into public.cost_references (currency, kwh_price, kwh_note, updated_on) values
  ('ARS', 320, 'EDEA, sep 2026, estimado con impuestos', '2026-12-03');

-- Valores iniciales de un negocio nuevo.
create function private.apply_setting_references()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_currency char(3);
begin
  select currency into v_currency from public.businesses where id = new.business_id;
  if new.kwh_price = 0 then
    new.kwh_price := coalesce((select kwh_price from public.cost_references where currency = v_currency), 0);
  end if;
  if v_currency = 'USD' then
    new.usd_rate := 1;
  end if;
  return new;
end;
$$;
create trigger business_settings_references before insert on public.business_settings
  for each row execute function private.apply_setting_references();

create function private.stamp_usd_rate()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.usd_rate > 0 and (tg_op = 'INSERT' or new.usd_rate is distinct from old.usd_rate) then
    new.usd_rate_updated_at := now();
  end if;
  return new;
end;
$$;
-- El nombre la ordena después de business_settings_references.
create trigger business_settings_usd_rate before insert or update on public.business_settings
  for each row execute function private.stamp_usd_rate();

-- Con impresoras cargadas en USD, borrar el dólar dejaría sus costos sin amortización
-- en recetas, productos y ventas.
create function private.guard_usd_rate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.usd_rate = 0 and old.usd_rate > 0 and exists (
    select 1 from public.printers where business_id = new.business_id and purchase_price_usd is not null
  ) then
    raise exception 'No se puede dejar el dólar de costeo en 0: hay impresoras con precio en USD' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger business_settings_usd_rate_guard before update on public.business_settings
  for each row execute function private.guard_usd_rate();

-- Catálogo de modelos ------------------------------------------------------------

-- reference_price_usd pasa a ser el precio de referencia en Argentina expresado en
-- USD. Los precios anteriores eran de EE. UU.: se vacían hasta relevarlos.
alter table public.printer_models
  add column maintenance_per_hour_usd numeric(10, 4) check (maintenance_per_hour_usd >= 0);

update public.printer_models set reference_price_usd = null;

insert into public.printer_models (brand, model, technology, power_watts, lifetime_hours, reference_price_usd) values
  ('Genérica', 'FDM', 'fdm', 95, 5000, 575),
  ('Bambu Lab', 'A1 mini', 'fdm', 80, 5000, 340),
  ('Bambu Lab', 'A1 mini Combo', 'fdm', 80, 5000, 610),
  ('Bambu Lab', 'A1', 'fdm', 95, 5000, 575),
  ('Bambu Lab', 'A1 Combo', 'fdm', 95, 5000, 840),
  ('Bambu Lab', 'P1S', 'fdm', 110, 6000, 960),
  ('Bambu Lab', 'P1S Combo', 'fdm', 110, 6000, 1155)
on conflict (brand, model) do update
set power_watts = excluded.power_watts,
    lifetime_hours = excluded.lifetime_hours,
    reference_price_usd = excluded.reference_price_usd;

update public.printer_models set maintenance_per_hour_usd = 0.036 where technology = 'fdm';

-- Costo por hora -----------------------------------------------------------------

-- (precio local / vida útil + energía + mantenimiento) × (1 + fallas), salvo valor fijo.
create or replace view public.printer_hourly_costs with (security_invoker = true) as
select
  p.id as printer_id,
  p.business_id,
  p.name,
  p.is_default,
  c.price / p.lifetime_hours as amortization_per_hour,
  c.energy as energy_per_hour,
  p.maintenance_per_hour,
  coalesce(
    p.hourly_cost_override,
    (c.price / p.lifetime_hours + c.energy + p.maintenance_per_hour) * (1 + p.failure_pct / 100)
  ) as hourly_cost,
  p.hourly_cost_override is not null as is_overridden,
  c.price as purchase_price_local,
  (c.price / p.lifetime_hours + c.energy + p.maintenance_per_hour) * p.failure_pct / 100 as failure_per_hour,
  p.purchase_price_usd is not null and r.usd_rate = 0 as missing_usd_rate
from public.printers p
join public.businesses b on b.id = p.business_id
left join public.business_settings s on s.business_id = p.business_id
-- En un negocio en USD el dólar vale 1, aunque haya quedado otro valor guardado.
cross join lateral (select case when b.currency = 'USD' then 1 else coalesce(s.usd_rate, 0) end as usd_rate) r
cross join lateral (
  select
    coalesce(p.purchase_price_usd * r.usd_rate, p.purchase_price) as price,
    p.power_watts / 1000 * coalesce(s.kwh_price, 0) as energy
) c;
