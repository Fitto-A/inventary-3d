-- Configuración, listas, impresoras, materiales, insumos, productos, variantes y recetas.
--
-- Convención: toda tabla de un negocio tiene business_id y unique (business_id, id).
-- Las referencias entre tablas usan FK compuestas (business_id, x_id) para que sea
-- imposible apuntar a un registro de otro negocio.

-- Parámetros generales del negocio (valores por defecto editables) -------------

create table public.business_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  kwh_price numeric(14, 4) not null default 0 check (kwh_price >= 0),
  labor_hour_cost numeric(14, 2) not null default 0 check (labor_hour_cost >= 0),
  target_margin numeric(5, 4) not null default 0.5 check (target_margin >= 0 and target_margin < 1),
  default_waste_pct numeric(5, 2) not null default 5 check (default_waste_pct >= 0),
  default_low_stock integer not null default 1 check (default_low_stock >= 0),
  updated_at timestamptz not null default now()
);

-- Listas configurables ----------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);

-- Etiquetas libres agrupadas (ej. grupo "Edad": "+1", "+3", "+5").
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  tag_group text not null default 'General',
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  unique (business_id, id),
  unique (business_id, tag_group, name)
);

create table public.colors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  code text not null check (code ~ '^[A-Z0-9]{1,6}$'),
  hex text check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name),
  unique (business_id, code)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  is_default boolean not null default false,
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);
create unique index locations_one_default on public.locations (business_id) where is_default;

create table public.sales_channels (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  fee_pct numeric(6, 3) not null default 0 check (fee_pct >= 0 and fee_pct < 100),
  fee_fixed numeric(14, 2) not null default 0 check (fee_fixed >= 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  fee_pct numeric(6, 3) not null default 0 check (fee_pct >= 0 and fee_pct < 100),
  fee_fixed numeric(14, 2) not null default 0 check (fee_fixed >= 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);

-- Impresoras --------------------------------------------------------------------

create type public.print_technology as enum ('fdm', 'resin');

-- Plantilla global de modelos con valores de referencia. No pertenece a ningún negocio.
create table public.printer_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  technology public.print_technology not null default 'fdm',
  power_watts numeric(8, 2) not null check (power_watts >= 0),
  lifetime_hours numeric(10, 2) not null check (lifetime_hours > 0),
  reference_price_usd numeric(10, 2),
  unique (brand, model)
);

create table public.printers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  model_id uuid references public.printer_models (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  technology public.print_technology not null default 'fdm',
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  lifetime_hours numeric(10, 2) not null default 5000 check (lifetime_hours > 0),
  power_watts numeric(8, 2) not null default 0 check (power_watts >= 0),
  maintenance_per_hour numeric(14, 4) not null default 0 check (maintenance_per_hour >= 0),
  -- Si se completa, reemplaza al costo/hora calculado.
  hourly_cost_override numeric(14, 4) check (hourly_cost_override >= 0),
  is_default boolean not null default false,
  active boolean not null default true,
  notes text,
  unique (business_id, id),
  unique (business_id, name)
);
create unique index printers_one_default on public.printers (business_id) where is_default;

-- Materiales e insumos ----------------------------------------------------------

create type public.material_unit as enum ('g', 'ml');

-- Familia de material usada para costear (PLA, PETG, Resina estándar...).
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  technology public.print_technology not null default 'fdm',
  unit public.material_unit not null default 'g',
  active boolean not null default true,
  unique (business_id, id),
  unique (business_id, name)
);

-- Cada rollo o botella comprado. El costo del material es el promedio de los lotes en stock.
create table public.material_lots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  material_id uuid not null,
  purchased_on date not null default current_date,
  brand text,
  supplier text,
  color_name text,
  quantity numeric(12, 2) not null default 1000 check (quantity > 0),
  price numeric(14, 2) not null check (price >= 0),
  remaining numeric(12, 2) check (remaining >= 0),
  in_stock boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, material_id) references public.materials (business_id, id)
);
create index material_lots_material_idx on public.material_lots (material_id);

create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  unit text not null default 'u',
  unit_cost numeric(14, 4) not null default 0 check (unit_cost >= 0),
  active boolean not null default true,
  notes text,
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, name)
);

-- Productos y variantes ---------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{1,12}$'),
  name text not null check (length(trim(name)) > 0),
  description text,
  category_id uuid,
  list_price numeric(14, 2) check (list_price >= 0),
  default_recipe_id uuid,
  image_path text,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, code),
  foreign key (business_id, category_id) references public.categories (business_id, id)
);

create table public.product_tags (
  business_id uuid not null,
  product_id uuid not null,
  tag_id uuid not null,
  primary key (product_id, tag_id),
  foreign key (business_id, product_id) references public.products (business_id, id) on delete cascade,
  foreign key (business_id, tag_id) references public.tags (business_id, id) on delete cascade
);

-- Lo que se cuenta en stock. Un producto sin colores tiene una única variante.
create table public.variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null,
  sku text not null check (sku ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  -- Precio propio de la variante; si es null se usa el del producto.
  list_price numeric(14, 2) check (list_price >= 0),
  -- 0 = se hace a pedido, no avisa por stock bajo.
  low_stock_threshold integer not null default 1 check (low_stock_threshold >= 0),
  default_location_id uuid,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, sku),
  foreign key (business_id, product_id) references public.products (business_id, id) on delete cascade,
  foreign key (business_id, default_location_id) references public.locations (business_id, id)
);
create index variants_product_idx on public.variants (product_id);

