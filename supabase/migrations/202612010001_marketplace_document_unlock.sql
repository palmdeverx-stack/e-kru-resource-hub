begin;

alter table public.marketplace_products
  add column document_template_slug text
    check (document_template_slug is null or
      (length(document_template_slug) <= 80 and document_template_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')),
  add column document_template_paid_at timestamptz;

create unique index marketplace_document_unlock_template_key
  on public.marketplace_products (document_template_slug)
  where document_template_slug is not null;

-- Preserve what each order purchased, even if the product is archived later.
create function public.marketplace_lock_document_template_mapping()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.document_template_paid_at is not null then
      raise exception 'ซ่อนสินค้าปลดล็อกแม่แบบแทนการลบ เพื่อให้ผู้ซื้อเดิมยังใช้งานได้'
        using errcode = '23514';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if (old.document_template_slug is not null or new.document_template_slug is not null)
       and (new.document_template_slug, new.media_type_id, new.resource_type)
           is distinct from (old.document_template_slug, old.media_type_id, old.resource_type)
       and (old.document_template_paid_at is not null or old.status in ('pending_review', 'published', 'archived') or exists (
         select 1 from public.marketplace_order_items where product_id = old.id
       ))
    then
      raise exception 'แม่แบบของสินค้าที่เผยแพร่แล้วหรือมีคำสั่งซื้ออยู่ไม่สามารถเปลี่ยนได้'
        using errcode = '23514';
    end if;
    new.document_template_paid_at := old.document_template_paid_at;
  else
    new.document_template_paid_at := null;
  end if;

  if new.document_template_slug is not null and new.status = 'published' then
    if not exists (
      select 1 from public.marketplace_sellers seller
      where seller.id = new.seller_id and seller.owner_role = 'master_admin' and seller.status = 'active'
    ) then
      raise exception 'เฉพาะร้านค้าทางการที่เปิดใช้งานเท่านั้นที่ขายแม่แบบเอกสารได้'
        using errcode = '42501';
    end if;
    new.document_template_paid_at := coalesce(new.document_template_paid_at, statement_timestamp());
  end if;
  return new;
end;
$$;
create trigger marketplace_document_template_mapping_locked
  before insert or update or delete on public.marketplace_products
  for each row execute function public.marketplace_lock_document_template_mapping();

create function public.marketplace_paid_document_access(buyer uuid, product_ids uuid[])
returns table (product_id uuid)
language sql stable set search_path = '' as $$
  select distinct item.product_id
  from public.marketplace_order_items item
  join public.marketplace_orders orders on orders.id = item.order_id
  join public.marketplace_products product on product.id = item.product_id
  where orders.buyer_id = buyer
    and orders.status in ('paid', 'completed')
    and item.product_id = any(product_ids)
    and product.document_template_paid_at is not null;
$$;
revoke all on function public.marketplace_paid_document_access(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.marketplace_paid_document_access(uuid, uuid[]) to service_role;

commit;
