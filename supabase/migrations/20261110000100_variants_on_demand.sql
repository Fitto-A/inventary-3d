-- Variantes bajo demanda.
--
-- Una variante es la combinación producto + colores (en orden). Ya no hace falta darla de
-- alta en el catálogo antes de producirla o encargarla: producción y pedidos pueden mandar
-- el producto y los colores, y la base busca esa combinación o la crea con su SKU.

-- Cuántos colores lleva cada unidad del producto y, opcionalmente, qué parte es cada uno
-- (ej. Fidget con rueda: 2 colores, "Cuerpo" y "Rueda"). 0 = el producto no tiene colores.
alter table public.products
  add column color_slots smallint not null default 0 check (color_slots between 0 and 8),
  add column color_slot_labels text[] not null default '{}' check (cardinality(color_slot_labels) <= 8);

update public.products p
set color_slots = sub.slots
from (
  select v.product_id, max(vc.position) as slots
  from public.variant_colors vc
  join public.variants v on v.id = vc.variant_id
  group by v.product_id
) sub
where sub.product_id = p.id;

-- Si una variante cargada a mano (o importada) usa más colores que los declarados en el
-- producto, el producto pasa a llevar esa cantidad.
create function private.bump_color_slots()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.products p
  set color_slots = new.position
  from public.variants v
  where v.id = new.variant_id and p.id = v.product_id and p.color_slots < new.position;
  return new;
end;
$$;

create trigger variant_colors_bump_slots after insert or update of position on public.variant_colors
  for each row execute function private.bump_color_slots();

-- Busca la variante de un producto con exactamente esos colores, en ese orden. Si no
-- existe la crea: SKU = CÓDIGO-COLOR1-COLOR2 (con -2, -3... si ese SKU ya está usado) y
-- sin aviso de stock bajo, para que un color impreso una sola vez no quede avisando.
-- Si la variante existe pero estaba desactivada, la reactiva.
create function private.ensure_variant(p_business_id uuid, p_product_id uuid, p_color_ids uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_product public.products;
  v_colors uuid[] := coalesce(p_color_ids, '{}');
  v_id uuid;
  v_codes text;
  v_base text;
  v_sku text;
  v_n integer := 1;
begin
  select * into v_product from public.products where id = p_product_id and business_id = p_business_id;
  if not found then
    raise exception 'Producto inexistente: %', p_product_id using errcode = '23503';
  end if;
  if array_position(v_colors, null) is not null then
    raise exception 'Falta elegir un color de %', v_product.name using errcode = '22023';
  end if;
  if cardinality(v_colors) <> v_product.color_slots then
    raise exception '% lleva % color(es) y se eligieron %', v_product.name, v_product.color_slots, cardinality(v_colors)
      using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_colors) u(id)
    where not exists (select 1 from public.colors c where c.id = u.id and c.business_id = p_business_id)
  ) then
    raise exception 'Color inexistente' using errcode = '23503';
  end if;

  -- Dos dispositivos registrando la misma combinación nueva a la vez: el segundo espera
  -- y encuentra la que creó el primero.
  perform pg_advisory_xact_lock(hashtextextended(p_product_id::text, 0));

  select v.id into v_id
  from public.variants v
  where v.product_id = p_product_id
    and coalesce(
      (select array_agg(vc.color_id order by vc.position) from public.variant_colors vc where vc.variant_id = v.id),
      '{}'
    ) = v_colors
  order by v.active desc, v.created_at
  limit 1;

  if v_id is not null then
    update public.variants set active = true where id = v_id and not active;
    return v_id;
  end if;

  select string_agg(c.code, '-' order by u.ord) into v_codes
  from unnest(v_colors) with ordinality u(id, ord)
  join public.colors c on c.id = u.id;

  v_base := v_product.code || coalesce('-' || v_codes, '');
  v_sku := v_base;
  while exists (select 1 from public.variants where business_id = p_business_id and sku = v_sku) loop
    v_n := v_n + 1;
    v_sku := v_base || '-' || v_n;
  end loop;

  insert into public.variants (business_id, product_id, sku, low_stock_threshold)
  values (p_business_id, p_product_id, v_sku, 0)
  returning id into v_id;

  insert into public.variant_colors (business_id, variant_id, position, color_id)
  select p_business_id, v_id, u.ord, u.id
  from unnest(v_colors) with ordinality u(id, ord);

  return v_id;
