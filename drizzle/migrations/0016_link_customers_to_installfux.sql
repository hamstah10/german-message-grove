ALTER TABLE public.esim_customers ADD COLUMN installfux_id text;
ALTER TABLE public.esim_customers ADD CONSTRAINT esim_customers_installfux_id_format CHECK (installfux_id IS NULL OR installfux_id ~ '^c[0-9]{6,20}$');
CREATE UNIQUE INDEX esim_customers_installfux_id_key ON public.esim_customers (installfux_id) WHERE installfux_id IS NOT NULL;
COMMENT ON COLUMN public.esim_customers.installfux_id IS 'ID of the same customer in the owner''s installFUX system; set only by the owner.';
UPDATE public.esim_customers SET installfux_id = 'c1796338604515' WHERE id = '47ecf734-27b7-45c9-b910-02607e2c0136' AND lower(btrim(name)) = 'mr.delivery';