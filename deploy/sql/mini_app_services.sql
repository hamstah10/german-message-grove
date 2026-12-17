-- Leistungen und Pakete der Telegram-Mini-App.
-- Einmal im SQL-Editor des eigenen Supabase-Projekts ausführen, bevor diese Version startet.
CREATE TABLE public.mini_app_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  price_cents integer CHECK (price_cents BETWEEN 50 AND 9999999),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.mini_app_services FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.mini_app_services TO authenticated;
GRANT ALL ON public.mini_app_services TO service_role;
ALTER TABLE public.mini_app_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read mini app services" ON public.mini_app_services FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can create mini app services" ON public.mini_app_services FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can update mini app services" ON public.mini_app_services FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
COMMENT ON TABLE public.mini_app_services IS 'Services and packages of the Telegram Mini App; a null price means on request. The Mini App reads active rows through /api/public/mini-app/services.';

-- Die bisherigen Leistungen der Mini-App, zunächst ohne Preis.
INSERT INTO public.mini_app_services (name, created_at) VALUES
  ('Neue eSIM', now()),
  ('VPN verlängern', now() + interval '1 millisecond'),
  ('eSIM neu aufladen', now() + interval '2 milliseconds'),
  ('SMS Nummer', now() + interval '3 milliseconds'),
  ('Guthaben aufladen', now() + interval '4 milliseconds');
