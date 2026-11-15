-- Productos de varios colores impresos de un solo color.
--
-- Un producto de 2 colores (ej. Dino Flexi) a veces se imprime entero de un color. Se
-- registra con ese color en todas las partes, pero se identifica como de un solo color:
-- SKU DINO-NAR (no DINO-NAR-NAR) y colores "Naranja" (no "Naranja, Naranja"). Además se
-- considera la misma variante que una de un solo color cargada antes a mano (DINO-NAR con
-- un único color), para no terminar con dos variantes del Dino naranja.

-- Colores "normalizados": si todas las partes tienen el mismo color, ese color solo.
create function private.uniform_colors(p_colors uuid[])
returns uuid[]
language sql immutable set search_path = ''
as $$
  select case
    when cardinality(p_colors) > 1
      and (select count(distinct c) from unnest(p_colors) c) = 1
      then array[p_colors[1]]
    else p_colors
  end;
$$;

create or replace function private.ensure_variant(p_business_id uuid, p_product_id uuid, p_color_ids uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_product public.products;
  v_colors uuid[] := coalesce(p_color_ids, '{}');
  v_key uuid[];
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

  v_key := private.uniform_colors(v_colors);

  -- Dos dispositivos registrando la misma combinación nueva a la vez: el segundo espera
  -- y encuentra la que creó el primero.
  perform pg_advisory_xact_lock(hashtextextended(p_product_id::text, 0));

  -- Primero la combinación exacta; si no, una de un solo color con el mismo color.
  select v.id into v_id
  from public.variants v
  cross join lateral (
    select coalesce(array_agg(vc.color_id order by vc.position), '{}') as ids
    from public.variant_colors vc
    where vc.variant_id = v.id
  ) cur
  where v.product_id = p_product_id
    and private.uniform_colors(cur.ids) = v_key
  order by (cur.ids = v_colors) desc, v.active desc, v.created_at
  limit 1;

  if v_id is not null then
    update public.variants set active = true where id = v_id and not active;
    return v_id;
  end if;

  select string_agg(c.code, '-' order by u.ord) into v_codes
  from unnest(v_key) with ordinality u(id, ord)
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

-- variant_stock: una variante con el mismo color en todas las partes muestra el color una vez.
create or replace view public.variant_stock with (security_invoker = true) as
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
      select case
        when count(distinct vc.color_id) = 1 then min(col.name)
        else string_agg(col.name, ', ' order by vc.position)
      end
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

revoke all on function private.uniform_colors(uuid[]) from public, anon;
grant execute on function private.uniform_colors(uuid[]) to authenticated;
