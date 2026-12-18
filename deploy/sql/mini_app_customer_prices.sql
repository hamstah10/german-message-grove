-- Eigene Preise für einzelne Telefonnummern in der Telegram-Mini-App.
-- Einmal im SQL-Editor des eigenen Supabase-Projekts ausführen, nach mini_app_services.sql.
CREATE TABLE public.mini_app_customer_prices (
  phone text PRIMARY KEY CHECK (phone ~ '^[1-9][0-9]{6,14}$'),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 100),
  prices jsonb NOT NULL CHECK (jsonb_typeof(prices) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.mini_app_customer_prices FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mini_app_customer_prices TO authenticated;
GRANT ALL ON public.mini_app_customer_prices TO service_role;
ALTER TABLE public.mini_app_customer_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage mini app customer prices" ON public.mini_app_customer_prices FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
COMMENT ON TABLE public.mini_app_customer_prices IS 'Own prices per customer phone number (digits with country code); prices maps mini_app_services.id to cents, a missing service keeps the standard price.';
