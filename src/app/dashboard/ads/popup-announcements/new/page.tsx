import type { Metadata } from 'next';

import { PopupAnnouncementFormView } from 'src/sections/marketplace/admin/view/popup-announcement-form-view';

export const metadata: Metadata = { title: 'สร้างประกาศ | E-KRU Marketplace' };

export default function Page() {
  return <PopupAnnouncementFormView />;
}
