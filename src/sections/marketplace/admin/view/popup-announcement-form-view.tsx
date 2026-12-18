'use client';

import * as z from 'zod';
import dayjs from 'dayjs';
import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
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

export type AnnouncementAudience = 'all' | 'authenticated' | 'guests' | 'roles';
export type AnnouncementRole =
  | 'master_admin'
  | 'school_admin'
  | 'teacher'
  | 'student'
  | 'marketplace_user';

export type PopupAnnouncement = {
  id: string;
  title: string;
  message: string;
  image_url: string | null;
  link_url: string | null;
  button_label: string | null;
  audience: AnnouncementAudience;
  role_targets: AnnouncementRole[];
  priority: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string;
};

export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  all: 'ทุกคน',
  authenticated: 'ผู้ที่เข้าสู่ระบบ',
  guests: 'ผู้เยี่ยมชม',
  roles: 'เลือกตาม Role',
};

const ROLE_OPTIONS: Array<{ value: AnnouncementRole; label: string }> = [
  { value: 'master_admin', label: 'Super Admin' },
  { value: 'school_admin', label: 'ผู้ดูแลโรงเรียน' },
  { value: 'teacher', label: 'ครู' },
  { value: 'student', label: 'นักเรียน' },
  { value: 'marketplace_user', label: 'ผู้ใช้ Marketplace' },
];

function isHttpUrl(value: string) {
  if (!value) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isAnnouncementLink(value: string) {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return isHttpUrl(value);
}

const PopupAnnouncementSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, { error: 'หัวข้อประกาศต้องมีอย่างน้อย 3 ตัวอักษร' })
      .max(150, { error: 'หัวข้อประกาศต้องไม่เกิน 150 ตัวอักษร' }),
    message: z
      .string()
      .trim()
      .min(3, { error: 'รายละเอียดต้องมีอย่างน้อย 3 ตัวอักษร' })
      .max(3000, { error: 'รายละเอียดต้องไม่เกิน 3,000 ตัวอักษร' }),
    imageUrl: z
      .string()
      .trim()
      .max(1000, { error: 'URL รูปภาพยาวเกินไป' })
      .refine(isHttpUrl, { error: 'URL รูปภาพไม่ถูกต้อง' }),
    linkUrl: z
      .string()
      .trim()
      .max(1000, { error: 'ลิงก์ปุ่มยาวเกินไป' })
      .refine(isAnnouncementLink, { error: 'กรุณาใช้ path ภายในระบบ หรือ URL http/https' }),
    buttonLabel: z.string().trim().max(80, { error: 'ข้อความบนปุ่มต้องไม่เกิน 80 ตัวอักษร' }),
    audience: z.enum(['all', 'authenticated', 'guests', 'roles']),
    roleTargets: z.array(
      z.enum(['master_admin', 'school_admin', 'teacher', 'student', 'marketplace_user'])
    ),
    priority: z.number().int({ error: 'ลำดับต้องเป็นจำนวนเต็ม' }).min(0).max(999),
    isActive: z.boolean(),
    startsAt: z.string().nullable(),
    endsAt: z.string().nullable(),
  })
  .superRefine((values, context) => {
    if (values.audience === 'roles' && values.roleTargets.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['roleTargets'],
        message: 'กรุณาเลือก Role อย่างน้อย 1 รายการ',
      });
    }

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

type PopupAnnouncementFormValues = z.infer<typeof PopupAnnouncementSchema>;

const EMPTY_VALUES: PopupAnnouncementFormValues = {
  title: '',
  message: '',
  imageUrl: '',
  linkUrl: '',
  buttonLabel: '',
  audience: 'all',
  roleTargets: [],
  priority: 0,
  isActive: false,
  startsAt: null,
  endsAt: null,
};

async function parseResponse(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'ไม่สามารถดำเนินการได้');
  return result;
}

