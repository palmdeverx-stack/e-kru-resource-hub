import { z } from 'zod';

import { paths } from 'src/routes/paths';

import { isActionAllowed } from 'src/lib/auth-rate-limit';
import { rejectCrossSiteMutation } from 'src/lib/request-security';
import { requireRole, isActiveTokenAccount } from 'src/lib/auth-token';

import { getPublicProductSeo } from 'src/sections/marketplace/seo/server';

const fail = (status: number, message: string) => Response.json({ message }, { status });
const unknownResult = 'ยังยืนยันผลไม่ได้ โปรดตรวจเพจ E-KRU ก่อนโพสต์ซ้ำ';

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
    if (!response.ok)
      return fail(502, 'Facebook ปฏิเสธโพสต์ กรุณาตรวจ ID เพจ โทเคน สิทธิ์ และลิงก์สินค้า');
    const result = await response.json();
    if (!result?.id) return fail(502, unknownResult);
    return Response.json({ postId: result.id });
  } catch {
    return fail(502, unknownResult);
  }
}
