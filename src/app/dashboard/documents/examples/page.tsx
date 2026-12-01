import type { DocumentsSearchParams } from 'src/sections/marketplace/account/view/marketplace-documents-view';

import { MarketplaceDocumentsView } from 'src/sections/marketplace/account/view/marketplace-documents-view';

export const metadata = {
  title: 'เอกสารตัวอย่าง | E-KRU Marketplace',
  description: 'เลือกแม่แบบเอกสารฟรี เช่น บันทึกข้อความ แล้วแก้ไขและบันทึกเป็นเอกสารของคุณ',
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: { searchParams: DocumentsSearchParams }) {
  return <MarketplaceDocumentsView searchParams={searchParams} examples />;
}
