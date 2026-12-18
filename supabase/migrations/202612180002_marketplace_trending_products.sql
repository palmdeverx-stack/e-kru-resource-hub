-- Community resources only. Aggregate separately so purchases cannot multiply views.
create function public.marketplace_trending_products()
returns table(product_id uuid)
language sql stable security invoker
set search_path = ''
as $$
  with traffic as (
    select v.product_id, count(distinct v.visitor_key) as visitors
    from public.marketplace_product_views v
    where v.last_viewed_at >= now() - interval '168 hours' and v.last_viewed_at <= now()
    group by v.product_id
  ), sales as (
    select i.product_id, sum(i.quantity) as units
    from public.marketplace_orders o
    join public.marketplace_order_items i on i.order_id = o.id
    where o.status in ('paid', 'completed') and i.unit_price > 0
      and coalesce(o.paid_at, o.created_at) between now() - interval '168 hours' and now()
    group by i.product_id
  )
  select p.id
  from public.marketplace_products p
  join public.marketplace_sellers s on s.id = p.seller_id
  left join traffic t on t.product_id = p.id
  left join sales a on a.product_id = p.id
  where p.status = 'published' and s.status = 'active' and not s.is_hidden
    and s.owner_role is distinct from 'master_admin'
    and p.category <> 'เครื่องมือผู้ขาย'
    and (t.visitors > 0 or a.units > 0)
  order by (coalesce(t.visitors, 0) + 10 * coalesce(a.units, 0)) desc,
    coalesce(a.units, 0) desc, p.created_at desc, p.id desc
  limit 12;
$$;

revoke all on function public.marketplace_trending_products() from public, anon, authenticated;
grant execute on function public.marketplace_trending_products() to service_role;
notify pgrst, 'reload schema';
