import type { Metadata } from 'next';

import { MarketplaceProductFormView } from 'src/sections/marketplace/seller/view/product-form-view';

export const metadata: Metadata = { title: 'ลงสินค้าใหม่ | E-KRU Marketplace' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sellerId?: string }>;
}) {
  const { sellerId } = await searchParams;
  return (
    <MarketplaceProductFormView
      officialSellerId={typeof sellerId === 'string' ? sellerId : undefined}
    />
  );
}
