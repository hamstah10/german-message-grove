CREATE TABLE public.customer_topup_income (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.esim_customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (char_length(customer_name) BETWEEN 1 AND 200),
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 100 AND 100000),
  stated_cents integer NOT NULL CHECK (stated_cents >= 0),
  code_end text NOT NULL CHECK (code_end ~ '^[0-9]{4}$'),
  handed_in_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.customer_topup_income IS 'Paysafe top-ups the owner redeemed and confirmed as income. Holds only the last four digits of the code; survives deleting the customer.';
CREATE INDEX customer_topup_income_created_at_idx ON public.customer_topup_income (created_at DESC);
CREATE INDEX customer_topup_income_customer_id_idx ON public.customer_topup_income (customer_id);
GRANT SELECT, INSERT, DELETE ON public.customer_topup_income TO authenticated;
GRANT ALL ON public.customer_topup_income TO service_role;
ALTER TABLE public.customer_topup_income ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read topup income" ON public.customer_topup_income FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create topup income" ON public.customer_topup_income FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete topup income" ON public.customer_topup_income FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Books one handed-in code as income and removes the stored code in the same transaction. Runs with the caller's rights, so RLS keeps it admin-only.
CREATE FUNCTION public.book_customer_topup(_id uuid, _amount_cents integer)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _customer uuid;
  _code text;
  _stated integer;
  _handed timestamptz;
  _name text;
BEGIN
  IF _amount_cents IS NULL OR _amount_cents < 100 OR _amount_cents > 100000 THEN RETURN 'invalid'; END IF;
  DELETE FROM public.customer_topups WHERE id = _id
    RETURNING customer_id, code, amount_cents, created_at INTO _customer, _code, _stated, _handed;
  IF _customer IS NULL THEN RETURN 'gone'; END IF;
  SELECT left(name, 200) INTO _name FROM public.esim_customers WHERE id = _customer;
  INSERT INTO public.customer_topup_income (customer_id, customer_name, amount_cents, stated_cents, code_end, handed_in_at)
    VALUES (_customer, coalesce(nullif(_name, ''), 'Unbekannt'), _amount_cents, _stated, right(_code, 4), _handed);
  RETURN 'ok';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_customer_topup(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.book_customer_topup(uuid, integer) TO authenticated, service_role;