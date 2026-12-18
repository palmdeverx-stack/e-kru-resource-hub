'use client';

import type { MarketplaceLandingBanner } from '../../shared/landing-banner-types';

import * as z from 'zod';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { apiFetch as fetch } from 'src/lib/api-fetch';

import { Upload } from 'src/components/upload';
import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';
import { RiArrowLeftLine } from 'src/components/remix-icon';

import { AdScheduleFields } from './ad-schedule-fields';

function isBannerLink(value: string) {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

const LandingBannerSchema = z
  .object({
    title: z.string().trim().min(3, 'ชื่อแบนเนอร์ต้องมีอย่างน้อย 3 ตัวอักษร').max(150),
    altText: z.string().trim().max(200, 'คำอธิบายรูปต้องไม่เกิน 200 ตัวอักษร'),
    desktopImageUrl: z.string().min(1, 'กรุณาอัปโหลดรูป Desktop'),
    mobileImageUrl: z.string(),
    linkUrl: z
      .string()
      .trim()
      .max(1000)
      .refine(isBannerLink, 'กรุณาใช้ path ภายในระบบ หรือ URL http/https'),
    sortOrder: z.number().int().min(0).max(999),
    isActive: z.boolean(),
    startsAt: z.string().nullable(),
    endsAt: z.string().nullable(),
  })
  .superRefine((values, context) => {
    const startsAt = values.startsAt ? dayjs(values.startsAt) : null;
    const endsAt = values.endsAt ? dayjs(values.endsAt) : null;
    if (startsAt && !startsAt.isValid()) {
      context.addIssue({ code: 'custom', path: ['startsAt'], message: 'วันเวลาเริ่มไม่ถูกต้อง' });
    }
    if (endsAt && !endsAt.isValid()) {
      context.addIssue({ code: 'custom', path: ['endsAt'], message: 'วันเวลาสิ้นสุดไม่ถูกต้อง' });
    }
    if (startsAt?.isValid() && endsAt?.isValid() && !endsAt.isAfter(startsAt)) {
      context.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'วันเวลาสิ้นสุดต้องอยู่หลังวันเวลาเริ่ม',
      });
    }
  });

type LandingBannerFormValues = z.infer<typeof LandingBannerSchema>;
type ImageVariant = 'desktop' | 'mobile';

const EMPTY_VALUES: LandingBannerFormValues = {
  title: '',
  altText: '',
  desktopImageUrl: '',
  mobileImageUrl: '',
  linkUrl: '',
  sortOrder: 0,
  isActive: false,
  startsAt: null,
  endsAt: null,
};

async function parseResponse(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'ไม่สามารถดำเนินการได้');
  return result;
}

