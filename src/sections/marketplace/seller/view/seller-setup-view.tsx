'use client';

import type { TextFieldProps } from '@mui/material/TextField';
import type { Control, FieldPath, UseFormReturn } from 'react-hook-form';
import type { MarketplaceSeller } from '../../shared/types';
import type { LegalDocumentType, MarketplaceLegalDocument } from '../../legal/types';

import * as z from 'zod';
import { useRef, useState, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, Controller, FormProvider } from 'react-hook-form';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Accordion from '@mui/material/Accordion';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { useRouter, useSearchParams } from 'src/routes/hooks';

import { apiFetch as fetch } from 'src/lib/api-fetch';

import { toast } from 'src/components/snackbar';
import { Field } from 'src/components/hook-form';
import { SplashScreen } from 'src/components/loading-screen';
import { useSettingsContext } from 'src/components/settings';
import {
  RiEyeLine,
  RiBankLine,
  RiImageLine,
  RiUser3Line,
  RiEyeOffLine,
  RiStore2Line,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiFileShield2Line,
  RiShieldCheckLine,
  RiLockPasswordLine,
  RiUploadCloud2Line,
  RiVerifiedBadgeFill,
  RiVerifiedBadgeLine,
  RiCheckboxCircleLine,
} from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getSeller, saveSeller } from '../../shared/api';
import { AgreementReadDialog } from './agreement-read-dialog';
import { ThaiBankAutocomplete } from '../../shared/bank-autocomplete';
import { getSellerCompletionStyles } from './seller-completion-styles';
import { DocumentPreviewDialog } from '../../shared/document-preview-dialog';
import {
  isSellerProfileVerified,
  getSellerProfileCompletion,
  VERIFIED_SELLER_COMPLETION_THRESHOLD,
} from '../../shared/seller-completion';
import {
  SELLER_ASSET_UPLOAD_ACCEPT,
  SELLER_ASSET_UPLOAD_MAX_MB,
  validateSellerUploadSelection,
} from '../../shared/seller-document-upload-policy';

const STEPS = [
  {
    title: 'ข้อมูลร้านค้า',
    mobileTitle: ['ข้อมูล', 'ร้านค้า'],
    description: 'ชื่อร้าน โลโก้ และหน้าปก',
    icon: RiStore2Line,
  },
  {
    title: 'ข้อมูลผู้ขาย',
    mobileTitle: ['ข้อมูล', 'ผู้ขาย'],
    description: 'ข้อมูลติดต่อและยืนยันตัวตน',
    icon: RiUser3Line,
  },
  {
    title: 'บัญชีรับเงิน',
    mobileTitle: ['บัญชี', 'รับเงิน'],
    description: 'ธนาคารและ PromptPay',
    icon: RiBankLine,
  },
  {
    title: 'เอกสารยืนยัน',
    mobileTitle: ['เอกสาร', 'ยืนยัน'],
    description: 'เอกสารสำหรับตรวจสอบร้าน',
    icon: RiFileShield2Line,
  },
  {
    title: 'ข้อตกลง',
    mobileTitle: ['ข้อตกลง'],
    description: 'อ่านและยอมรับเงื่อนไข',
    icon: RiShieldCheckLine,
  },
] as const;
const SELLER_TYPE_VALUES = [
  'individual',
  'teacher',
  'school',
  'company',
  'publisher',
  'university',
] as const;

const SELLER_TYPE_OPTIONS: { value: (typeof SELLER_TYPE_VALUES)[number]; label: string }[] = [
  { value: 'individual', label: 'บุคคลทั่วไป' },
  { value: 'teacher', label: 'ครู' },
  { value: 'school', label: 'โรงเรียน' },
  { value: 'company', label: 'บริษัท' },
  { value: 'publisher', label: 'สำนักพิมพ์' },
  { value: 'university', label: 'มหาวิทยาลัย' },
];

export type AgreementKey =
  | 'sellerAgreement'
  | 'copyrightConfirmed'
  | 'feeAgreement'
  | 'pdpaAccepted';

export type Agreement = {
  key: AgreementKey;
  documentType: LegalDocumentType;
};

const SELLER_AGREEMENT_KEYS = {
  seller_agreement: 'sellerAgreement',
  copyright_takedown: 'copyrightConfirmed',
  payment_payout_policy: 'feeAgreement',
  privacy_policy: 'pdpaAccepted',
} as const satisfies Partial<Record<LegalDocumentType, AgreementKey>>;

const AGREEMENT_CHECKBOX_LABELS: Record<AgreementKey, string> = {
  sellerAgreement: 'ยอมรับข้อตกลงการเป็นผู้ขาย',
  copyrightConfirmed: 'ยืนยันว่าเป็นเจ้าของลิขสิทธิ์หรือมีสิทธินำมาจำหน่าย',
  feeAgreement: 'ยอมรับการหักค่าธรรมเนียมและรอบการโอนเงิน',
  pdpaAccepted: 'รับทราบและยอมรับการประมวลผลข้อมูลส่วนบุคคล (PDPA)',
};

const initialAgreementRead: Record<AgreementKey, boolean> = {
  sellerAgreement: false,
  copyrightConfirmed: false,
  feeAgreement: false,
  pdpaAccepted: false,
};

