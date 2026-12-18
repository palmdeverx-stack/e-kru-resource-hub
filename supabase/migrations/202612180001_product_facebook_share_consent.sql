ALTER TABLE public.marketplace_products
  ADD COLUMN facebook_share_allowed boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
