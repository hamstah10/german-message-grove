alter table public.esim_plan_settings add column provider text not null default 'legacy' check (provider in ('legacy','firsty'));
alter table public.esim_orders add column provider text not null default 'legacy' check (provider in ('legacy','firsty'));
alter table public.esim_orders add column provider_ref jsonb;
alter table public.esim_customer_sims add column provider text not null default 'legacy' check (provider in ('legacy','firsty'));
alter table public.esim_customer_sims add column provider_ref jsonb;
create table public.firsty_payment_refs (
  payment_id text primary key,
  profile_reference text not null,
  esim_reference text not null,
  created_at timestamptz not null default now()
);
grant all on public.firsty_payment_refs to service_role;
alter table public.firsty_payment_refs enable row level security;
-- No grant and no policy for anon/authenticated: only server code with the service role reads and writes.