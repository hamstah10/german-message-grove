ALTER TABLE public.orders
  ADD COLUMN payment_provider text NOT NULL DEFAULT 'stripe' CHECK (payment_provider IN ('stripe', 'rampex')),
  ADD COLUMN rampex_link_id text;
CREATE UNIQUE INDEX orders_rampex_link_id_key ON public.orders (rampex_link_id) WHERE rampex_link_id IS NOT NULL;