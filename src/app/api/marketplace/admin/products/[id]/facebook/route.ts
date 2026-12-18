import { z } from 'zod';

import { paths } from 'src/routes/paths';

import { isActionAllowed } from 'src/lib/auth-rate-limit';
import { rejectCrossSiteMutation } from 'src/lib/request-security';
import { requireRole, isActiveTokenAccount } from 'src/lib/auth-token';

import { getPublicProductSeo } from 'src/sections/marketplace/seo/server';

const fail = (status: number, message: string) => Response.json({ message }, { status });
const unknownResult = 'ยังยืนยันผลไม่ได้ โปรดตรวจเพจ E-KRU ก่อนโพสต์ซ้ำ';

// Meta messages may contain request details. Only expose numeric codes and local guidance.
function facebookFailure(status: number, error?: { code?: unknown; error_subcode?: unknown }) {
  const code =
    typeof error?.code === 'number' && Number.isSafeInteger(error.code) ? error.code : null;
  const subcode =
    typeof error?.error_subcode === 'number' && Number.isSafeInteger(error.error_subcode)
      ? error.error_subcode
      : null;
  const reference =
    code === null ? `HTTP ${status}` : [code, subcode].filter((n) => n !== null).join('/');
  let message = 'Facebook ปฏิเสธโพสต์ กรุณาตรวจการตั้งค่าเพจและลิงก์สินค้า';
  if (code === 190 || code === 102) {
    message =
      subcode === 463
        ? 'โทเคนเพจหมดอายุหรือใช้ไม่ได้แล้ว กรุณาออก Page Access Token ใหม่และอัปเดตบนเซิร์ฟเวอร์'
        : 'Facebook ไม่ยอมรับโทเคน กรุณาตรวจ Page Access Token ของเพจ E-KRU บนเซิร์ฟเวอร์';
  } else if (code === 10 || (code !== null && code >= 200 && code < 300)) {
    message =
      'สิทธิ์ไม่เพียงพอ กรุณาตรวจสิทธิ์สร้างเนื้อหาในเพจ E-KRU และ pages_manage_posts ของแอป';
  } else if (status === 429 || code === 4 || code === 17) {
    message = 'Facebook จำกัดจำนวนคำขอชั่วคราว กรุณารอก่อนลองใหม่';
  }
  return fail(502, `${message} (Meta ${reference})`);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossSiteMutation(request);
  if (csrf) return csrf;
  const admin = requireRole(request, ['master_admin']);
  if (!admin || !(await isActiveTokenAccount(admin))) return fail(403, 'ไม่มีสิทธิ์โพสต์ลงเพจ');

  const id = (await params).id.toLowerCase();
  if (!z.string().uuid().safeParse(id).success) return fail(400, 'รหัสสินค้าไม่ถูกต้อง');

  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  const page = process.env.FACEBOOK_PAGE_ID?.trim();
  const origin = process.env.NEXT_PUBLIC_MARKETPLACE_URL?.trim();
  if (!token || !page || !/^\d+$/.test(page) || !origin || !URL.canParse(origin)) {
    return fail(503, 'ยังไม่ได้ตั้งค่าเพจ E-KRU, Page Access Token หรือ URL ร้านค้า');
  }
  const site = new URL(origin);
  if (
    site.protocol !== 'https:' ||
    site.username ||
    site.password ||
    !site.hostname.includes('.') ||
    site.hostname === '127.0.0.1'
  ) {
    return fail(503, 'กรุณาตั้งค่า URL สาธารณะของ Marketplace เป็น HTTPS');
  }
  const product = await getPublicProductSeo(id);
  if (!product) return fail(404, 'ไม่พบสินค้าที่เผยแพร่สู่สาธารณะ');

  if (product.facebookShareAllowed !== true) {
    return fail(403, 'ผู้ขายยังไม่ได้อนุญาตให้แชร์สินค้านี้บนเพจ Facebook ของ E-KRU');
  }

  const allowed = await isActionAllowed({
    request,
    action: `facebook-post:${id}`,
    subject: page,
    maxAttempts: 1,
    windowSeconds: 60,
  });
  if (!allowed) return fail(429, 'โปรดตรวจโพสต์ในเพจและรอ 1 นาทีก่อนลองอีกครั้ง');

  const link = new URL(paths.marketplace.product(id), site.origin).href;
  const price =
    product.price === 0
      ? 'ฟรี'
      : new Intl.NumberFormat('th-TH', {
          style: 'currency',
          currency: product.currency || 'THB',
          minimumFractionDigits: 0,
        }).format(product.price);
  const message = [product.title, product.description, price, link, '#EKRU #สื่อการสอน'].join('\n');
  try {
    const response = await fetch(`https://graph.facebook.com/v24.0/${page}/feed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: new URLSearchParams({ message, link }),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (response.status >= 500) return fail(502, unknownResult);
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.error) return facebookFailure(response.status, result?.error);
    if (!result?.id) return fail(502, unknownResult);
    return Response.json({ postId: result.id });
  } catch {
    return fail(502, unknownResult);
  }
}
