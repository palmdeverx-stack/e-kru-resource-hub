import type { User } from '@supabase/supabase-js';

import { after, NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { writeSecurityAudit } from 'src/lib/security-audit';
import { rejectCrossSiteMutation } from 'src/lib/request-security';
import { isSubscriptionUsable, loadSchoolSubscription } from 'src/lib/school-subscription';
import {
  signAppToken,
  toPublicUser,
  signPinChallenge,
  ACCESS_TOKEN_COOKIE,
  accessTokenCookieOptions,
} from 'src/lib/auth-token';

import { notifyMarketplaceMemberRegistered } from 'src/sections/marketplace/admin/server/line-notifications';

function bearerToken(request: Request) {
  const authorization = request.headers.get('authorization') ?? '';
  return authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
}

function googleProfile(authUser: User) {
  const metadata = authUser.identities?.find((identity) => identity.provider === 'google')?.identity_data
    ?? authUser.user_metadata ?? {};
  const fullName = String(metadata.full_name ?? metadata.name ?? '').trim();
  const [fallbackFirstName = 'Google', ...fallbackLastName] = fullName.split(/\s+/);
  const avatarUrl = String(metadata.avatar_url ?? metadata.picture ?? '').trim() || null;

  return {
    hasName: Boolean(fullName || String(metadata.given_name ?? '').trim()),
    firstName: String(metadata.given_name ?? fallbackFirstName).trim() || 'Google',
    lastName: String(metadata.family_name ?? fallbackLastName.join(' ')).trim(),
    avatarUrl,
  };
}

async function uniqueUsername(email: string, authUserId: string) {
  const emailPrefix =
    email
      .split('@')[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 28) || 'google';
  const suffix = authUserId.replace(/-/g, '').slice(0, 6);
  const candidates = [emailPrefix, `${emailPrefix}_${suffix}`];

  for (const candidate of candidates) {
    const [{ data: appUser }, { data: marketplaceUser }] = await Promise.all([
      supabaseAdmin.from('app_users').select('id').ilike('username', candidate).maybeSingle(),
      supabaseAdmin
        .from('marketplace_users')
        .select('id')
        .ilike('username', candidate)
        .maybeSingle(),
    ]);
    if (!appUser && !marketplaceUser) return candidate;
  }

  return `google_${authUserId.replace(/-/g, '').slice(0, 12)}`;
}

async function validateSchoolUser(user: Record<string, any>) {
  const studentCannotAccess =
    user.role === 'student' && (user.student_status ?? 'studying') !== 'studying';
  if (user.is_suspended === true || user.is_active === false || studentCannotAccess) {
    return {
      error: studentCannotAccess
        ? 'สถานะนักเรียนไม่สามารถเข้าใช้งานระบบได้ กรุณาติดต่อผู้ดูแลโรงเรียน'
        : user.is_suspended
          ? 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
          : 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      accessScope: 'full' as const,
    };
  }
  if (user.role === 'master_admin' || user.role === 'marketplace_admin') {
    return { error: null, accessScope: 'full' as const };
  }
  if (!user.school_id) {
    return { error: 'บัญชีนี้ยังไม่ได้เชื่อมกับโรงเรียน', accessScope: 'full' as const };
  }

  const [{ data: school }, subscription] = await Promise.all([
    supabaseAdmin.from('schools').select('is_active').eq('id', user.school_id).maybeSingle(),
    loadSchoolSubscription(user.school_id),
  ]);
  if (!school?.is_active) {
    return {
      error: 'โรงเรียนถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      accessScope: 'full' as const,
    };
  }
  return {
    error: null,
    accessScope: isSubscriptionUsable(subscription)
      ? ('full' as const)
      : ('marketplace_only' as const),
  };
}

function authenticatedResponse(
  user: Parameters<typeof toPublicUser>[0],
  accessScope: 'full' | 'marketplace_only' = 'full'
) {
  const accessToken = signAppToken({
    sub: user.id,
    username: user.username,
    role: user.role,
    schoolId: user.school_id ?? null,
    accessScope,
    sessionVersion: Number(user.session_version ?? 0),
  });
  const response = NextResponse.json({
    user: { ...toPublicUser(user), access_scope: accessScope },
  });
  response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, accessTokenCookieOptions);
  return response;
}

