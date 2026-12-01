-- The existing official store keeps its ID, products and orders.
-- If duplicate stores exist, fail and require reconciliation before enforcing this index.
create unique index marketplace_sellers_single_official_store
  on public.marketplace_sellers (owner_role)
  where owner_role = 'master_admin';
