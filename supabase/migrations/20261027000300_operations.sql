-- Clientes, movimientos de stock, producción, ventas y pedidos.
--
-- El stock NO se guarda como número: es la suma de stock_movements. Los movimientos
-- no se editan ni se borran; para corregir se registra un movimiento nuevo.

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  phone text,
  email text,
  instagram text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);
create index customers_name_idx on public.customers (business_id, lower(name));

create trigger customers_touch before update on public.customers
  for each row execute function private.touch_updated_at();

-- Numeración correlativa por negocio y tipo de documento.
create table private.document_counters (
  business_id uuid not null references public.businesses (id) on delete cascade,
  doc_type text not null,
  last_number integer not null default 0,
  primary key (business_id, doc_type)
);

create function private.next_number(p_business_id uuid, p_doc_type text)
returns integer
language sql security definer set search_path = ''
as $$
  insert into private.document_counters as c (business_id, doc_type, last_number)
  values (p_business_id, p_doc_type, 1)
  on conflict (business_id, doc_type) do update set last_number = c.last_number + 1
  returning c.last_number;
$$;

-- Movimientos de stock ------------------------------------------------------------

create type public.stock_movement_kind as enum (
  'initial',      -- stock inicial / migración
  'production',   -- impresión registrada
  'sale',         -- venta
  'sale_void',    -- anulación de venta (devuelve el stock)
  'return',       -- devolución de un cliente
  'adjustment',   -- ajuste de inventario (conteo)
  'waste',        -- rotura, regalo, muestra
  'transfer'      -- cambio de ubicación (dos movimientos: - origen, + destino)
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  variant_id uuid not null,
  location_id uuid not null,
  quantity integer not null check (quantity <> 0),
  kind public.stock_movement_kind not null,
  unit_cost numeric(14, 4),
  occurred_on date not null default current_date,
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (business_id, variant_id) references public.variants (business_id, id),
  foreign key (business_id, location_id) references public.locations (business_id, id)
);
create index stock_movements_variant_idx on public.stock_movements (business_id, variant_id);
create index stock_movements_reference_idx on public.stock_movements (reference_type, reference_id);

-- Producción ------------------------------------------------------------------------

create table public.production_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  number integer not null,
  produced_on date not null default current_date,
  printer_id uuid,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, number),
  foreign key (business_id, printer_id) references public.printers (business_id, id)
);

create table public.production_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  run_id uuid not null,
  variant_id uuid not null,
  recipe_id uuid,
  location_id uuid not null,
  quantity integer not null check (quantity >= 0),
  failed_quantity integer not null default 0 check (failed_quantity >= 0),
  check (quantity + failed_quantity > 0),
  foreign key (business_id, run_id) references public.production_runs (business_id, id) on delete cascade,
  foreign key (business_id, variant_id) references public.variants (business_id, id),
  foreign key (business_id, recipe_id) references public.recipes (business_id, id),
  foreign key (business_id, location_id) references public.locations (business_id, id)
);
create index production_items_variant_idx on public.production_items (variant_id);

-- Ventas ------------------------------------------------------------------------------

create type public.sale_status as enum ('completed', 'voided');

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  number integer not null,
  sold_on date not null default current_date,
  customer_id uuid,
  channel_id uuid,
  payment_method_id uuid,
  -- null = cada variante sale de su ubicación habitual.
  location_id uuid,
  subtotal numeric(14, 2) not null check (subtotal >= 0),
  discount_amount numeric(14, 2) not null default 0 check (discount_amount >= 0),
  total numeric(14, 2) not null check (total >= 0),
  -- Comisiones del canal y del medio de pago, congeladas al momento de la venta.
  fee_amount numeric(14, 2) not null default 0 check (fee_amount >= 0),
  status public.sale_status not null default 'completed',
  order_id uuid,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check (total = subtotal - discount_amount),
  unique (business_id, id),
  unique (business_id, number),
  foreign key (business_id, customer_id) references public.customers (business_id, id),
  foreign key (business_id, channel_id) references public.sales_channels (business_id, id),
  foreign key (business_id, payment_method_id) references public.payment_methods (business_id, id),
  foreign key (business_id, location_id) references public.locations (business_id, id)
);
create index sales_date_idx on public.sales (business_id, sold_on);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  sale_id uuid not null,
  -- null = línea libre (algo que no está en el catálogo).
  variant_id uuid,
  description text not null,
  quantity integer not null check (quantity > 0),
  list_price numeric(14, 2) not null default 0 check (list_price >= 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  -- Costo estimado congelado al momento de la venta.
  unit_cost numeric(14, 4) not null default 0 check (unit_cost >= 0),
  line_total numeric(14, 2) generated always as (quantity * unit_price) stored,
  foreign key (business_id, sale_id) references public.sales (business_id, id) on delete cascade,
  foreign key (business_id, variant_id) references public.variants (business_id, id)
);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_variant_idx on public.sale_items (variant_id);

-- Pedidos / encargos -------------------------------------------------------------------

create type public.order_status as enum ('pending', 'in_production', 'ready', 'delivered', 'cancelled');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  number integer not null,
  ordered_on date not null default current_date,
  due_on date,
  customer_id uuid,
  status public.order_status not null default 'pending',
  deposit_amount numeric(14, 2) not null default 0 check (deposit_amount >= 0),
  discount_amount numeric(14, 2) not null default 0 check (discount_amount >= 0),
  sale_id uuid,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, number),
  foreign key (business_id, customer_id) references public.customers (business_id, id),
  foreign key (business_id, sale_id) references public.sales (business_id, id)
);
create index orders_status_idx on public.orders (business_id, status);

alter table public.sales
  add foreign key (business_id, order_id) references public.orders (business_id, id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  order_id uuid not null,
  variant_id uuid,
  description text,
  quantity integer not null check (quantity > 0),
  -- null = precio de lista al momento de entregar.
  unit_price numeric(14, 2) check (unit_price >= 0),
  check (variant_id is not null or length(trim(description)) > 0),
  foreign key (business_id, order_id) references public.orders (business_id, id) on delete cascade,
  foreign key (business_id, variant_id) references public.variants (business_id, id)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_variant_idx on public.order_items (variant_id);

create function private.assign_order_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Desde la app el número siempre es correlativo; la importación puede conservar el original.
  if new.number is null or current_user in ('authenticated', 'anon') then
    new.number := private.next_number(new.business_id, 'order');
  end if;
  return new;
end;
$$;

-- Lleva el contador al menos hasta p_value (después de importar números existentes).
create function private.bump_counter(p_business_id uuid, p_doc_type text, p_value integer)
returns void
language sql security definer set search_path = ''
as $$
  insert into private.document_counters as c (business_id, doc_type, last_number)
  values (p_business_id, p_doc_type, coalesce(p_value, 0))
  on conflict (business_id, doc_type) do update set last_number = greatest(c.last_number, excluded.last_number);
$$;

create trigger orders_number before insert on public.orders
  for each row execute function private.assign_order_number();
create trigger orders_touch before update on public.orders
  for each row execute function private.touch_updated_at();

-- Histórico previo (lo que en la planilla era "ANTES DE ESTA PLANILLA") ----------------

create table public.legacy_totals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  label text not null,
  units integer not null default 0,
  revenue numeric(14, 2) not null default 0,
  until_date date,
  notes text
);

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
