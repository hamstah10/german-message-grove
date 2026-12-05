CREATE TABLE public.esim_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id text NOT NULL,
  region text NOT NULL,
  days integer NOT NULL CHECK (days > 0),
  gb numeric,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  cost_cents integer NOT NULL CHECK (cost_cents >= 0),
  currency text NOT NULL DEFAULT 'eur',
  buyer_email text NOT NULL,
  payment_provider text NOT NULL DEFAULT 'rampex',
  rampex_link_id text UNIQUE,
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'expired')),
  fulfillment_status text NOT NULL DEFAULT 'none' CHECK (fulfillment_status IN ('none', 'provisioning', 'ready', 'needs_review')),
  claimed_at timestamptz,
  iccid text,
  error_message text,
  access_token_hash text NOT NULL UNIQUE,
  access_revoked_at timestamptz,
  terms_accepted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.esim_orders TO authenticated;
GRANT ALL ON public.esim_orders TO service_role;

ALTER TABLE public.esim_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read eSIM orders" ON public.esim_orders
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE INDEX esim_orders_created_idx ON public.esim_orders (created_at DESC);