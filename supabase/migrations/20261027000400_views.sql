-- Vistas de cálculo. Todas usan security_invoker para respetar las políticas RLS
-- del usuario que consulta.

-- Costo por unidad de cada material: promedio de los lotes en stock
-- (si no hay ninguno en stock, promedio de todos), igual que la planilla.
create view public.material_unit_costs with (security_invoker = true) as
select
  m.id as material_id,
  m.business_id,
  m.name,
  m.unit,
  coalesce(
    avg(l.price / l.quantity) filter (where l.in_stock),
    avg(l.price / l.quantity)
  ) as unit_cost,
  count(l.id) filter (where l.in_stock) as lots_in_stock,
  coalesce(sum(l.remaining) filter (where l.in_stock), 0) as remaining
from public.materials m
left join public.material_lots l on l.material_id = m.id
group by m.id;

-- Costo por hora de cada impresora: amortización + electricidad + mantenimiento,
-- salvo que tenga un valor fijo cargado.
create view public.printer_hourly_costs with (security_invoker = true) as
select
  p.id as printer_id,
  p.business_id,
  p.name,
  p.is_default,
  p.purchase_price / p.lifetime_hours as amortization_per_hour,
  p.power_watts / 1000 * coalesce(s.kwh_price, 0) as energy_per_hour,
  p.maintenance_per_hour,
  coalesce(
    p.hourly_cost_override,
    p.purchase_price / p.lifetime_hours
      + p.power_watts / 1000 * coalesce(s.kwh_price, 0)
      + p.maintenance_per_hour
  ) as hourly_cost,
  p.hourly_cost_override is not null as is_overridden
from public.printers p
left join public.business_settings s on s.business_id = p.business_id;

-- Desglose de costo por unidad de cada receta.
create view public.recipe_costs with (security_invoker = true) as
select
  r.id as recipe_id,
  r.business_id,
  r.product_id,
  r.name,
  r.plate_minutes / r.units_per_plate as minutes_per_unit,
  coalesce(mat.material_cost, 0) as material_cost,
  coalesce(mat.grams, 0) as grams,
  r.plate_minutes / r.units_per_plate / 60 * coalesce(ph.hourly_cost, 0) as machine_cost,
  coalesce(sup.supplies_cost, 0) as supplies_cost,
  r.labor_minutes / 60 * coalesce(s.labor_hour_cost, 0) as labor_cost,
  r.extra_cost,
  coalesce(mat.material_cost, 0)
    + r.plate_minutes / r.units_per_plate / 60 * coalesce(ph.hourly_cost, 0)
    + coalesce(sup.supplies_cost, 0)
    + r.labor_minutes / 60 * coalesce(s.labor_hour_cost, 0)
    + r.extra_cost as total_cost,
  ph.printer_id
from public.recipes r
left join public.business_settings s on s.business_id = r.business_id
left join lateral (
  select
    sum((rm.grams + rm.waste_grams) * coalesce(mc.unit_cost, 0)) as material_cost,
    sum(rm.grams + rm.waste_grams) as grams
  from public.recipe_materials rm
  left join public.material_unit_costs mc on mc.material_id = rm.material_id
  where rm.recipe_id = r.id
) mat on true
left join lateral (
  select sum(rs.quantity * su.unit_cost) as supplies_cost
  from public.recipe_supplies rs
  join public.supplies su on su.id = rs.supply_id
  where rs.recipe_id = r.id
) sup on true
left join lateral (
  select phc.printer_id, phc.hourly_cost
  from public.printer_hourly_costs phc
  where phc.business_id = r.business_id
    and (phc.printer_id = r.printer_id or (r.printer_id is null and phc.is_default))
  limit 1
) ph on true;

-- Costo, precio y margen de cada producto (usa la receta por defecto o, si no
-- tiene, la receta activa más reciente).
create view public.product_costs with (security_invoker = true) as
select
  p.id as product_id,
  p.business_id,
  p.code,
  p.name,
  p.list_price,
  rc.recipe_id,
  rc.total_cost as unit_cost,
  case when p.list_price > 0 and rc.total_cost is not null
    then (p.list_price - rc.total_cost) / p.list_price end as margin,
  case when rc.total_cost is not null and coalesce(s.target_margin, 0.5) < 1
    then rc.total_cost / (1 - coalesce(s.target_margin, 0.5)) end as suggested_price
