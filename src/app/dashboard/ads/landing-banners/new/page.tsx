import type { Metadata } from 'next';

import { LandingBannerFormView } from 'src/sections/marketplace/admin/view/landing-banner-form-view';

export const metadata: Metadata = { title: 'สร้างแบนเนอร์ | E-KRU Marketplace' };

export default function Page() {
  return <LandingBannerFormView />;
}
