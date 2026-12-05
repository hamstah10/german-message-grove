CREATE TABLE public.esim_customer_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.esim_customers(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('esim', 'sms_number')),
  item_label text NOT NULL CHECK (char_length(item_label) BETWEEN 1 AND 200),
  price_cents integer CHECK (price_cents IS NULL OR price_cents >= 0),
  note text CHECK (note IS NULL OR char_length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX esim_customer_orders_customer_id_idx ON public.esim_customer_orders (customer_id);
GRANT SELECT, DELETE ON public.esim_customer_orders TO authenticated;
GRANT ALL ON public.esim_customer_orders TO service_role;
ALTER TABLE public.esim_customer_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read customer orders" ON public.esim_customer_orders FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete customer orders" ON public.esim_customer_orders FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));