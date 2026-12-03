CREATE TABLE public.admin_links (
  key text PRIMARY KEY CHECK (key ~ '^[a-z_]{1,40}$'),
  url text NOT NULL CHECK (url ~ '^https://' AND char_length(url) <= 500),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_links TO authenticated;
GRANT ALL ON public.admin_links TO service_role;
ALTER TABLE public.admin_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read admin links" ON public.admin_links FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can create admin links" ON public.admin_links FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can update admin links" ON public.admin_links FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can delete admin links" ON public.admin_links FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));