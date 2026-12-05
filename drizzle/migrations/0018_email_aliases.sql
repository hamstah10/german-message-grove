CREATE TABLE public.email_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.esim_customers(id) ON DELETE SET NULL,
  address text NOT NULL CHECK (char_length(address) <= 254 AND address = lower(address) AND address ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  valid_until date NOT NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX email_aliases_address_key ON public.email_aliases (address);
CREATE INDEX email_aliases_customer_id_idx ON public.email_aliases (customer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_aliases TO authenticated;
GRANT ALL ON public.email_aliases TO service_role;
ALTER TABLE public.email_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read email aliases" ON public.email_aliases FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can create email aliases" ON public.email_aliases FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can update email aliases" ON public.email_aliases FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete email aliases" ON public.email_aliases FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
COMMENT ON TABLE public.email_aliases IS 'Time-limited receive-only e-mail addresses the owner records for customers; nothing here creates or disables an address at a mail server.';