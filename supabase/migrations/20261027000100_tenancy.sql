-- Multi-negocio: cada dato pertenece a un negocio y sólo lo ven sus miembros.

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner', 'admin', 'operator');

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  currency char(3) not null default 'ARS',
  locale text not null default 'es-AR',
  timezone text not null default 'America/Argentina/Buenos_Aires',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'operator',
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- Helpers usados por las políticas RLS. Son security definer para poder leer
-- memberships sin caer en recursión de políticas.
create function private.is_member(p_business_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = p_business_id and m.user_id = auth.uid()
  );
$$;

create function private.has_role(p_business_id uuid, p_roles public.member_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = p_business_id and m.user_id = auth.uid() and m.role = any (p_roles)
  );
$$;

create function private.assert_member(p_business_id uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_member(p_business_id) then
    raise exception 'No tenés acceso a este negocio' using errcode = '42501';
  end if;
end;
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger businesses_touch before update on public.businesses
  for each row execute function private.touch_updated_at();

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