export function LandingBannerFormView({ banner }: { banner?: MarketplaceLandingBanner }) {
  const router = useRouter();
  const [uploading, setUploading] = useState<ImageVariant | null>(null);
  const [desktopFile, setDesktopFile] = useState<File | null>(null);
  const [mobileFile, setMobileFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [uploadError, setUploadError] = useState('');

  const methods = useForm<LandingBannerFormValues>({
    resolver: zodResolver(LandingBannerSchema),
    defaultValues: banner
      ? {
          title: banner.title,
          altText: banner.alt_text,
          desktopImageUrl: banner.desktop_image_url,
          mobileImageUrl: banner.mobile_image_url ?? '',
          linkUrl: banner.link_url ?? '',
          sortOrder: banner.sort_order,
          isActive: banner.is_active,
          startsAt: banner.starts_at,
          endsAt: banner.ends_at,
        }
      : EMPTY_VALUES,
  });
  const {
    watch,
    setValue,
    control,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = methods;
  const desktopImageUrl = watch('desktopImageUrl');
  const mobileImageUrl = watch('mobileImageUrl');

  const active = watch('isActive');

  const uploadImage = async (variant: ImageVariant, files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (variant === 'desktop') setDesktopFile(file);
    else setMobileFile(file);
    setUploading(variant);
    setUploadError('');
    try {
      const payload = new FormData();
      payload.set('file', file);
      payload.set('variant', variant);
      const result = await parseResponse(
        await fetch('/api/marketplace/landing-banners/image', { method: 'POST', body: payload })
      );
      setValue(variant === 'desktop' ? 'desktopImageUrl' : 'mobileImageUrl', result.url, {
        shouldDirty: true,
        shouldValidate: true,
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'อัปโหลดรูปไม่สำเร็จ');
    } finally {
      if (variant === 'desktop') setDesktopFile(null);
      else setMobileFile(null);
      setUploading(null);
    }
  };

  const submit = handleSubmit(async (values) => {
    setSubmitError('');
    try {
      await parseResponse(
        await fetch(
          banner
            ? `/api/marketplace/landing-banners/${banner.id}`
            : '/api/marketplace/landing-banners',
          {
            method: banner ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...values,
              startsAt: values.startsAt ? dayjs(values.startsAt).toISOString() : null,
              endsAt: values.endsAt ? dayjs(values.endsAt).toISOString() : null,
            }),
          }
        )
      );
      toast.success(banner ? 'แก้ไขแบนเนอร์แล้ว' : 'สร้างแบนเนอร์แล้ว');
      router.replace(paths.marketplace.landingBanners);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'บันทึกแบนเนอร์ไม่สำเร็จ');
    }
  });

  return (
    <Container maxWidth={false} sx={{ py: 3, containerType: 'inline-size' }}>
      <Button
        component={RouterLink}
        href={paths.marketplace.landingBanners}
        startIcon={<RiArrowLeftLine size={20} />}
        disabled={isSubmitting || Boolean(uploading)}
      >
        กลับไปหน้าแบนเนอร์
      </Button>
      <Typography component="h1" variant="h3" sx={{ mt: 2, mb: 3 }}>
        {banner ? 'แก้ไขแบนเนอร์' : 'สร้างแบนเนอร์'}
      </Typography>
      <Form methods={methods} onSubmit={submit}>
        <Box
          sx={{
            display: 'grid',
            alignItems: 'start',
            gap: { xs: 2, sm: 3 },
            gridTemplateColumns: 'minmax(0, 1fr)',
            '@container (min-width: 860px)': {
              gridTemplateColumns: 'minmax(0, 1fr) clamp(340px, 34%, 420px)',
            },
          }}
        >
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack spacing={2.5}>
              <Typography variant="h6" component="h2">
                1. ข้อมูลแบนเนอร์
              </Typography>

              <Field.Text name="title" required label="ชื่อแบนเนอร์" />
              <Field.Text
                name="altText"
                label="คำอธิบายภาพสำหรับโปรแกรมอ่านหน้าจอ"
                placeholder="เช่น เปิดรับสมัครร้านค้าครู ประจำเดือนสิงหาคม"
              />

              <Field.Text
                name="linkUrl"
                label="ลิงก์เมื่อคลิกแบนเนอร์"
                placeholder="/products หรือ https://..."
              />

              <Divider />
              <Typography variant="h6" component="h2">
                2. รูปแบนเนอร์
              </Typography>
              {!!uploadError && <Alert severity="error">{uploadError}</Alert>}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  รูป Desktop *
                </Typography>
                <Upload
                  value={desktopFile ?? desktopImageUrl ?? null}
                  accept={{
                    'image/jpeg': ['.jpg', '.jpeg'],
                    'image/png': ['.png'],
                    'image/webp': ['.webp'],
                  }}
                  maxSize={5 * 1024 * 1024}
                  loading={uploading === 'desktop'}
                  disabled={Boolean(uploading) || isSubmitting}
                  onDrop={(files) => uploadImage('desktop', files)}
                  onDelete={() => {
                    setDesktopFile(null);
                    setValue('desktopImageUrl', '', { shouldDirty: true, shouldValidate: true });
                  }}
                  onDropRejected={() =>
                    setUploadError('รูป Desktop ต้องเป็น JPG, PNG หรือ WEBP ไม่เกิน 5 MB')
                  }
                  error={Boolean(errors.desktopImageUrl)}
                  helperText={
                    errors.desktopImageUrl?.message ||
                    'แนะนำ 1920 × 620 px · JPG, PNG หรือ WEBP ไม่เกิน 5 MB'
                  }
                  sx={desktopFile || desktopImageUrl ? { minHeight: 0, p: 0 } : { minHeight: 180 }}
                  slotProps={{
                    singlePreview: {
                      sx: {
                        position: 'relative',
                        height: 'auto',
                        '& > img': {
                          display: 'block',
                          height: 'auto',
                          maxHeight: 420,
                          objectFit: 'contain',
                        },
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  รูป Mobile (ไม่บังคับ)
                </Typography>
                <Upload
                  value={mobileFile ?? mobileImageUrl ?? null}
                  accept={{
                    'image/jpeg': ['.jpg', '.jpeg'],
                    'image/png': ['.png'],
                    'image/webp': ['.webp'],
                  }}
                  maxSize={5 * 1024 * 1024}
                  loading={uploading === 'mobile'}
                  disabled={Boolean(uploading) || isSubmitting}
                  onDrop={(files) => uploadImage('mobile', files)}
                  onDelete={() => {
                    setMobileFile(null);
                    setValue('mobileImageUrl', '', { shouldDirty: true });
                  }}
                  onDropRejected={() =>
                    setUploadError('รูป Mobile ต้องเป็น JPG, PNG หรือ WEBP ไม่เกิน 5 MB')
                  }
                  helperText="แนะนำ 1080 × 1350 px · หากไม่ใส่ ระบบจะใช้รูป Desktop"
                  sx={mobileFile || mobileImageUrl ? { minHeight: 0, p: 0 } : { minHeight: 180 }}
                  slotProps={{
                    singlePreview: {
                      sx: {
                        position: 'relative',
                        height: 'auto',
                        '& > img': {
                          display: 'block',
                          height: 'auto',
                          maxHeight: 420,
                          objectFit: 'contain',
                        },
                      },
                    },
                  }}
                />
              </Box>
            </Stack>
          </Card>
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack spacing={2.5}>
              <Typography variant="h6" component="h2">
                3. การแสดงผล
              </Typography>
              <AdScheduleFields />
              <Controller
                name="sortOrder"
                control={control}
                render={({ field, fieldState: { error } }) => (
                  <TextField
                    {...field}
                    type="number"
                    label="ลำดับ"
                    error={Boolean(error)}
                    helperText={error?.message || 'เลขน้อยจะแสดงก่อน'}
                    onChange={(event) => field.onChange(Number(event.target.value))}
                    slotProps={{ htmlInput: { min: 0, max: 999, step: 1 } }}
                    fullWidth
                  />
                )}
              />

              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                flexWrap="wrap"
                gap={1}
              >
                <Field.Switch name="isActive" label="เปิดใช้งานแบนเนอร์" />
                <Chip
                  size="small"
                  variant="soft"
                  color={active ? 'success' : 'default'}
                  label={active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                />
              </Stack>
              {!!submitError && <Alert severity="error">{submitError}</Alert>}
            </Stack>
            <Stack
              direction="row"
              justifyContent="flex-end"
              spacing={1.5}
              sx={{ mt: 3, pt: 2, borderTop: 1, borderColor: 'divider' }}
            >
              <Button
                color="inherit"
                disabled={isSubmitting || Boolean(uploading)}
                component={RouterLink}
                href={paths.marketplace.landingBanners}
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                variant="contained"
                loading={isSubmitting}
                disabled={Boolean(uploading)}
              >
                บันทึก
              </Button>
            </Stack>
          </Card>
        </Box>
      </Form>
    </Container>
  );
}