end;
$$;

-- Para los pedidos, que se guardan desde la app: primero se resuelve la variante.
create function public.ensure_variant(p_business_id uuid, p_product_id uuid, p_color_ids uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_member(p_business_id);
  return private.ensure_variant(p_business_id, p_product_id, p_color_ids);
end;
$$;

-- Producción: cada ítem trae variant_id, o product_id + color_ids.
-- p_items: [{ "variant_id": uuid?, "product_id": uuid?, "color_ids": [uuid]?,
--             "quantity": int, "failed_quantity": int?, "recipe_id": uuid?, "location_id": uuid? }]
create or replace function public.register_production(
  p_business_id uuid,
  p_items jsonb,
  p_produced_on date default current_date,
  p_printer_id uuid default null,
  p_location_id uuid default null,
  p_notes text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_run_id uuid;
  v_item jsonb;
  v_variant uuid;
  v_location uuid;
  v_qty integer;
  v_failed integer;
begin
  perform private.assert_member(p_business_id);

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La producción no tiene ítems' using errcode = '22023';
  end if;

  insert into public.production_runs (business_id, number, produced_on, printer_id, notes)
  values (p_business_id, private.next_number(p_business_id, 'production'), p_produced_on, p_printer_id, p_notes)
  returning id into v_run_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if nullif(v_item ->> 'variant_id', '') is not null then
      v_variant := (v_item ->> 'variant_id')::uuid;
    elsif nullif(v_item ->> 'product_id', '') is not null then
      v_variant := private.ensure_variant(
        p_business_id,
        (v_item ->> 'product_id')::uuid,
        array(
          select e.value::uuid
          from jsonb_array_elements_text(coalesce(v_item -> 'color_ids', '[]'::jsonb)) with ordinality e(value, ord)
          order by e.ord
        )
      );
    else
      raise exception 'Cada ítem necesita una variante o un producto con sus colores' using errcode = '22023';
    end if;

    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    v_failed := coalesce((v_item ->> 'failed_quantity')::integer, 0);
    select coalesce((v_item ->> 'location_id')::uuid, p_location_id, v.default_location_id,
                    private.default_location(p_business_id))
      into v_location
      from public.variants v
      where v.id = v_variant and v.business_id = p_business_id;
    if not found then
      raise exception 'Variante inexistente: %', v_variant using errcode = '23503';
    end if;

    insert into public.production_items
      (business_id, run_id, variant_id, recipe_id, location_id, quantity, failed_quantity)
    values
      (p_business_id, v_run_id, v_variant, (v_item ->> 'recipe_id')::uuid, v_location, v_qty, v_failed);

    if v_qty > 0 then
      insert into public.stock_movements
        (business_id, variant_id, location_id, quantity, kind, unit_cost, occurred_on, reference_type, reference_id)
      values
        (p_business_id, v_variant, v_location, v_qty, 'production',
         private.variant_unit_cost(v_variant), p_produced_on, 'production', v_run_id);
    end if;
  end loop;

  return v_run_id;
end;
$$;

-- variant_stock suma color_ids (en orden) para que las apps encuentren una combinación
-- existente sin consultar variant_colors aparte.
drop view public.variant_stock;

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
    coalesce(
      (select array_agg(vc.color_id order by vc.position) from public.variant_colors vc where vc.variant_id = v.id),
      '{}'
    ) as color_ids,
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

-- Permisos ---------------------------------------------------------------------------

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

revoke execute on function public.ensure_variant(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.ensure_variant(uuid, uuid, uuid[]) to authenticated;
