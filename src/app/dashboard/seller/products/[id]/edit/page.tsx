import type { Metadata } from 'next';

import { MarketplaceProductFormView } from 'src/sections/marketplace/seller/view/product-form-view';

export const metadata: Metadata = {
  title: 'แก้ไขสินค้า | E-KRU Marketplace',
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sellerId?: string }>;
};

export default async function Page({ params, searchParams }: Props) {
  const [{ id }, { sellerId }] = await Promise.all([params, searchParams]);
  return (
    <MarketplaceProductFormView
      productId={id}
      officialSellerId={typeof sellerId === 'string' ? sellerId : undefined}
    />
  );
}
