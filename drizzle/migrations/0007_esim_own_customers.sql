CREATE TABLE public.esim_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  email text CHECK (email IS NULL OR char_length(email) <= 254),
  note text CHECK (note IS NULL OR char_length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.esim_customers TO authenticated;
GRANT ALL ON public.esim_customers TO service_role;
ALTER TABLE public.esim_customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read eSIM customers" ON public.esim_customers FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create eSIM customers" ON public.esim_customers FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update eSIM customers" ON public.esim_customers FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete eSIM customers" ON public.esim_customers FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.esim_customer_sims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.esim_customers(id) ON DELETE CASCADE,
  iccid text NOT NULL UNIQUE CHECK (iccid ~ '^[0-9]{18,22}$'),
  plan_label text CHECK (plan_label IS NULL OR char_length(plan_label) <= 120),
  valid_until date,
  note text CHECK (note IS NULL OR char_length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX esim_customer_sims_customer_id_idx ON public.esim_customer_sims (customer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.esim_customer_sims TO authenticated;
GRANT ALL ON public.esim_customer_sims TO service_role;
ALTER TABLE public.esim_customer_sims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read customer eSIMs" ON public.esim_customer_sims FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create customer eSIMs" ON public.esim_customer_sims FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update customer eSIMs" ON public.esim_customer_sims FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete customer eSIMs" ON public.esim_customer_sims FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));