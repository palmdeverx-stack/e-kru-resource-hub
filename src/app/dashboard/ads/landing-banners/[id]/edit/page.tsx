import type { Metadata } from 'next';

import { z } from 'zod';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { verifyAppToken, ACCESS_TOKEN_COOKIE, isActiveTokenAccount } from 'src/lib/auth-token';

import { LandingBannerFormView } from 'src/sections/marketplace/admin/view/landing-banner-form-view';

export const metadata: Metadata = { title: 'แก้ไขแบนเนอร์ | E-KRU Marketplace' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  if (caller?.role !== 'master_admin' || !(await isActiveTokenAccount(caller))) {
    redirect(paths.marketplace.dashboard);
  }

  const { id } = await params;
  const { data, error } = z.uuid().safeParse(id).success
    ? await supabaseAdmin
        .from('marketplace_landing_banners')
        .select(
          'id,title,alt_text,desktop_image_url,mobile_image_url,link_url,sort_order,is_active,starts_at,ends_at,created_at,updated_at'
        )
        .eq('id', id)
        .maybeSingle()
    : { data: null, error: null };

  if (error || !data) {
    return (
      <Container maxWidth="md" sx={{ py: 3 }}>
        <Button component={RouterLink} href={paths.marketplace.landingBanners} sx={{ mb: 2 }}>
          กลับไปหน้าแบนเนอร์
        </Button>
        <Alert severity="error">
          {error ? 'โหลดแบนเนอร์ไม่สำเร็จ กรุณาลองใหม่' : 'ไม่พบแบนเนอร์นี้ในระบบ'}
        </Alert>
      </Container>
    );
  }
  return <LandingBannerFormView key={data.id} banner={data} />;
}
