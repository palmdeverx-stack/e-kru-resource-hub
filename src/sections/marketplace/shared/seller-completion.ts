type SellerCompletionInput = {
  display_name?: string | null;
  bio?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  seller_name?: string | null;
  phone?: string | null;
  contact_email?: string | null;
  payout_account?: unknown;
  document_types?: string[];
  documents?: { document_type: string }[] | null;
  has_payout_account?: boolean;
  has_agreements?: boolean;
  seller_agreement_accepted_at?: string | null;
  copyright_confirmed_at?: string | null;
  fee_agreement_accepted_at?: string | null;
  pdpa_accepted_at?: string | null;
};

export const VERIFIED_SELLER_COMPLETION_THRESHOLD = 90;

type SystemSellerInput = {
  is_system_store?: boolean;
  owner_role?: string | null;
};

export function getSellerCompletionDetails(seller: SellerCompletionInput) {
  const fields = {
    display_name: Boolean(seller.display_name),
    bio: Boolean(seller.bio),
    logo_url: Boolean(seller.logo_url),
    cover_url: Boolean(seller.cover_url),
    seller_name: Boolean(seller.seller_name),
    phone: Boolean(seller.phone),
    contact_email: Boolean(seller.contact_email),
    payout: seller.has_payout_account ?? Boolean(seller.payout_account),
    agreements: seller.has_agreements ??
      Boolean(
        seller.seller_agreement_accepted_at &&
          seller.copyright_confirmed_at &&
          seller.fee_agreement_accepted_at &&
          seller.pdpa_accepted_at
      ),
  };
  const completionItems = Object.values(fields);

  const base = Math.round((completionItems.filter(Boolean).length / completionItems.length) * 80);
  const types = new Set(seller.document_types ?? seller.documents?.map((doc) => doc.document_type));
  const identity = types.has('identity_card');
  const bank = types.has('bank_book');
  const score = base + (identity ? (bank ? 20 : 10) : 0);
  const missing = Object.entries({ ...fields, identity, bank })
    .filter(([, done]) => !done)
    .map(([key]) => key as keyof typeof fields | 'identity' | 'bank');

  return { score, missing };
}

export function getSellerProfileCompletion(seller: SellerCompletionInput) {
  return getSellerCompletionDetails(seller).score;
}

export function isSellerProfileVerified(completion?: number | null) {
  return Number(completion) >= VERIFIED_SELLER_COMPLETION_THRESHOLD;
}

export function isSystemMarketplaceSeller(seller?: SystemSellerInput | null) {
  return seller?.is_system_store === true || seller?.owner_role === 'master_admin';
}


export function getMarketplaceSellerLogo(seller?: (SystemSellerInput & {
  logo_url?: string | null;
}) | null) {
  return isSystemMarketplaceSeller(seller)
    ? '/logo/logo-single-primary.svg'
    : seller?.logo_url?.trim() || undefined;
}