const SellerSetupSchema = z
  .object({
    displayName: z.string().trim().min(2, { error: 'กรุณากรอกชื่อร้านอย่างน้อย 2 ตัวอักษร' }),
    displayNameEn: z.string().trim(),
    slug: z.string().trim().min(3, { error: 'Slug ต้องมีอย่างน้อย 3 ตัวอักษร' }),
    bio: z.string().trim(),
    sellerType: z.enum(SELLER_TYPE_VALUES, { error: 'กรุณาเลือกประเภทผู้ขาย' }),
    sellerName: z.string().trim().min(3, { error: 'กรุณากรอกชื่อ-นามสกุล' }),
    phone: z
      .string()
      .trim()
      .regex(/^\d{10}$/, { error: 'กรุณากรอกเบอร์โทรเป็นตัวเลข 10 หลัก' }),
    contactEmail: z.email({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' }),
    nationalTaxId: z.string().trim(),
    companyName: z.string().trim(),
    companyRegistrationNo: z.string().trim(),
    companyTaxId: z.string().trim(),
    businessAddress: z.string().trim(),
    bankCode: z.string().trim(),
    bankName: z.string().trim().min(1, { error: 'กรุณาเลือกธนาคาร' }),
    accountNumber: z
      .string()
      .trim()
      .refine((value) => value.replace(/\D/g, '').length >= 6, {
        error: 'กรุณากรอกเลขบัญชีให้ถูกต้อง',
      }),
    accountName: z.string().trim().min(2, { error: 'กรุณากรอกชื่อบัญชี' }),
    promptpayId: z.string().trim(),
    sellerAgreement: z
      .boolean()
      .refine((value) => value, { error: 'กรุณายอมรับข้อตกลงการเป็นผู้ขาย' }),
    copyrightConfirmed: z
      .boolean()
      .refine((value) => value, { error: 'กรุณายืนยันความเป็นเจ้าของลิขสิทธิ์' }),
    feeAgreement: z.boolean().refine((value) => value, { error: 'กรุณายอมรับการหักค่าธรรมเนียม' }),
    pdpaAccepted: z.boolean().refine((value) => value, { error: 'กรุณายอมรับนโยบาย PDPA' }),
  })
  .superRefine((values, context) => {
    if (values.sellerType !== 'company') return;
    if (values.companyName.trim().length < 2) {
      context.addIssue({ code: 'custom', path: ['companyName'], message: 'กรุณากรอกชื่อบริษัท' });
    }
    if (values.companyRegistrationNo.replace(/\D/g, '').length < 10) {
      context.addIssue({
        code: 'custom',
        path: ['companyRegistrationNo'],
        message: 'กรุณากรอกเลขนิติบุคคลให้ครบ 10 หลัก',
      });
    }
  });

type SellerSetupSchemaType = z.infer<typeof SellerSetupSchema>;

const initialForm: SellerSetupSchemaType = {
  displayName: '',
  displayNameEn: '',
  slug: '',
  bio: '',
  sellerType: 'individual',
  sellerName: '',
  phone: '',
  contactEmail: '',
  nationalTaxId: '',
  companyName: '',
  companyRegistrationNo: '',
  companyTaxId: '',
  businessAddress: '',
  bankCode: '',
  bankName: '',
  accountNumber: '',
  accountName: '',
  promptpayId: '',
  sellerAgreement: false,
  copyrightConfirmed: false,
  feeAgreement: false,
  pdpaAccepted: false,
};

// Fields validated (via trigger) before advancing from each wizard step;
// step 3 (documents) and the agreement checkboxes are validated separately.
const STEP_FIELDS: FieldPath<SellerSetupSchemaType>[][] = [
  ['displayName', 'slug'],
  ['sellerName', 'phone', 'contactEmail', 'companyName', 'companyRegistrationNo'],
  ['bankName', 'accountName', 'accountNumber'],
  [],
  ['sellerAgreement', 'copyrightConfirmed', 'feeAgreement', 'pdpaAccepted'],
];

const optionalDocument = z.union([z.instanceof(File), z.string()]).nullable();

const SellerDocumentsSchema = z.object({
  storeLogo: optionalDocument,
  storeCover: optionalDocument,
  bankBook: optionalDocument,
  identityCard: optionalDocument,
  companyCertificate: optionalDocument,
  vatCertificate: optionalDocument,
  receiptSignature: optionalDocument,
});

type SellerDocumentsSchemaType = z.infer<typeof SellerDocumentsSchema>;

const initialDocuments: SellerDocumentsSchemaType = {
  storeLogo: null,
  storeCover: null,
  bankBook: null,
  identityCard: null,
  companyCertificate: null,
  vatCertificate: null,
  receiptSignature: null,
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9ก-๙]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isGoogleAvatarUrl(value: string | null | undefined) {
  if (!value) return false;
  try {
    const hostname = new URL(value).hostname;
    return ['googleusercontent.com', 'ggpht.com'].some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

function DigitsField({
  name,
  control,
  onChange,
  helperText,
  ...textFieldProps
}: Omit<TextFieldProps, 'name' | 'value' | 'onChange'> & {
  name: FieldPath<SellerSetupSchemaType>;
  control: Control<SellerSetupSchemaType>;
  onChange?: (value: string) => void;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState: { error } }) => (
        <TextField
          {...field}
          fullWidth
          error={!!error}
          helperText={error?.message ?? helperText}
          onChange={(event) => {
            const digitsOnly = event.target.value.replace(/\D/g, '');
            field.onChange(digitsOnly);
            onChange?.(digitsOnly);
          }}
          {...textFieldProps}
        />
      )}
    />
  );
}

export function MarketplaceSellerSetupView({ mode = 'setup' }: { mode?: 'setup' | 'edit' }) {
  const router = useRouter();
  const settings = useSettingsContext();
  const searchParams = useSearchParams();
  const targetSellerId = mode === 'edit' ? searchParams.get('sellerId') : null;
  const { user } = useAuthContext();
  const isSystemStore = user?.role === 'master_admin' || user?.role === 'marketplace_admin';
  const sellerHome = user?.role === 'master_admin' ? paths.marketplace.officialStores : paths.marketplace.seller;
  const [seller, setSeller] = useState<MarketplaceSeller | null>(null);
  const managedSellerId =
    targetSellerId ||
    (user?.role === 'master_admin' && seller?.owner_role === 'master_admin' ? seller.id : null);
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [showPhone, setShowPhone] = useState(false);
  const [showNationalTaxId, setShowNationalTaxId] = useState(false);
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showPromptPayId, setShowPromptPayId] = useState(false);
  const [openAgreement, setOpenAgreement] = useState<Agreement | null>(null);
  const [agreementRead, setAgreementRead] = useState(initialAgreementRead);
  const [legalDocuments, setLegalDocuments] = useState<MarketplaceLegalDocument[]>([]);
  const methods = useForm<SellerSetupSchemaType>({
    resolver: zodResolver(SellerSetupSchema),
    defaultValues: initialForm,
  });
  const { control, reset, trigger, setValue, getValues, handleSubmit } = methods;
  const form = useWatch({ control }) as SellerSetupSchemaType;
  const documentsMethods = useForm<SellerDocumentsSchemaType>({
    resolver: zodResolver(SellerDocumentsSchema),
    defaultValues: initialDocuments,
  });
  const { reset: resetDocuments } = documentsMethods;
  const agreements = legalDocuments.flatMap<Agreement>((document) => {
    const key = SELLER_AGREEMENT_KEYS[document.document_type as keyof typeof SELLER_AGREEMENT_KEYS];
    return key ? [{ key, documentType: document.document_type }] : [];
  });
  const missingAgreementTypes = Object.keys(SELLER_AGREEMENT_KEYS).filter(
    (documentType) => !legalDocuments.some((document) => document.document_type === documentType)
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/marketplace/legal-documents', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message ?? 'โหลดเอกสารข้อตกลงไม่สำเร็จ');
        setLegalDocuments(result.items ?? []);
      })
      .catch((loadError) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
        setError(loadError instanceof Error ? loadError.message : 'โหลดเอกสารข้อตกลงไม่สำเร็จ');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    getSeller({ edit: mode === 'edit', sellerId: targetSellerId })
      .then(({ seller: current }) => {
        setSeller(current);
        if (!current) {
          reset({
            ...initialForm,
            sellerType: user?.role === 'teacher' ? 'teacher' : 'individual',
            contactEmail: user?.email?.trim() || '',
          });
          resetDocuments(initialDocuments);
          return;
        }
        const requestedStep = Number(searchParams.get('step'));
        setActiveStep(
          Number.isInteger(requestedStep) && requestedStep >= 1 && requestedStep <= 5
            ? requestedStep - 1
            : Math.max(0, Math.min(4, (current.wizard_step ?? 1) - 1))
        );
        reset({
          displayName: current.display_name ?? '',
          displayNameEn: current.display_name_en ?? '',
          slug: current.slug ?? '',
          bio: current.bio ?? '',
          sellerType: current.seller_type,
          sellerName: current.seller_name ?? '',
          phone: current.phone ?? '',
          contactEmail: current.contact_email?.trim() || user?.email?.trim() || '',
          nationalTaxId: current.national_tax_id ?? '',
          companyName: current.company_name ?? '',
          companyRegistrationNo: current.company_registration_no ?? '',
          companyTaxId: current.company_tax_id ?? '',
          businessAddress: current.business_address ?? '',
          bankCode: current.payout_account?.bank_code ?? '',
          bankName: current.payout_account?.bank_name ?? '',
          accountNumber: current.payout_account?.account_number ?? '',
          accountName: current.payout_account?.account_name ?? '',
          promptpayId: current.payout_account?.promptpay_id ?? '',
          sellerAgreement: Boolean(current.seller_agreement_accepted_at),
          copyrightConfirmed: Boolean(current.copyright_confirmed_at),
          feeAgreement: Boolean(current.fee_agreement_accepted_at),
          pdpaAccepted: Boolean(current.pdpa_accepted_at),
        });
        setAgreementRead({
          sellerAgreement: Boolean(current.seller_agreement_accepted_at),
          copyrightConfirmed: Boolean(current.copyright_confirmed_at),
          feeAgreement: Boolean(current.fee_agreement_accepted_at),
          pdpaAccepted: Boolean(current.pdpa_accepted_at),
        });
      })
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false));
  }, [mode, searchParams, targetSellerId, user?.email, user?.role, reset, resetDocuments]);

  const save = async (
    action: 'save_draft' | 'submit',
    step = activeStep + 1,
    showSuccessMessage = true
  ) => {
    setSaving(true);
    setError('');
    try {
      const result = await saveSeller({
        ...getValues(),
        action,
        wizardStep: step,
        ...(managedSellerId && { sellerId: managedSellerId }),
      });
      setSeller(result.seller);
      if (showSuccessMessage) toast.success(result.message);
      if (mode === 'edit') router.refresh();
      return result.seller;
    } catch (saveError) {
      const saveErrorMessage =
        saveError instanceof Error ? saveError.message : 'บันทึกข้อมูลไม่สำเร็จ';
      setError(saveErrorMessage);
      toast.error(saveErrorMessage);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const next = async () => {
    const fields = STEP_FIELDS[activeStep];
    const fieldsValid = fields.length ? await trigger(fields) : true;
    if (!fieldsValid || !isStepComplete(activeStep)) {
      setError('กรุณากรอกข้อมูลที่จำเป็นและอัปโหลดเอกสารให้ครบ');
      return;
    }
    const saved = await save('save_draft', Math.min(5, activeStep + 2));
    if (saved) {
      setActiveStep((step) => Math.min(4, step + 1));
    }
  };

  const upload = async (documentType: string, file?: File) => {
    if (!file) return false;
    let current = seller;
    if (!current) current = await save('save_draft', activeStep + 1, false);
    if (!current) return false;
    setUploading(documentType);
    setError('');
    try {
      const data = new FormData();
      data.set('documentType', documentType);
      if (managedSellerId) data.set('sellerId', managedSellerId);
      data.set('file', file);
      const response = await fetch('/api/marketplace/seller/documents', {
        method: 'POST',
        body: data,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          result?.message ||
            (response.status === 413
              ? 'ไฟล์มีขนาดเกินที่ระบบรับได้ กรุณาลดขนาดไฟล์แล้วลองใหม่'
              : 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง')
        );
      if (!result?.document) throw new Error('ระบบไม่ได้รับข้อมูลไฟล์ กรุณาลองอัปโหลดอีกครั้ง');
      setSeller((value) =>
        value
          ? {
              ...value,
              documents: [
                ...(value.documents ?? []).filter(
                  (document) => document.document_type !== documentType
                ),
                result.document,
              ],
              ...(documentType === 'store_logo' && { logo_url: result.document.url }),
              ...(documentType === 'store_cover' && { cover_url: result.document.url }),
            }
          : value
      );
      toast.success(result.message ?? 'อัปโหลดไฟล์เรียบร้อยแล้ว');
      return result.document.url || true;
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'อัปโหลดไม่สำเร็จ';
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setUploading('');
    }
  };

  const getDocument = (type: string) =>
    seller?.documents?.find((document) => document.document_type === type);
  const hasDocument = (type: string) => Boolean(getDocument(type));
  const googleAvatarUrl = isSystemStore ? null : user?.photoURL || user?.avatar_url || null;
  const defaultStoreLogoUrl = seller?.logo_url || googleAvatarUrl;
  const defaultStoreLogoPreviewUrl = isGoogleAvatarUrl(defaultStoreLogoUrl)
    ? '/api/marketplace/account/avatar'
    : defaultStoreLogoUrl;
  const hasStoreLogo = Boolean(hasDocument('store_logo') || defaultStoreLogoUrl);

  const isStepComplete = (step: number) => {
    if (step === 0) {
      return form.displayName.trim().length >= 2 && form.slug.length >= 3;
    }
    if (step === 1) {
      return (
        form.sellerName.trim().length >= 3 &&
        /^\d{10}$/.test(form.phone) &&
        form.contactEmail.includes('@') &&
        (form.sellerType !== 'company' ||
          (form.companyName.trim().length >= 2 &&
            form.companyRegistrationNo.replace(/\D/g, '').length >= 10))
      );
    }
    if (step === 2) {
      return (
        Boolean(form.bankCode && form.bankName) &&
        form.accountName.trim().length >= 2 &&
        form.accountNumber.replace(/\D/g, '').length >= 6
      );
    }
    if (step === 3) return isStepComplete(2);
    return (
      form.sellerAgreement &&
      form.copyrightConfirmed &&
      form.feeAgreement &&
      form.pdpaAccepted &&
      Object.values(agreementRead).every(Boolean)
    );
  };

  const submit = handleSubmit(
    async () => {
      if (!isStepComplete(2) || !Object.values(agreementRead).every(Boolean)) {
        setError('กรุณาอ่านและยอมรับข้อตกลงทั้ง 4 ข้อให้ครบ');
        return;
      }
      const result = await save('submit', 5);
      if (result) {
        router.push(sellerHome);
        router.refresh();
      }
    },
    () => {
      setError('กรุณากรอกข้อมูลที่จำเป็นและยอมรับข้อตกลงทั้ง 4 ข้อ');
    }
  );

  const theme = useTheme();

  if (loading) {
    return <SplashScreen />;
  }

  const fixedActionsSx = {
    position: 'fixed',
    left: {
      xs: 0,
      lg:
        settings.state.navLayout === 'horizontal'
          ? 0
          : settings.state.navLayout === 'mini'
            ? 'var(--layout-nav-mini-width)'
            : 'var(--layout-nav-vertical-width)',
    },
    right: 0,
    bottom: {
      xs: 'calc(var(--dashboard-bottom-nav-height, 66px) + env(safe-area-inset-bottom, 0px))',
      lg: 0,
    },
    zIndex: 1100,
    px: { xs: 2, sm: 3 },
    py: 1.5,
    bgcolor: 'background.paper',
    borderTop: '1px solid',
    borderColor: 'divider',
    boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.06)',
    '& .MuiButton-root': { minHeight: 44 },
  } as const;

  const isOfficialStoreEdit = mode === 'edit' && sellerHome === paths.marketplace.officialStores;
  const backToSeller = isOfficialStoreEdit ? (
    <Tooltip title="กลับไปร้านค้าทางการ">
      <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0 }}>
        <IconButton
          component={RouterLink}
          href={sellerHome}
          aria-label="กลับไปร้านค้าทางการ"
          color="inherit"
          disabled={saving || Boolean(uploading)}
          sx={{ width: 44, height: 44 }}
        >
          <RiArrowLeftLine size={22} />
        </IconButton>
      </Box>
    </Tooltip>
  ) : mode === 'edit' ? (
      <Button
        component={RouterLink}
        href={sellerHome}
        color="inherit"
        startIcon={<RiArrowLeftLine />}
        disabled={saving || Boolean(uploading)}
        sx={{ mb: 2, minHeight: 44 }}
      >
        กลับไปภาพรวมร้านค้า
      </Button>
    ) : null;

  if (isSystemStore && mode === 'edit' && !seller) {
    return (
      <Container maxWidth={false} sx={{ py: 3 }}>
        <Box sx={{ mb: 2 }}>{backToSeller}</Box>
        <Alert severity="error">{error || 'ไม่พบร้านทางการที่มีสิทธิ์แก้ไข'}</Alert>
      </Container>
    );
  }

  if (isSystemStore) {
    return (
      <Container maxWidth={false} sx={{ pt: { xs: 3, md: 4 }, pb: 14 }}>
        {!isOfficialStoreEdit && backToSeller}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          justifyContent="space-between"
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Stack direction="row" spacing={2} alignItems="center">
            {isOfficialStoreEdit && backToSeller}
            <Avatar
              src={defaultStoreLogoPreviewUrl || undefined}
              variant="rounded"
              sx={{ width: 64, height: 64, bgcolor: 'primary.lighter', color: 'primary.main' }}
            >
              <RiStore2Line size={30} />
            </Avatar>
            <Box>
              <Typography component="h1" variant="h3">
                {mode === 'edit' ? 'แก้ไขร้านค้าทางการ' : 'ข้อมูลร้านค้าทางการ'}
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                จัดการข้อมูลแบรนด์ บัญชีรับเงิน และข้อมูลสำหรับออกใบเสร็จ
              </Typography>
            </Box>
          </Stack>
          <Chip color="primary" variant="soft" label="ร้านระบบ E-KRU" />
        </Stack>

        {!!error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Alert severity="info" sx={{ mb: 3 }}>
          ร้านเจ้าของระบบเปิดใช้งานอัตโนมัติและไม่ต้องผ่านขั้นตอนสมัครผู้ขาย
        </Alert>

        <Stack
          component="nav"
          aria-label="หมวดข้อมูลร้านค้า"
          direction="row"
          spacing={1}
          sx={{ mb: 3, overflowX: 'auto', pb: 0.5 }}
        >
          {[
            ['store-info', '1. หน้าร้าน'],
            ['store-brand', '2. รูปภาพ'],
            ['store-payout', '3. บัญชีรับเงิน'],
            ['store-receipt', '4. ใบเสร็จ'],
          ].map(([id, label]) => (
            <Button key={id} href={`#${id}`} variant="outlined" size="small" sx={{ flexShrink: 0 }}>
              {label}
            </Button>
          ))}
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gap: 3,
            alignItems: 'start',
            gridTemplateColumns: 'minmax(0, 1fr)',
          }}
        >
          <Stack spacing={3}>
            <Card
              id="store-info"
              variant="outlined"
              sx={{ p: { xs: 2.5, md: 3.5 }, borderRadius: 3, scrollMarginTop: 100 }}
            >
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    variant="rounded"
                    sx={{
                      width: 40,
                      height: 40,
                      bgcolor: 'primary.lighter',
                      color: 'primary.main',
                    }}
                  >
                    <RiStore2Line size={22} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">1. ข้อมูลหน้าร้าน</Typography>
                    <Typography variant="body2" color="text.secondary">
                      ข้อมูลที่ลูกค้าจะเห็นบนหน้าร้านและสินค้า
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                  <Controller
                    name="displayName"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        required
                        fullWidth
                        label="ชื่อร้านค้าทางการ"
                        autoComplete="off"
                        slotProps={{ htmlInput: { maxLength: 120 } }}
                      />
                    )}
                  />
                  <Controller
                    name="displayNameEn"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        fullWidth
                        label="ชื่อร้านค้า (ภาษาอังกฤษ)"
                        autoComplete="off"
                        slotProps={{ htmlInput: { maxLength: 120 } }}
                      />
                    )}
                  />
                </Stack>
                <Controller
                  name="contactEmail"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      type="email"
                      label="อีเมลติดต่อ"
                      autoComplete="off"
                    />
                  )}
                />
                <Controller
                  name="bio"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      multiline
                      minRows={4}
                      label="คำอธิบายร้าน"
                      autoComplete="off"
                    />
                  )}
                />
              </Stack>
            </Card>

            <Card
              id="store-brand"
              variant="outlined"
              sx={{ p: { xs: 2.5, md: 3.5 }, borderRadius: 3, scrollMarginTop: 100 }}
            >
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    variant="rounded"
                    sx={{ width: 40, height: 40, bgcolor: 'info.lighter', color: 'info.main' }}
                  >
                    <RiImageLine size={22} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">2. รูปภาพและแบรนด์</Typography>
                    <Typography variant="body2" color="text.secondary">
                      โลโก้และภาพปกที่แสดงในส่วนต่าง ๆ ของ Marketplace
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
                  <Box sx={{ width: { xs: 1, md: '36%' } }}>
                    <DocumentUploadField
                      sellerId={managedSellerId}
                      methods={documentsMethods}
                      name="storeLogo"
                      label="รูปโปรไฟล์ร้าน (โลโก้) (ไม่บังคับ)"
                      done={hasStoreLogo}
                      document={getDocument('store_logo')}
                      currentUrl={defaultStoreLogoPreviewUrl}
                      loading={uploading === 'store_logo'}
                      accept={SELLER_ASSET_UPLOAD_ACCEPT}
                      previewAspectRatio="1 / 1"
                      maxSizeMb={SELLER_ASSET_UPLOAD_MAX_MB}
                      onFile={(file) => upload('store_logo', file)}
                    />
                  </Box>
                  <Box sx={{ flex: 1, width: 1 }}>
                    <DocumentUploadField
                      sellerId={managedSellerId}
                      methods={documentsMethods}
                      name="storeCover"
                      label="ภาพปกร้าน (ไม่บังคับ)"
                      done={Boolean(seller?.cover_url || hasDocument('store_cover'))}
                      document={getDocument('store_cover')}
                      currentUrl={seller?.cover_url}
                      loading={uploading === 'store_cover'}
                      accept={SELLER_ASSET_UPLOAD_ACCEPT}
                      previewAspectRatio="16 / 6"
                      maxSizeMb={SELLER_ASSET_UPLOAD_MAX_MB}
                      onFile={(file) => upload('store_cover', file)}
                    />
                  </Box>
                </Stack>
              </Stack>
            </Card>
          </Stack>

          <Stack spacing={3}>
            <Card
              id="store-payout"
              variant="outlined"
              sx={{ p: { xs: 2.5, md: 3.5 }, borderRadius: 3, scrollMarginTop: 100 }}
            >
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    variant="rounded"
                    sx={{
                      width: 40,
                      height: 40,
                      bgcolor: 'success.lighter',
                      color: 'success.main',
                    }}
                  >
                    <RiBankLine size={22} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">3. บัญชีรับเงิน</Typography>
                    <Typography variant="body2" color="text.secondary">
                      บัญชีปลายทางสำหรับรับยอดขายร้าน E-KRU
                    </Typography>
                  </Box>
                </Stack>
                <Alert severity="warning">กรุณาตรวจสอบข้อมูลบัญชีให้ถูกต้องก่อนบันทึก</Alert>
                <Controller
                  name="accountName"
                  control={control}
                  render={({ field, fieldState: { error: fieldError } }) => (
                    <TextField
                      {...field}
                      required
                      fullWidth
                      label="ชื่อบัญชีรับเงิน"
                      autoComplete="off"
                      error={!!fieldError}
                      helperText={fieldError?.message}
                    />
                  )}
                />
                <Controller
                  name="bankCode"
                  control={control}
                  render={({ field, fieldState: { error: fieldError } }) => (
                    <ThaiBankAutocomplete
                      required
                      value={field.value || form.bankName}
                      error={!!fieldError}
                      helperText={fieldError?.message ?? 'เลือกธนาคารสำหรับรับยอดขายของร้านระบบ'}
                      onChange={(bank) => {
                        field.onChange(bank?.code ?? '');
                        setValue('bankName', bank?.name ?? '', { shouldValidate: true });
                      }}
                    />
                  )}
                />
                <DigitsField
                  required
                  name="accountNumber"
                  control={control}
                  type={showAccountNumber ? 'text' : 'password'}
                  label="เลขบัญชีรับเงิน"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            edge="end"
                            aria-label={showAccountNumber ? 'ซ่อนเลขบัญชี' : 'แสดงเลขบัญชี'}
                            onClick={() => setShowAccountNumber((current) => !current)}
                          >
                            {showAccountNumber ? <RiEyeOffLine /> : <RiEyeLine />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                    htmlInput: { inputMode: 'numeric', autoComplete: 'new-password' },
                  }}
                />
                <DigitsField
                  name="promptpayId"
                  control={control}
                  type={showPromptPayId ? 'text' : 'password'}
                  label="PromptPay (ถ้ามี)"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            edge="end"
                            aria-label={showPromptPayId ? 'ซ่อน PromptPay' : 'แสดง PromptPay'}
                            onClick={() => setShowPromptPayId((current) => !current)}
                          >
                            {showPromptPayId ? <RiEyeOffLine /> : <RiEyeLine />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                    htmlInput: { inputMode: 'numeric', autoComplete: 'new-password' },
                  }}
                />
                <Box
                  sx={{
                    p: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 2,
                    bgcolor: 'background.neutral',
                  }}
                >
                  <Typography variant="subtitle2">ตัวอย่างข้อมูลที่ผู้ดูแลจะตรวจสอบ</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    ชื่อธนาคาร · ชื่อเจ้าของบัญชี · เลขบัญชี และความตรงกันกับหน้าสมุดบัญชี
                  </Typography>
                  <Typography
                    variant="caption"
                    color="primary.main"
                    sx={{ mt: 1, display: 'block' }}
                  >
                    หลังอัปโหลด สามารถกด “ดูตัวอย่าง” เพื่อตรวจเอกสารก่อนบันทึกได้
                  </Typography>
                </Box>
                <DocumentUploadField
                  sellerId={managedSellerId}
                  methods={documentsMethods}
                  name="bankBook"
                  label="หน้าสมุดบัญชี (ไม่บังคับ)"
                  recommendation="อัปโหลดหน้าที่เห็นชื่อธนาคาร ชื่อบัญชี และเลขบัญชีชัดเจน ผู้ดูแลจะใช้เอกสารนี้ตรวจสอบบัญชีรับเงิน"
                  done={hasDocument('bank_book')}
                  document={getDocument('bank_book')}
                  loading={uploading === 'bank_book'}
                  maxSizeMb={5}
                  storedMaxSizeMb={2}
                  onFile={(file) => upload('bank_book', file)}
                />
              </Stack>
            </Card>

            <Card
              id="store-receipt"
              variant="outlined"
              sx={{ p: { xs: 2.5, md: 3.5 }, borderRadius: 3, scrollMarginTop: 100 }}
            >
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    variant="rounded"
                    sx={{
                      width: 40,
                      height: 40,
                      bgcolor: 'warning.lighter',
                      color: 'warning.main',
                    }}
                  >
                    <RiFileShield2Line size={22} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">4. ข้อมูลออกใบเสร็จ</Typography>
                    <Typography variant="body2" color="text.secondary">
                      ข้อมูลผู้รับเงินที่แสดงบนเอกสารของระบบ
                    </Typography>
                  </Box>
                </Stack>
                <Controller
                  name="companyName"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      required
                      fullWidth
                      label="ชื่อผู้ออกใบเสร็จ / ชื่อบริษัท"
                      autoComplete="off"
                    />
                  )}
                />
                <DigitsField
                  required
                  name="companyTaxId"
                  control={control}
                  label="เลขประจำตัวผู้เสียภาษี"
                  slotProps={{
                    htmlInput: { inputMode: 'numeric', maxLength: 13, autoComplete: 'off' },
                  }}
                />
                <Controller
                  name="businessAddress"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      required
                      fullWidth
                      multiline
                      minRows={3}
                      label="ที่อยู่ผู้ออกใบเสร็จ"
                      autoComplete="off"
                    />
                  )}
                />
                <DocumentUploadField
                  sellerId={managedSellerId}
                  methods={documentsMethods}
                  name="receiptSignature"
                  label="ลายเซ็นอิเล็กทรอนิกส์"
                  done={hasDocument('receipt_signature')}
                  document={getDocument('receipt_signature')}
                  loading={uploading === 'receipt_signature'}
                  accept="image/png,image/jpeg"
                  maxSizeMb={2}
                  onFile={(file) => upload('receipt_signature', file)}
                />
                <Typography variant="caption" color="text.secondary">
                  ลายเซ็นจะแสดงในช่องผู้รับเงิน แนะนำไฟล์ PNG พื้นหลังโปร่งใส
                </Typography>
              </Stack>
            </Card>
          </Stack>
        </Box>

        <Box component="nav" aria-label="บันทึกข้อมูลร้านค้า" sx={{ ...fixedActionsSx, px: 0 }}>
          <Container
            maxWidth={false}
            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
          >
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ display: { xs: 'none', sm: 'block' } }}
            >
              ไฟล์แนบต้องกด “ยืนยันอัปโหลด” ในแต่ละช่องก่อนบันทึก
            </Typography>
            <Button
              size="large"
              variant="contained"
              loading={saving}
              disabled={Boolean(uploading)}
              onClick={() => save('save_draft')}
              sx={{ minWidth: { xs: 1, sm: 220 } }}
            >
              บันทึกข้อมูลร้าน
            </Button>
          </Container>
        </Box>
      </Container>
    );
  }

  const activeStepMeta = STEPS[activeStep];
  const ActiveStepIcon = activeStepMeta.icon;
  const maxVisitedStep = Math.max(
    activeStep,
    Math.max(0, Math.min(STEPS.length - 1, (seller?.wizard_step ?? 1) - 1))
  );
  const profileScore = getSellerProfileCompletion({
    display_name: form.displayName.trim(),
    bio: form.bio.trim(),
    logo_url: seller?.logo_url,
    cover_url: seller?.cover_url,
    seller_name: form.sellerName.trim(),
    phone: form.phone.trim(),
    contact_email: form.contactEmail.trim(),
    has_payout_account: isStepComplete(2),
    has_agreements: isStepComplete(4),
    documents: seller?.documents,
  });
  const verified = isSellerProfileVerified(profileScore);
  const VerifyIcon = verified ? RiVerifiedBadgeFill : RiVerifiedBadgeLine;
  const verificationLabel = verified
    ? `โปรไฟล์ปัจจุบันผ่านเกณฑ์ ${profileScore}%`
    : `โปรไฟล์ปัจจุบันครบ ${profileScore}% ต้องครบอย่างน้อย ${VERIFIED_SELLER_COMPLETION_THRESHOLD}% เพื่อรับเครื่องหมายยืนยัน`;
  const completedCount = STEPS.filter((_, index) => isStepComplete(index)).length;
  const storeReadiness =
    seller?.status === 'active'
      ? { label: 'พร้อมขาย', color: 'success' as const }
      : seller?.status === 'rejected'
        ? { label: 'ต้องแก้ไขข้อมูล', color: 'error' as const }
        : seller?.status === 'pending' || completedCount === STEPS.length
          ? { label: 'รอตรวจสอบ', color: 'warning' as const }
          : { label: 'ข้อมูลไม่ครบ', color: 'default' as const };

  const completionStyles = getSellerCompletionStyles(theme, profileScore, storeReadiness.color === 'warning');

  return (
    <FormProvider {...methods}>
      <Container
        maxWidth={false}
        sx={{
          pt: { xs: 2, sm: 3 },
          pb: { xs: 22, sm: 14 },
          px: { xs: 2, sm: 3 },
          '& .MuiInputBase-input': { fontSize: { xs: 16, sm: 'inherit' } },
          '& .MuiButton-root': { minHeight: { xs: 44, sm: 36 } },
        }}
      >
        {backToSeller}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'flex-end' }}
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Typography
              component="h1"
              variant="h3"
              sx={{ fontSize: { xs: 22, sm: 32 }, fontWeight: { xs: 600, sm: 700 } }}
            >
              {mode === 'edit' ? 'แก้ไขข้อมูลร้านค้า' : 'สมัครเปิดร้าน E-KRU Marketplace'}
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ mt: 0.5, fontSize: { xs: 13, sm: 16 }, lineHeight: 1.6 }}
            >
              {mode === 'edit'
                ? 'ตรวจสอบและแก้ไขข้อมูลร้าน บัญชีรับเงิน เอกสาร และข้อตกลง'
                : 'บันทึกร่างได้ทุกขั้น และส่งให้ผู้ดูแลตรวจสอบเมื่อข้อมูลครบ'}
            </Typography>
          </Box>
          <Stack
            direction="row"
            alignItems="center"
            spacing={1.5}
            sx={{ width: { xs: 1, md: 320 }, flexShrink: 0 }}
          >
            <Tooltip title={verificationLabel} arrow enterTouchDelay={0}>
              <IconButton
                type="button"
                aria-label={verificationLabel}
                sx={{ p: 0, color: verified ? 'primary.main' : 'text.disabled' }}
              >
                <VerifyIcon size={56} />
              </IconButton>
            </Tooltip>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1 }}
              >
                <Typography variant="h5" sx={{ ...completionStyles.badge, fontWeight: 700, lineHeight: 1.2 }}>
                  {profileScore}%
                </Typography>
                <Chip
                  size="small"
                  variant="soft"
                  color={storeReadiness.color}
                  label={storeReadiness.label}
                />
              </Stack>
              <LinearProgress
                variant="determinate"
                aria-label="ความครบถ้วนของโปรไฟล์"
                value={profileScore}
                sx={{ ...completionStyles.bar, height: { xs: 5, sm: 8 } }}
              />
              <Stack direction="row" justifyContent="space-between" flexWrap="wrap" sx={{ mt: 0.75 }}>
                <Typography variant="caption" color="text.secondary">
                  ความครบถ้วนของโปรไฟล์
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                  {completedCount}/{STEPS.length} ขั้นตอน
                </Typography>
              </Stack>
            </Box>
          </Stack>
        </Stack>

        <Accordion
          disableGutters
          sx={{
            mb: { xs: 2, sm: 3 },
            boxShadow: 'none',
            borderRadius: { xs: 2, sm: 3 },
            border: '1px solid',
            borderColor: { xs: 'divider', sm: 'primary.light' },
            bgcolor: 'primary.lighter',
            overflow: 'hidden',
            px: { xs: 0, sm: 2 },
            '&::before': { display: 'none' },
            '&.Mui-expanded': { m: 0, mb: { xs: 2, sm: 3 } },
          }}
        >
          <AccordionSummary
            expandIcon={<RiArrowRightLine size={18} style={{ transform: 'rotate(90deg)' }} />}
            aria-controls="seller-data-protection-content"
            id="seller-data-protection-header"
            sx={{
              px: { xs: 2, md: 2.5 },
              minHeight: { xs: 56, sm: 84 },
              '&.Mui-expanded': { minHeight: { xs: 56, sm: 84 } },
              '& .MuiAccordionSummary-content': { my: 1.5 },
              '& .MuiAccordionSummary-content.Mui-expanded': { my: 1.5 },
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar
                variant="rounded"
                sx={{ color: 'primary.main', bgcolor: 'background.paper', flexShrink: 0 }}
              >
                <RiShieldCheckLine size={24} />
              </Avatar>
              <Box>
                <Typography
                  variant="h6"
                  sx={{ fontSize: { xs: 13, sm: 18 }, fontWeight: { xs: 500, sm: 600 } }}
                >
                  ข้อมูลของคุณได้รับการปกป้อง
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5, display: { xs: 'none', sm: 'block' } }}
                >
                  เราขอเฉพาะข้อมูลที่จำเป็นสำหรับยืนยันผู้ขาย ออกเอกสาร และโอนรายได้ให้ถูกบัญชี
                </Typography>
              </Box>
            </Stack>
          </AccordionSummary>

          <AccordionDetails
            id="seller-data-protection-content"
            sx={{
              px: { xs: 1.5, md: 2.5 },
              pt: 0,
              pb: { xs: 1.5, sm: 2.5 },
              '& .MuiAlert-message': { fontSize: { xs: 12, sm: 14 }, lineHeight: 1.6 },
            }}
          >
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ display: { xs: 'block', sm: 'none' }, mb: 1.5, fontSize: 12, lineHeight: 1.6 }}
            >
              เราขอเฉพาะข้อมูลที่จำเป็นสำหรับยืนยันผู้ขาย ออกเอกสาร และโอนรายได้ให้ถูกบัญชี
            </Typography>
            <Stack spacing={{ xs: 1.5, sm: 2.5 }}>
              <Box
                sx={{
                  gap: { xs: 1, sm: 2 },
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
                }}
              >
                <TrustItem
                  icon={<RiFileShield2Line size={20} />}
                  title="จำกัดผู้เข้าถึง"
                  description="เอกสารเปิดได้เฉพาะเจ้าของร้านและผู้ดูแล Marketplace ที่ได้รับสิทธิ"
                />
                <TrustItem
                  icon={<RiLockPasswordLine size={20} />}
                  title="ปกป้องข้อมูลสำคัญ"
                  description="ข้อมูลบัญชีรับเงินถูกเข้ารหัส และเลขผู้เสียภาษีที่ผู้ดูแลเห็นจะถูกปิดบัง"
                />
                <TrustItem
                  icon={<RiBankLine size={20} />}
                  title="ใช้ตามวัตถุประสงค์"
                  description="ใช้เพื่อตรวจสอบร้าน ออกใบเสร็จ และจ่ายรายได้จากยอดขายเท่านั้น"
                />
              </Box>

              <Alert severity="warning">
                <Typography
                  variant="subtitle2"
                  sx={{ fontSize: { xs: 12, sm: 14 }, fontWeight: 500 }}
                >
                  E-KRU จะไม่ขอข้อมูลลับของธนาคาร
                </Typography>
                <Typography variant="body2" sx={{ fontSize: { xs: 12, sm: 14 }, lineHeight: 1.6 }}>
                  เราจะไม่ขอ OTP, รหัสผ่าน, PIN, CVV หรือให้โอนเงินเพื่อยืนยันตัวตน หากมีผู้ร้องขอ
                  กรุณาหยุดดำเนินการและติดต่อทีมงาน
                </Typography>
              </Alert>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  component={RouterLink}
                  href="/privacy-policy"
                >
                  อ่านนโยบายความเป็นส่วนตัว
                </Button>
                <Button
                  size="small"
                  color="inherit"
                  component={RouterLink}
                  href="/seller-agreement"
                >
                  อ่านข้อตกลงผู้ขาย
                </Button>
              </Stack>
            </Stack>
          </AccordionDetails>
        </Accordion>

        <Card
          variant="outlined"
          sx={{
            p: { xs: 0.75, sm: 1.25 },
            mb: { xs: 2, sm: 3 },
            minWidth: 0,
            borderRadius: { xs: 2, sm: 3 },
            boxShadow: 'none',
          }}
        >
          <Box
            role="group"
            aria-label="ขั้นตอนข้อมูลร้านค้า"
            sx={{
              display: 'grid',
              gap: { xs: 0.5, sm: 1 },
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            }}
          >
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const active = index === activeStep;
              const completed = isStepComplete(index);
              const canOpen =
                (mode === 'edit' || index <= maxVisitedStep) && (index < 3 || isStepComplete(2));

              return (
                <Button
                  key={step.title}
                  type="button"
                  disabled={!canOpen}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => {
                    setError('');
                    setActiveStep(index);
                  }}
                  sx={{
                    p: { xs: 0.75, md: 1.5 },
                    gap: { xs: 0.75, md: 1.25 },
                    flexDirection: { xs: 'column', lg: 'row' },
                    minWidth: 0,
                    borderRadius: 2,
                    textAlign: { xs: 'center', lg: 'left' },
                    justifyContent: 'flex-start',
                    color: active ? 'primary.main' : 'text.primary',
                    bgcolor: active ? 'primary.lighter' : 'transparent',
                    border: '1px solid',
                    borderColor: active ? 'primary.light' : 'transparent',
                    '&:hover': {
                      bgcolor: active ? 'primary.lighter' : 'background.neutral',
                    },
                  }}
                >
                  <Avatar
                    sx={{
                      width: { xs: 30, sm: 38 },
                      height: { xs: 30, sm: 38 },
                      flexShrink: 0,
                      color: completed
                        ? 'success.main'
                        : active
                          ? 'primary.main'
                          : 'text.secondary',
                      bgcolor: completed
                        ? 'success.lighter'
                        : active
                          ? 'background.paper'
                          : 'background.neutral',
                    }}
                  >
                    {completed ? <RiCheckboxCircleLine size={21} /> : <Icon size={20} />}
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="subtitle2"
                      noWrap
                      sx={{
                        color: 'inherit',
                        lineHeight: 1.4,
                        whiteSpace: 'normal',
                        overflowWrap: 'normal',
                        fontSize: { xs: 11, md: 14 },
                        fontWeight: { xs: 400, md: 600 },
                      }}
                    >
                      <Box component="span" sx={{ display: { xs: 'none', lg: 'inline' } }}>
                        {index + 1}. {step.title}
                      </Box>
                      <Box component="span" sx={{ display: { xs: 'block', lg: 'none' } }}>
                        {step.mobileTitle.map((line) => (
                          <Box
                            component="span"
                            key={line}
                            sx={{ display: 'block', whiteSpace: 'nowrap' }}
                          >
                            {line}
                          </Box>
                        ))}
                      </Box>
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      noWrap
                      sx={{ display: { xs: 'none', lg: 'block' } }}
                    >
                      {completed ? 'ข้อมูลครบแล้ว' : active ? 'กำลังดำเนินการ' : step.description}
                    </Typography>
                  </Box>
                </Button>
              );
            })}
          </Box>
        </Card>
        {!!error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {seller?.status === 'rejected' && (
          <Alert severity="error" sx={{ mb: 2 }}>
            คำขอไม่ผ่าน: {seller.rejection_reason}
          </Alert>
        )}

        <Card
          variant="outlined"
          sx={{
            p: { xs: 2, md: 4 },
            borderRadius: { xs: 2, sm: 3 },
            minWidth: 0,
            boxShadow: 'none',
          }}
        >
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            spacing={2}
            sx={{
              pb: { xs: 2, sm: 2.5 },
              mb: { xs: 2, sm: 3 },
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar variant="rounded" sx={{ color: 'primary.main', bgcolor: 'primary.lighter' }}>
                <ActiveStepIcon />
              </Avatar>
              <Box>
                <Typography
                  variant="overline"
                  color="primary.main"
                  sx={{ fontSize: 11, fontWeight: 400 }}
                >
                  ขั้นตอนที่ {activeStep + 1} จาก {STEPS.length}
                </Typography>
                <Typography variant="h5" sx={{ fontSize: { xs: 18, sm: 20 }, fontWeight: 700 }}>
                  {activeStepMeta.title}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ fontSize: { xs: 12, sm: 14 } }}
                >
                  {activeStepMeta.description}
                </Typography>
              </Box>
            </Stack>
            <Chip
              size="small"
              color={isStepComplete(activeStep) ? 'success' : 'default'}
              variant="soft"
              label={isStepComplete(activeStep) ? 'ข้อมูลครบแล้ว' : 'กำลังกรอก'}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            />
          </Stack>

          {activeStep === 0 && (
            <Stack>
              <Box
                sx={{
                  display: 'grid',
                  gap: { xs: 2.5, md: 3 },
                  alignItems: 'start',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    lg: 'minmax(0, 1fr) minmax(0, 0.8fr)',
                  },
                }}
              >
                <Stack spacing={2.5}>
                  <Box>
                    <Typography variant="subtitle1">รายละเอียดร้านค้า</Typography>
                    <Typography variant="body2" color="text.secondary">
                      ข้อมูลนี้จะแสดงบนหน้าร้านและช่วยให้ลูกค้าค้นหาร้านของคุณได้ง่ายขึ้น
                    </Typography>
                  </Box>
                  <Controller
                    name="displayName"
                    control={control}
                    render={({ field, fieldState: { error: fieldError } }) => (
                      <TextField
                        {...field}
                        required
                        fullWidth
                        label="ชื่อร้าน"
                        autoComplete="off"
                        error={!!fieldError}
                        helperText={fieldError?.message}
                        onChange={(event) => {
                          const prevSlug = getValues('slug');
                          const prevDisplayName = field.value;
                          field.onChange(event.target.value);
                          if (!prevSlug || prevSlug === slugify(prevDisplayName)) {
                            setValue('slug', slugify(event.target.value), { shouldValidate: true });
                          }
                        }}
                      />
                    )}
                  />
                  <Field.Text name="displayNameEn" label="ชื่อร้านภาษาอังกฤษ" />
                  <Field.Text
                    required
                    name="slug"
                    label="Slug URL"
                    onChange={(event) => setValue('slug', slugify(event.target.value))}
                    helperText={`https://e-kru-marketplace.com/store/${form.slug || 'your-store'}`}
                  />
                  <Field.Text name="bio" label="คำอธิบายร้าน" multiline minRows={4} />

                  <Stack spacing={2.5}>
                    <Box>
                      <DocumentUploadField
                        sellerId={managedSellerId}
                        methods={documentsMethods}
                        name="storeCover"
                        label="ภาพหน้าปกร้าน (ไม่บังคับ)"
                        recommendation="แนะนำภาพแนวนอน อัตราส่วน 16:6 เช่น 1600 × 600 px"
                        done={hasDocument('store_cover')}
                        document={getDocument('store_cover')}
                        loading={uploading === 'store_cover'}
                        accept={SELLER_ASSET_UPLOAD_ACCEPT}
                        previewAspectRatio="16 / 6"
                        maxSizeMb={SELLER_ASSET_UPLOAD_MAX_MB}
                        onFile={(file) => upload('store_cover', file)}
                      />
                    </Box>
                  </Stack>
                </Stack>

                <Stack spacing={2.5}>
                  <Box>
                    <Typography variant="subtitle1">รูปภาพร้านค้า</Typography>
                    <Typography variant="body2" color="text.secondary">
                      อัปโหลดโลโก้และภาพหน้าปกให้ลูกค้าจดจำร้านของคุณได้ง่าย
                      {mode === 'edit' && ' รูปใหม่จะแสดงบนหน้าร้านทันทีโดยไม่ต้องรออนุมัติ'}
                    </Typography>
                  </Box>
                  <Box>
                    <DocumentUploadField
                      sellerId={managedSellerId}
                      methods={documentsMethods}
                      name="storeLogo"
                      label="โลโก้ร้าน (ไม่บังคับ)"
                      recommendation="แนะนำภาพสี่เหลี่ยมจัตุรัส อัตราส่วน 1:1 เช่น 800 x 800 px"
                      done={hasStoreLogo}
                      document={getDocument('store_logo')}
                      currentUrl={defaultStoreLogoPreviewUrl}
                      loading={uploading === 'store_logo'}
                      accept={SELLER_ASSET_UPLOAD_ACCEPT}
                      previewAspectRatio="1 / 1"
                      maxSizeMb={SELLER_ASSET_UPLOAD_MAX_MB}
                      onFile={(file) => upload('store_logo', file)}
                    />
                  </Box>
                </Stack>
              </Box>
            </Stack>
          )}
          {activeStep === 1 && (
            <Stack spacing={2.5}>
              <Field.RadioGroup row name="sellerType" options={SELLER_TYPE_OPTIONS} />
              <Field.Text required name="sellerName" label="ชื่อ-นามสกุล" autoComplete="off" />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field, fieldState: { error: fieldError } }) => (
                    <TextField
                      {...field}
                      required
                      fullWidth
                      type={showPhone ? 'text' : 'password'}
                      onChange={(event) =>
                        field.onChange(event.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      label="เบอร์โทร (10 หลัก)"
                      error={!!fieldError}
                      helperText={fieldError?.message}
                      slotProps={{
                        input: {
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                edge="end"
                                aria-label={showPhone ? 'ซ่อนเบอร์โทร' : 'แสดงเบอร์โทร'}
                                onClick={() => setShowPhone((current) => !current)}
                              >
                                {showPhone ? <RiEyeOffLine /> : <RiEyeLine />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        },
                        htmlInput: {
                          inputMode: 'numeric',
                          maxLength: 10,
                          pattern: '[0-9]{10}',
                          autoComplete: 'off',
                        },
                      }}
                    />
                  )}
                />
                <Field.Text
                  required
                  type="email"
                  name="contactEmail"
                  label="Email"
                  autoComplete="email"
                />
              </Stack>
              <Controller
                name="nationalTaxId"
                control={control}
                render={({ field, fieldState: { error: fieldError } }) => (
                  <TextField
                    {...field}
                    fullWidth
                    type={showNationalTaxId ? 'text' : 'password'}
                    label="เลขบัตรประชาชน หรือเลขผู้เสียภาษี"
                    error={!!fieldError}
                    helperText={
                      fieldError?.message ??
                      'ผู้ดูแลจะเห็นเฉพาะ 4 ตัวหน้าและ 4 ตัวท้าย เช่น 1234*****6789'
                    }
                    onChange={(event) => field.onChange(event.target.value.replace(/\D/g, ''))}
                    slotProps={{
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              edge="end"
                              aria-label={
                                showNationalTaxId
                                  ? 'ซ่อนเลขบัตรประชาชนหรือผู้เสียภาษี'
                                  : 'แสดงเลขบัตรประชาชนหรือผู้เสียภาษี'
                              }
                              onClick={() => setShowNationalTaxId((current) => !current)}
                            >
                              {showNationalTaxId ? <RiEyeOffLine /> : <RiEyeLine />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                      htmlInput: {
                        inputMode: 'numeric',
                        maxLength: 13,
                        autoComplete: 'off',
                      },
                    }}
                  />
                )}
              />
              {form.sellerType === 'company' && (
                <>
                  <Field.Text required name="companyName" label="ชื่อบริษัท" autoComplete="off" />
                  <Field.Text
                    required
                    name="companyRegistrationNo"
                    label="เลขนิติบุคคล"
                    autoComplete="off"
                  />
                  <Field.Text name="companyTaxId" label="เลขผู้เสียภาษี" autoComplete="off" />
                </>
              )}
            </Stack>
          )}
          {activeStep === 2 && (
            <Stack spacing={2.5}>
              <Box>
                <Alert severity="warning">
                  <Typography variant="subtitle2">กรุณาตรวจสอบข้อมูลบัญชีให้ถูกต้อง</Typography>
                  <Typography variant="body2">
                    หากชื่อบัญชี เลขบัญชี หรือธนาคารไม่ตรงกัน ระบบจะพักการโอน
                    และนำยอดไปรวมในรอบถัดไปหลังแก้ไขข้อมูลแล้ว
                  </Typography>
                </Alert>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gap: { xs: 2.5, md: 3 },
                  alignItems: 'start',
                  gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(360px, 0.9fr)' },
                }}
              >
                <Stack spacing={2.5}>
                  <Box>
                    <Typography variant="subtitle1">ข้อมูลบัญชีรับเงิน</Typography>
                    <Typography variant="body2" color="text.secondary">
                      กรุณากรอกบัญชีรับเงินให้ครบก่อนส่งข้อมูลร้านค้า
                    </Typography>
                  </Box>
                  <Field.Text required name="accountName" label="ชื่อบัญชี" />
                  <Controller
                    name="bankCode"
                    control={control}
                    render={({ field, fieldState: { error: fieldError } }) => (
                      <ThaiBankAutocomplete
                        required
                        value={field.value || form.bankName}
                        error={!!fieldError}
                        helperText={
                          fieldError?.message ??
                          'เลือกจากรายการเพื่อให้ชื่อและรหัสธนาคารตรงกับไฟล์โอนเงิน'
                        }
                        onChange={(bank) => {
                          field.onChange(bank?.code ?? '');
                          setValue('bankName', bank?.name ?? '', { shouldValidate: true });
                        }}
                      />
                    )}
                  />
                  <DigitsField
                    required
                    name="accountNumber"
                    control={control}
                    type={showAccountNumber ? 'text' : 'password'}
                    label="เลขบัญชี"
                    slotProps={{
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              edge="end"
                              aria-label={showAccountNumber ? 'ซ่อนเลขบัญชี' : 'แสดงเลขบัญชี'}
                              onClick={() => setShowAccountNumber((current) => !current)}
                            >
                              {showAccountNumber ? <RiEyeOffLine /> : <RiEyeLine />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                      htmlInput: { inputMode: 'numeric', autoComplete: 'new-password' },
                    }}
                  />
                  <DigitsField
                    name="promptpayId"
                    control={control}
                    type={showPromptPayId ? 'text' : 'password'}
                    label="PromptPay (ถ้ามี)"
                    slotProps={{
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              edge="end"
                              aria-label={showPromptPayId ? 'ซ่อน PromptPay' : 'แสดง PromptPay'}
                              onClick={() => setShowPromptPayId((current) => !current)}
                            >
                              {showPromptPayId ? <RiEyeOffLine /> : <RiEyeLine />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                      htmlInput: { inputMode: 'numeric', autoComplete: 'new-password' },
                    }}
                  />

                  <Alert severity="info">
                    <Typography variant="subtitle2">
                      แนะนำ: บัญชีกสิกรไทยที่ผูกกับ K PLUS
                    </Typography>
                    <Typography variant="body2">
                      ช่วยให้ตรวจสอบเงินเข้าและรับการแจ้งเตือนได้สะดวก แต่ไม่บังคับ
                      ผู้ขายสามารถเลือกบัญชีธนาคารอื่นได้ตามปกติ
                    </Typography>
                  </Alert>
                </Stack>

                <Stack spacing={2.5}>
                  <Box>
                    <Typography variant="subtitle1">เอกสารยืนยันบัญชี</Typography>
                    <Typography variant="body2" color="text.secondary">
                      ชื่อและเลขบัญชีในเอกสารต้องตรงกับข้อมูลที่กรอก
                    </Typography>
                  </Box>
                  <DocumentUploadField
                    sellerId={managedSellerId}
                    methods={documentsMethods}
                    name="bankBook"
                    label="หน้าสมุดบัญชี (ไม่บังคับ)"
                    recommendation="ผู้ดูแลจะเห็นชื่อธนาคาร ชื่อบัญชี และเลขบัญชีเพื่อเปรียบเทียบกับข้อมูลรับเงิน กดดูตัวอย่างเพื่อตรวจก่อนส่งได้"
                    done={hasDocument('bank_book')}
                    document={getDocument('bank_book')}
                    loading={uploading === 'bank_book'}
                    maxSizeMb={5}
                    storedMaxSizeMb={2}
                    onFile={(file) => upload('bank_book', file)}
                  />
                </Stack>
              </Box>
            </Stack>
          )}
          {activeStep === 3 && (
            <Stack spacing={2.5}>
              <Box
                sx={{
                  display: 'grid',
                  gap: 2,
                  alignItems: 'stretch',
                  gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                }}
              >
                <DocumentUploadField
                  sellerId={managedSellerId}
                  methods={documentsMethods}
                  name="identityCard"
                  samplePreviewUrl="/assets/examples/identity-document.svg"
                  label="บัตรประชาชน หรือสำเนาบัตรประชาชน (ไม่บังคับ)"
                  done={hasDocument('identity_card')}
                  document={getDocument('identity_card')}
                  loading={uploading === 'identity_card'}
                  storedMaxSizeMb={2}
                  onFile={(file) => upload('identity_card', file)}
                />
                <DocumentUploadField
                  sellerId={managedSellerId}
                  methods={documentsMethods}
                  name="companyCertificate"
                  label="หนังสือรับรองบริษัท (ถ้ามี)"
                  recommendation="เอกสารนี้ไม่จำเป็น สามารถเว้นว่างได้"
                  done={hasDocument('company_certificate')}
                  document={getDocument('company_certificate')}
                  loading={uploading === 'company_certificate'}
                  storedMaxSizeMb={2}
                  onFile={(file) => upload('company_certificate', file)}
                />
                <DocumentUploadField
                  sellerId={managedSellerId}
                  methods={documentsMethods}
                  name="vatCertificate"
                  label="ภ.พ.20 (ถ้ามี)"
                  recommendation="เอกสารนี้ไม่จำเป็น สามารถเว้นว่างได้"
                  done={hasDocument('vat_certificate')}
                  document={getDocument('vat_certificate')}
                  loading={uploading === 'vat_certificate'}
                  storedMaxSizeMb={2}
                  onFile={(file) => upload('vat_certificate', file)}
                />
              </Box>
            </Stack>
          )}
          {activeStep === 4 && (
            <Stack spacing={2}>
              {/* <Alert severity="info">
              ข้อตกลงและนโยบายฉบับล่าสุดที่ระบบเผยแพร่
              เปิดอ่านและเลื่อนจนถึงด้านล่างจึงจะสามารถเลือกยอมรับได้
            </Alert> */}
              {!!missingAgreementTypes.length && (
                <Alert severity="error">
                  ยังไม่มีเอกสารนโยบายฉบับเผยแพร่ครบถ้วน กรุณาให้ผู้ดูแลเผยแพร่เอกสารฉบับสมบูรณ์
                  เอกสารก่อนส่งคำขอ
                </Alert>
              )}
              {agreements.map((agreement) => {
                const hasRead = agreementRead[agreement.key];
                const document = legalDocuments.find(
                  (item) => item.document_type === agreement.documentType
                );
                return (
                  <Box
                    key={agreement.key}
                    sx={{
                      p: 2,
                      gap: 2,
                      border: '1px solid',
                      borderColor: hasRead ? 'success.light' : 'divider',
                      borderRadius: 2,
                      display: 'flex',
                      alignItems: { xs: 'flex-start', sm: 'center' },
                      flexDirection: { xs: 'column', sm: 'row' },
                      justifyContent: 'space-between',
                    }}
                  >
                    <Field.Checkbox
                      name={agreement.key}
                      slotProps={{ checkbox: { disabled: !hasRead } }}
                      label={
                        <Box>
                          <Typography variant="subtitle2">
                            {document?.title ?? AGREEMENT_CHECKBOX_LABELS[agreement.key]}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {hasRead
                              ? 'อ่านครบแล้ว สามารถเลือกยอมรับได้'
                              : 'กรุณาเปิดอ่านและเลื่อนให้ถึงท้ายเอกสาร'}
                          </Typography>
                        </Box>
                      }
                      sx={{ m: 0 }}
                    />
                    <Button
                      variant={hasRead ? 'outlined' : 'contained'}
                      disabled={!document}
                      onClick={() => setOpenAgreement(agreement)}
                      sx={{ flexShrink: 0 }}
                    >
                      {hasRead ? 'อ่านอีกครั้ง' : 'เปิดอ่านข้อตกลง'}
                    </Button>
                  </Box>
                );
              })}
              <Alert severity="warning">
                {mode === 'edit'
                  ? 'ตรวจสอบข้อมูลให้ถูกต้องก่อนส่ง ข้อมูลเดิมจะยังแสดงบนหน้าร้านจนกว่าผู้ดูแลจะอนุมัติข้อมูลใหม่ ยกเว้นโลโก้และภาพหน้าปกซึ่งมีผลทันที'
                  : 'ตรวจสอบข้อมูลและเอกสารให้ถูกต้องก่อนส่ง หลังส่งสถานะจะเป็นกำลังตรวจสอบ'}
              </Alert>
            </Stack>
          )}

          <Stack
            component="nav"
            aria-label="ขั้นตอนและการบันทึกข้อมูลร้านค้า"
            direction="row"
            justifyContent="space-between"
            spacing={1}
            sx={{ ...fixedActionsSx, flexWrap: 'wrap', gap: 1 }}
          >
            <Button
              color="inherit"
              disabled={activeStep === 0}
              startIcon={<RiArrowLeftLine />}
              onClick={() => setActiveStep((step) => step - 1)}
            >
              ย้อนกลับ
            </Button>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button variant="outlined" loading={saving} onClick={() => save('save_draft')}>
                {mode === 'edit' ? 'บันทึกการแก้ไข' : 'บันทึกร่าง'}
              </Button>
              {activeStep < 4 ? (
                <Button
                  variant="contained"
                  loading={saving}
                  endIcon={<RiArrowRightLine />}
                  onClick={next}
                >
                  ถัดไป
                </Button>
              ) : (
                <Button
                  variant="contained"
                  loading={saving}
                  startIcon={<RiCheckboxCircleLine />}
                  onClick={submit}
                >
                  {mode === 'edit' && seller?.status === 'active'
                    ? 'ส่งตรวจข้อมูลแก้ไข'
                    : 'ส่งคำขอเปิดร้าน'}
                </Button>
              )}
            </Stack>
          </Stack>
        </Card>
        <AgreementReadDialog
          agreement={openAgreement}
          document={
            openAgreement
              ? (legalDocuments.find(
                  (document) => document.document_type === openAgreement.documentType
                ) ?? null)
              : null
          }
          onClose={() => setOpenAgreement(null)}
          onRead={(key) => {
            setAgreementRead((current) => ({ ...current, [key]: true }));
            setOpenAgreement(null);
          }}
        />
      </Container>
    </FormProvider>
  );
}

