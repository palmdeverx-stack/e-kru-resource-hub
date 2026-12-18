import 'server-only';

import { supabaseAdmin } from 'src/lib/supabase-admin';

import { getSellerProfileCompletion } from '../../shared/seller-completion';

export async function getSellerProfileCompletionById(sellerId: string) {
  const scores = await getSellerProfileCompletionsByIds([sellerId]);
  return scores.get(sellerId) ?? 0;
}

export async function getSellerProfileCompletionsByIds(sellerIds: string[]) {
  const scores = new Map<string, number>();
  if (!sellerIds.length) return scores;
  const { data, error } = await supabaseAdmin
    .from('marketplace_sellers')
    .select(
      'id, display_name, bio, logo_url, cover_url, seller_name, phone, contact_email, seller_agreement_accepted_at, copyright_confirmed_at, fee_agreement_accepted_at, pdpa_accepted_at, documents:marketplace_seller_documents(document_type), payouts:marketplace_seller_payout_accounts(count)'
    )
    .in('id', [...new Set(sellerIds)]);
  if (error) throw new Error('โหลดความครบถ้วนของโปรไฟล์ร้านค้าไม่สำเร็จ');
  for (const seller of data ?? []) {
    const payout = Array.isArray(seller.payouts) ? seller.payouts[0] : seller.payouts;
    scores.set(
      seller.id,
      getSellerProfileCompletion({
        ...seller,
        has_payout_account: Number(payout?.count) > 0,
      })
    );
  }
  return scores;
}
