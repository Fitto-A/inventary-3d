-- Marcas de filamento (Filar, Bambu Lab, Hellbot...) como lista propia.
--
-- Antes la marca de cada rollo era texto libre, y "Bambu", "Bambu Lab" y "bambu lab" quedaban
-- como marcas distintas. Ahora es una lista del negocio que se edita en Configuración y se
-- elige de un desplegable al cargar un rollo. Las marcas ya cargadas pasan a la lista.

create table public.filament_brands (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);

alter table public.material_lots add column brand_id uuid;
-- Sin "on delete": una marca que usa algún rollo no se puede borrar (se puede desactivar).
alter table public.material_lots
  add constraint material_lots_brand_fk foreign key (business_id, brand_id)
  references public.filament_brands (business_id, id);
create index material_lots_brand_idx on public.material_lots (brand_id);

-- Las marcas ya escritas pasan a la lista: una por nombre, sin distinguir mayúsculas ni espacios.
insert into public.filament_brands (business_id, name)
select distinct on (business_id, lower(trim(brand))) business_id, trim(brand)
from public.material_lots
where nullif(trim(brand), '') is not null
order by business_id, lower(trim(brand)), trim(brand)
on conflict (business_id, name) do nothing;

update public.material_lots l
set brand_id = b.id
from public.filament_brands b
where b.business_id = l.business_id
  and lower(b.name) = lower(trim(l.brand));

alter table public.material_lots drop column brand;

-- Permisos: igual que el resto de las listas del negocio.
alter table public.filament_brands enable row level security;
create policy "miembros leen" on public.filament_brands
  for select to authenticated using (private.is_member(business_id));
create policy "miembros crean" on public.filament_brands
  for insert to authenticated with check (private.is_member(business_id));
create policy "miembros editan" on public.filament_brands
  for update to authenticated using (private.is_member(business_id)) with check (private.is_member(business_id));
create policy "owner/admin borran" on public.filament_brands
  for delete to authenticated using (private.has_role(business_id, array['owner', 'admin']::public.member_role[]));

