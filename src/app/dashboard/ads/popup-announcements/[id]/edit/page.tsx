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

import { PopupAnnouncementFormView } from 'src/sections/marketplace/admin/view/popup-announcement-form-view';

export const metadata: Metadata = { title: 'แก้ไขประกาศ | E-KRU Marketplace' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  if (caller?.role !== 'master_admin' || !(await isActiveTokenAccount(caller))) {
    redirect(paths.marketplace.dashboard);
  }

  const { id } = await params;
  const { data, error } = z.uuid().safeParse(id).success
    ? await supabaseAdmin
        .from('marketplace_popup_announcements')
        .select(
          'id,title,message,image_url,link_url,button_label,audience,role_targets,priority,is_active,starts_at,ends_at,updated_at'
        )
        .eq('id', id)
        .maybeSingle()
    : { data: null, error: null };

  if (error || !data) {
    return (
      <Container maxWidth="md" sx={{ py: 3 }}>
        <Button component={RouterLink} href={paths.marketplace.popupAnnouncements} sx={{ mb: 2 }}>
          กลับไปหน้าประกาศ
        </Button>
        <Alert severity="error">
          {error ? 'โหลดประกาศไม่สำเร็จ กรุณาลองใหม่' : 'ไม่พบประกาศนี้ในระบบ'}
        </Alert>
      </Container>
    );
  }
  return <PopupAnnouncementFormView key={data.id} announcement={data} />;
}
