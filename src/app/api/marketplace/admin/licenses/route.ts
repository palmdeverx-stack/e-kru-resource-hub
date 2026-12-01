import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { requireRole, hasPayoutAccess } from 'src/lib/auth-token';

import { getFinanceSettings } from 'src/sections/marketplace/admin/server/finance';

type LicenseScope = 'individual' | 'school' | 'teacher' | 'platform';

type LicenseRow = {
  id: string;
  buyer_id?: string;
  school_id?: string;
  order_id: string;
  product_id: string;
  feature_keys: string[];
  starts_at: string;
  expires_at: string | null;
  status: string;
  license_scope?: LicenseScope;
  seat_count?: number;
  product: unknown;
  order: unknown;
};

const licenseTables = [
  'marketplace_user_licenses',
  'marketplace_school_licenses',
  'marketplace_platform_licenses',
] as const;

function readLicenseCursor(value: string) {
  const [startsAt, id, source, extra] = value.split('|');
  if (
    extra !== undefined ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(startsAt ?? '') ||
    !Number.isFinite(Date.parse(startsAt)) ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '') ||
    !/^[0-2]$/.test(source ?? '')
  ) return null;
  return { startsAt, id, source: Number(source) };
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

function scheduledPayoutAt(availableAt: string | null, payoutDay: number) {
  if (!availableAt) return null;
  const bangkok = new Date(new Date(availableAt).getTime() + 7 * 60 * 60 * 1000);
  const delta = (payoutDay - bangkok.getUTCDay() + 7) % 7;
  bangkok.setUTCDate(bangkok.getUTCDate() + delta);
  bangkok.setUTCHours(0, 0, 0, 0);
  return new Date(bangkok.getTime() - 7 * 60 * 60 * 1000).toISOString();
}

