ALTER TABLE public.esim_customers
  ADD COLUMN access_token_hash text UNIQUE,
  ADD COLUMN access_created_at timestamptz;

ALTER TABLE public.esim_customer_sims
  ADD COLUMN customer_request text CHECK (customer_request IS NULL OR customer_request IN ('extend', 'cancel')),
  ADD COLUMN customer_requested_at timestamptz;