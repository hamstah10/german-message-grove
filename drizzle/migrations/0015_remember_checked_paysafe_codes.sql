CREATE TABLE public.customer_topup_checked_codes (
  code_hash text PRIMARY KEY,
  checked_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.customer_topup_checked_codes TO service_role;
ALTER TABLE public.customer_topup_checked_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.topup_code_hash(_code text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT encode(sha256(convert_to(_code, 'UTF8')), 'hex') $$;

-- Refuses a code the owner already booked or discarded. Same error class as the unique index on open codes.
CREATE OR REPLACE FUNCTION public.refuse_checked_topup_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.customer_topup_checked_codes WHERE code_hash = public.topup_code_hash(NEW.code)) THEN
    RAISE EXCEPTION 'paysafe code was already checked' USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Remembers a code only when the owner's booking or discarding removed it, not when the customer withdrew it.
CREATE OR REPLACE FUNCTION public.remember_checked_topup_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF current_setting('app.topup_checked', true) = '1' THEN
    INSERT INTO public.customer_topup_checked_codes (code_hash) VALUES (public.topup_code_hash(OLD.code))
      ON CONFLICT (code_hash) DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refuse_checked_topup_code() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.remember_checked_topup_code() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER customer_topups_refuse_checked BEFORE INSERT ON public.customer_topups
  FOR EACH ROW EXECUTE FUNCTION public.refuse_checked_topup_code();
CREATE TRIGGER customer_topups_remember_checked AFTER DELETE ON public.customer_topups
  FOR EACH ROW EXECUTE FUNCTION public.remember_checked_topup_code();

CREATE OR REPLACE FUNCTION public.book_customer_topup(_id uuid, _amount_cents integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _customer uuid;
  _code text;
  _stated integer;
  _handed timestamptz;
  _name text;
BEGIN
  IF _amount_cents IS NULL OR _amount_cents < 100 OR _amount_cents > 100000 THEN RETURN 'invalid'; END IF;
  PERFORM set_config('app.topup_checked', '1', true);
  DELETE FROM public.customer_topups WHERE id = _id
    RETURNING customer_id, code, amount_cents, created_at INTO _customer, _code, _stated, _handed;
  PERFORM set_config('app.topup_checked', '', true);
  IF _customer IS NULL THEN RETURN 'gone'; END IF;
  SELECT left(name, 200) INTO _name FROM public.esim_customers WHERE id = _customer;
  INSERT INTO public.customer_topup_income (customer_id, customer_name, amount_cents, stated_cents, code_end, handed_in_at)
    VALUES (_customer, coalesce(nullif(_name, ''), 'Unbekannt'), _amount_cents, _stated, right(_code, 4), _handed);
  RETURN 'ok';
END;
$function$;

-- The owner discards a handed-in code without booking it; row-level security limits the delete to admins.
CREATE OR REPLACE FUNCTION public.discard_customer_topup(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM set_config('app.topup_checked', '1', true);
  DELETE FROM public.customer_topups WHERE id = _id;
  PERFORM set_config('app.topup_checked', '', true);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.discard_customer_topup(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discard_customer_topup(uuid) TO authenticated, service_role;