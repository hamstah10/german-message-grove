CREATE TABLE public.customer_credit_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.esim_customers(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  balance_after_cents integer NOT NULL CHECK (balance_after_cents >= 0),
  request text NOT NULL CHECK (request IN ('extend', 'cancel')),
  target text NOT NULL CHECK (target IN ('esim', 'number')),
  item_label text NOT NULL CHECK (char_length(item_label) <= 160),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_credit_entries_customer_id_idx ON public.customer_credit_entries (customer_id, created_at DESC);
GRANT SELECT, INSERT ON public.customer_credit_entries TO authenticated;
GRANT ALL ON public.customer_credit_entries TO service_role;
ALTER TABLE public.customer_credit_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read credit entries" ON public.customer_credit_entries FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create credit entries" ON public.customer_credit_entries FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Closes one open wish and deducts the amount in a single transaction. Runs with the caller's rights, so RLS keeps it admin-only.
CREATE FUNCTION public.settle_customer_wish(_target text, _id uuid, _amount_cents integer)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _customer uuid;
  _request text;
  _label text;
  _balance integer;
BEGIN
  IF _amount_cents IS NULL OR _amount_cents < 0 THEN RETURN 'invalid'; END IF;
  IF _target = 'number' THEN
    SELECT customer_id, customer_request, phone_number INTO _customer, _request, _label
      FROM public.customer_numbers WHERE id = _id FOR UPDATE;
  ELSIF _target = 'esim' THEN
    SELECT customer_id, customer_request, coalesce(plan_label, iccid) INTO _customer, _request, _label
      FROM public.esim_customer_sims WHERE id = _id FOR UPDATE;
  ELSE
    RETURN 'invalid';
  END IF;
  IF _customer IS NULL OR _request IS NULL THEN RETURN 'no_wish'; END IF;

  IF _amount_cents > 0 THEN
    UPDATE public.esim_customers SET credit_cents = credit_cents - _amount_cents
      WHERE id = _customer AND credit_cents >= _amount_cents
      RETURNING credit_cents INTO _balance;
    IF _balance IS NULL THEN RETURN 'insufficient'; END IF;
    INSERT INTO public.customer_credit_entries (customer_id, amount_cents, balance_after_cents, request, target, item_label)
      VALUES (_customer, _amount_cents, _balance, _request, _target, left(_label, 160));
  END IF;

  IF _target = 'number' THEN
    UPDATE public.customer_numbers SET customer_request = NULL, customer_requested_at = NULL WHERE id = _id;
  ELSE
    UPDATE public.esim_customer_sims SET customer_request = NULL, customer_requested_at = NULL WHERE id = _id;
  END IF;
  RETURN 'ok';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.settle_customer_wish(text, uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.settle_customer_wish(text, uuid, integer) TO authenticated, service_role;