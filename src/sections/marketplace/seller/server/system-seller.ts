import 'server-only';

import { supabaseAdmin } from 'src/lib/supabase-admin';

type SystemSellerDetails = {
  bio?: string | null;
  businessAddress?: string | null;
  companyName?: string | null;
  companyTaxId?: string | null;
  contactEmail?: string | null;
  displayName?: string | null;
  displayNameEn?: string | null;
};

export async function getEkruSystemSeller() {
  const { data, error } = await supabaseAdmin
    .from('marketplace_sellers')
    .select('*, products:marketplace_products(id), orders:marketplace_orders(id)')
    .eq('owner_role', 'master_admin')
    .limit(1, { referencedTable: 'products' })
    .limit(1, { referencedTable: 'orders' })
    .limit(3);
  if (error) return { data: null, error };

  const candidates =
    data.length === 2
      ? data.filter(({ products, orders }) => products.length > 0 || orders.length > 0)
      : data;
  if (candidates.length === 1) {
    // Keep the embedded rows out of the seller response.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { products, orders, ...seller } = candidates[0];
    return { data: seller, error: null };
  }
  if (data.length === 0) return { data: null, error: null };

  return {
    data: null,
    error: { message: 'พบร้านค้าทางการซ้ำ กรุณาตรวจสอบก่อนเลือกร้านที่จะใช้' },
  };
}

export async function provisionEkruSystemSeller(
  ownerId: string,
  details: SystemSellerDetails = {}
) {
  const { data: existingSeller, error } = await getEkruSystemSeller();
  if (error) return { data: null, error };
  const updateRequested = Object.keys(details).length > 0;
  if (existingSeller && !updateRequested) return { data: existingSeller, error: null };
  if (
    existingSeller &&
    (existingSeller.owner_id !== ownerId || existingSeller.status !== 'active')
  ) {
    return { data: null, error: { message: 'กรุณาแก้ไขจากหน้าร้านค้าทางการที่เปิดใช้งาน' } };
  }

  let contactEmail = details.contactEmail;
  if (contactEmail === undefined) {
    contactEmail = existingSeller?.contact_email;
    if (contactEmail === undefined) {
      const { data: owner } = await supabaseAdmin
        .from('app_users')
        .select('email')
        .eq('id', ownerId)
        .maybeSingle();
      contactEmail = owner?.email ?? null;
    }
  }

  const values = {
    display_name:
      details.displayName === undefined
        ? existingSeller?.display_name || 'E-KRU'
        : details.displayName?.trim() || 'E-KRU',
    display_name_en:
      details.displayNameEn === undefined
        ? existingSeller?.display_name_en
        : details.displayNameEn?.trim() || null,
    bio:
      details.bio === undefined
        ? existingSeller?.bio || 'ร้านค้าอย่างเป็นทางการโดยทีมงาน E-KRU'
        : details.bio || null,
    contact_email: contactEmail || null,
    company_name:
      details.companyName === undefined
        ? existingSeller?.company_name
        : details.companyName?.trim() || null,
    company_tax_id:
      details.companyTaxId === undefined
        ? existingSeller?.company_tax_id
        : details.companyTaxId?.replace(/\D/g, '') || null,
    business_address:
      details.businessAddress === undefined
        ? existingSeller?.business_address
        : details.businessAddress?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  if (existingSeller) {
    return supabaseAdmin
      .from('marketplace_sellers')
      .update(values)
      .eq('id', existingSeller.id)
      .eq('status', 'active')
      .select('*')
      .single();
  }

  const created = await supabaseAdmin
    .from('marketplace_sellers')
    .insert({
      ...values,
      owner_id: ownerId,
      owner_role: 'master_admin',
      seller_type: 'company',
      status: 'active',
    })
    .select('*')
    .single();
  if (created.error?.code === '23505' && !updateRequested) {
    const existing = await getEkruSystemSeller();
    if (existing.data || existing.error) return existing;
  }
  return created;
}
