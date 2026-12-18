-- Inhalt eines Pakets der Telegram-Mini-App: eSIM-Tarife und eigene Leistungen.
-- Einmal im SQL-Editor des eigenen Supabase-Projekts ausführen, nach mini_app_services.sql und bevor diese Version startet.
ALTER TABLE public.mini_app_services
  ADD COLUMN items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array');
COMMENT ON COLUMN public.mini_app_services.items IS 'Package contents as [{type: esim|service, id, label}]; id is the eSIM plan ID or another service ID.';
