const NEW_PRODUCT_WINDOW = 7 * 24 * 60 * 60 * 1000;

export function remainingNewProductTime(
  product: { status: string; reviewed_at?: string | null },
  reviewCount: number,
  now = Date.now()
) {
  if (product.status !== 'published' || reviewCount > 0 || !product.reviewed_at) return 0;
  const age = now - Date.parse(product.reviewed_at);
  return age >= 0 && age < NEW_PRODUCT_WINDOW ? NEW_PRODUCT_WINDOW - age : 0;
}
