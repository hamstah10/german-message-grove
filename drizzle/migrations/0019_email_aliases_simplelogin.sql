ALTER TABLE public.email_aliases ADD COLUMN sl_alias_id bigint;
ALTER TABLE public.email_aliases ADD COLUMN expires_at timestamptz;
UPDATE public.email_aliases SET expires_at = ((valid_until + 1)::timestamp AT TIME ZONE 'Europe/Berlin') WHERE expires_at IS NULL;
CREATE INDEX email_aliases_expires_at_idx ON public.email_aliases (expires_at);
COMMENT ON COLUMN public.email_aliases.valid_until IS 'DEPRECATED: replaced by expires_at (date and time); still filled with the German calendar day of expires_at.';
COMMENT ON COLUMN public.email_aliases.sl_alias_id IS 'ID of the alias at the alias server, needed to delete it there; null only for rows recorded by hand before the server was connected.';
COMMENT ON TABLE public.email_aliases IS 'Time-limited receive-only e-mail addresses created at the alias server; mail itself is never stored here.';