from public.products p
left join public.business_settings s on s.business_id = p.business_id
left join lateral (
  select c.*
  from public.recipe_costs c
  join public.recipes r on r.id = c.recipe_id
  where c.product_id = p.id and (r.id = p.default_recipe_id or (p.default_recipe_id is null and r.active))
  order by (r.id = p.default_recipe_id) desc, r.created_at desc
  limit 1
) rc on true;

-- Stock por variante y ubicación.
create view public.stock_by_location with (security_invoker = true) as
select
  m.business_id,
  m.variant_id,
  m.location_id,
  sum(m.quantity)::integer as on_hand
from public.stock_movements m
group by m.business_id, m.variant_id, m.location_id;

-- Estado de stock de cada variante: lo que la planilla mostraba en la hoja STOCK.
create view public.variant_stock with (security_invoker = true) as
with mv as (
  select
    variant_id,
    sum(quantity)::integer as on_hand,
    sum(quantity) filter (where kind = 'production')::integer as produced,
    -sum(quantity) filter (where kind in ('sale', 'sale_void'))::integer as sold,
    max(occurred_on) filter (where kind = 'production') as last_production_on,
    max(occurred_on) filter (where kind = 'sale') as last_sale_on
  from public.stock_movements
  group by variant_id
),
reserved as (
  select oi.variant_id, sum(oi.quantity)::integer as reserved
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.status in ('pending', 'in_production', 'ready') and oi.variant_id is not null
  group by oi.variant_id
),
base as (
  select
    v.id as variant_id,
    v.business_id,
    v.product_id,
    v.sku,
    p.code as product_code,
    p.name as product_name,
    p.category_id,
    c.name as category_name,
    (
      select string_agg(col.name, ', ' order by vc.position)
      from public.variant_colors vc
      join public.colors col on col.id = vc.color_id
      where vc.variant_id = v.id
    ) as colors,
    coalesce(v.list_price, p.list_price) as list_price,
    v.low_stock_threshold,
    v.active,
    coalesce(mv.on_hand, 0) as on_hand,
    coalesce(mv.produced, 0) as produced,
    coalesce(mv.sold, 0) as sold,
    coalesce(r.reserved, 0) as reserved,
    mv.last_production_on,
    mv.last_sale_on
  from public.variants v
  join public.products p on p.id = v.product_id
  left join public.categories c on c.id = p.category_id
  left join mv on mv.variant_id = v.id
  left join reserved r on r.variant_id = v.id
)
select
  base.*,
  base.on_hand - base.reserved as available,
  greatest(0, base.reserved - greatest(base.on_hand, 0)) as to_print,
  case
    when base.on_hand < 0 then 'review'
    when base.low_stock_threshold = 0 then case when base.on_hand = 0 then 'made_to_order' else 'ok' end
    when base.on_hand = 0 then 'out_of_stock'
    when base.on_hand <= base.low_stock_threshold then 'low'
    else 'ok'
  end as status
from base;

-- Reportes ------------------------------------------------------------------------------

create view public.sales_monthly with (security_invoker = true) as
select
  s.business_id,
  date_trunc('month', s.sold_on)::date as month,
  count(*)::integer as operations,
  coalesce(sum(it.units), 0)::integer as units,
  sum(s.subtotal) as subtotal,
  sum(s.discount_amount) as discounts,
  sum(s.total) as revenue,
  sum(s.fee_amount) as fees,
  coalesce(sum(it.cost), 0) as cost,
  sum(s.total) - coalesce(sum(it.cost), 0) as gross_profit,
  sum(s.total) - coalesce(sum(it.cost), 0) - sum(s.fee_amount) as net_profit
from public.sales s
left join lateral (
  select sum(si.quantity) as units, sum(si.quantity * si.unit_cost) as cost
  from public.sale_items si
  where si.sale_id = s.id
) it on true
where s.status = 'completed'
group by s.business_id, date_trunc('month', s.sold_on);

-- Ventas por producto. Los descuentos de la venta se reparten en proporción al importe
-- de cada línea, así la suma por producto coincide con lo facturado.
create view public.product_sales with (security_invoker = true) as
select
  si.business_id,
  v.product_id,
  date_trunc('month', s.sold_on)::date as month,
  sum(si.quantity)::integer as units,
  sum(si.line_total) as gross_amount,
  sum(case when s.subtotal > 0 then si.line_total * s.total / s.subtotal else 0 end) as net_amount,
  sum(si.quantity * si.unit_cost) as cost
from public.sale_items si
join public.sales s on s.id = si.sale_id and s.status = 'completed'
join public.variants v on v.id = si.variant_id
group by si.business_id, v.product_id, date_trunc('month', s.sold_on);
