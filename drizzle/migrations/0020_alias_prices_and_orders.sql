CREATE TABLE public.alias_prices (
  duration_hours integer PRIMARY KEY CHECK (duration_hours IN (1, 6, 24, 72, 168, 720)),
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 50 AND 100000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.alias_prices TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alias_prices TO authenticated;
GRANT ALL ON public.alias_prices TO service_role;
ALTER TABLE public.alias_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read alias prices" ON public.alias_prices FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins can add alias prices" ON public.alias_prices FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can change alias prices" ON public.alias_prices FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can remove alias prices" ON public.alias_prices FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
COMMENT ON TABLE public.alias_prices IS 'Sale price per alias run time, set by the owner; a run time without a row cannot be booked.';

CREATE TABLE public.alias_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duration_hours integer NOT NULL CHECK (duration_hours IN (1, 6, 24, 72, 168, 720)),
  price_cents integer NOT NULL CHECK (price_cents >= 50),
  currency text NOT NULL DEFAULT 'eur',
  buyer_email text NOT NULL CHECK (char_length(buyer_email) <= 255),
  payment_provider text NOT NULL DEFAULT 'rampex',
  rampex_link_id text UNIQUE,
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'expired')),
  fulfillment_status text NOT NULL DEFAULT 'none' CHECK (fulfillment_status IN ('none', 'provisioning', 'ready', 'needs_review')),
  claimed_at timestamptz,
  alias_id uuid REFERENCES public.email_aliases(id) ON DELETE SET NULL,
  error_message text,
  access_token_hash text NOT NULL UNIQUE,
  access_revoked_at timestamptz,
  terms_accepted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alias_orders_alias_id_idx ON public.alias_orders (alias_id);
CREATE INDEX alias_orders_created_at_idx ON public.alias_orders (created_at DESC);
GRANT SELECT ON public.alias_orders TO authenticated;
GRANT ALL ON public.alias_orders TO service_role;
ALTER TABLE public.alias_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read alias orders" ON public.alias_orders FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
COMMENT ON TABLE public.alias_orders IS 'Alias E-Mail bookings from the shop; written only by server code after checkout and verified payment.';