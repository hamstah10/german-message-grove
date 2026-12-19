-- Owner's own sale price and shop visibility per T7Proxy plan (product_id). Admin only.
create table public.proxy_plan_settings (
  product_id integer primary key,
  hidden boolean not null default true,
  price_cents integer check (price_cents is null or price_cents between 50 and 1000000),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.proxy_plan_settings to authenticated;
grant all on public.proxy_plan_settings to service_role;
alter table public.proxy_plan_settings enable row level security;
create policy "Admins can read proxy plan settings" on public.proxy_plan_settings for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
create policy "Admins can create proxy plan settings" on public.proxy_plan_settings for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
create policy "Admins can update proxy plan settings" on public.proxy_plan_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
create policy "Admins can delete proxy plan settings" on public.proxy_plan_settings for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
