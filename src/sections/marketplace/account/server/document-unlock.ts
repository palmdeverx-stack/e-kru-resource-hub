import 'server-only';

import { supabaseAdmin } from 'src/lib/supabase-admin';

export async function getPaidDocumentTemplates(buyerId: string) {
  const { data, error } = await supabaseAdmin
    .from('marketplace_products')
    .select('id,title,short_description,price,currency,document_template_slug,cover_url,status,seller:marketplace_sellers!inner(status,is_hidden,owner_role)')
    .not('document_template_paid_at', 'is', null)
    .order('title')
    .limit(200);
  if (error) throw new Error('Unable to load paid document templates');
  if (!data.length) return [];
  const access = await supabaseAdmin.rpc('marketplace_paid_document_access', {
    buyer: buyerId,
    product_ids: data.map(({ id }) => id),
  });
  const ownedIds = new Set<string>((access.data ?? []).map(({ product_id }: { product_id: string }) => product_id));
  return data.map((product) => {
    const seller = Array.isArray(product.seller) ? product.seller[0] : product.seller;
    return {
      ...product,
      owned: !access.error && ownedIds.has(product.id),
      forSale: product.status === 'published' && seller?.status === 'active' &&
        seller.owner_role === 'master_admin' && !seller.is_hidden,
    };
  });
}


export async function hasPublishedPaidMemoTemplate() {
  const { data, error } = await supabaseAdmin
    .from('marketplace_products')
    .select('id')
    .in('document_template_slug', ['internal-memo', 'memo'])
    .not('document_template_paid_at', 'is', null)
    .limit(1);
  if (error) throw new Error('Unable to check paid memo availability');
  return Boolean(data.length);
}
