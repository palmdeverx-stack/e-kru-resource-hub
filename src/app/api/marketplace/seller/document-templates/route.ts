import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { requireRole, isActiveTokenAccount } from 'src/lib/auth-token';

import { getEkruSystemSeller } from 'src/sections/marketplace/seller/server/system-seller';
import { managedOfficialSeller } from 'src/sections/marketplace/seller/server/owned-seller';
import { canSellDocumentTemplates } from 'src/sections/marketplace/shared/product-delivery-links';

export async function GET(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  if (!caller || !(await isActiveTokenAccount(caller))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการแม่แบบเอกสาร' }, { status: 403 });
  }
  const targetSellerId = new URL(request.url).searchParams.get('sellerId');
  const store = targetSellerId
    ? { data: await managedOfficialSeller(caller, targetSellerId), error: null }
    : await getEkruSystemSeller();
  if (store.error) {
    return NextResponse.json({ message: 'ตรวจสอบสถานะร้านค้าไม่สำเร็จ' }, { status: 503 });
  }
  if (store.data?.status !== 'active' || !canSellDocumentTemplates(caller.role, store.data.owner_role)) {
    return NextResponse.json(
      { message: 'เฉพาะร้านค้าทางการที่เปิดใช้งานเท่านั้นที่ขายแม่แบบเอกสารได้' },
      { status: 403 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('system_document_templates')
    .select('slug,name:data->>title')
    .eq('version', 'published')
    .order('slug')
    .limit(200);
  if (error) {
    return NextResponse.json({ message: 'โหลดแม่แบบเอกสารไม่สำเร็จ' }, { status: 503 });
  }
  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
