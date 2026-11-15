-- El stock no puede quedar en negativo.
--
-- Una venta, una baja (rotura, regalo) o un ajuste que descuenta más unidades de las que hay
-- se frena acá, en el movimiento de stock: así vale para la venta directa, la entrega de un
-- pedido y los ajustes, desde la web o el celular. Si falta stock, primero hay que registrar
-- la producción (o corregir el stock con un conteo).
--
-- No se controla: el stock inicial de una importación ni las transferencias, que mueven
-- unidades entre ubicaciones sin cambiar el total de la variante.

create function private.guard_negative_stock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_on_hand integer;
  v_name text;
begin
  -- Dos ventas simultáneas de la última unidad: la segunda espera y ve el stock ya descontado.
  perform pg_advisory_xact_lock(hashtextextended('stock:' || new.variant_id::text, 0));

  select coalesce(sum(quantity), 0) into v_on_hand
  from public.stock_movements
  where variant_id = new.variant_id;

  if v_on_hand + new.quantity < 0 then
    select p.name || coalesce(' — ' || vs.colors, '') || ' (' || v.sku || ')' into v_name
    from public.variants v
    join public.products p on p.id = v.product_id
    left join public.variant_stock vs on vs.variant_id = v.id
    where v.id = new.variant_id;

    raise exception 'No hay stock suficiente de %: % y se quieren % %. Registrá la producción antes.',
      v_name,
      case when v_on_hand > 0 then 'hay ' || v_on_hand else 'no hay unidades' end,
      case when new.kind = 'sale' then 'vender' else 'descontar' end,
      -new.quantity
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger stock_movements_no_negative
  before insert on public.stock_movements
  for each row
  when (new.quantity < 0 and new.kind in ('sale', 'waste', 'adjustment'))
  execute function private.guard_negative_stock();

revoke all on function private.guard_negative_stock() from public, anon;
