ALTER TABLE public.customer_topup_income ADD COLUMN code text, ADD COLUMN redeemed_at timestamptz;
COMMENT ON TABLE public.customer_topup_income IS 'Owner-booked Paysafe income; booking and redemption are independent. Full code retained until explicit redemption confirmation. Legacy missing codes do not imply redemption.';
GRANT UPDATE ON public.customer_topup_income TO authenticated;
CREATE POLICY "Admins can update topup income" ON public.customer_topup_income FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.book_customer_topup(_id uuid, _amount_cents integer)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _customer uuid; _code text; _stated integer; _handed timestamptz; _name text;
BEGIN
  IF _amount_cents IS NULL OR _amount_cents < 100 OR _amount_cents > 100000 THEN RETURN 'invalid'; END IF;
  PERFORM set_config('app.topup_checked', '1', true);
  DELETE FROM public.customer_topups WHERE id = _id RETURNING customer_id, code, amount_cents, created_at INTO _customer, _code, _stated, _handed;
  PERFORM set_config('app.topup_checked', '', true);
  IF _customer IS NULL THEN RETURN 'gone'; END IF;
  SELECT left(name, 200) INTO _name FROM public.esim_customers WHERE id = _customer;
  INSERT INTO public.customer_topup_income (customer_id, customer_name, amount_cents, stated_cents, code_end, handed_in_at, code)
  VALUES (_customer, coalesce(nullif(_name, ''), 'Unbekannt'), _amount_cents, _stated, right(_code, 4), _handed, _code);
  RETURN 'ok';
END; $$;
REVOKE EXECUTE ON FUNCTION public.book_customer_topup(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_customer_topup(uuid, integer) TO authenticated, service_role;
CREATE FUNCTION public.mark_customer_topup_redeemed(_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  UPDATE public.customer_topup_income SET redeemed_at = now(), code = NULL WHERE id = _id AND redeemed_at IS NULL AND code IS NOT NULL;
  IF FOUND THEN RETURN 'ok'; END IF;
  RETURN 'gone';
END; $$;
REVOKE EXECUTE ON FUNCTION public.mark_customer_topup_redeemed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_customer_topup_redeemed(uuid) TO authenticated, service_role;