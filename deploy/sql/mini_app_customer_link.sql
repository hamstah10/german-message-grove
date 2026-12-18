-- Freigegebene Nummern der Telegram-Mini-App gehören zu einem Kunden aus dem Bereich „Kunden“.
-- Einmal im SQL-Editor des eigenen Supabase-Projekts ausführen, nach mini_app_customer_prices.sql und bevor diese Version startet.
ALTER TABLE public.mini_app_customer_prices
  ADD COLUMN customer_id uuid REFERENCES public.esim_customers(id) ON DELETE CASCADE;
CREATE INDEX mini_app_customer_prices_customer_id_idx ON public.mini_app_customer_prices (customer_id);
COMMENT ON TABLE public.mini_app_customer_prices IS 'Phone numbers (digits with country code) released for the Telegram Mini App. A row with customer_id gives that customer access; prices maps mini_app_services.id to own prices in cents, a missing service keeps the standard price.';
