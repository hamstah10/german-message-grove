CREATE TABLE public.esim_plan_settings (
  plan_id text PRIMARY KEY CHECK (char_length(plan_id) BETWEEN 1 AND 200),
  hidden boolean NOT NULL DEFAULT false,
  price_cents integer CHECK (price_cents IS NULL OR price_cents BETWEEN 50 AND 1000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.esim_plan_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.esim_plan_settings TO authenticated;
GRANT ALL ON public.esim_plan_settings TO service_role;
ALTER TABLE public.esim_plan_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read eSIM plan settings" ON public.esim_plan_settings FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY "Admins can create eSIM plan settings" ON public.esim_plan_settings FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can update eSIM plan settings" ON public.esim_plan_settings FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can delete eSIM plan settings" ON public.esim_plan_settings FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));