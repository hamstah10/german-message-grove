-- Proxy sales from the shop (T7Proxy behind the scenes). Written only by server code; admins read.
create table public.proxy_orders (
  id uuid primary key default gen_random_uuid(),
  product_id integer not null,
  label text not null check (char_length(label) <= 200),
  proxy_type text not null,
  country_code text,
  quantity integer not null check (quantity between 1 and 1000),
  price_cents integer not null check (price_cents >= 50),
  currency text not null default 'eur',
  buyer_email text not null check (char_length(buyer_email) <= 255),
  payment_provider text not null default 'rampex',
  rampex_link_id text unique,
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'expired')),
  fulfillment_status text not null default 'none' check (fulfillment_status in ('none', 'provisioning', 'ready', 'needs_review')),
  claimed_at timestamptz,
  t7_order_id integer,
  error_message text,
  access_token_hash text not null unique,
  access_revoked_at timestamptz,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index proxy_orders_created_at_idx on public.proxy_orders (created_at desc);
grant select on public.proxy_orders to authenticated;
grant all on public.proxy_orders to service_role;
alter table public.proxy_orders enable row level security;
create policy "Admins can read proxy orders" on public.proxy_orders for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
