-- Valores iniciales de las cuentas nuevas: margen objetivo 55 %, merma 5 %,
-- 5 min de mano de obra por unidad, hora de trabajo según la moneda y precio
-- actualizado de la A1 mini Combo. Los negocios que ya existen no cambian.

-- default_waste_pct existía pero no se aplicaba: en los negocios actuales queda en 0
-- para que sus recetas nuevas sigan arrancando igual que hasta ahora.
update public.business_settings set default_waste_pct = 0;

-- Las filas existentes toman 0; las nuevas, 5.
alter table public.business_settings
  add column default_labor_minutes numeric(10, 2) not null default 0 check (default_labor_minutes >= 0);
alter table public.business_settings alter column default_labor_minutes set default 5;
alter table public.business_settings alter column target_margin set default 0.55;

alter table public.cost_references
  add column labor_hour_cost numeric(14, 2) not null default 0 check (labor_hour_cost >= 0);
update public.cost_references set labor_hour_cost = 5000 where currency = 'ARS';

create or replace function private.apply_setting_references()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_currency char(3);
  v_reference public.cost_references%rowtype;
begin
  select currency into v_currency from public.businesses where id = new.business_id;
  select * into v_reference from public.cost_references where currency = v_currency;
  if new.kwh_price = 0 then
    new.kwh_price := coalesce(v_reference.kwh_price, 0);
  end if;
  if new.labor_hour_cost = 0 then
    new.labor_hour_cost := coalesce(v_reference.labor_hour_cost, 0);
  end if;
  if v_currency = 'USD' then
    new.usd_rate := 1;
  end if;
  return new;
end;
$$;

update public.printer_models set reference_price_usd = 730 where brand = 'Bambu Lab' and model = 'A1 mini Combo';

-- Igual que antes, pero la receta importada también guarda la mano de obra.
create or replace function public.create_product_with_recipe(
  p_business_id uuid,
  p_product jsonb,
  p_recipe jsonb,
  p_tag_ids uuid[] default '{}',
  p_with_variant boolean default false
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_product_id uuid;
  v_recipe_id uuid;
  v_code text := p_product ->> 'code';
  v_color_slots integer := coalesce((p_product ->> 'color_slots')::integer, 0);
begin
  if coalesce((p_recipe ->> 'plate_minutes')::numeric, 0) <= 0 then
    raise exception 'El tiempo de impresión tiene que ser mayor a 0';
  end if;
  if coalesce(jsonb_array_length(p_recipe -> 'materials'), 0) = 0 then
    raise exception 'La receta necesita al menos un material';
  end if;

  insert into public.products (
    business_id, code, name, category_id, list_price, description, notes,
    color_slots, color_slot_labels, active, source_url
  )
  values (
    p_business_id,
    v_code,
    p_product ->> 'name',
    (p_product ->> 'category_id')::uuid,
    (p_product ->> 'list_price')::numeric,
    nullif(trim(p_product ->> 'description'), ''),
    nullif(trim(p_product ->> 'notes'), ''),
    v_color_slots,
    array(select jsonb_array_elements_text(coalesce(p_product -> 'color_slot_labels', '[]'::jsonb))),
    coalesce((p_product ->> 'active')::boolean, true),
    p_product ->> 'source_url'
  )
  returning id into v_product_id;

  insert into public.product_tags (business_id, product_id, tag_id)
  select p_business_id, v_product_id, t from unnest(p_tag_ids) as t;

  if p_with_variant and v_color_slots = 0 then
    insert into public.variants (business_id, product_id, sku, low_stock_threshold)
    values (
      p_business_id,
      v_product_id,
      v_code,
      coalesce((select s.default_low_stock from public.business_settings s where s.business_id = p_business_id), 1)
    );
  end if;

  insert into public.recipes (business_id, product_id, name, units_per_plate, plate_minutes, labor_minutes)
  values (
    p_business_id,
    v_product_id,
    'Estándar',
    (p_recipe ->> 'units_per_plate')::numeric,
    (p_recipe ->> 'plate_minutes')::numeric,
    coalesce((p_recipe ->> 'labor_minutes')::numeric, 0)
  )
  returning id into v_recipe_id;

  insert into public.recipe_materials (business_id, recipe_id, material_id, grams, waste_grams)
  select p_business_id, v_recipe_id, m.material_id, m.grams, coalesce(m.waste_grams, 0)
  from jsonb_to_recordset(p_recipe -> 'materials') as m (material_id uuid, grams numeric, waste_grams numeric);

  update public.products set default_recipe_id = v_recipe_id where id = v_product_id;

  return v_product_id;
end;
$$;
