CREATE TABLE public.whitelabel_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  company text CHECK (company IS NULL OR char_length(company) <= 120),
  domain text NOT NULL CHECK (char_length(domain) BETWEEN 4 AND 253),
  message text CHECK (message IS NULL OR char_length(message) <= 2000),
  request_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whitelabel_inquiries_created_at_idx ON public.whitelabel_inquiries (created_at DESC);
CREATE INDEX whitelabel_inquiries_request_hash_idx ON public.whitelabel_inquiries (request_hash, created_at DESC);
GRANT SELECT ON public.whitelabel_inquiries TO authenticated;
GRANT ALL ON public.whitelabel_inquiries TO service_role;
ALTER TABLE public.whitelabel_inquiries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read whitelabel inquiries" ON public.whitelabel_inquiries FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
COMMENT ON TABLE public.whitelabel_inquiries IS 'Secrets whitelabel enquiries; public server code inserts after validation and rate limiting, only admins can read.';
COMMENT ON COLUMN public.whitelabel_inquiries.request_hash IS 'Keyed request fingerprint for abuse throttling; never exposed through application reads.';