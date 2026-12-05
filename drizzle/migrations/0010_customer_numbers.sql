CREATE TABLE public.customer_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.esim_customers(id) ON DELETE CASCADE,
  phone_number text NOT NULL CHECK (phone_number ~ '^\+?[0-9]{6,15}$'),
  plan_label text CHECK (plan_label IS NULL OR char_length(plan_label) <= 120),
  valid_until date,
  note text CHECK (note IS NULL OR char_length(note) <= 2000),
  customer_request text CHECK (customer_request IS NULL OR customer_request IN ('extend', 'cancel')),
  customer_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_numbers_customer_id_idx ON public.customer_numbers (customer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_numbers TO authenticated;
GRANT ALL ON public.customer_numbers TO service_role;
ALTER TABLE public.customer_numbers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read customer numbers" ON public.customer_numbers FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create customer numbers" ON public.customer_numbers FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update customer numbers" ON public.customer_numbers FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete customer numbers" ON public.customer_numbers FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
COMMENT ON TABLE public.esim_customers IS 'Customer database for all products (eSIMs and SMS numbers); the name is kept so the published app keeps working.';