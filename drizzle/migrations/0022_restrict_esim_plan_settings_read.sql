DROP POLICY IF EXISTS "Anyone can read eSIM plan settings" ON public.esim_plan_settings;
CREATE POLICY "Admins can read eSIM plan settings" ON public.esim_plan_settings FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
REVOKE SELECT ON public.esim_plan_settings FROM anon;
GRANT SELECT ON public.esim_plan_settings TO authenticated;
GRANT ALL ON public.esim_plan_settings TO service_role;