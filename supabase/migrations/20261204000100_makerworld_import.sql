-- Alta de un producto con su receta, importados desde un link de MakerWorld.

alter table public.products
  add column source_url text check (source_url is null or source_url like 'https://makerworld.com/%');

-- Todo o nada. Es security invoker: valen las políticas RLS del usuario. Hacerlo en una
-- función evita dejar un producto a medias, porque un miembro común no puede borrarlo.
create function public.create_product_with_recipe(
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

  insert into public.recipes (business_id, product_id, name, units_per_plate, plate_minutes)
  values (
    p_business_id,
    v_product_id,
    'Estándar',
    (p_recipe ->> 'units_per_plate')::numeric,
    (p_recipe ->> 'plate_minutes')::numeric
  )
  returning id into v_recipe_id;

  insert into public.recipe_materials (business_id, recipe_id, material_id, grams, waste_grams)
  select p_business_id, v_recipe_id, m.material_id, m.grams, coalesce(m.waste_grams, 0)
  from jsonb_to_recordset(p_recipe -> 'materials') as m (material_id uuid, grams numeric, waste_grams numeric);

  update public.products set default_recipe_id = v_recipe_id where id = v_product_id;

  return v_product_id;
end;
$$;

revoke execute on function public.create_product_with_recipe(uuid, jsonb, jsonb, uuid[], boolean) from public, anon;
grant execute on function public.create_product_with_recipe(uuid, jsonb, jsonb, uuid[], boolean) to authenticated;
