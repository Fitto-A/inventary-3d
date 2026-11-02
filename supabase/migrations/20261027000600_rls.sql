-- Políticas de acceso (Row Level Security).
--
-- * Catálogo y configuración: los miembros leen y escriben; borrar requiere owner/admin.
-- * Documentos (ventas, producción, movimientos): sólo lectura; se crean con las funciones RPC.
-- * Pedidos: edición directa por los miembros (cambiar estado, ítems); entregarlos crea la venta.

alter table public.businesses enable row level security;
create policy "miembros ven su negocio" on public.businesses
  for select to authenticated using (private.is_member(id));
create policy "owner/admin editan su negocio" on public.businesses
  for update to authenticated
  using (private.has_role(id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(id, array['owner', 'admin']::public.member_role[]));
create policy "owner borra su negocio" on public.businesses
  for delete to authenticated using (private.has_role(id, array['owner']::public.member_role[]));

alter table public.memberships enable row level security;
create policy "miembros ven al equipo" on public.memberships
  for select to authenticated using (private.is_member(business_id));
create policy "owner/admin gestionan el equipo" on public.memberships
  for all to authenticated
  using (private.has_role(business_id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(business_id, array['owner', 'admin']::public.member_role[]));

alter table public.printer_models enable row level security;
create policy "todos leen los modelos de impresora" on public.printer_models
  for select to authenticated using (true);

-- Tablas editables por los miembros.
do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'tags', 'colors', 'locations', 'sales_channels', 'payment_methods',
    'printers', 'materials', 'material_lots', 'supplies',
    'products', 'product_tags', 'variants', 'variant_colors',
    'recipes', 'recipe_materials', 'recipe_supplies',
    'customers', 'orders', 'order_items', 'legacy_totals'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "miembros leen" on public.%I for select to authenticated
         using (private.is_member(business_id))', t);
    execute format(
      'create policy "miembros crean" on public.%I for insert to authenticated
         with check (private.is_member(business_id))', t);
    execute format(
      'create policy "miembros editan" on public.%I for update to authenticated
         using (private.is_member(business_id)) with check (private.is_member(business_id))', t);
    execute format(
      'create policy "owner/admin borran" on public.%I for delete to authenticated
         using (private.has_role(business_id, array[''owner'', ''admin'']::public.member_role[]))', t);
  end loop;
end;
$$;

-- Configuración: sólo owner/admin la modifican.
alter table public.business_settings enable row level security;
create policy "miembros leen" on public.business_settings
  for select to authenticated using (private.is_member(business_id));
create policy "owner/admin editan" on public.business_settings
  for update to authenticated
  using (private.has_role(business_id, array['owner', 'admin']::public.member_role[]))
  with check (private.has_role(business_id, array['owner', 'admin']::public.member_role[]));

-- Documentos: sólo lectura.
do $$
declare
  t text;
begin
  foreach t in array array[
    'stock_movements', 'production_runs', 'production_items', 'sales', 'sale_items', 'price_history'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "miembros leen" on public.%I for select to authenticated
         using (private.is_member(business_id))', t);
  end loop;
end;
$$;

-- El número de pedido no se cambia, y el vínculo con la venta y el estado "entregado"
-- sólo los pone deliver_order (que corre como dueño de las tablas, no como el cliente).
create function private.guard_order_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') and (new.sale_id is not null or new.status = 'delivered') then
      raise exception 'Un pedido nuevo no puede nacer entregado' using errcode = '42501';
    end if;
    return new;
  end if;

  if current_user in ('authenticated', 'anon') then
    new.number := old.number;
    if new.sale_id is distinct from old.sale_id then
      raise exception 'El vínculo con la venta lo asigna la entrega del pedido' using errcode = '42501';
    end if;
    if new.status = 'delivered' and old.status <> 'delivered' then
      raise exception 'Para entregar un pedido usá deliver_order' using errcode = '42501';
    end if;
    if old.status = 'delivered' and new.status <> 'delivered' then
      raise exception 'Un pedido entregado no cambia de estado; anulá la venta' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_guard before insert or update on public.orders
  for each row execute function private.guard_order_update();