export async function GET(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  if (!caller) {
    return NextResponse.json({ message: 'เฉพาะ Master Admin เท่านั้น' }, { status: 403 });
  }
  if (!hasPayoutAccess(request, caller.sub)) {
    return NextResponse.json({ message: 'กรุณายืนยัน PIN เพื่อดูข้อมูลการเงิน' }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const cursorParam = params.get('cursor');
  const cursor = cursorParam ? readLicenseCursor(cursorParam) : null;
  const paginated = params.has('pageSize') || params.has('cursor');
  const pageSize = Number(params.get('pageSize') ?? 10);
  if ((cursorParam && !cursor) || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return NextResponse.json({ message: 'พารามิเตอร์แบ่งหน้าไม่ถูกต้อง' }, { status: 400 });
  }
  const licenseSelect =
    'id,order_id,product_id,feature_keys,starts_at,expires_at,status,product:marketplace_products(id,title,license_target_system,license_scope,license_billing_cycle),order:marketplace_orders(id,buyer_id,seller_id,status,total,currency,created_at,paid_at,payment_session:marketplace_payment_sessions(id,status,payment_method,amount,submitted_at,reviewed_at,bank_transaction_reference,stripe_payment_intent_id,stripe_subscription_id),seller:marketplace_sellers(id,display_name))';
  const loadSource = (index: number, select: string) => {
    let query = supabaseAdmin.from(licenseTables[index]).select(select)
      .order('starts_at', { ascending: false })
      .order('id', { ascending: false });
    if (cursor) {
      const comparison = index > cursor.source ? 'lte' : 'lt';
      query = query.or(
        `starts_at.lt.${cursor.startsAt},and(starts_at.eq.${cursor.startsAt},id.${comparison}.${cursor.id})`
      );
    }
    return query.limit(paginated ? pageSize + 1 : 500);
  };
  const [userResult, schoolResult, platformResult, finance] = await Promise.all([
    loadSource(0, `${licenseSelect},buyer_id`),
    loadSource(1, `${licenseSelect},school_id,license_scope,seat_count`),
    loadSource(2, licenseSelect),
    getFinanceSettings(),
  ]);

  const fatalError = schoolResult.error ?? userResult.error;
  const platformError = platformResult.error?.code === '42P01' ? null : platformResult.error;
  if (fatalError || platformError) {
    return NextResponse.json(
      { message: fatalError?.message ?? platformError?.message ?? 'โหลด License ไม่สำเร็จ' },
      { status: 500 }
    );
  }

  const availableRows = [
    ...((userResult.data ?? []) as unknown as LicenseRow[]).map((row) => ({
      ...row,
      resolvedScope: 'individual' as const,
      source: 0,
    })),
    ...((schoolResult.data ?? []) as unknown as LicenseRow[]).map((row) => ({
      ...row,
      resolvedScope: (row.license_scope ?? 'school') as LicenseScope,
      source: 1,
    })),
    ...((platformResult.data ?? []) as unknown as LicenseRow[]).map((row) => ({
      ...row,
      resolvedScope: 'platform' as const,
      source: 2,
    })),
  ];
  if (paginated) {
    availableRows.sort((left, right) => {
      if (left.starts_at !== right.starts_at) return left.starts_at < right.starts_at ? 1 : -1;
      if (left.id !== right.id) return left.id < right.id ? 1 : -1;
      return left.source - right.source;
    });
  }
  const scopedRows = paginated ? availableRows.slice(0, pageSize) : availableRows;
  const lastRow = scopedRows.at(-1);
  const nextCursor = paginated && availableRows.length > pageSize && lastRow
    ? `${lastRow.starts_at}|${lastRow.id}|${lastRow.source}`
    : null;
  const orderIds = [...new Set(scopedRows.map((row) => row.order_id))];
  const buyerIds = [
    ...new Set(
      scopedRows
        .map((row) => {
          const order = one<{ buyer_id: string }>(
            row.order as { buyer_id: string } | { buyer_id: string }[] | null
          );
          return row.buyer_id ?? order?.buyer_id;
        })
        .filter((value): value is string => Boolean(value))
    ),
  ];

  const [{ data: appUsers }, { data: marketplaceUsers }, ledgerResult, subscriptionResult] =
    await Promise.all([
    buyerIds.length
      ? supabaseAdmin
          .from('app_users')
          .select('id,username,email,first_name,last_name,role')
          .in('id', buyerIds)
      : Promise.resolve({ data: [] }),
    buyerIds.length
      ? supabaseAdmin
          .from('marketplace_users')
          .select('id,username,email,first_name,last_name,role')
          .in('id', buyerIds)
      : Promise.resolve({ data: [] }),
      orderIds.length
      ? supabaseAdmin
          .from('marketplace_ledger_entries')
          .select(
            'order_id,amount,available_at,payout:marketplace_payouts(id,status,requested_at,processed_at,transfer_reference)'
          )
          .in('order_id', orderIds)
          .eq('account_scope', 'seller')
        : Promise.resolve({ data: [], error: null }),
      buyerIds.length
        ? supabaseAdmin
            .from('marketplace_license_subscriptions')
            .select('id,buyer_id,product_id,billing_cycle,status,current_period_end,cancel_at_period_end')
            .in('buyer_id', buyerIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (ledgerResult.error || subscriptionResult.error) {
    return NextResponse.json(
      { message: ledgerResult.error?.message ?? subscriptionResult.error?.message },
      { status: 500 }
    );
  }

  const buyers = new Map<string, Record<string, unknown>>();
  for (const buyer of [...(marketplaceUsers ?? []), ...(appUsers ?? [])])
    buyers.set(buyer.id, buyer);
  const ledgerByOrder = new Map<string, typeof ledgerResult.data>();
  for (const entry of ledgerResult.data ?? []) {
    ledgerByOrder.set(entry.order_id, [...(ledgerByOrder.get(entry.order_id) ?? []), entry]);
  }
  const payoutDay = Number(finance.payout_day);

  const licenses = scopedRows
    .map((license) => {
      const order = one<Record<string, unknown>>(
        license.order as Record<string, unknown> | Record<string, unknown>[] | null
      );
      const buyerId = license.buyer_id ?? String(order?.buyer_id ?? '');
      const entries = ledgerByOrder.get(license.order_id) ?? [];
      const availableDates = entries
        .map((entry) => entry.available_at)
        .filter((value): value is string => Boolean(value))
        .sort();
      const payout = entries.map((entry) => one(entry.payout)).find(Boolean) ?? null;
      const availableAt = availableDates[0] ?? null;
      const nextScheduleBase =
        availableAt && new Date(availableAt).getTime() > Date.now()
          ? availableAt
          : new Date().toISOString();
      const payment = one<Record<string, unknown>>(
        order?.payment_session as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
          | undefined
      );
      const recurring = (subscriptionResult.data ?? []).find(
        (item) => item.buyer_id === buyerId && item.product_id === license.product_id
      );
      return {
        id: license.id,
        scope: license.resolvedScope,
        status: license.status,
        featureKeys: license.feature_keys,
        startsAt: license.starts_at,
        expiresAt: license.expires_at,
        seatCount: license.seat_count ?? 1,
        schoolId: license.school_id ?? null,
        buyer: buyers.get(buyerId) ?? { id: buyerId, username: 'ไม่พบข้อมูลผู้ซื้อ' },
        product: one(license.product as unknown as Record<string, unknown>),
        order,
        payment,
        subscription: recurring ?? null,
        payout: {
          netAmount: entries.reduce((sum, entry) => sum + Number(entry.amount), 0),
          availableAt,
          scheduledAt:
            payout?.requested_at ??
            scheduledPayoutAt(availableAt ? nextScheduleBase : null, payoutDay),
          status: payout?.status ?? (availableDates.length ? 'not_created' : 'not_available'),
          requestedAt: payout?.requested_at ?? null,
          processedAt: payout?.processed_at ?? null,
          transferReference: payout?.transfer_reference ?? null,
        },
      };
    })
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());

  return NextResponse.json({
    licenses,
    ...(paginated && { pagination: { pageSize, nextCursor }, summaryScope: 'page' }),
    summary: {
      total: licenses.length,
      active: licenses.filter(
        (license) =>
          license.status === 'active' &&
          (!license.expiresAt || new Date(license.expiresAt).getTime() > Date.now())
      ).length,
      perpetual: licenses.filter((license) => license.expiresAt == null).length,
      awaitingPayment: licenses.filter(
        (license) => !['verified'].includes(String(license.payment?.status ?? ''))
      ).length,
      awaitingPayout: licenses.filter((license) =>
        ['not_created', 'pending', 'processing'].includes(license.payout.status)
      ).length,
    },
    payoutPolicy: { payoutDay, holdDays: Number(finance.hold_days) },
  });
}