async function handleGoogleSignIn(request: Request) {
  const token = bearerToken(request);
  if (!token) {
    return NextResponse.json({ message: 'ไม่พบ Google session' }, { status: 401 });
  }

  const {
    data: { user: authUser },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authUser?.email || !authUser.email_confirmed_at) {
    return NextResponse.json(
      { message: 'ไม่สามารถยืนยันบัญชี Google ได้ กรุณาลองใหม่อีกครั้ง' },
      { status: 401 }
    );
  }

  const providers = authUser.app_metadata?.providers as string[] | undefined;
  if (authUser.app_metadata?.provider !== 'google' && !providers?.includes('google')) {
    return NextResponse.json({ message: 'Session นี้ไม่ได้มาจาก Google' }, { status: 400 });
  }

  const [appAccounts, marketplaceAccount] = await Promise.all([
    supabaseAdmin.from('app_users').select('*').eq('auth_user_id', authUser.id).limit(2),
    supabaseAdmin
      .from('marketplace_users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .maybeSingle(),
  ]);
  if (appAccounts.error || marketplaceAccount.error) {
    return NextResponse.json({ message: 'ตรวจสอบบัญชีที่เชื่อมกับ Google ไม่สำเร็จ' }, { status: 500 });
  }

  const marketplaceUserByAuth = marketplaceAccount.data;
  let appUserByAuth: (typeof appAccounts.data)[number] | undefined = appAccounts.data[0];
  if (appAccounts.data.length > 1) {
    // Resolve staff roles only from server-managed metadata and verified Auth links.
    const role = authUser.app_metadata?.role;
    const matchingRoles = role === 'super_admin' ? ['master_admin', 'marketplace_admin'] : [role];
    const matchingAccount =
      typeof role === 'string' && role !== 'marketplace_user'
        ? await supabaseAdmin
        .from('app_users')
        .select('*')
        .eq('auth_user_id', authUser.id)
        .in('role', matchingRoles)
        .limit(2)
        : null;
    if (matchingAccount?.error) {
      return NextResponse.json({ message: 'ตรวจสอบบัญชีที่เชื่อมกับ Google ไม่สำเร็จ' }, { status: 500 });
    }

    const canUseMarketplace =
      marketplaceUserByAuth && ['marketplace_user', 'teacher', 'student'].includes(role);
    if (matchingAccount?.data?.length === 1) {
      appUserByAuth = matchingAccount.data[0];
    } else if (canUseMarketplace) {
      appUserByAuth = undefined;
    } else {
      return NextResponse.json(
        { message: 'พบบัญชี E-KRU หลายรายการที่เชื่อมกับ Google กรุณาติดต่อผู้ดูแลระบบ' },
        { status: 409 }
      );
    }
  }

  if (appUserByAuth) {
    const access = await validateSchoolUser(appUserByAuth);
    if (access.error) return NextResponse.json({ message: access.error }, { status: 403 });

    // Sync presentation fields only for the already linked, verified Google
    // identity. School-managed names and all permission fields remain intact.
    if (['master_admin', 'marketplace_admin'].includes(appUserByAuth.role)) {
      const profile = googleProfile(authUser);
      if (profile.hasName && (
        appUserByAuth.first_name !== profile.firstName ||
        appUserByAuth.last_name !== profile.lastName ||
        (profile.avatarUrl && appUserByAuth.avatar_url !== profile.avatarUrl)
      )) {
        const { error: profileError } = await supabaseAdmin.from('app_users')
          .update({
            first_name: profile.firstName.slice(0, 200),
            last_name: profile.lastName.slice(0, 200),
            ...(profile.avatarUrl ? { avatar_url: profile.avatarUrl } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', appUserByAuth.id)
          .eq('auth_user_id', authUser.id);
        if (profileError) {
          return NextResponse.json({ message: 'อัปเดตชื่อจาก Google ไม่สำเร็จ กรุณาลองใหม่' }, { status: 500 });
        }
        appUserByAuth.first_name = profile.firstName.slice(0, 200);
        appUserByAuth.last_name = profile.lastName.slice(0, 200);
        if (profile.avatarUrl) appUserByAuth.avatar_url = profile.avatarUrl;
      }
    }

    await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
      app_metadata: { ...authUser.app_metadata, role: appUserByAuth.role },
    });

    if (['master_admin', 'school_admin'].includes(appUserByAuth.role)) {
      return NextResponse.json({
        requiresPin: true,
        pinChallengeToken: signPinChallenge(appUserByAuth.id),
        role: appUserByAuth.role,
      });
    }
    return authenticatedResponse(appUserByAuth, access.accessScope);
  }

  if (marketplaceUserByAuth) {
    if (marketplaceUserByAuth.is_suspended === true) {
      return NextResponse.json(
        { message: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' },
        { status: 403 }
      );
    }
    const googleAvatarUrl = googleProfile(authUser).avatarUrl;
    const needsReactivation = marketplaceUserByAuth.is_active === false;
    const needsAvatarSync =
      Boolean(googleAvatarUrl) && googleAvatarUrl !== marketplaceUserByAuth.avatar_url;

    const marketplaceUser =
      needsReactivation || needsAvatarSync
        ? (
            await supabaseAdmin
              .from('marketplace_users')
              .update({
                ...(needsReactivation ? { is_active: true } : {}),
                ...(needsAvatarSync ? { avatar_url: googleAvatarUrl } : {}),
                updated_at: new Date().toISOString(),
              })
              .eq('id', marketplaceUserByAuth.id)
              .select('*')
              .single()
          ).data
        : marketplaceUserByAuth;
    if (!marketplaceUser) {
      return NextResponse.json({ message: 'เปิดใช้งานบัญชีไม่สำเร็จ' }, { status: 500 });
    }
    return authenticatedResponse({ ...marketplaceUser, school_id: null });
  }

  const email = authUser.email.toLowerCase();
  const [{ data: appUserByEmail }, { data: marketplaceUserByEmail }] = await Promise.all([
    supabaseAdmin.from('app_users').select('id, auth_user_id').ilike('email', email).maybeSingle(),
    supabaseAdmin
      .from('marketplace_users')
      .select('id, auth_user_id')
      .ilike('email', email)
      .maybeSingle(),
  ]);
  if (appUserByEmail || marketplaceUserByEmail) {
    return NextResponse.json(
      {
        message:
          'อีเมลนี้มีบัญชี E-KRU อยู่แล้ว แต่ยังไม่ได้เชื่อมกับ Google กรุณาเข้าสู่ระบบด้วยชื่อผู้ใช้ก่อน',
      },
      { status: 409 }
    );
  }

  const profile = googleProfile(authUser);
  const username = await uniqueUsername(email, authUser.id);
  const { data: newUser, error: insertError } = await supabaseAdmin
    .from('marketplace_users')
    .insert({
      auth_user_id: authUser.id,
      username,
      email,
      display_name: `${profile.firstName} ${profile.lastName}`.trim(),
      first_name: profile.firstName,
      last_name: profile.lastName,
      avatar_url: profile.avatarUrl,
      is_active: true,
    })
    .select('*')
    .single();
  if (insertError || !newUser) {
    return NextResponse.json(
      {
        message:
          insertError?.code === '42P01'
            ? 'ยังไม่ได้ติดตั้ง Marketplace schema ใน Supabase'
            : (insertError?.message ?? 'สร้างบัญชี Marketplace ไม่สำเร็จ'),
      },
      { status: 500 }
    );
  }

  await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
    app_metadata: { ...authUser.app_metadata, role: 'marketplace_user' },
    user_metadata: {
      ...authUser.user_metadata,
      username,
      first_name: profile.firstName,
      last_name: profile.lastName,
    },
  });

  after(() =>
    notifyMarketplaceMemberRegistered({
      userId: newUser.id,
      name: `${profile.firstName} ${profile.lastName}`,
      method: 'Google',
      origin: new URL(request.url).origin,
    })
  );

  return authenticatedResponse({ ...newUser, school_id: null });
}

export async function POST(request: Request) {
  const csrfError = rejectCrossSiteMutation(request);
  if (csrfError) return csrfError;
  const response = await handleGoogleSignIn(request);
  const responseBody = (await response
    .clone()
    .json()
    .catch(() => ({}))) as {
    user?: { id?: string; username?: string; role?: string };
    role?: string;
    requiresPin?: boolean;
  };

  after(() =>
    writeSecurityAudit({
      request,
      actorId: responseBody.user?.id ?? null,
      actorUsername: responseBody.user?.username ?? null,
      actorRole: responseBody.user?.role ?? responseBody.role ?? null,
      category: 'authentication',
      action: 'auth.google_login',
      targetType: 'user_account',
      targetId: responseBody.user?.id ?? null,
      result: response.ok ? 'success' : response.status === 403 ? 'denied' : 'failure',
      metadata: {
        http_status: response.status,
        requires_pin: Boolean(responseBody.requiresPin),
      },
    })
  );

  return response;
}