function TrustItem({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Stack
      direction="row"
      spacing={1.25}
      alignItems="flex-start"
      sx={{
        p: { xs: 1.25, sm: 1.75 },
        borderRadius: { xs: 1.5, sm: 2 },
        bgcolor: 'background.paper',
      }}
    >
      <Avatar
        variant="rounded"
        sx={{ width: 34, height: 34, color: 'primary.main', bgcolor: 'primary.lighter' }}
      >
        {icon}
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle2" sx={{ fontSize: { xs: 13, sm: 14 }, fontWeight: 500 }}>
          {title}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', lineHeight: 1.6, mt: 0.25 }}
        >
          {description}
        </Typography>
      </Box>
    </Stack>
  );
}

function DocumentUploadField({
  sellerId: targetSellerId,
  methods,
  name,
  label,
  recommendation,
  done,
  document,
  currentUrl,
  loading,
  onFile,
  accept = 'image/jpeg,image/png,image/webp,application/pdf',
  previewAspectRatio,
  samplePreviewUrl,
  required = false,
  error = false,
  maxSizeMb = 5,
  storedMaxSizeMb,
}: {
  sellerId?: string | null;
  methods: UseFormReturn<SellerDocumentsSchemaType>;
  name: FieldPath<SellerDocumentsSchemaType>;
  label: string;
  recommendation?: string;
  done: boolean;
  document?: NonNullable<MarketplaceSeller['documents']>[number];
  currentUrl?: string | null;
  loading: boolean;
  onFile: (file: File) => Promise<boolean | string>;
  accept?: string;
  previewAspectRatio?: string;
  samplePreviewUrl?: string;
  required?: boolean;
  error?: boolean;
  maxSizeMb?: number;
  storedMaxSizeMb?: number;
}) {
  const { control, setValue, getValues } = methods;
  const value = useWatch({ control, name });
  const pendingFile = value instanceof File ? value : null;
  const [previewSource, setPreviewSource] = useState<'pending' | 'uploaded' | 'sample' | null>(
    null
  );
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [pendingPreviewMime, setPendingPreviewMime] = useState('');
  const previewRequestRef = useRef(0);

  useEffect(() => {
    setPendingPreviewUrl(null);
    setPreviewSource(null);
    setPreviewError('');
    setPreviewLoading(false);
    return () => {
      previewRequestRef.current += 1;
    };
  }, [pendingFile]);
  useEffect(
    () => () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    },
    [pendingPreviewUrl]
  );

  const previewPending = async () => {
    if (!pendingFile) return;
    if (pendingPreviewUrl) {
      setPreviewSource('pending');
      return;
    }
    const requestId = ++previewRequestRef.current;
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const documentTypes = {
        storeLogo: 'store_logo',
        storeCover: 'store_cover',
        bankBook: 'bank_book',
        identityCard: 'identity_card',
        companyCertificate: 'company_certificate',
        vatCertificate: 'vat_certificate',
        receiptSignature: 'receipt_signature',
      };
      const data = new FormData();
      data.set('documentType', documentTypes[name]);
      if (targetSellerId) data.set('sellerId', targetSellerId);
      data.set('file', pendingFile);
      const response = await fetch('/api/marketplace/seller/documents?preview=1', {
        method: 'POST',
        body: data,
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message ?? 'ไม่สามารถสร้างตัวอย่างเอกสารได้');
      }
      const blob = await response.blob();
      if (requestId !== previewRequestRef.current) return;
      setPendingPreviewMime(blob.type);
      setPendingPreviewUrl(URL.createObjectURL(blob));
      setPreviewSource('pending');
    } catch (previewFailure) {
      if (requestId === previewRequestRef.current)
        setPreviewError(
          previewFailure instanceof Error
            ? previewFailure.message
            : 'ไม่สามารถสร้างตัวอย่างเอกสารได้'
        );
    } finally {
      if (requestId === previewRequestRef.current) setPreviewLoading(false);
    }
  };

  const uploadedUrl = document?.url ?? currentUrl ?? null;

  // Keep the field in sync with the server's copy of the document, without
  // clobbering a file the user has staged locally but not confirmed yet.
  useEffect(() => {
    if (!(getValues(name) instanceof File)) {
      setValue(name, uploadedUrl, { shouldValidate: false });
    }
  }, [uploadedUrl, name, setValue, getValues]);

  const acceptTypes = accept.split(',').map((type) => type.trim());
  const acceptsOnlyImages = acceptTypes.every((type) => type.startsWith('image/'));
  const acceptOption = Object.fromEntries(
    acceptTypes.map((type) => [type, type === 'application/pdf' ? ['.pdf'] : ([] as string[])])
  );

  const fileName = pendingFile?.name || document?.file_name || '';
  const fileSize = pendingFile?.size ?? document?.file_size ?? 0;
  const showRequiredError = error && !done && !pendingFile;

  const stageFile = (file?: File) => {
    if (!file) return;
    const validationError = validateSellerUploadSelection(file, accept, maxSizeMb);
    if (validationError) {
      setPreviewError(validationError);
      return;
    }
    setPreviewError('');
    setValue(name, file, { shouldValidate: true, shouldDirty: true });
  };

  const handleConfirmUpload = async () => {
    if (!pendingFile) return;
    const uploaded = await onFile(pendingFile);
    if (!uploaded) {
      setPreviewError('อัปโหลดไฟล์ไม่สำเร็จ กรุณาตรวจสอบข้อความแจ้งเตือนแล้วลองอีกครั้ง');
      return;
    }
    if (getValues(name) === pendingFile) {
      setValue(name, typeof uploaded === 'string' ? uploaded : uploadedUrl, {
        shouldValidate: false,
        shouldDirty: false,
      });
    }
  };

  return (
    <>
      <Card
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: 2.5,
          borderColor: 'divider',
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={0.75}
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          sx={{ mb: 0.5 }}
        >
          <Typography variant="subtitle2">
            {label}
            {required ? <span style={{ color: 'red' }}> *</span> : ''}
          </Typography>
          {done && !pendingFile && (
            <Chip size="small" color="success" variant="soft" label="อัปโหลดแล้ว" />
          )}
          {pendingFile && (
            <Chip
              size="small"
              color={loading ? 'info' : 'warning'}
              variant="soft"
              label={loading ? 'กำลังอัปโหลด' : 'รอยืนยันอัปโหลด'}
            />
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          รองรับ{' '}
          {accept.includes('application/pdf')
            ? 'JPG, PNG, WebP หรือ PDF'
            : accept === 'image/png,image/jpeg'
              ? 'JPG หรือ PNG'
              : 'JPG, PNG หรือ WebP'}{' '}
          ขนาดไม่เกิน {maxSizeMb} MB
        </Typography>
        {storedMaxSizeMb && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            ระบบจะย่อไฟล์รูปก่อนบันทึกให้ไม่เกิน {storedMaxSizeMb} MB ส่วน PDF รองรับขนาดไม่เกิน{' '}
            {maxSizeMb} MB และใส่ลายน้ำก่อนบันทึก
          </Typography>
        )}
        {recommendation && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.5, mb: 1 }}
          >
            {recommendation}
          </Typography>
        )}

        <FormProvider {...methods}>
          <Field.Upload
            name={name}
            accept={acceptOption}
            maxSize={maxSizeMb * 1024 * 1024}
            onDrop={(files) => stageFile(files[0])}
            onDropRejected={(rejections) => {
              const file = rejections[0]?.file;
              if (file)
                setPreviewError(
                  validateSellerUploadSelection(file, accept, maxSizeMb) ||
                    'กรุณาเลือกไฟล์ครั้งละ 1 ไฟล์'
                );
            }}
            hideFilesRejected
            disabled={loading}
            loading={loading}
            error={showRequiredError}
            helperText={showRequiredError ? 'กรุณาอัปโหลดไฟล์นี้' : undefined}
            onDelete={() => setValue(name, null, { shouldValidate: true })}
            slotProps={{
              singlePreview: {
                fileName,
                mimeType: pendingFile?.type || document?.mime_type,
                role: 'button',
                tabIndex: 0,
                'aria-label': `ดูตัวอย่าง ${fileName || label}`,
                sx: {
                  cursor: 'pointer',
                  '& img': { objectFit: previewAspectRatio ? 'cover' : 'contain' },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
                },
                onClick: (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (pendingFile) void previewPending();
                  else if (uploadedUrl) setPreviewSource('uploaded');
                },
                onKeyDown: (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    if (pendingFile) void previewPending();
                    else if (uploadedUrl) setPreviewSource('uploaded');
                  }
                },
              },
            }}
            sx={{
              mt: 1,
              minHeight: 160,
              ...(previewAspectRatio && value ? { aspectRatio: previewAspectRatio } : {}),
            }}
            placeholder={
              <Stack alignItems="center" spacing={1}>
                <Avatar
                  variant="rounded"
                  sx={{ width: 58, height: 58, color: 'primary.main', bgcolor: 'primary.lighter' }}
                >
                  {acceptsOnlyImages ? <RiImageLine size={30} /> : <RiUploadCloud2Line size={30} />}
                </Avatar>
                <Typography variant="subtitle2">แตะเพื่อเลือกไฟล์ หรือลากไฟล์มาวาง</Typography>
                <Typography variant="body2" color="text.secondary">
                  หรือคลิกเพื่อเลือกไฟล์จากอุปกรณ์
                </Typography>
              </Stack>
            }
          />
        </FormProvider>

        {fileName && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ mt: 1, display: 'block', overflowWrap: 'anywhere' }}
          >
            {fileName}
            {fileSize ? ` • ${(fileSize / 1024 / 1024).toFixed(2)} MB` : ''}
          </Typography>
        )}

        {pendingFile && (
          <Alert severity={loading ? 'info' : 'warning'} sx={{ mt: 1.5 }}>
            {loading
              ? 'กำลังประมวลผลและบันทึกไฟล์ กรุณารอจนขึ้น “อัปโหลดแล้ว”'
              : 'กด “ยืนยันอัปโหลด” เพื่อบันทึกไฟล์นี้'}
          </Alert>
        )}

        {!!previewError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {previewError}
          </Alert>
        )}
        <Stack
          sx={{
            mt: 1,
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 0.75,
            '& .MuiButton-root': { flex: '1 1 120px', minHeight: 44, whiteSpace: 'nowrap', px: 1 },
          }}
        >
          <Button
            variant="outlined"
            startIcon={<RiEyeLine />}
            loading={previewLoading}
            disabled={loading || (!pendingFile && !uploadedUrl && !samplePreviewUrl)}
            onClick={() => {
              if (pendingFile) void previewPending();
              else setPreviewSource(uploadedUrl ? 'uploaded' : 'sample');
            }}
          >
            ดูตัวอย่าง
          </Button>
          {uploadedUrl && pendingFile && (
            <Button
              variant="outlined"
              startIcon={<RiEyeLine />}
              disabled={loading}
              onClick={() => setPreviewSource('uploaded')}
            >
              ดูไฟล์เดิมที่บันทึกแล้ว
            </Button>
          )}
          {uploadedUrl && (
            <Button component="label" variant="outlined" disabled={loading}>
              เปลี่ยนไฟล์
              <input
                hidden
                type="file"
                accept={accept}
                disabled={loading}
                onChange={(event) => {
                  const nextFile = event.target.files?.[0];
                  event.target.value = '';
                  stageFile(nextFile);
                }}
              />
            </Button>
          )}
          {pendingFile && (
            <Button
              variant="contained"
              loading={loading}
              loadingPosition="start"
              startIcon={<RiUploadCloud2Line />}
              onClick={handleConfirmUpload}
            >
              {loading ? 'กำลังอัปโหลด' : 'ยืนยันอัปโหลด'}
            </Button>
          )}
        </Stack>
      </Card>
      <DocumentPreviewDialog
        file={
          previewSource === 'sample' && samplePreviewUrl
            ? {
                url: samplePreviewUrl,
                title: 'ตัวอย่างเอกสารยืนยันตัวตน (ข้อมูลสมมติ)',
                mimeType: 'image/svg+xml',
              }
            : previewSource === 'pending' && pendingFile && pendingPreviewUrl
              ? {
                  url: pendingPreviewUrl,
                  title: `ตัวอย่างหลังประมวลผล ${label}`,
                  fileName: pendingFile.name,
                  mimeType: pendingPreviewMime,
                }
              : previewSource === 'uploaded' && uploadedUrl
                ? {
                    url: uploadedUrl,
                    title: `ตัวอย่าง ${label}`,
                    fileName: document?.file_name,
                    mimeType: document?.mime_type,
                  }
                : null
        }
        onClose={() => setPreviewSource(null)}
      />
    </>
  );
}
