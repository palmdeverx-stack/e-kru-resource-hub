begin;

-- Retain paid template mappings for existing orders, while allowing unsold products to be removed.
create or replace function public.marketplace_lock_document_template_mapping()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.document_template_paid_at is not null and exists (
      select 1 from public.marketplace_order_items where product_id = old.id
    ) then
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

commit;
