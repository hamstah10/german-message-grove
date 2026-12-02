create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = _role
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users can read own roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()));

-- The very first signed-in account may claim the admin role once; later callers only learn whether they are admin.
create or replace function public.claim_first_admin()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(72727401);
  if exists (select 1 from public.user_roles where role = 'admin') then
    return exists (select 1 from public.user_roles where user_id = uid and role = 'admin');
  end if;
  insert into public.user_roles (user_id, role) values (uid, 'admin');
  return true;
end;
$$;
revoke execute on function public.claim_first_admin() from public, anon;
grant execute on function public.claim_first_admin() to authenticated, service_role;

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  country_code text not null,
  country_name text not null,
  number_type text not null check (number_type in ('voip', 'non_voip')),
  duration text not null check (duration in ('halfDay', 'oneDay', 'oneWeek', 'oneMonth', 'threeMonths', 'sixMonths', 'oneYear')),
  duration_label text not null,
  cost_usd numeric(10, 2) not null check (cost_usd >= 0),
  price_cents integer not null check (price_cents >= 50),
  currency text not null default 'eur',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country_code, number_type, duration)
);
create index offers_active_idx on public.offers (active, country_name);
grant select (id, country_code, country_name, number_type, duration, duration_label, price_cents, currency, active) on public.offers to anon;
grant select, insert, update, delete on public.offers to authenticated;
grant all on public.offers to service_role;
alter table public.offers enable row level security;

create policy "Anyone can read active offers"
on public.offers for select to anon
using (active);
create policy "Admins can read offers"
on public.offers for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can create offers"
on public.offers for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can update offers"
on public.offers for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can delete offers"
on public.offers for delete to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid references public.offers(id) on delete set null,
  country_code text not null,
  country_name text not null,
  number_type text not null,
  duration text not null,
  duration_label text not null,
  price_cents integer not null,
  currency text not null,
  buyer_email text not null,
  environment text not null check (environment in ('sandbox', 'live')),
  stripe_session_id text unique,
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'expired')),
  fulfillment_status text not null default 'none' check (fulfillment_status in ('none', 'provisioning', 'ready', 'needs_review', 'cancelled')),
  idempotency_key uuid not null default gen_random_uuid(),
  provider_number_id bigint,
  phone_number text,
  purchased_at timestamptz,
  number_expires_at timestamptz,
  charged_usd numeric(10, 2),
  error_code text,
  error_message text,
  access_token_hash text not null unique,
  access_revoked_at timestamptz,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_offer_id_idx on public.orders (offer_id);
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_fulfillment_idx on public.orders (fulfillment_status);
grant select on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Admins can read orders"
on public.orders for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.payment_events (
  event_id text primary key,
  event_type text not null,
  environment text not null,
  order_id uuid references public.orders(id) on delete set null,
  received_at timestamptz not null default now()
);
create index payment_events_order_id_idx on public.payment_events (order_id);
grant select on public.payment_events to authenticated;
grant all on public.payment_events to service_role;
alter table public.payment_events enable row level security;
create policy "Admins can read payment events"
on public.payment_events for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));