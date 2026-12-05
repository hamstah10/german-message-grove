CREATE TABLE public.customer_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.esim_customers(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE CHECK (code ~ '^[0-9]{16}$'),
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 100 AND 100000),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.customer_topups IS 'Paysafe codes a customer handed in through the profile link. Only stored for the owner; nothing is redeemed or credited automatically.';
CREATE INDEX customer_topups_customer_id_idx ON public.customer_topups (customer_id, created_at DESC);
GRANT SELECT, DELETE ON public.customer_topups TO authenticated;
GRANT ALL ON public.customer_topups TO service_role;
ALTER TABLE public.customer_topups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read customer topups" ON public.customer_topups FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete customer topups" ON public.customer_topups FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));