create table public.variant_colors (
  business_id uuid not null,
  variant_id uuid not null,
  position smallint not null check (position between 1 and 8),
  color_id uuid not null,
  primary key (variant_id, position),
  foreign key (business_id, variant_id) references public.variants (business_id, id) on delete cascade,
  foreign key (business_id, color_id) references public.colors (business_id, id)
);

-- Historial de precios de lista (se llena solo por trigger).
create table public.price_history (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null,
  variant_id uuid,
  price numeric(14, 2),
  valid_from timestamptz not null default now(),
  changed_by uuid default auth.uid(),
  foreign key (business_id, product_id) references public.products (business_id, id) on delete cascade,
  foreign key (business_id, variant_id) references public.variants (business_id, id) on delete cascade
);
create index price_history_product_idx on public.price_history (product_id, valid_from desc);

-- Recetas de producción (lo que en la planilla era un perfil de COSTOS) ---------
-- Todos los valores son por unidad de stock (si se vende un pack de 2, la receta es del pack).

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  units_per_plate numeric(10, 2) not null default 1 check (units_per_plate > 0),
  plate_minutes numeric(10, 2) not null default 0 check (plate_minutes >= 0),
  -- null = usa la impresora por defecto del negocio.
  printer_id uuid,
  labor_minutes numeric(10, 2) not null default 0 check (labor_minutes >= 0),
  extra_cost numeric(14, 2) not null default 0 check (extra_cost >= 0),
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id) on delete cascade,
  foreign key (business_id, printer_id) references public.printers (business_id, id)
);
create index recipes_product_idx on public.recipes (product_id);

alter table public.products
  add foreign key (business_id, default_recipe_id) references public.recipes (business_id, id);

create table public.recipe_materials (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  recipe_id uuid not null,
  material_id uuid not null,
  grams numeric(10, 2) not null check (grams >= 0),
  waste_grams numeric(10, 2) not null default 0 check (waste_grams >= 0),
  unique (recipe_id, material_id),
  foreign key (business_id, recipe_id) references public.recipes (business_id, id) on delete cascade,
  foreign key (business_id, material_id) references public.materials (business_id, id)
);

create table public.recipe_supplies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  recipe_id uuid not null,
  supply_id uuid not null,
  quantity numeric(10, 3) not null default 1 check (quantity > 0),
  unique (recipe_id, supply_id),
  foreign key (business_id, recipe_id) references public.recipes (business_id, id) on delete cascade,
  foreign key (business_id, supply_id) references public.supplies (business_id, id)
);

-- Triggers ----------------------------------------------------------------------

create trigger business_settings_touch before update on public.business_settings
  for each row execute function private.touch_updated_at();
create trigger supplies_touch before update on public.supplies
  for each row execute function private.touch_updated_at();
create trigger products_touch before update on public.products
  for each row execute function private.touch_updated_at();
create trigger variants_touch before update on public.variants
  for each row execute function private.touch_updated_at();
create trigger recipes_touch before update on public.recipes
  for each row execute function private.touch_updated_at();

create function private.log_product_price()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.list_price is distinct from old.list_price then
    insert into public.price_history (business_id, product_id, price)
    values (new.business_id, new.id, new.list_price);
  end if;
  return new;
end;
$$;

create function private.log_variant_price()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' and new.list_price is not null)
     or (tg_op = 'UPDATE' and new.list_price is distinct from old.list_price) then
    insert into public.price_history (business_id, product_id, variant_id, price)
    values (new.business_id, new.product_id, new.id, new.list_price);
  end if;
  return new;
end;
$$;

create trigger products_price_history after insert or update of list_price on public.products
  for each row execute function private.log_product_price();
create trigger variants_price_history after insert or update of list_price on public.variants
  for each row execute function private.log_variant_price();

-- Modelos de impresora de referencia --------------------------------------------
-- Consumo promedio aproximado imprimiendo PLA y vida útil estimada para amortizar.
-- Son valores orientativos: cada negocio los copia a su impresora y los ajusta.

insert into public.printer_models (brand, model, technology, power_watts, lifetime_hours, reference_price_usd) values
  ('Genérica', 'FDM', 'fdm', 120, 5000, null),
  ('Genérica', 'Resina', 'resin', 60, 3000, null),
  ('Bambu Lab', 'A1 mini', 'fdm', 80, 5000, 249),
  ('Bambu Lab', 'A1', 'fdm', 95, 5000, 399),
  ('Bambu Lab', 'P1S', 'fdm', 110, 6000, 699),
  ('Bambu Lab', 'X1 Carbon', 'fdm', 120, 6000, 1199),
  ('Creality', 'Ender-3 V3 SE', 'fdm', 110, 4000, 199),
  ('Creality', 'K1C', 'fdm', 140, 5000, 459),
  ('Prusa', 'MK4S', 'fdm', 90, 8000, 1099),
  ('Elegoo', 'Neptune 4 Pro', 'fdm', 120, 4000, 299),
  ('Anycubic', 'Kobra 3', 'fdm', 110, 4000, 299),
  ('Elegoo', 'Saturn 4 Ultra', 'resin', 70, 3000, 459),
  ('Anycubic', 'Photon Mono M7', 'resin', 60, 3000, 299);
