import type { AppRole } from 'src/lib/auth-token';

import { NextResponse, type NextRequest } from 'next/server';

import { paths } from 'src/routes/paths';

import {
  signAppToken,
  verifyAppToken,
  ACCESS_TOKEN_COOKIE,
  isActiveTokenAccount,
  accessTokenCookieOptions,
} from 'src/lib/auth-token';

// ----------------------------------------------------------------------

const AREA_ROLES: Array<{ prefix: string; roles: AppRole[] }> = [
  { prefix: '/dashboard/ads', roles: ['master_admin'] },
  { prefix: '/dashboard/master', roles: ['master_admin'] },
  { prefix: '/dashboard/seller-approvals', roles: ['master_admin', 'marketplace_admin'] },
  { prefix: '/dashboard/product-approvals', roles: ['master_admin'] },
  { prefix: paths.marketplace.officialStores, roles: ['master_admin'] },
  { prefix: paths.marketplace.adminOrders, roles: ['master_admin'] },
  { prefix: '/dashboard/payment-reviews', roles: ['master_admin'] },
  { prefix: '/dashboard/receipts', roles: ['master_admin'] },
  { prefix: '/dashboard/payouts', roles: ['master_admin'] },
  {
    prefix: '/dashboard/settings/platform',
    roles: ['master_admin', 'marketplace_admin'],
  },
  {
    prefix: '/dashboard/settings/storage',
    roles: ['master_admin', 'marketplace_admin'],
  },
  {
    prefix: '/dashboard/settings/seller-badges',
    roles: ['master_admin', 'marketplace_admin'],
  },
  { prefix: '/dashboard/settings', roles: ['master_admin'] },
  { prefix: '/dashboard/licenses', roles: ['master_admin', 'school_admin'] },
  {
    prefix: '/dashboard/school-entitlements',
    roles: ['teacher', 'marketplace_user'],
  },
  {
    prefix: '/dashboard',
    roles: [
      'master_admin',
      'marketplace_admin',
      'school_admin',
      'teacher',
      'student',
      'marketplace_user',
    ],
  },
  {
    prefix: '/checkout',
    roles: [
      'master_admin',
      'marketplace_admin',
      'school_admin',
      'teacher',
      'student',
      'marketplace_user',
    ],
  },
  { prefix: '/master', roles: ['master_admin'] },
  { prefix: '/admin', roles: ['school_admin'] },
  { prefix: '/teacher', roles: ['teacher'] },
  { prefix: '/student', roles: ['student'] },
];

const MARKETPLACE_ONLY_API_PREFIXES = [
  '/api/auth',
  '/api/marketplace',
  '/api/notifications',
  '/api/subscription-plans',
];

const SCHOOL_APP_PREFIXES = ['/master', '/admin', '/teacher', '/student'];

function homeForRole() {
  return paths.marketplace.dashboard;
}

function noIndex(response: NextResponse) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  return response;
}

function nextWithSlidingSession(caller: ReturnType<typeof verifyAppToken>) {
  const response = NextResponse.next();
  const expiresAt = (caller as (typeof caller & { exp?: number }) | null)?.exp;
  if (caller && expiresAt && expiresAt - Math.floor(Date.now() / 1000) <= 10 * 60) {
    response.cookies.set(
      ACCESS_TOKEN_COOKIE,
      signAppToken({
        sub: caller.sub,
        username: caller.username,
        role: caller.role,
        schoolId: caller.schoolId,
        accessScope: caller.accessScope,
        sessionVersion: caller.sessionVersion,
      }),
      accessTokenCookieOptions
    );
  }
  return noIndex(response);
}

const legacyAdRoutes = new Map([
  ['/dashboard/master/landing-banners', paths.marketplace.landingBanners],
  ['/dashboard/master/popup-announcements', paths.marketplace.popupAnnouncements],
]);

