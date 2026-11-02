-- Operaciones de negocio expuestas como RPC.
--
-- Ventas, producción y movimientos de stock sólo se crean a través de estas funciones
-- (las tablas son de sólo lectura para los clientes). Así el panel web y la app móvil
-- aplican exactamente las mismas reglas.

-- Alta de negocio --------------------------------------------------------------------

create function private.seed_business_defaults(p_business_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.business_settings (business_id) values (p_business_id);

  insert into public.locations (business_id, name, is_default) values
    (p_business_id, 'Local', true),
    (p_business_id, 'Depósito', false);

  insert into public.sales_channels (business_id, name, sort_order) values
    (p_business_id, 'Local', 1),
    (p_business_id, 'Encargo', 2),
    (p_business_id, 'Feria', 3),
    (p_business_id, 'Online', 4),
    (p_business_id, 'Otro', 5);

  insert into public.payment_methods (business_id, name, sort_order) values
    (p_business_id, 'Efectivo', 1),
    (p_business_id, 'Transferencia', 2),
    (p_business_id, 'Mercado Pago', 3),
    (p_business_id, 'Tarjeta', 4),
    (p_business_id, 'Otro', 5);

  insert into public.colors (business_id, name, code, hex) values
    (p_business_id, 'Negro', 'NEG', '#1F1F1F'),
    (p_business_id, 'Blanco', 'BLA', '#F5F5F5'),
    (p_business_id, 'Gris', 'GRI', '#8A8A8A'),
    (p_business_id, 'Rojo', 'ROJ', '#D32F2F'),
    (p_business_id, 'Naranja', 'NAR', '#F57C00'),
    (p_business_id, 'Amarillo', 'AMA', '#FBC02D'),
    (p_business_id, 'Verde', 'VER', '#388E3C'),
    (p_business_id, 'Azul', 'AZU', '#1976D2'),
    (p_business_id, 'Violeta', 'VIO', '#7B1FA2'),
    (p_business_id, 'Rosa', 'ROS', '#EC407A'),
    (p_business_id, 'Marrón', 'MAR', '#795548'),
    (p_business_id, 'Transparente', 'TRA', null);

  insert into public.materials (business_id, name, technology, unit) values
    (p_business_id, 'PLA', 'fdm', 'g');

  insert into public.tags (business_id, tag_group, name, sort_order) values
    (p_business_id, 'Edad', '+1', 1),
    (p_business_id, 'Edad', '+3', 2),
    (p_business_id, 'Edad', '+5', 3);
end;
$$;

create function public.create_business(
  p_name text,
  p_currency char(3) default 'ARS',
  p_locale text default 'es-AR',
  p_timezone text default 'America/Argentina/Buenos_Aires'
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Tenés que iniciar sesión' using errcode = '42501';
  end if;

  insert into public.businesses (name, currency, locale, timezone)
  values (p_name, upper(p_currency), p_locale, p_timezone)
  returning id into v_id;

  insert into public.memberships (business_id, user_id, role) values (v_id, auth.uid(), 'owner');
  perform private.seed_business_defaults(v_id);
  return v_id;
end;
$$;

-- Helpers internos -------------------------------------------------------------------

create function private.default_location(p_business_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.locations
  where business_id = p_business_id and active
  order by is_default desc, name
  limit 1;
$$;

create function private.variant_unit_cost(p_variant_id uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(pc.unit_cost, 0)
  from public.variants v
  join public.product_costs pc on pc.product_id = v.product_id
  where v.id = p_variant_id;
$$;

-- Producción -------------------------------------------------------------------------

-- p_items: [{ "variant_id": uuid, "quantity": int, "failed_quantity": int?,
--             "recipe_id": uuid?, "location_id": uuid? }]
create function public.register_production(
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
    v_variant := (v_item ->> 'variant_id')::uuid;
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

-- Ventas -----------------------------------------------------------------------------

-- p_sale: { "sold_on": date?, "customer_id"?, "channel_id"?, "payment_method_id"?,
--           "location_id"?, "discount_amount": numeric?, "notes"?, "order_id"?,
--           "items": [{ "variant_id": uuid?, "description": text?, "quantity": int,
--                       "unit_price": numeric? }] }
-- Si unit_price no viene, se usa el precio de lista. Una línea sin variant_id es
-- una línea libre y necesita description y unit_price.
-- Devuelve { "id": uuid, "number": int }.
create function public.register_sale(p_business_id uuid, p_sale jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_sale_id uuid;
  v_number integer;
  v_location uuid;
  v_item_location uuid;
  v_sold_on date := coalesce((p_sale ->> 'sold_on')::date, current_date);
  v_discount numeric := coalesce((p_sale ->> 'discount_amount')::numeric, 0);
  v_channel uuid := (p_sale ->> 'channel_id')::uuid;
  v_payment uuid := (p_sale ->> 'payment_method_id')::uuid;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_item jsonb;
  v_variant uuid;
  v_qty integer;
  v_list numeric;
  v_price numeric;
  v_cost numeric;
  v_desc text;
begin
  perform private.assert_member(p_business_id);

  if jsonb_typeof(p_sale -> 'items') is distinct from 'array' or jsonb_array_length(p_sale -> 'items') = 0 then
    raise exception 'La venta no tiene ítems' using errcode = '22023';
  end if;
  if v_discount < 0 then
    raise exception 'El descuento no puede ser negativo' using errcode = '22023';
  end if;

  v_location := (p_sale ->> 'location_id')::uuid;

  v_number := private.next_number(p_business_id, 'sale');
  insert into public.sales
    (business_id, number, sold_on, customer_id, channel_id, payment_method_id, location_id,
     subtotal, discount_amount, total, order_id, notes)
  values
    (p_business_id, v_number, v_sold_on, (p_sale ->> 'customer_id')::uuid, v_channel, v_payment,
     v_location, 0, 0, 0, (p_sale ->> 'order_id')::uuid, p_sale ->> 'notes')
  returning id into v_sale_id;

  for v_item in select * from jsonb_array_elements(p_sale -> 'items') loop
    v_variant := (v_item ->> 'variant_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida en la venta' using errcode = '22023';
    end if;

    if v_variant is null then
      v_desc := nullif(trim(v_item ->> 'description'), '');
      v_price := (v_item ->> 'unit_price')::numeric;
      if v_desc is null or v_price is null then
        raise exception 'Una línea libre necesita descripción y precio' using errcode = '22023';
      end if;
      v_list := v_price;
      v_cost := 0;
    else
      select coalesce(v.list_price, p.list_price, 0), p.name || coalesce(' — ' || (
               select string_agg(c.name, ', ' order by vc.position)
               from public.variant_colors vc join public.colors c on c.id = vc.color_id
               where vc.variant_id = v.id), ''),
             coalesce(v_location, v.default_location_id, private.default_location(p_business_id))
        into v_list, v_desc, v_item_location
        from public.variants v
        join public.products p on p.id = v.product_id
        where v.id = v_variant and v.business_id = p_business_id;
      if not found then
        raise exception 'Variante inexistente: %', v_variant using errcode = '23503';
      end if;
      v_price := coalesce((v_item ->> 'unit_price')::numeric, v_list);
      v_cost := private.variant_unit_cost(v_variant);
    end if;

    insert into public.sale_items
      (business_id, sale_id, variant_id, description, quantity, list_price, unit_price, unit_cost)
    values
      (p_business_id, v_sale_id, v_variant, v_desc, v_qty, v_list, v_price, v_cost);

    v_subtotal := v_subtotal + v_qty * v_price;

    if v_variant is not null then
      insert into public.stock_movements
        (business_id, variant_id, location_id, quantity, kind, unit_cost, occurred_on, reference_type, reference_id)
      values
        (p_business_id, v_variant, v_item_location, -v_qty, 'sale', v_cost, v_sold_on, 'sale', v_sale_id);
    end if;
  end loop;

  if v_discount > v_subtotal then
    raise exception 'El descuento (%) supera el subtotal (%)', v_discount, v_subtotal using errcode = '22023';
  end if;

  select coalesce(sum((v_subtotal - v_discount) * f.fee_pct / 100 + f.fee_fixed), 0)
    into v_fee
    from (
      select fee_pct, fee_fixed from public.sales_channels where id = v_channel and business_id = p_business_id
      union all
      select fee_pct, fee_fixed from public.payment_methods where id = v_payment and business_id = p_business_id
    ) f;

  update public.sales
     set subtotal = v_subtotal,
         discount_amount = v_discount,
         total = v_subtotal - v_discount,
         fee_amount = round(v_fee, 2)
   where id = v_sale_id;

  return jsonb_build_object('id', v_sale_id, 'number', v_number);
end;
$$;

create function public.void_sale(p_sale_id uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_sale public.sales;
begin
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Venta inexistente' using errcode = '23503';
  end if;
  perform private.assert_member(v_sale.business_id);
  if v_sale.status = 'voided' then
    raise exception 'La venta ya estaba anulada' using errcode = '22023';
  end if;

  update public.sales
     set status = 'voided', voided_at = now(), void_reason = p_reason
   where id = p_sale_id;

  insert into public.stock_movements
    (business_id, variant_id, location_id, quantity, kind, unit_cost, reference_type, reference_id, note)
  select business_id, variant_id, location_id, -quantity, 'sale_void', unit_cost, 'sale', p_sale_id, p_reason
    from public.stock_movements
   where reference_type = 'sale' and reference_id = p_sale_id and kind = 'sale';

  update public.orders set status = 'ready', sale_id = null
   where sale_id = p_sale_id;
end;
$$;

-- Ajustes y transferencias -----------------------------------------------------------

create function public.adjust_stock(
  p_business_id uuid,
  p_variant_id uuid,
  p_quantity integer,
  p_kind public.stock_movement_kind default 'adjustment',
  p_location_id uuid default null,
  p_note text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_member(p_business_id);
  if p_kind not in ('initial', 'adjustment', 'waste', 'return') then
    raise exception 'Tipo de ajuste no permitido: %', p_kind using errcode = '22023';
  end if;
  if p_kind = 'waste' and p_quantity > 0 then
    raise exception 'Una baja por rotura o regalo tiene que ser negativa' using errcode = '22023';
  end if;
  if p_kind = 'return' and p_quantity < 0 then
    raise exception 'Una devolución tiene que ser positiva' using errcode = '22023';
  end if;

  insert into public.stock_movements
    (business_id, variant_id, location_id, quantity, kind, unit_cost, note)
  values
    (p_business_id, p_variant_id,
     coalesce(p_location_id,
              (select default_location_id from public.variants where id = p_variant_id),
              private.default_location(p_business_id)),
     p_quantity, p_kind, private.variant_unit_cost(p_variant_id), p_note);
end;
$$;

create function public.transfer_stock(
  p_business_id uuid,
  p_variant_id uuid,
  p_from_location_id uuid,
  p_to_location_id uuid,
  p_quantity integer,
  p_note text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ref uuid := gen_random_uuid();
begin
  perform private.assert_member(p_business_id);
  if p_quantity <= 0 then
    raise exception 'La cantidad a transferir tiene que ser positiva' using errcode = '22023';
  end if;
  if p_from_location_id = p_to_location_id then
    raise exception 'El origen y el destino son iguales' using errcode = '22023';
  end if;

  insert into public.stock_movements
    (business_id, variant_id, location_id, quantity, kind, reference_type, reference_id, note)
  values
    (p_business_id, p_variant_id, p_from_location_id, -p_quantity, 'transfer', 'transfer', v_ref, p_note),
    (p_business_id, p_variant_id, p_to_location_id, p_quantity, 'transfer', 'transfer', v_ref, p_note);
end;
$$;

-- Pedidos ----------------------------------------------------------------------------

-- Entrega un pedido: crea la venta con sus ítems y lo marca como entregado.
create function public.deliver_order(
  p_order_id uuid,
  p_payment_method_id uuid default null,
  p_channel_id uuid default null,
  p_location_id uuid default null,
  p_sold_on date default current_date
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
  v_result jsonb;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido inexistente' using errcode = '23503';
  end if;
  perform private.assert_member(v_order.business_id);
  if v_order.status in ('delivered', 'cancelled') then
    raise exception 'El pedido ya está %', v_order.status using errcode = '22023';
  end if;

  v_result := public.register_sale(v_order.business_id, jsonb_build_object(
    'sold_on', p_sold_on,
    'customer_id', v_order.customer_id,
    'channel_id', p_channel_id,
    'payment_method_id', p_payment_method_id,
    'location_id', p_location_id,
    'discount_amount', v_order.discount_amount,
    'order_id', v_order.id,
    'notes', 'Pedido #' || v_order.number,
    'items', (
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'variant_id', oi.variant_id,
        'description', oi.description,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price)))
      from public.order_items oi
      where oi.order_id = v_order.id
    )
  ));

  update public.orders
     set status = 'delivered', sale_id = (v_result ->> 'id')::uuid
   where id = v_order.id;

  return v_result;
end;
$$;

-- Permisos ---------------------------------------------------------------------------

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

revoke execute on function
  public.create_business(text, char, text, text),
  public.register_production(uuid, jsonb, date, uuid, uuid, text),
  public.register_sale(uuid, jsonb),
  public.void_sale(uuid, text),
  public.adjust_stock(uuid, uuid, integer, public.stock_movement_kind, uuid, text),
  public.transfer_stock(uuid, uuid, uuid, uuid, integer, text),
  public.deliver_order(uuid, uuid, uuid, uuid, date)
from public, anon;

grant execute on function
  public.create_business(text, char, text, text),
  public.register_production(uuid, jsonb, date, uuid, uuid, text),
  public.register_sale(uuid, jsonb),
  public.void_sale(uuid, text),
  public.adjust_stock(uuid, uuid, integer, public.stock_movement_kind, uuid, text),
  public.transfer_stock(uuid, uuid, uuid, uuid, integer, text),
  public.deliver_order(uuid, uuid, uuid, uuid, date)
to authenticated;
