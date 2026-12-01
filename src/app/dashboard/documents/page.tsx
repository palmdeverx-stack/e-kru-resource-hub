import type { DocumentsSearchParams } from 'src/sections/marketplace/account/view/marketplace-documents-view';

import { MarketplaceDocumentsView } from 'src/sections/marketplace/account/view/marketplace-documents-view';

export const metadata = {
  title: 'เอกสารของฉัน | E-KRU Marketplace',
  description: 'เปิดและจัดการเอกสารที่คุณสร้างจากแม่แบบ E-KRU Marketplace',
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: { searchParams: DocumentsSearchParams }) {
  return <MarketplaceDocumentsView searchParams={searchParams} />;
}