export async function proxy(request: NextRequest) {
  const adRoute = legacyAdRoutes.get(request.nextUrl.pathname.replace(/\/$/, ''));
  if (adRoute) {
    const destination = new URL(request.url);
    destination.pathname = adRoute;
    return noIndex(NextResponse.redirect(destination, 308));
  }

  const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  // These handlers validate their own session or clear it with Same-Origin
  // enforcement, so they must not wait for a duplicate account lookup.
  if (
    (request.nextUrl.pathname.replace(/\/$/, '') === '/api/auth/sign-out' &&
      request.method === 'POST') ||
    (request.nextUrl.pathname.replace(/\/$/, '') === '/api/auth/me' && request.method === 'GET')
  ) {
    return noIndex(NextResponse.next());
  }
  if (caller && !(await isActiveTokenAccount(caller))) {
    const response = request.nextUrl.pathname.startsWith('/api/')
      ? NextResponse.json({ message: 'Session หมดอายุหรือถูกเพิกถอน' }, { status: 401 })
      : NextResponse.redirect(new URL(paths.auth.jwt.signIn, request.url));
    response.cookies.delete(ACCESS_TOKEN_COOKIE);
    return noIndex(response);
  }
  const isAuthPage =
    request.nextUrl.pathname === '/auth' || request.nextUrl.pathname.startsWith('/auth/');

  // LINE linking requires an authenticated user to visit this page.
  if (isAuthPage && caller && request.nextUrl.pathname !== '/auth/line') {
    return noIndex(NextResponse.redirect(new URL(homeForRole(), request.url)));
  }

  if (caller?.role === 'master_admin') {
    const pathname = request.nextUrl.pathname.replace(/\/$/, '');
    const marketplace = paths.marketplace;
    const officialRoutes = new Map([
      [marketplace.seller, marketplace.officialStores],
      [marketplace.sellerProfile, marketplace.officialStores],
      [marketplace.sellerProfileEdit, marketplace.officialStoreProfileEdit],
      [marketplace.productNew, marketplace.officialStoreProductNew],
    ]);
    const officialRoute = officialRoutes.get(pathname);
    if (officialRoute) {
      return noIndex(NextResponse.redirect(new URL(officialRoute, request.url)));
    }
  }

  if (caller?.accessScope === 'marketplace_only') {
    const isSchoolAppPath = SCHOOL_APP_PREFIXES.some(
      (prefix) =>
        request.nextUrl.pathname === prefix || request.nextUrl.pathname.startsWith(`${prefix}/`)
    );
    if (isSchoolAppPath) {
      return noIndex(NextResponse.redirect(new URL(paths.marketplace.dashboard, request.url)));
    }

    const isApiPath = request.nextUrl.pathname.startsWith('/api/');
    const isAllowedMarketplaceApi = MARKETPLACE_ONLY_API_PREFIXES.some(
      (prefix) =>
        request.nextUrl.pathname === prefix || request.nextUrl.pathname.startsWith(`${prefix}/`)
    );
    const isSsoAuthorize =
      (request.nextUrl.pathname === '/api/sso/authorize' ||
        request.nextUrl.pathname === '/api/sso/authorize/') &&
      request.method === 'GET';
    if (isApiPath && !isAllowedMarketplaceApi && !isSsoAuthorize) {
      return noIndex(
        NextResponse.json(
          {
            message:
              'แพ็กเกจโรงเรียนหมดอายุ ฟีเจอร์โรงเรียนถูกระงับชั่วคราว แต่ยังใช้พื้นที่ส่วนตัวและ Marketplace ได้',
          },
          { status: 403 }
        )
      );
    }
  }

  const area = AREA_ROLES.find(
    ({ prefix }) =>
      request.nextUrl.pathname === prefix || request.nextUrl.pathname.startsWith(`${prefix}/`)
  );
  if (!area) return nextWithSlidingSession(caller);

  if (!caller) {
    const signInUrl = new URL(paths.auth.jwt.signIn, request.url);
    signInUrl.searchParams.set('returnTo', `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return noIndex(NextResponse.redirect(signInUrl));
  }

  if (!area.roles.includes(caller.role)) {
    return noIndex(NextResponse.redirect(new URL(homeForRole(), request.url)));
  }

  return nextWithSlidingSession(caller);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/checkout/:path*',
    '/auth/:path*',
    '/master/:path*',
    '/admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
    '/api/:path*',
  ],
};
