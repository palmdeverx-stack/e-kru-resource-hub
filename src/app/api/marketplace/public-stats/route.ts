import { NextResponse } from 'next/server';

import { getPublicMarketplaceStats } from 'src/sections/marketplace/catalog/server/public-stats';

export async function GET() {
  try {
    return NextResponse.json(await getPublicMarketplaceStats(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ message: 'โหลดสถิติไม่สำเร็จ' }, { status: 503 });
  }
}
