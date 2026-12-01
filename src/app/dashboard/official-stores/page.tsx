import type { Metadata } from 'next';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { verifyAppToken, ACCESS_TOKEN_COOKIE, isActiveTokenAccount } from 'src/lib/auth-token';

import { MarketplaceSellerDashboardView } from 'src/sections/marketplace/seller/view/seller-dashboard-view';

export const metadata: Metadata = { title: 'ร้านค้าทางการ | E-KRU Marketplace' };

export default async function Page() {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  if (caller?.role !== 'master_admin' || !(await isActiveTokenAccount(caller))) {
    redirect(paths.marketplace.dashboard);
  }

  return <MarketplaceSellerDashboardView />;
}