-- La importación de la planilla también crea las marcas por nombre.
create or replace function private.find_or_create(p_business_id uuid, p_table text, p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_table not in ('categories', 'locations', 'sales_channels', 'payment_methods', 'materials', 'customers', 'filament_brands') then
    raise exception 'Tabla no permitida: %', p_table;
  end if;
  if p_name is null or trim(p_name) = '' then
    return null;
  end if;
  execute format('select id from public.%I where business_id = $1 and lower(name) = lower(trim($2)) limit 1', p_table)
    into v_id using p_business_id, p_name;
  if v_id is null then
    execute format('insert into public.%I (business_id, name) values ($1, trim($2)) returning id', p_table)
      into v_id using p_business_id, p_name;
  end if;
  return v_id;
end;
$$;

create or replace function public.import_workbook(p_business_id uuid, p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_item jsonb;
  v_line jsonb;
  v_name text;
  v_id uuid;
  v_product uuid;
  v_recipe uuid;
  v_variant uuid;
  v_location uuid;
  v_position integer;
  v_items jsonb;
  v_result jsonb;
  v_order uuid;
  v_counts jsonb;
begin
  if auth.uid() is null or not private.has_role(p_business_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Sólo el dueño o un administrador pueden importar datos' using errcode = '42501';
  end if;
  if exists (select 1 from public.products where business_id = p_business_id)
     or exists (select 1 from public.sales where business_id = p_business_id) then
    raise exception 'El negocio ya tiene productos o ventas. La importación es para un negocio recién creado.'
      using errcode = '22023';
  end if;

  -- Listas ---------------------------------------------------------------------------
  for v_name in select jsonb_array_elements_text(coalesce(p_data #> '{lists,payment_methods}', '[]')) loop
    perform private.find_or_create(p_business_id, 'payment_methods', v_name);
  end loop;
  for v_name in select jsonb_array_elements_text(coalesce(p_data #> '{lists,channels}', '[]')) loop
    perform private.find_or_create(p_business_id, 'sales_channels', v_name);
  end loop;
  for v_name in select jsonb_array_elements_text(coalesce(p_data #> '{lists,locations}', '[]')) loop
    perform private.find_or_create(p_business_id, 'locations', v_name);
  end loop;
  for v_name in select jsonb_array_elements_text(coalesce(p_data #> '{lists,categories}', '[]')) loop
    perform private.find_or_create(p_business_id, 'categories', v_name);
  end loop;
  insert into public.tags (business_id, tag_group, name)
  select p_business_id, 'Edad', t from jsonb_array_elements_text(coalesce(p_data #> '{lists,age_tags}', '[]')) t
  on conflict (business_id, tag_group, name) do nothing;

  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'colors', '[]')) loop
    perform private.find_or_create_color(p_business_id, v_item ->> 'name', v_item ->> 'code');
  end loop;

  -- Costos: impresora, insumos y rollos ---------------------------------------------
  if jsonb_typeof(p_data -> 'printer') = 'object' then
    update public.printers set is_default = false where business_id = p_business_id;
    insert into public.printers (business_id, name, hourly_cost_override, is_default, notes)
    values (p_business_id, p_data #>> '{printer,name}', (p_data #>> '{printer,hourly_cost}')::numeric, true,
            'Costo por hora importado de la planilla. Completá precio, vida útil y consumo para calcularlo.');
  end if;

  insert into public.supplies (business_id, name, unit_cost, notes)
  select p_business_id, s ->> 'name', (s ->> 'unit_cost')::numeric, s ->> 'notes'
    from jsonb_array_elements(coalesce(p_data -> 'supplies', '[]')) s
  on conflict (business_id, name) do update set unit_cost = excluded.unit_cost;

  insert into public.material_lots (business_id, material_id, purchased_on, brand_id, color_name, price, in_stock, notes)
  select p_business_id,
         private.find_or_create(p_business_id, 'materials', coalesce(l ->> 'material', 'PLA')),
         coalesce((l ->> 'purchased_on')::date, current_date),
         private.find_or_create(p_business_id, 'filament_brands', l ->> 'brand'), l ->> 'color_name', (l ->> 'price')::numeric,
         coalesce((l ->> 'in_stock')::boolean, true), l ->> 'notes'
    from jsonb_array_elements(coalesce(p_data -> 'material_lots', '[]')) l;

  -- Catálogo ---------------------------------------------------------------------------
  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'products', '[]')) loop
    insert into public.products (business_id, code, name, category_id, list_price, notes)
    values (p_business_id, v_item ->> 'code', v_item ->> 'name',
            private.find_or_create(p_business_id, 'categories', v_item ->> 'category'),
            (v_item ->> 'list_price')::numeric, v_item ->> 'notes')
    returning id into v_product;

    if v_item ->> 'age_tag' is not null then
      insert into public.tags (business_id, tag_group, name) values (p_business_id, 'Edad', v_item ->> 'age_tag')
      on conflict (business_id, tag_group, name) do nothing;
      insert into public.product_tags (business_id, product_id, tag_id)
      select p_business_id, v_product, t.id from public.tags t
       where t.business_id = p_business_id and t.tag_group = 'Edad' and t.name = v_item ->> 'age_tag';
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'recipes', '[]')) loop
    select id into v_product from public.products where business_id = p_business_id and code = v_item ->> 'product_code';
    if v_product is null then
      raise exception 'La receta "%" apunta a un producto inexistente (%)', v_item ->> 'name', v_item ->> 'product_code';
    end if;

    insert into public.recipes (business_id, product_id, name, units_per_plate, plate_minutes, extra_cost, notes)
    values (p_business_id, v_product, v_item ->> 'name',
            coalesce((v_item ->> 'units_per_plate')::numeric, 1),
            coalesce((v_item ->> 'plate_minutes')::numeric, 0),
            coalesce((v_item ->> 'extra_cost')::numeric, 0),
            v_item ->> 'notes')
    returning id into v_recipe;

    if v_item ? 'grams' then
      insert into public.recipe_materials (business_id, recipe_id, material_id, grams, waste_grams)
      values (p_business_id, v_recipe,
              private.find_or_create(p_business_id, 'materials', coalesce(v_item ->> 'material', 'PLA')),
              coalesce((v_item ->> 'grams')::numeric, 0), coalesce((v_item ->> 'waste_grams')::numeric, 0));
    end if;

    insert into public.recipe_supplies (business_id, recipe_id, supply_id, quantity)
    select p_business_id, v_recipe, su.id, coalesce((x ->> 'quantity')::numeric, 1)
      from jsonb_array_elements(coalesce(v_item -> 'supplies', '[]')) x
      join public.supplies su on su.business_id = p_business_id and su.name = x ->> 'name';

    if coalesce((v_item ->> 'is_default')::boolean, false) then
      update public.products set default_recipe_id = v_recipe where id = v_product;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'variants', '[]')) loop
    select id into v_product from public.products where business_id = p_business_id and code = v_item ->> 'product_code';
    if v_product is null then
      raise exception 'El SKU % apunta a un producto inexistente (%)', v_item ->> 'sku', v_item ->> 'product_code';
    end if;
    v_location := coalesce(private.find_or_create(p_business_id, 'locations', v_item ->> 'location'),
                           private.default_location(p_business_id));

    insert into public.variants (business_id, product_id, sku, low_stock_threshold, default_location_id, notes)
    values (p_business_id, v_product, v_item ->> 'sku',
            coalesce((v_item ->> 'low_stock_threshold')::integer, 1), v_location, v_item ->> 'notes')
    returning id into v_variant;

    v_position := 0;
    for v_name in select jsonb_array_elements_text(coalesce(v_item -> 'colors', '[]')) loop
      v_position := v_position + 1;
      insert into public.variant_colors (business_id, variant_id, position, color_id)
      values (p_business_id, v_variant, v_position, private.find_or_create_color(p_business_id, v_name, null));
    end loop;

    if coalesce((v_item ->> 'initial_stock')::integer, 0) <> 0 then
      insert into public.stock_movements
        (business_id, variant_id, location_id, quantity, kind, unit_cost, occurred_on, reference_type, note)
      values
        (p_business_id, v_variant, v_location, (v_item ->> 'initial_stock')::integer, 'initial',
         private.variant_unit_cost(v_variant), coalesce((v_item ->> 'initial_date')::date, current_date),
         'import', 'Stock inicial importado de la planilla');
    end if;
  end loop;

  -- Documentos ---------------------------------------------------------------------------
  -- Referencias por SKU → variant_id.
  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'production', '[]')) loop
    select jsonb_agg(jsonb_build_object('variant_id', v.id, 'quantity', (x ->> 'quantity')::integer))
      into v_items
      from jsonb_array_elements(v_item -> 'items') x
      join public.variants v on v.business_id = p_business_id and v.sku = x ->> 'sku';
    if v_items is not null then
      perform public.register_production(p_business_id, v_items, (v_item ->> 'produced_on')::date, null, null, v_item ->> 'notes');
    end if;
  end loop;

  for v_item in
    select s from jsonb_array_elements(coalesce(p_data -> 'sales', '[]')) s order by (s ->> 'number')::integer
  loop
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'variant_id', v.id, 'quantity', (x ->> 'quantity')::integer, 'unit_price', x -> 'unit_price')))
      into v_items
      from jsonb_array_elements(v_item -> 'items') x
      join public.variants v on v.business_id = p_business_id and v.sku = x ->> 'sku';
    if v_items is null then
      continue;
    end if;

    v_result := public.register_sale(p_business_id, jsonb_strip_nulls(jsonb_build_object(
      'sold_on', v_item ->> 'sold_on',
      'customer_id', private.find_or_create(p_business_id, 'customers', v_item ->> 'customer'),
      'channel_id', private.find_or_create(p_business_id, 'sales_channels', v_item ->> 'channel'),
      'payment_method_id', private.find_or_create(p_business_id, 'payment_methods', v_item ->> 'payment_method'),
      'discount_amount', v_item -> 'discount_amount',
      'notes', v_item ->> 'notes',
      'items', v_items)));
    -- Conserva el número original (las ventas vienen ordenadas, así que no choca).
    update public.sales set number = (v_item ->> 'number')::integer where id = (v_result ->> 'id')::uuid;
  end loop;
  perform private.bump_counter(p_business_id, 'sale', (select max(number) from public.sales where business_id = p_business_id));

  for v_item in select * from jsonb_array_elements(coalesce(p_data -> 'orders', '[]')) loop
    insert into public.orders (business_id, number, ordered_on, customer_id, status, discount_amount, notes)
    values (p_business_id, (v_item ->> 'number')::integer, coalesce((v_item ->> 'ordered_on')::date, current_date),
            private.find_or_create(p_business_id, 'customers', v_item ->> 'customer'),
            coalesce(v_item ->> 'status', 'pending')::public.order_status,
            coalesce((v_item ->> 'discount_amount')::numeric, 0), v_item ->> 'notes')
    returning id into v_order;

    for v_line in select * from jsonb_array_elements(coalesce(v_item -> 'items', '[]')) loop
      v_id := null;
      if v_line ->> 'sku' is not null then
        select id into v_id from public.variants where business_id = p_business_id and sku = v_line ->> 'sku';
      end if;
      insert into public.order_items (business_id, order_id, variant_id, description, quantity, unit_price)
      values (p_business_id, v_order, v_id,
              coalesce(v_line ->> 'description', case when v_id is null then v_line ->> 'sku' end),
              (v_line ->> 'quantity')::integer, (v_line ->> 'unit_price')::numeric);
    end loop;
  end loop;
  perform private.bump_counter(p_business_id, 'order', (select max(number) from public.orders where business_id = p_business_id));

  insert into public.legacy_totals (business_id, label, units, revenue, notes)
  select p_business_id, x ->> 'label', coalesce((x ->> 'units')::integer, 0), coalesce((x ->> 'revenue')::numeric, 0), x ->> 'notes'
    from jsonb_array_elements(coalesce(p_data -> 'legacy', '[]')) x;

  select jsonb_build_object(
    'products', (select count(*) from public.products where business_id = p_business_id),
    'variants', (select count(*) from public.variants where business_id = p_business_id),
    'recipes', (select count(*) from public.recipes where business_id = p_business_id),
    'material_lots', (select count(*) from public.material_lots where business_id = p_business_id),
    'production_runs', (select count(*) from public.production_runs where business_id = p_business_id),
    'sales', (select count(*) from public.sales where business_id = p_business_id),
    'orders', (select count(*) from public.orders where business_id = p_business_id),
    'customers', (select count(*) from public.customers where business_id = p_business_id)
  ) into v_counts;
  return v_counts;
end;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