export function PopupAnnouncementFormView({ announcement }: { announcement?: PopupAnnouncement }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [uploadError, setUploadError] = useState('');

  const methods = useForm<PopupAnnouncementFormValues>({
    resolver: zodResolver(PopupAnnouncementSchema),
    defaultValues: announcement
      ? {
          title: announcement.title,
          message: announcement.message,
          imageUrl: announcement.image_url ?? '',
          linkUrl: announcement.link_url ?? '',
          buttonLabel: announcement.button_label ?? '',
          audience: announcement.audience,
          roleTargets: announcement.role_targets ?? [],
          priority: announcement.priority,
          isActive: announcement.is_active,
          startsAt: announcement.starts_at,
          endsAt: announcement.ends_at,
        }
      : EMPTY_VALUES,
  });
  const {
    watch,
    setValue,
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;
  const active = watch('isActive');
  const audience = watch('audience');
  const imageUrl = watch('imageUrl');
  const message = watch('message');

  useEffect(() => {
    if (audience !== 'roles') {
      setValue('roleTargets', [], { shouldValidate: false });
    }
  }, [audience, setValue]);

  const uploadImage = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setUploadFile(file);
    setUploading(true);
    setUploadError('');
    try {
      const payload = new FormData();
      payload.set('file', file);
      const result = await parseResponse(
        await fetch('/api/marketplace/announcements/image', { method: 'POST', body: payload })
      );
      setValue('imageUrl', result.url, { shouldDirty: true, shouldValidate: true });
      setUploadFile(null);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'อัปโหลดรูปไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  const submit = handleSubmit(async (values) => {
    setSubmitError('');
    try {
      await parseResponse(
        await fetch(
          announcement
            ? `/api/marketplace/announcements/${announcement.id}`
            : '/api/marketplace/announcements',
          {
            method: announcement ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...values,
              startsAt: values.startsAt ? dayjs(values.startsAt).toISOString() : null,
              endsAt: values.endsAt ? dayjs(values.endsAt).toISOString() : null,
            }),
          }
        )
      );
      toast.success(announcement ? 'แก้ไขประกาศแล้ว' : 'สร้างประกาศแล้ว');
      router.replace(paths.marketplace.popupAnnouncements);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'บันทึกประกาศไม่สำเร็จ');
    }
  });

  return (
    <Container maxWidth={false} sx={{ py: 3, containerType: 'inline-size' }}>
      <Button
        component={RouterLink}
        href={paths.marketplace.popupAnnouncements}
        startIcon={<RiArrowLeftLine size={20} />}
        disabled={isSubmitting || uploading}
      >
        กลับไปหน้าประกาศ
      </Button>
      <Typography component="h1" variant="h3" sx={{ mt: 2, mb: 3 }}>
        {announcement ? 'แก้ไขประกาศ' : 'สร้างประกาศ'}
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
                1. เนื้อหาประกาศ
              </Typography>

              <Field.Text name="title" required label="หัวข้อประกาศ" />
              <Field.Text
                name="message"
                required
                multiline
                minRows={4}
                label="รายละเอียด"
                helperText={`${message.length}/3,000 ตัวอักษร`}
              />

              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  รูปแบนเนอร์ (ไม่บังคับ)
                </Typography>
                <Upload
                  value={uploadFile ?? imageUrl ?? null}
                  accept={{
                    'image/jpeg': ['.jpg', '.jpeg'],
                    'image/png': ['.png'],
                    'image/webp': ['.webp'],
                  }}
                  maxSize={5 * 1024 * 1024}
                  loading={uploading}
                  disabled={uploading || isSubmitting}
                  onDrop={uploadImage}
                  onDelete={() => {
                    setUploadFile(null);
                    setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
                  }}
                  onDropRejected={() =>
                    setUploadError('รองรับเฉพาะ JPG, PNG หรือ WEBP ขนาดไม่เกิน 5 MB')
                  }
                  helperText={
                    uploadError || 'ลากรูปมาวาง หรือกดเลือกไฟล์ · JPG, PNG, WEBP ไม่เกิน 5 MB'
                  }
                  error={Boolean(uploadError)}
                  sx={uploadFile || imageUrl ? { minHeight: 0, p: 0 } : { minHeight: 180 }}
                  slotProps={{
                    singlePreview: {
                      sx: {
                        position: 'relative',
                        height: 'auto',
                        '& > img': { display: 'block', height: 'auto', objectFit: 'cover' },
                      },
                    },
                  }}
                />
              </Box>

              <Divider />
              <Typography variant="h6" component="h2">
                2. ปุ่มลิงก์ (ไม่บังคับ)
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gap: 2,
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                }}
              >
                <Field.Text
                  name="linkUrl"
                  label="ลิงก์ปุ่ม"
                  placeholder="/products หรือ https://..."
                />
                <Field.Text name="buttonLabel" label="ข้อความบนปุ่ม" placeholder="ดูรายละเอียด" />
              </Box>
            </Stack>
          </Card>
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack spacing={2.5}>
              <Typography variant="h6" component="h2">
                3. การแสดงผล
              </Typography>
              <Field.Select name="audience" label="กลุ่มผู้ชม">
                {Object.entries(ANNOUNCEMENT_AUDIENCE_LABELS).map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </Field.Select>

              {audience === 'roles' && (
                <Field.MultiSelect
                  checkbox
                  name="roleTargets"
                  label="บทบาทที่เห็นประกาศ"
                  options={ROLE_OPTIONS}
                />
              )}

              <AdScheduleFields />
              <Controller
                name="priority"
                control={control}
                render={({ field, fieldState: { error } }) => (
                  <TextField
                    {...field}
                    type="number"
                    label="ลำดับ"
                    error={Boolean(error)}
                    helperText={error?.message || 'เลขมากจะแสดงก่อน'}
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
                <Field.Switch name="isActive" label="เปิดใช้งานประกาศ" />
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
                disabled={isSubmitting || uploading}
                component={RouterLink}
                href={paths.marketplace.popupAnnouncements}
              >
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained" loading={isSubmitting} disabled={uploading}>
                บันทึก
              </Button>
            </Stack>
          </Card>
        </Box>
      </Form>
    </Container>
  );
}
