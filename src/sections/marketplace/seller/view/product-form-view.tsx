'use client';

import type { MarketplaceLegalDocument } from '../../legal/types';
import type {
  ProductInput,
  ProductStatus,
  MarketplaceTag,
  MarketplaceProduct,
  MarketplaceSaleType,
  MarketplaceMediaType,
  MarketplaceCurriculum,
  MarketplaceGradeLevel,
  MarketplaceProductFile,
  MarketplaceProductImage,
  MarketplaceSubjectOption,
  MarketplaceSubscriptionPlan,
} from '../../shared/types';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import CircularProgress from '@mui/material/CircularProgress';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { apiFetch as fetch } from 'src/lib/api-fetch';
import { SCHOOL_FEATURES } from 'src/lib/school-subscription-config';

import { Upload } from 'src/components/upload';
import { Editor } from 'src/components/editor';
import { SplashScreen } from 'src/components/loading-screen';
import { editorClasses } from 'src/components/editor/classes';
import {
  RemixIcon,
  RiAddLine,
  RiEyeLine,
  RiGiftLine,
  RiSaveLine,
  RiImageAddLine,
  RiDeleteBinLine,
  RiFileList3Line,
  RiPriceTag3Line,
  RiArrowLeftLine,
  RiInformationLine,
  RiCheckboxCircleLine,
  RiCheckboxBlankCircleLine,
} from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getMarketplacePricing } from '../../shared/pricing';
import { MARKETPLACE_CATEGORIES } from '../../shared/constants';
import { MARKETPLACE_SELLER_LINE_FEATURE } from '../line-feature';
import { isSubscriptionSaleType } from '../../shared/sale-type-access';
import { SellerLookupSchema } from '../../shared/seller-category-schema';
import { MARKETPLACE_MINIMUM_PAID_PRICE_THB } from '../../shared/payment';
import { MAX_PURCHASE_BENEFITS_HTML_LENGTH } from '../../shared/purchase-benefits';
import {
  initialProductForm,
  ProductDraftSchema,
  type ProductFormValues,
  ProductSubmissionSchema,
} from './product-form-schema';
import {
  isValidExternalUrl,
  LINK_DELIVERY_MEDIA_TYPE_CODE,
  DOCUMENT_UNLOCK_MEDIA_TYPE_CODE,
} from '../../shared/product-delivery-links';
import {
  type ProductSubmissionAcceptance,
  initialProductSubmissionAcceptance,
  PRODUCT_SUBMISSION_TERMS_DOCUMENT_TYPE,
} from '../../shared/product-submission-attestation';
import {
  getCurricula,
  getSaleTypes,
  getCategories,
  getSellerTags,
  createProduct,
  updateProduct,
  getMediaTypes,
  getGradeLevels,
  createSellerTag,
  deleteSellerTag,
  deleteProductFile,
  getManagedProduct,
  uploadProductFiles,
  deleteProductImage,
  createSellerLookup,
  uploadProductImages,
  createSellerCategory,
  getSubscriptionPlans,
  setProductCoverImage,
  setProductFilePreview,
  getMarketplaceSubjects,
} from '../../shared/api';

const COVER_IMAGE_ACCEPT = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};
const MAX_COVER_SIZE = 4 * 1024 * 1024;
const MAX_PREVIEW_IMAGE_SIZE = 3 * 1024 * 1024;

const PRODUCT_FILE_ACCEPT = {
  'application/pdf': ['.pdf'],
  'application/zip': ['.zip'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};
const MAX_PRODUCT_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PRODUCT_FILES = 5;
const MAX_PREVIEW_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PREVIEW_FILES = 1;
const MAX_PREVIEW_IMAGES = 8;
const MAX_EXTERNAL_LINKS = 3;
const MAX_PURCHASE_BENEFITS = 10;

type Props = {
  productId?: string;
  officialSellerId?: string;
};

type PendingProductFile = {
  key: string;
  file: File;
  isPreview: boolean;
};

function normalizeNumberInput(value: string) {
  return value.replace(/^0+(?=\d)/, '');
}

function plainTextLength(html: string) {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim().length;
}

export function MarketplaceProductFormView({
  productId: initialProductId,
  officialSellerId,
}: Props = {}) {
  const router = useRouter();
  const officialSellerQuery = officialSellerId
    ? `?sellerId=${encodeURIComponent(officialSellerId)}`
    : '';
  const productEditHref = (id: string) => `${paths.marketplace.productEdit(id)}${officialSellerQuery}`;
  const { currentLang } = useTranslate();
  const { user } = useAuthContext();
  const sellerReturnHref =
    user?.role === 'master_admin' || officialSellerId
      ? paths.marketplace.officialStores
      : paths.marketplace.seller;
  const sellerReturnLabel =
    sellerReturnHref === paths.marketplace.officialStores
      ? 'กลับไปร้านค้าทางการ'
      : 'กลับไปร้านค้าของฉัน';
  const [productId, setProductId] = useState(initialProductId);
  const [initializing, setInitializing] = useState(Boolean(initialProductId));
  const [saveAction, setSaveAction] = useState<'draft' | 'submit' | null>(null);
  const saving = saveAction !== null;
  const saveInProgressRef = useRef(false);
  const pendingCoverIdRef = useRef<string | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [imagesUploading, setImagesUploading] = useState(false);
  const [filesUploading, setFilesUploading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [productStatus, setProductStatus] = useState<ProductStatus>('draft');

  const [categories, setCategories] = useState<string[]>(
    MARKETPLACE_CATEGORIES.filter((item) => item !== 'all')
  );
  const [gradeLevels, setGradeLevels] = useState<MarketplaceGradeLevel[]>([]);
  const [curricula, setCurricula] = useState<MarketplaceCurriculum[]>([]);
  const [tags, setTags] = useState<MarketplaceTag[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [tagSaving, setTagSaving] = useState(false);
  const categoryCreateRef = useRef(false);
  const [lookupDialogKind, setLookupDialogKind] = useState<
    'category' | 'grade-levels' | 'curricula' | null
  >(null);
  const lookupLabel =
    lookupDialogKind === 'grade-levels'
      ? 'ระดับชั้น'
      : lookupDialogKind === 'curricula'
        ? 'หลักสูตร'
        : 'หมวดหมู่';
  const categoryForm = useForm<{
    name: string;
    gradeGroup: 'kindergarten' | 'primary' | 'secondary' | 'other';
  }>({
    resolver: zodResolver(SellerLookupSchema),
    defaultValues: { name: '', gradeGroup: 'other' },
  });
  const [deletingTagId, setDeletingTagId] = useState('');
  const [tagToDelete, setTagToDelete] = useState<MarketplaceTag | null>(null);
  const [submissionDialogOpen, setSubmissionDialogOpen] = useState(false);
  const [submissionAcceptance, setSubmissionAcceptance] = useState<ProductSubmissionAcceptance>(
    initialProductSubmissionAcceptance
  );
  const [submissionTerms, setSubmissionTerms] = useState<MarketplaceLegalDocument | null>(null);
  const [submissionTermsLoading, setSubmissionTermsLoading] = useState(true);
  const [submissionTermsError, setSubmissionTermsError] = useState('');
  const [canSelectDocumentUnlock, setCanSelectDocumentUnlock] = useState(false);
  const [documentTemplates, setDocumentTemplates] = useState<{ slug: string; name: string }[]>([]);
  const [documentTemplatesError, setDocumentTemplatesError] = useState('');
  const [mediaTypes, setMediaTypes] = useState<MarketplaceMediaType[]>([]);
  const [saleTypes, setSaleTypes] = useState<MarketplaceSaleType[]>([]);
  const [subjectOptions, setSubjectOptions] = useState<MarketplaceSubjectOption[]>([]);
  const [subscriptionPlans, setSubscriptionPlans] = useState<MarketplaceSubscriptionPlan[]>([]);
  const [subscriptionPlansLoading, setSubscriptionPlansLoading] = useState(false);
  const [subscriptionPlansError, setSubscriptionPlansError] = useState('');
  const [commissionRate, setCommissionRate] = useState(0);
  const [commissionRateKnown, setCommissionRateKnown] = useState(false);
  const [feeNoteOpen, setFeeNoteOpen] = useState(false);
  const [shippingEnabled, setShippingEnabled] = useState(false);
  const [officialShippingEnabled, setOfficialShippingEnabled] = useState(false);
  const [images, setImages] = useState<MarketplaceProductImage[]>([]);
  const [pendingCover, setPendingCover] = useState<File | null>(null);
  const [pendingPreviewImages, setPendingPreviewImages] = useState<File[]>([]);
  const [pendingDeletedImageIds, setPendingDeletedImageIds] = useState<string[]>([]);
  const [files, setFiles] = useState<MarketplaceProductFile[]>([]);
  const [pendingProductFiles, setPendingProductFiles] = useState<PendingProductFile[]>([]);
  const [pendingDeletedFileIds, setPendingDeletedFileIds] = useState<string[]>([]);
  const [pendingFilePreview, setPendingFilePreview] = useState<Record<string, boolean>>({});
  const methods = useForm<ProductFormValues>({
    resolver: zodResolver(ProductDraftSchema),
    defaultValues: initialProductForm,
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });
  const {
    setValue,
    getValues,
    reset,
    trigger,
    setError: setFieldError,
    formState: { errors },
  } = methods;
  const form = methods.watch();
  const setForm = useCallback(
    (update: React.SetStateAction<ProductFormValues>) => {
      const current = getValues();
      const next = typeof update === 'function' ? update(current) : update;
      (Object.keys(next) as Array<keyof ProductFormValues>).forEach((key) => {
        if (next[key] !== current[key])
          setValue(key, next[key], { shouldDirty: true, shouldValidate: true });
      });
    },
    [getValues, setValue]
  );

  useEffect(() => {
    fetch('/api/marketplace/shipping/status', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        setShippingEnabled(Boolean(result.enabled));
        setOfficialShippingEnabled(Boolean(result.officialAccessEnabled));
      })
      .catch(() => setShippingEnabled(false));
  }, []);

  useEffect(() => {
    let active = true;
    const loadOptions = async <T,>(load: () => Promise<T>, apply: (result: T) => void) => {
      const result = await load();
      if (active) apply(result);
    };
    void Promise.allSettled([
      loadOptions(getCategories, (result) => {
        if (result.categories.length) setCategories(result.categories.map((item) => item.name));
      }),
      loadOptions(getGradeLevels, (result) => setGradeLevels(result.items)),
      loadOptions(getCurricula, (result) => setCurricula(result.items)),
      loadOptions(getSellerTags, (result) => setTags(result.items)),
      loadOptions(getMediaTypes, (result) => setMediaTypes(result.items)),
      loadOptions(getSaleTypes, (result) => setSaleTypes(result.items)),
      loadOptions(getMarketplaceSubjects, (result) => setSubjectOptions(result.items)),
    ]).then((results) => {
      if (active && results.some((result) => result.status === 'rejected')) {
        setLookupError('โหลดตัวเลือกสินค้าบางส่วนไม่สำเร็จ กรุณาโหลดหน้าใหม่ก่อนส่งตรวจ');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetch('/api/marketplace/legal-documents', { cache: 'no-store' })
      .then(async (response) => {
        const result = (await response.json()) as {
          items?: MarketplaceLegalDocument[];
          message?: string;
        };
        if (!response.ok) throw new Error(result.message ?? 'โหลดข้อตกลงไม่สำเร็จ');
        setSubmissionTerms(
          result.items?.find(
            (document) => document.document_type === PRODUCT_SUBMISSION_TERMS_DOCUMENT_TYPE
          ) ?? null
        );
      })
      .catch((loadError) =>
        setSubmissionTermsError(
          loadError instanceof Error ? loadError.message : 'โหลดข้อตกลงไม่สำเร็จ'
        )
      )
      .finally(() => setSubmissionTermsLoading(false));
  }, []);

  useEffect(() => {
    if (user?.role !== 'master_admin') return;

    setSubscriptionPlansLoading(true);
    setSubscriptionPlansError('');
    getSubscriptionPlans()
      .then(({ plans }) => setSubscriptionPlans(plans))
      .catch((loadError) =>
        setSubscriptionPlansError(
          loadError instanceof Error ? loadError.message : 'โหลดแพ็กเกจจาก E-KRU ไม่สำเร็จ'
        )
      )
      .finally(() => setSubscriptionPlansLoading(false));
  }, [user?.role]);

  useEffect(() => {
    let active = true;
    setCommissionRateKnown(false);
    if (!user) return undefined;
    if (user.role === 'master_admin') {
      setCommissionRate(0);
      setCommissionRateKnown(true);
      return undefined;
    }
    fetch('/api/marketplace/payment-methods')
      .then(async (response) => {
        if (!response.ok) throw new Error('โหลดค่าธรรมเนียมไม่สำเร็จ');
        const result = await response.json();
        if (typeof result.commissionRate !== 'number' || !Number.isFinite(result.commissionRate)) {
          throw new Error('ไม่พบอัตราคอมมิชชัน');
        }
        if (active) {
          setCommissionRate(Math.min(100, Math.max(0, result.commissionRate)));
          setCommissionRateKnown(true);
        }
      })
      .catch(() => {
        if (active) setCommissionRateKnown(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const hydrate = useCallback(
    (product: MarketplaceProduct) => {
      reset({
        productKind: product.resource_type === 'feature_unlock' ? 'license' : 'resource',
        documentTemplateSlug: product.document_template_slug ?? '',
        title: product.title ?? '',
        titleEn: product.title_en ?? '',
        facebookShareAllowed: product.facebook_share_allowed === true,
        shortDescription: product.short_description ?? '',
        shortDescriptionEn: product.short_description_en ?? '',
        description: product.description ?? '',
        descriptionEn: product.description_en ?? '',
        category: product.category ?? '',
        subjectLabel: product.subject_label ?? '',
        curriculumId: product.curriculum_id ?? '',
        gradeLevelIds: (product.grade_levels ?? []).map((item) => item.grade_level.id),
        tagIds: (product.tags ?? []).map((item) => item.tag.id),
        mediaTypeId: product.media_type_id ?? '',
        saleTypeId: product.sale_type_id ?? '',
        price: String(product.price ?? 0),
        listPrice: product.list_price == null ? '' : String(product.list_price),
        grantsFeatureKeys: product.grants_feature_keys?.length
          ? product.grants_feature_keys
          : product.grants_feature_key
            ? [product.grants_feature_key]
            : [],
        grantsPlanCode: product.grants_plan_code ?? '',
        licenseBillingCycle: product.license_billing_cycle ?? 'one_time',
        licenseDurationType: product.grant_duration_days == null ? 'perpetual' : 'days',
        grantDurationDays: String(product.grant_duration_days ?? 30),
        licenseTargetSystem:
          product.license_target_system ??
          (product.grants_feature_keys?.some((key) => key.startsWith('marketplace.'))
            ? 'marketplace'
            : 'ekru'),
        licenseScope: product.license_scope ?? 'school',
        licenseSeatCount: String(product.license_seat_count ?? 1),
        licenseMaxTeachers: String(product.license_max_teachers ?? ''),
        licenseMaxStudents: String(product.license_max_students ?? ''),
        licenseMaxSchoolAdmins: String(product.license_max_school_admins ?? ''),
        licenseLineQuota: String(product.license_line_quota ?? ''),
        licenseQuota: product.license_quota == null ? '' : String(product.license_quota),
        externalLinks: (product.external_links ?? []).slice(0, MAX_EXTERNAL_LINKS),
        purchaseBenefits: product.purchase_benefits?.length
          ? product.purchase_benefits.slice(0, MAX_PURCHASE_BENEFITS)
          : [''],
        purchaseBenefitsHtml: product.purchase_benefits_html ?? '',
        shippingWeightGrams: String(product.shipping_weight_grams ?? ''),
        shippingWidthCm: String(product.shipping_width_cm ?? ''),
        shippingLengthCm: String(product.shipping_length_cm ?? ''),
        shippingHeightCm: String(product.shipping_height_cm ?? ''),
      });
      setImages(product.images ?? []);
      setPendingCover(null);
      pendingCoverIdRef.current = null;
      setPendingPreviewImages([]);
      setPendingDeletedImageIds([]);
      setFiles(product.files ?? []);
      setPendingProductFiles([]);
      setPendingDeletedFileIds([]);
      setPendingFilePreview({});
      setRejectionReason(product.status === 'rejected' ? (product.rejection_reason ?? null) : null);
      setProductStatus(product.status);
    },
    [reset]
  );

  useEffect(() => {
    if (!initialProductId) return;
    getManagedProduct(initialProductId)
      .then(({ product }) => hydrate(product))
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : 'โหลดข้อมูลสินค้าไม่สำเร็จ')
      )
      .finally(() => setInitializing(false));
  }, [hydrate, initialProductId]);

  const selectedMediaType = mediaTypes.find((item) => item.id === form.mediaTypeId);
  const selectedSaleType = saleTypes.find((item) => item.id === form.saleTypeId);
  const licenseMediaType = mediaTypes.find((item) => item.delivery_mode === 'feature_unlock');
  const isLicenseProduct = form.productKind === 'license';
  const selectedSubscriptionPlan = subscriptionPlans.find(
    (plan) => plan.code === form.grantsPlanCode
  );
  const compatibleSubscriptionPlans = subscriptionPlans.filter(
    (plan) => plan.plan_scope === (form.licenseScope === 'individual' ? 'individual' : 'school')
  );
  const isLinkDelivery = selectedMediaType?.code === LINK_DELIVERY_MEDIA_TYPE_CODE;
  const isDocumentUnlock = selectedMediaType?.code === DOCUMENT_UNLOCK_MEDIA_TYPE_CODE;
  useEffect(() => {
    setCanSelectDocumentUnlock(false);
    setDocumentTemplates([]);
    if (user?.role !== 'master_admin') return undefined;
    const controller = new AbortController();
    setDocumentTemplatesError('');
    fetch(`/api/marketplace/seller/document-templates${officialSellerQuery}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('โหลดแม่แบบเอกสารไม่สำเร็จ');
        const result = (await response.json()) as { items: { slug: string; name: string }[] };
        if (!controller.signal.aborted) {
          setDocumentTemplates(result.items);
          setCanSelectDocumentUnlock(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setDocumentTemplatesError('โหลดแม่แบบเอกสารไม่สำเร็จ');
      });
    return () => controller.abort();
  }, [officialSellerQuery, user?.id, user?.role]);
  const skipsFileUpload = isLinkDelivery || isDocumentUnlock;
  const isFileOptional =
    selectedMediaType?.delivery_mode === 'service' ||
    selectedMediaType?.delivery_mode === 'physical' ||
    selectedMediaType?.delivery_mode === 'feature_unlock';
  const visibleMediaTypes = mediaTypes.filter(
    (item) =>
      item.delivery_mode !== 'feature_unlock' &&
      (item.code !== DOCUMENT_UNLOCK_MEDIA_TYPE_CODE || canSelectDocumentUnlock) &&
      (shippingEnabled ||
        (user?.role === 'master_admin' && officialShippingEnabled) ||
        item.delivery_mode !== 'physical')
  );
  const isPhysicalProduct = selectedMediaType?.delivery_mode === 'physical';
  const licenseFeatures =
    form.licenseTargetSystem === 'marketplace'
      ? [MARKETPLACE_SELLER_LINE_FEATURE]
      : form.licenseScope === 'teacher'
        ? SCHOOL_FEATURES.filter((feature) => feature.key.startsWith('teacher.'))
        : SCHOOL_FEATURES;
  const isPerpetualLicense =
    (form.licenseBillingCycle === 'one_time' && form.licenseDurationType === 'perpetual') ||
    form.grantsFeatureKeys.includes(MARKETPLACE_SELLER_LINE_FEATURE.key);
  const visibleImages = images.filter((image) => !pendingDeletedImageIds.includes(image.id));
  const coverImage = visibleImages.find((image) => image.is_cover) ?? visibleImages[0];
  const previewImages = visibleImages.filter((image) => image.id !== coverImage?.id);
  const visibleFiles = files.filter((file) => !pendingDeletedFileIds.includes(file.id));
  const previewInEnglish = currentLang.value === 'en';
  const previewTitle = (previewInEnglish && form.titleEn.trim()) || form.title;
  const previewShortDescription =
    (previewInEnglish && form.shortDescriptionEn.trim()) || form.shortDescription;
  const selectedSubject =
    subjectOptions.find((item) => item.value === form.subjectLabel) ??
    (form.subjectLabel
      ? {
          value: form.subjectLabel,
          label: form.subjectLabel,
          group: 'รายวิชาในระบบ' as const,
          code: null,
        }
      : null);
  const availableSubjectOptions =
    selectedSubject && !subjectOptions.some((item) => item.value === selectedSubject.value)
      ? [selectedSubject, ...subjectOptions]
      : subjectOptions;

  const realFiles = visibleFiles.filter(
    (file) => !(pendingFilePreview[file.id] ?? file.is_preview)
  );
  const sampleFiles = visibleFiles.filter((file) => pendingFilePreview[file.id] ?? file.is_preview);
  const pendingRealFiles = pendingProductFiles.filter((file) => !file.isPreview);
  const pendingSampleFiles = pendingProductFiles.filter((file) => file.isPreview);
  const realFileCount = realFiles.length + pendingRealFiles.length;
  const sampleFileCount = sampleFiles.length + pendingSampleFiles.length;
  const previewImageCount =
    previewImages.length + pendingPreviewImages.length + (pendingCover && coverImage ? 1 : 0);

  const readinessItems: Array<{ label: string; completed: boolean; optional?: boolean }> = [
    {
      label: 'ชื่อสินค้าอย่างน้อย 3 ตัวอักษร',
      completed: form.title.trim().length >= 3,
    },
    {
      label: 'รายละเอียดสินค้าอย่างน้อย 10 ตัวอักษร',
      completed: plainTextLength(form.description) >= 10,
    },
    {
      label: 'เลือกหมวดหมู่สินค้า',
      completed: Boolean(form.category),
    },
    {
      label: isLicenseProduct ? 'ประเภทสื่อ License พร้อมใช้งาน' : 'เลือกประเภทสื่อ',
      completed: Boolean(form.mediaTypeId) && (!isLicenseProduct || Boolean(licenseMediaType)),
    },
    {
      label:
        selectedSaleType?.pricing_mode === 'paid'
          ? `เลือกประเภทการจำหน่ายและระบุราคาอย่างน้อย ${MARKETPLACE_MINIMUM_PAID_PRICE_THB} บาท`
          : 'เลือกประเภทการจำหน่าย',
      completed:
        Boolean(selectedSaleType) &&
        (user?.role === 'master_admin' || !isSubscriptionSaleType(selectedSaleType!)) &&
        (selectedSaleType?.pricing_mode !== 'paid' ||
          Number(form.price) >= MARKETPLACE_MINIMUM_PAID_PRICE_THB),
    },
    {
      label: 'เพิ่มภาพปกสินค้า',
      completed: Boolean(pendingCover || coverImage),
    },
    ...(!isLicenseProduct && !skipsFileUpload
      ? [
          {
            label: `ไฟล์จริงอย่างน้อย 1 ไฟล์ (${realFileCount}/5)`,
            completed:
              realFileCount >= 1 &&
              realFileCount <= MAX_PRODUCT_FILES &&
              realFiles.every((file) => Number(file.file_size) <= MAX_PRODUCT_FILE_SIZE) &&
              pendingRealFiles.every((item) => item.file.size <= MAX_PRODUCT_FILE_SIZE),
          },
        ]
      : []),
    {
      label: 'ตรวจจำนวนและขนาดไฟล์ตัวอย่าง',
      optional: true,
      completed:
        sampleFileCount <= MAX_PREVIEW_FILES &&
        sampleFiles.every((file) => Number(file.file_size) <= MAX_PREVIEW_FILE_SIZE) &&
        pendingSampleFiles.every((item) => item.file.size <= MAX_PREVIEW_FILE_SIZE),
    },
    {
      label: `ภาพพรีวิวอย่างน้อย 1 ภาพ (${previewImageCount}/8)`,
      completed:
        previewImageCount >= 1 &&
        previewImageCount <= MAX_PREVIEW_IMAGES &&
        previewImages.every((image) => Number(image.file_size) <= MAX_PREVIEW_IMAGE_SIZE) &&
        (!pendingCover || !coverImage || Number(coverImage.file_size) <= MAX_PREVIEW_IMAGE_SIZE) &&
        pendingPreviewImages.every((file) => file.size <= MAX_PREVIEW_IMAGE_SIZE),
    },
    {
      label: `สิ่งที่จะได้รับอย่างน้อย 1 รายการ (${form.purchaseBenefits.filter((item) => item.trim()).length}/10)`,
      completed:
        form.purchaseBenefits.length >= 1 &&
        form.purchaseBenefits.length <= MAX_PURCHASE_BENEFITS &&
        form.purchaseBenefits.every((item) => item.trim().length > 0 && item.trim().length <= 120),
    },
    ...(isLicenseProduct
      ? [
          {
            label: 'เลือกฟีเจอร์ในแพ็กเกจอย่างน้อย 1 รายการ',
            completed: form.grantsFeatureKeys.length > 0,
          },
          {
            label: 'กำหนดระยะเวลาของ License',
            completed: isPerpetualLicense || Number(form.grantDurationDays) > 0,
          },
          ...(form.licenseScope === 'school' &&
          form.grantsFeatureKeys.length === SCHOOL_FEATURES.length
            ? [
                {
                  label: 'กำหนด Plan Code และข้อจำกัดแพ็กเกจทั้งระบบ',
                  completed:
                    Boolean(form.grantsPlanCode.trim()) &&
                    form.licenseMaxTeachers !== '' &&
                    form.licenseMaxStudents !== '' &&
                    form.licenseMaxSchoolAdmins !== '' &&
                    form.licenseLineQuota !== '',
                },
              ]
            : []),
          ...(form.licenseScope === 'teacher'
            ? [
                {
                  label: 'กำหนดจำนวน Seat ครู',
                  completed: Number(form.licenseSeatCount) > 0,
                },
              ]
            : []),
        ]
      : []),
    ...(isPhysicalProduct
      ? [
          {
            label: 'ระบุน้ำหนักและขนาดพัสดุให้ครบ',
            completed: [
              form.shippingWeightGrams,
              form.shippingWidthCm,
              form.shippingLengthCm,
              form.shippingHeightCm,
            ].every((value) => Number(value) > 0),
          },
        ]
      : []),
    ...(isDocumentUnlock
      ? [
          ...(canSelectDocumentUnlock
            ? []
            : [{ label: 'เฉพาะร้านค้าทางการเท่านั้นที่ขายแม่แบบเอกสารได้', completed: false }]),
          { label: 'เลือกแม่แบบเอกสารสำหรับปลดล็อก', completed: Boolean(form.documentTemplateSlug) },
          {
            label: 'เลือกจำหน่ายแบบมีค่าใช้จ่าย',
            completed: selectedSaleType?.pricing_mode === 'paid',
          },
        ]
      : []),
    ...(isLinkDelivery || form.externalLinks.length
      ? [
          {
            label: isLinkDelivery
              ? 'เพิ่มลิงก์ส่งมอบที่ถูกต้องอย่างน้อย 1 ลิงก์'
              : 'กรอกชื่อและ URL ของลิงก์ส่งมอบให้ถูกต้อง',
            completed: form.externalLinks.length > 0 && form.externalLinks.every(
              (link) =>
                link.label.trim().length > 0 &&
                link.label.trim().length <= 80 &&
                link.url.trim().length <= 2048 &&
                isValidExternalUrl(link.url.trim())
            ),
          },
        ]
      : []),
  ];
  const requirements = readinessItems.filter((item) => !item.completed).map((item) => item.label);
  const previewPricing = getMarketplacePricing({
    price: form.price,
    list_price: form.listPrice || null,
  });
  const ownTags = tags.filter((tag) => tag.created_by === user?.id);

  const productInput = (
    submit = false,
    acceptance?: ProductSubmissionAcceptance
  ): ProductInput => ({
    title: form.title.trim(),
    titleEn: form.titleEn.trim() || undefined,
    facebookShareAllowed: form.facebookShareAllowed,
    shortDescription: form.shortDescription.trim() || undefined,
    shortDescriptionEn: form.shortDescriptionEn.trim() || undefined,
    description: form.description,
    descriptionEn: form.descriptionEn,
    ...(form.category && { category: form.category }),
    subjectLabel: form.subjectLabel,
    curriculumId: form.curriculumId,
    gradeLevelIds: form.gradeLevelIds,
    tagIds: form.tagIds,
    ...(form.mediaTypeId && { mediaTypeId: form.mediaTypeId }),
    ...(isDocumentUnlock && { documentTemplateSlug: form.documentTemplateSlug || null }),
    ...(form.saleTypeId && { saleTypeId: form.saleTypeId }),
    price: Number(form.price) || 0,
    listPrice: form.listPrice === '' ? null : Number(form.listPrice),
    grantsFeatureKey: isLicenseProduct ? form.grantsFeatureKeys[0] || undefined : undefined,
    grantsFeatureKeys: isLicenseProduct ? form.grantsFeatureKeys : [],
    grantsPlanCode: isLicenseProduct ? form.grantsPlanCode.trim() || undefined : undefined,
    licenseBillingCycle: isLicenseProduct ? form.licenseBillingCycle : undefined,
    licenseTargetSystem: isLicenseProduct ? form.licenseTargetSystem : undefined,
    grantDurationDays:
      isLicenseProduct && form.grantsFeatureKeys.length
        ? isPerpetualLicense
          ? null
          : Number(form.grantDurationDays)
        : undefined,
    licenseScope: form.licenseScope,
    licenseSeatCount: form.licenseScope === 'teacher' ? Number(form.licenseSeatCount) || 1 : 1,
    licenseMaxTeachers:
      isLicenseProduct && form.licenseMaxTeachers !== ''
        ? Number(form.licenseMaxTeachers)
        : undefined,
    licenseMaxStudents:
      isLicenseProduct && form.licenseMaxStudents !== ''
        ? Number(form.licenseMaxStudents)
        : undefined,
    licenseMaxSchoolAdmins:
      isLicenseProduct && form.licenseMaxSchoolAdmins !== ''
        ? Number(form.licenseMaxSchoolAdmins)
        : undefined,
    licenseLineQuota:
      isLicenseProduct && form.licenseLineQuota !== '' ? Number(form.licenseLineQuota) : undefined,
    licenseQuota: isLicenseProduct
      ? form.licenseQuota === ''
        ? null
        : Number(form.licenseQuota)
      : undefined,
    externalLinks: form.externalLinks.map((link) => ({
      label: link.label.trim(),
      url: link.url.trim(),
    })),
    purchaseBenefits: form.purchaseBenefits.map((item) => item.trim()).filter(Boolean),
    purchaseBenefitsHtml: form.purchaseBenefitsHtml,
    ...(isPhysicalProduct && {
      shippingWeightGrams: Number(form.shippingWeightGrams),
      shippingWidthCm: Number(form.shippingWidthCm),
      shippingLengthCm: Number(form.shippingLengthCm),
      shippingHeightCm: Number(form.shippingHeightCm),
    }),
    ...(submit && { submit: true, submissionAcceptance: acceptance }),
  });

  const ensureDraft = async () => {
    if (productId) return productId;
    if (form.title.trim().length < 3) {
      throw new Error('กรุณากรอกชื่อสินค้าอย่างน้อย 3 ตัวอักษรก่อนอัปโหลด');
    }
    const { product } = await createProduct({
      ...(officialSellerId && { officialSellerId }),
      title: form.title.trim(),
      titleEn: form.titleEn.trim() || undefined,
      facebookShareAllowed: form.facebookShareAllowed,
      shortDescription: form.shortDescription.trim() || undefined,
      shortDescriptionEn: form.shortDescriptionEn.trim() || undefined,
      description: form.description,
      descriptionEn: form.descriptionEn,
    });
    setProductId(product.id);
    return product.id;
  };

  const syncPendingImages = async (id: string) => {
    let updatedImages = images;
    setImagesUploading(true);
    try {
      for (const imageId of pendingDeletedImageIds) {
        const result = await deleteProductImage(id, imageId);
        updatedImages = result.images;
        setImages(updatedImages);
        setPendingDeletedImageIds((current) => current.filter((item) => item !== imageId));
      }

      if (pendingCover) {
        const previousImageIds = new Set(updatedImages.map((image) => image.id));
        const uploaded = await uploadProductImages(id, [pendingCover]);
        updatedImages = uploaded.images;
        setImages(updatedImages);
        const uploadedCover = uploaded.images.find((image) => !previousImageIds.has(image.id));
        if (!uploadedCover) throw new Error('ไม่พบภาพปกที่อัปโหลด');
        setPendingCover(null);
        pendingCoverIdRef.current = uploadedCover.is_cover ? null : uploadedCover.id;
      }
      if (pendingCoverIdRef.current) {
        const result = await setProductCoverImage(id, pendingCoverIdRef.current);
        updatedImages = result.images;
        setImages(updatedImages);
        pendingCoverIdRef.current = null;
      }

      for (const image of pendingPreviewImages) {
        const result = await uploadProductImages(id, [image], true);
        updatedImages = result.images;
        setImages(updatedImages);
        setPendingPreviewImages((current) => current.filter((file) => file !== image));
      }

      setImages(updatedImages);
      setPendingCover(null);
      setPendingPreviewImages([]);
      setPendingDeletedImageIds([]);
      return updatedImages;
    } finally {
      setImagesUploading(false);
    }
  };

  const syncPendingFiles = async (id: string) => {
    let updatedFiles = files;
    setFilesUploading(true);
    try {
      for (const fileId of pendingDeletedFileIds) {
        const result = await deleteProductFile(id, fileId);
        updatedFiles = result.files;
        setFiles(updatedFiles);
        setPendingDeletedFileIds((current) => current.filter((item) => item !== fileId));
      }

      const existingPreviewChanges = Object.entries(pendingFilePreview).filter(
        ([fileId]) => !pendingDeletedFileIds.includes(fileId)
      );
      for (const [fileId, isPreview] of existingPreviewChanges) {
        const result = await setProductFilePreview(id, fileId, isPreview);
        updatedFiles = result.files;
        setFiles(updatedFiles);
        setPendingFilePreview((current) => {
          const next = { ...current };
          delete next[fileId];
          return next;
        });
      }

      for (const pendingFile of skipsFileUpload ? [] : pendingProductFiles) {
        const uploaded = await uploadProductFiles(id, [pendingFile.file], pendingFile.isPreview);
        updatedFiles = uploaded.files;
        setFiles(updatedFiles);
        setPendingProductFiles((current) => current.filter((item) => item.key !== pendingFile.key));
      }

      setFiles(updatedFiles);
      setPendingProductFiles([]);
      setPendingDeletedFileIds([]);
      setPendingFilePreview({});
      return updatedFiles;
    } finally {
      setFilesUploading(false);
    }
  };

  const saveProduct = async (submit = false) => {
    if (saveInProgressRef.current) return false;
    saveInProgressRef.current = true;
    setSaveAction(submit ? 'submit' : 'draft');
    setError('');
    setMessage('');
    try {
      if (!(await trigger())) {
        setError('กรุณาตรวจสอบข้อมูลในช่องที่ระบุ');
        return false;
      }
      if (submit) {
        const validation = ProductSubmissionSchema.safeParse(getValues());
        if (!validation.success) {
          for (const issue of validation.error.issues) {
            setFieldError(issue.path.join('.') as keyof ProductFormValues, {
              type: 'zod',
              message: issue.message,
            });
          }
          setError(validation.error.issues[0]?.message ?? 'กรุณากรอกข้อมูลให้ครบ');
          return false;
        }
      }
      if (
        user?.role !== 'master_admin' &&
        selectedSaleType &&
        isSubscriptionSaleType(selectedSaleType)
      ) {
        setError('Subscription ใช้ได้เฉพาะร้านค้าทางการ กรุณาเลือกประเภทการจำหน่ายอื่น');
        return false;
      }
      if (form.title.trim().length < 3) {
        setError('กรุณากรอกชื่อสินค้าอย่างน้อย 3 ตัวอักษร');
        return false;
      }
      if (
        form.externalLinks.some(
          (link) =>
            !link.label.trim() ||
            link.label.trim().length > 80 ||
            link.url.trim().length > 2048 ||
            !isValidExternalUrl(link.url.trim())
        )
      ) {
        setError('กรุณากรอกชื่อและ URL ของลิงก์ส่งมอบให้ถูกต้อง');
        return false;
      }
      if (submit && requirements.length) {
        setError('กรุณากรอกข้อมูลที่จำเป็นให้ครบก่อนส่งตรวจ');
        return false;
      }
      const id = await ensureDraft();
      await updateProduct(id, productInput(false));
      setTags((current) =>
        current.map((tag) =>
          tag.created_by && form.tagIds.includes(tag.id)
            ? {
                ...tag,
                can_delete: false,
                first_used_at: tag.first_used_at ?? new Date().toISOString(),
                expires_at: null,
              }
            : tag
        )
      );
      await syncPendingImages(id);
      await syncPendingFiles(id);
      const { product } = submit
        ? await updateProduct(id, productInput(true, submissionAcceptance))
        : await getManagedProduct(id);
      hydrate(product);
      if (submit) {
        router.push(sellerReturnHref);
        return true;
      }
      setMessage('บันทึกฉบับร่างเรียบร้อยแล้ว');
      router.replace(productEditHref(id));
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'บันทึกสินค้าไม่สำเร็จ');
      return false;
    } finally {
      saveInProgressRef.current = false;
      setSaveAction(null);
    }
  };

  const handleCreateCategory = categoryForm.handleSubmit(async ({ name, gradeGroup }) => {
    if (categoryCreateRef.current || !lookupDialogKind) return;
    categoryCreateRef.current = true;
    try {
      if (lookupDialogKind === 'category') {
        const { category } = await createSellerCategory(name);
        setCategories((current) =>
          [...new Set([...current, category.name])].sort((a, b) => a.localeCompare(b, 'th'))
        );
        setForm((current) => ({ ...current, category: category.name }));
      } else {
        const { item } = await createSellerLookup(lookupDialogKind, name, gradeGroup);
        if (lookupDialogKind === 'grade-levels') {
          setGradeLevels((current) =>
            [...current.filter((entry) => entry.id !== item.id), item].sort((a, b) =>
              a.name.localeCompare(b.name, 'th')
            )
          );
          setForm((current) => ({
            ...current,
            gradeLevelIds: [...new Set([...current.gradeLevelIds, item.id])],
          }));
        } else {
          setCurricula((current) =>
            [...current.filter((entry) => entry.id !== item.id), item].sort((a, b) =>
              a.name.localeCompare(b.name, 'th')
            )
          );
          setForm((current) => ({ ...current, curriculumId: item.id }));
        }
      }
      categoryForm.reset();
      setLookupDialogKind(null);
      setMessage(`เพิ่มและเลือก${lookupLabel}แล้ว`);
    } catch (creationError) {
      categoryForm.setError('name', {
        message: creationError instanceof Error ? creationError.message : 'เพิ่มรายการไม่สำเร็จ',
      });
    } finally {
      categoryCreateRef.current = false;
    }
  });

  const handleCreateSellerTag = async () => {
    const name = newTagName.trim().replace(/\s+/g, ' ');
    if (name.length < 2) {
      setError('กรุณากรอกชื่อแท็กอย่างน้อย 2 ตัวอักษร');
      return;
    }

    setTagSaving(true);
    setError('');
    try {
      const { item, reused } = await createSellerTag(name);
      setTags((current) =>
        current.some((tag) => tag.id === item.id)
          ? current
          : [...current, item].sort((a, b) => a.name.localeCompare(b.name, 'th'))
      );
      setForm((current) => ({
        ...current,
        tagIds: current.tagIds.includes(item.id) ? current.tagIds : [...current.tagIds, item.id],
      }));
      setNewTagName('');
      setMessage(
        reused
          ? `มีแท็ก “${item.name}” ในชุมชนอยู่แล้ว ระบบเลือกแท็กเดิมให้แล้ว`
          : `เพิ่มแท็ก “${item.name}” ให้ชุมชนแล้ว`
      );
    } catch (tagError) {
      setError(tagError instanceof Error ? tagError.message : 'เพิ่มแท็กไม่สำเร็จ');
    } finally {
      setTagSaving(false);
    }
  };

  const handleDeleteSellerTag = async (tag: MarketplaceTag) => {
    if (!tag.can_delete) return;

    setDeletingTagId(tag.id);
    setError('');
    try {
      await deleteSellerTag(tag.id);
      setTags((current) => current.filter((item) => item.id !== tag.id));
      setForm((current) => ({
        ...current,
        tagIds: current.tagIds.filter((id) => id !== tag.id),
      }));
      setMessage(`ลบแท็ก “${tag.name}” แล้ว`);
      setTagToDelete(null);
    } catch (tagError) {
      setError(tagError instanceof Error ? tagError.message : 'ลบแท็กไม่สำเร็จ');
    } finally {
      setDeletingTagId('');
    }
  };

  const handleCoverDrop = async (dropped: File[]) => {
    const coverFile = dropped[0];
    if (!coverFile) return;
    if (
      !pendingCover &&
      visibleImages.length + pendingPreviewImages.length >= MAX_PREVIEW_IMAGES + 1
    ) {
      setError('รูปภาพครบ 9 รูปแล้ว กรุณาลบภาพพรีวิวอย่างน้อย 1 รูปก่อนเปลี่ยนภาพปก');
      return;
    }
    setError('');
    pendingCoverIdRef.current = null;
    setPendingCover(coverFile);
  };

  const handlePreviewDrop = async (dropped: File[]) => {
    if (dropped.some((file) => file.size > MAX_PREVIEW_IMAGE_SIZE)) {
      setError('ภาพพรีวิวต้องมีขนาดไม่เกิน 3 MB ต่อภาพ');
      return;
    }
    if (!pendingCover && !coverImage) {
      setError('กรุณาเพิ่มภาพปกสินค้าก่อนเพิ่มภาพพรีวิว');
      return;
    }
    const remainingSlots =
      MAX_PREVIEW_IMAGES +
      1 -
      visibleImages.length -
      pendingPreviewImages.length -
      (pendingCover ? 1 : 0);
    if (dropped.length > remainingSlots) {
      setError(`เพิ่มรูปภาพได้อีกไม่เกิน ${Math.max(remainingSlots, 0)} รูป`);
      return;
    }
    setError('');
    setPendingPreviewImages((current) => [...current, ...dropped]);
  };

  const handleFileDrop = (dropped: File[], isPreview = false) => {
    if (!dropped.length) return;
    const maxSize = isPreview ? MAX_PREVIEW_FILE_SIZE : MAX_PRODUCT_FILE_SIZE;
    if (dropped.some((file) => file.size > maxSize)) {
      setError(`ไฟล์${isPreview ? 'ตัวอย่าง' : 'สินค้า'}ต้องมีขนาดไม่เกิน 10 MB ต่อไฟล์`);
      return;
    }
    const existingCount = visibleFiles.filter(
      (file) => (pendingFilePreview[file.id] ?? file.is_preview) === isPreview
    ).length;
    const pendingCount = pendingProductFiles.filter((file) => file.isPreview === isPreview).length;
    const availableSlots =
      (isPreview ? MAX_PREVIEW_FILES : MAX_PRODUCT_FILES) - existingCount - pendingCount;
    if (dropped.length > availableSlots) {
      setError(
        `เพิ่มไฟล์${isPreview ? 'ตัวอย่าง' : 'สินค้า'}ได้อีกไม่เกิน ${Math.max(availableSlots, 0)} ไฟล์`
      );
      return;
    }
    setError('');
    setPendingProductFiles((current) => [
      ...current,
      ...dropped.map((file) => ({
        key: crypto.randomUUID(),
        file,
        isPreview,
      })),
    ]);
  };

  const handleImageDelete = async (imageId: string) => {
    setPendingDeletedImageIds((current) =>
      current.includes(imageId) ? current : [...current, imageId]
    );
    setError('');
  };

  const handleFileDelete = (fileId: string) => {
    setPendingDeletedFileIds((current) =>
      current.includes(fileId) ? current : [...current, fileId]
    );
    setError('');
  };

  const canMoveFile = (size: number, isPreview: boolean) => {
    const count =
      visibleFiles.filter((file) => (pendingFilePreview[file.id] ?? file.is_preview) === isPreview)
        .length + pendingProductFiles.filter((file) => file.isPreview === isPreview).length;
    if (
      size > (isPreview ? MAX_PREVIEW_FILE_SIZE : MAX_PRODUCT_FILE_SIZE) ||
      count >= (isPreview ? MAX_PREVIEW_FILES : MAX_PRODUCT_FILES)
    ) {
      setError(
        isPreview
          ? 'ไฟล์ตัวอย่างสูงสุด 1 ไฟล์ ขนาดไม่เกิน 10 MB'
          : 'ไฟล์จริงสูงสุด 5 ไฟล์ ไฟล์ละไม่เกิน 10 MB'
      );
      return false;
    }
    return true;
  };

  const handleTogglePreview = (fileId: string, isPreview: boolean) => {
    const file = visibleFiles.find((item) => item.id === fileId);
    if (!file || !canMoveFile(Number(file.file_size), isPreview)) return;
    setPendingFilePreview((current) => ({ ...current, [fileId]: isPreview }));
    setError('');
  };

  const handlePendingFileDelete = (key: string) => {
    setPendingProductFiles((current) => current.filter((item) => item.key !== key));
  };

  const handlePendingFilePreview = (key: string, isPreview: boolean) => {
    const pending = pendingProductFiles.find((file) => file.key === key);
    if (!pending || !canMoveFile(pending.file.size, isPreview)) return;
    setPendingProductFiles((current) =>
      current.map((item) => (item.key === key ? { ...item, isPreview } : item))
    );
  };

  const openPendingFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  };

  const renderFileUploadGroup = (isPreviewGroup: boolean) => (
    <Stack
      key={String(isPreviewGroup)}
      spacing={1.5}
      sx={{
        p: { xs: 2, md: 2.5 },
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center">
        <Box
          sx={{
            width: 32,
            height: 32,
            display: 'grid',
            borderRadius: 1,
            placeItems: 'center',
            color: 'primary.main',
            bgcolor: 'primary.lighter',
          }}
        >
          <RiFileList3Line size={18} />
        </Box>
        <Typography variant="subtitle1">
          {isPreviewGroup ? '04.2 ไฟล์ตัวอย่าง — ดูได้ก่อนซื้อ' : '05.1 ไฟล์จริง — ได้รับหลังซื้อ'}
        </Typography>
      </Stack>
      {!skipsFileUpload && (
        <>
          <Typography variant="body2" color="text.secondary">
            PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, ZIP หรือรูปภาพ ไม่เกิน 10 MB ต่อไฟล์
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {isPreviewGroup ? 'ไฟล์ตัวอย่างสูงสุด 1 ไฟล์' : 'ไฟล์จริงอย่างน้อย 1 ไฟล์ สูงสุด 5 ไฟล์'}{' '}
            ต่อสินค้า
          </Typography>
          <Alert severity={isPreviewGroup ? 'warning' : 'info'} variant="outlined">
            {isPreviewGroup
              ? 'ทุกคนดูหรือดาวน์โหลดไฟล์ในกล่องนี้ได้ทั้งไฟล์ก่อนซื้อ เมื่อสินค้าเผยแพร่แล้ว หากต้องการโชว์บางหน้า ให้แนบไฟล์ตัวอย่างที่ตัดไว้แยกต่างหาก'
              : 'แนบไฟล์ฉบับเต็มที่ขายจริง ลูกค้าเข้าถึงได้หลังซื้อ ไฟล์ในกล่องนี้ไม่เปิดเป็นตัวอย่างก่อนซื้อ'}
          </Alert>
          <Upload
            multiple
            value={[]}
            accept={PRODUCT_FILE_ACCEPT}
            maxSize={isPreviewGroup ? MAX_PREVIEW_FILE_SIZE : MAX_PRODUCT_FILE_SIZE}
            loading={filesUploading}
            disabled={filesUploading}
            onDrop={(dropped) => handleFileDrop(dropped, isPreviewGroup)}
            sx={{ height: 170 }}
          />
          {!!pendingProductFiles.filter((item) => item.isPreview === isPreviewGroup).length && (
            <Alert severity="info" variant="outlined">
              ไฟล์ใหม่ {pendingProductFiles.filter((item) => item.isPreview === isPreviewGroup).length}{' '}
              ไฟล์ยังไม่ได้อัปโหลดเข้าระบบ สามารถตรวจสอบไฟล์ได้ก่อน แล้วกดบันทึกเพื่อยืนยันการอัปโหลด
            </Alert>
          )}
          {!!pendingProductFiles.filter((item) => item.isPreview === isPreviewGroup).length && (
            <Stack spacing={1}>
              <Typography variant="subtitle2">ไฟล์ใหม่ (รอบันทึก)</Typography>
              {pendingProductFiles
                .filter((item) => item.isPreview === isPreviewGroup)
                .map((item) => (
                  <Stack
                    key={item.key}
                    direction={{ xs: 'column', sm: 'row' }}
                    alignItems={{ xs: 'stretch', sm: 'center' }}
                    spacing={1.25}
                    sx={{
                      p: 1.5,
                      border: '1px solid',
                      borderColor: 'primary.light',
                      borderRadius: 1.5,
                      bgcolor: 'primary.lighter',
                    }}
                  >
                    <RemixIcon icon="solar:file-text-bold-duotone" width={22} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap>
                        {item.file.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {(item.file.size / 1024 / 1024).toLocaleString('th-TH', {
                          maximumFractionDigits: 2,
                        })}{' '}
                        MB · ยังไม่ได้อัปโหลด
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      color="inherit"
                      variant="outlined"
                      startIcon={<RiEyeLine />}
                      onClick={() => openPendingFile(item.file)}
                    >
                      ดูไฟล์
                    </Button>
                    <Chip
                      size="small"
                      label={item.isPreview ? 'ย้ายไปไฟล์จริงหลังซื้อ' : 'ย้ายไปตัวอย่างก่อนซื้อ'}
                      color={item.isPreview ? 'primary' : 'default'}
                      onClick={() => handlePendingFilePreview(item.key, !item.isPreview)}
                      sx={{ cursor: 'pointer' }}
                    />
                    <IconButton size="small" onClick={() => handlePendingFileDelete(item.key)}>
                      <RemixIcon icon="mingcute:close-line" width={16} />
                    </IconButton>
                  </Stack>
                ))}
            </Stack>
          )}
        </>
      )}
      {!!visibleFiles.filter(
        (file) => (pendingFilePreview[file.id] ?? file.is_preview) === isPreviewGroup
      ).length && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">ไฟล์ที่บันทึกแล้ว</Typography>
          {visibleFiles
            .filter((file) => (pendingFilePreview[file.id] ?? file.is_preview) === isPreviewGroup)
            .map((file) => {
              const isPreview = pendingFilePreview[file.id] ?? file.is_preview;
              return (
                <Stack
                  key={file.id}
                  direction={{ xs: 'column', sm: 'row' }}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                  spacing={1.25}
                  sx={{
                    p: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1.5,
                  }}
                >
                  <RemixIcon icon="solar:file-text-bold-duotone" width={22} />
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap>
                      {file.file_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {(Number(file.file_size) / 1024 / 1024).toLocaleString('th-TH', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      MB
                    </Typography>
                  </Box>
                  <Button
                    component="a"
                    href={file.url ?? undefined}
                    download={file.file_name}
                    title={file.file_name}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="small"
                    color="inherit"
                    variant="outlined"
                    startIcon={<RiEyeLine />}
                    disabled={!file.url}
                  >
                    ดูไฟล์
                  </Button>
                  <Chip
                    size="small"
                    label={isPreview ? 'ย้ายไปไฟล์จริงหลังซื้อ' : 'ย้ายไปตัวอย่างก่อนซื้อ'}
                    color={isPreview ? 'primary' : 'default'}
                    onClick={() => handleTogglePreview(file.id, !isPreview)}
                    sx={{ cursor: 'pointer' }}
                  />
                  <IconButton size="small" onClick={() => handleFileDelete(file.id)}>
                    <RemixIcon icon="mingcute:close-line" width={16} />
                  </IconButton>
                </Stack>
              );
            })}
        </Stack>
      )}
      {!!pendingDeletedFileIds.length && (
        <Typography variant="caption" color="warning.dark">
          มีไฟล์รอลบ {pendingDeletedFileIds.length} ไฟล์ การลบจะมีผลเมื่อกดบันทึก
        </Typography>
      )}
    </Stack>
  );

  if (initializing) {
    return <SplashScreen />;
  }

  return (
    <Container maxWidth={false} sx={{ py: { xs: 3 } }}>
      <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ mb: 4 }}>
        <Tooltip title={sellerReturnLabel}>
          <IconButton
            component={RouterLink}
            href={sellerReturnHref}
            aria-label={sellerReturnLabel}
            color="inherit"
            sx={{ width: 44, height: 44, flexShrink: 0 }}
          >
            <RiArrowLeftLine size={22} />
          </IconButton>
        </Tooltip>
        <Box>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
            <Typography component="h1" variant="h3">
              {initialProductId ? 'แก้ไขสินค้า' : 'ลงสินค้าใหม่'}
            </Typography>
            <ProductStatusChip status={productStatus} />
            {/* <Chip
              variant="soft"
              color={requirements.length ? 'warning' : 'success'}
              label={requirements.length ? `เหลือ ${requirements.length} รายการ` : 'ข้อมูลครบแล้ว'}
            /> */}
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            เริ่มจากข้อมูลหน้าขาย แล้วเพิ่มของที่ลูกค้าจะได้รับหลังซื้อ บันทึกฉบับร่างได้ตลอด
          </Typography>
        </Box>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          {
            target: '01',
            title: '1. ข้อมูลสำหรับขาย',
            detail: 'ทุกคนเห็นก่อนซื้อ: ชื่อ คำอธิบาย ราคา รูปตัวอย่าง และรายการสิ่งที่จะได้รับ',
            color: 'primary',
          },
          {
            target: '05',
            title: '2. ของที่ได้รับหลังซื้อ',
            detail: 'ลูกค้าได้รับหลังซื้อ: ไฟล์ฉบับเต็ม ลิงก์ใช้งาน และเนื้อหาที่ส่งมอบ',
            color: 'success',
          },
        ].map((item) => (
          <Grid key={item.target} size={{ xs: 12, sm: 6 }}>
            <Box
              component="a"
              href={`#product-section-${item.target}`}
              sx={{
                display: 'block',
                height: 1,
                p: 2,
                borderRadius: 2,
                border: '1px solid',
                borderColor: `${item.color}.light`,
                bgcolor: `${item.color}.lighter`,
                color: 'text.primary',
                textDecoration: 'none',
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: `${item.color}.main`,
                  outlineOffset: 3,
                },
              }}
            >
              <Typography variant="subtitle1">{item.title}</Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {item.detail}
              </Typography>
              <Typography
                variant="caption"
                sx={{ mt: 1, display: 'block', textDecoration: 'underline' }}
              >
                ไปส่วนที่ {item.target}
              </Typography>
            </Box>
          </Grid>
        ))}
      </Grid>

      {!!rejectionReason && (
        <Alert severity="error" sx={{ mb: 3 }}>
          สินค้านี้ไม่ผ่านการอนุมัติ: {rejectionReason}
        </Alert>
      )}
      {!!error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}
      {!!message && (
        <Alert severity="success" sx={{ mb: 3 }}>
          {message}
        </Alert>
      )}

      {!!lookupError && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          {lookupError}
        </Alert>
      )}

      <Grid container spacing={3} alignItems="flex-start" inert={saving} aria-busy={saving}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={{ xs: 2.5, md: 4 }}>
            <FormSection
              number="01"
              title="เนื้อหาหน้าขาย — ให้ลูกค้าตัดสินใจซื้อ"
              description="ชื่อ คำอธิบาย และรายการสิ่งที่จะได้รับ แสดงให้ทุกคนเห็นก่อนซื้อ"
              icon={<RiFileList3Line />}
            >
              <Stack spacing={2.5}>
                <Alert severity="info" variant="outlined">
                  ทุกคนเห็นส่วนนี้ก่อนซื้อ ใช้อธิบายจุดเด่น เหมาะกับใคร และนำไปใช้อย่างไร เช่น
                  “ใบงานเศษส่วน ป.4 สำหรับทบทวน พร้อมเฉลย”
                </Alert>

                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip size="small" color="primary" label="TH" />
                  <Typography variant="subtitle1">ข้อมูลภาษาไทย</Typography>
                </Stack>
                <TextField
                  required
                  label="ชื่อสินค้า (ภาษาไทย)"
                  placeholder="เช่น ใบงานคณิตศาสตร์ ป.4 เรื่องเศษส่วน"
                  {...methods.register('title')}
                  error={Boolean(errors.title)}
                  helperText={errors.title?.message}
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, title: event.target.value }))
                  }
                />
                <TextField
                  label="คำอธิบายสั้น (ภาษาไทย)"
                  placeholder="สรุปจุดเด่นของสินค้าใน 1–2 บรรทัด"
                  value={form.shortDescription}
                  error={Boolean(errors.shortDescription)}
                  helperText={
                    errors.shortDescription?.message ?? `${form.shortDescription.length}/150`
                  }
                  slotProps={{ htmlInput: { maxLength: 150 } }}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      shortDescription: event.target.value,
                    }))
                  }
                />
                <Stack spacing={1}>
                  <Typography variant="subtitle2">
                    คำอธิบายบนหน้าขาย (ทุกคนเห็นก่อนซื้อ) *
                  </Typography>
                  <Editor
                    error={Boolean(errors.description)}
                    value={form.description}
                    onChange={(value) => setForm((current) => ({ ...current, description: value }))}
                    placeholder="เช่น แบบฝึกเรื่องเศษส่วนสำหรับ ป.4 ใช้ทบทวนในชั้นเรียนหรือมอบหมายเป็นการบ้าน"
                    sx={{ minHeight: 220 }}
                  />
                  <Typography
                    variant="caption"
                    color={plainTextLength(form.description) < 10 ? 'error' : 'text.secondary'}
                  >
                    {errors.description?.message ??
                      `อย่างน้อย 10 ตัวอักษร · ปัจจุบัน ${plainTextLength(form.description)} ตัวอักษร`}
                  </Typography>
                </Stack>

                <Divider />

                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip size="small" variant="outlined" label="EN" />
                  <Box>
                    <Typography variant="subtitle1">English information</Typography>
                    <Typography variant="caption" color="text.secondary">
                      ไม่บังคับ · หากไม่กรอก หน้าภาษาอังกฤษจะแสดงข้อมูลภาษาไทย
                    </Typography>
                  </Box>
                </Stack>
                <TextField
                  label="Product name (English)"
                  placeholder="e.g. Grade 4 Fraction Worksheets"
                  value={form.titleEn}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, titleEn: event.target.value }))
                  }
                />
                <TextField
                  label="Short description (English)"
                  placeholder="Summarize the product in 1–2 lines"
                  value={form.shortDescriptionEn}
                  error={Boolean(errors.shortDescriptionEn)}
                  helperText={
                    errors.shortDescriptionEn?.message ?? `${form.shortDescriptionEn.length}/150`
                  }
                  slotProps={{ htmlInput: { maxLength: 150 } }}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      shortDescriptionEn: event.target.value,
                    }))
                  }
                />
                <Stack spacing={1}>
                  <Typography variant="subtitle2">Product description (English)</Typography>
                  <Editor
                    value={form.descriptionEn}
                    onChange={(value) =>
                      setForm((current) => ({ ...current, descriptionEn: value }))
                    }
                    placeholder="Describe who this product is for, its benefits, and how to use it. Visible before purchase."
                    sx={{ minHeight: 220 }}
                  />
                </Stack>
                <Divider />
                <Box>
                  <Typography variant="subtitle1">
                    รายการที่ลูกค้าจะได้รับ — แสดงบนหน้าขาย *
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    ทุกคนอ่านรายการนี้ได้ก่อนซื้อ เช่น “ไฟล์ PDF พร้อมเฉลย 30 หน้า”
                    ส่วนไฟล์จริงให้แนบในส่วนที่ 05
                  </Typography>
                </Box>

                <Stack spacing={1.25}>
                  {form.purchaseBenefits.map((benefit, index) => (
                    <Stack
                      key={`purchase-benefit-${index}`}
                      direction="row"
                      spacing={1}
                      alignItems="flex-start"
                    >
                      <TextField
                        fullWidth
                        required
                        label={`รายการที่ ${index + 1}`}
                        placeholder="เช่น ไฟล์ PDF พร้อมเฉลย จำนวน 30 หน้า"
                        value={benefit}
                        helperText={`${benefit.length}/120 ตัวอักษร`}
                        slotProps={{ htmlInput: { maxLength: 120 } }}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            purchaseBenefits: current.purchaseBenefits.map((item, itemIndex) =>
                              itemIndex === index ? event.target.value : item
                            ),
                          }))
                        }
                      />
                      <IconButton
                        aria-label={`ลบรายการที่ ${index + 1}`}
                        color="error"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            purchaseBenefits: current.purchaseBenefits.filter(
                              (_, itemIndex) => itemIndex !== index
                            ),
                          }))
                        }
                        sx={{ mt: 1 }}
                      >
                        <RiDeleteBinLine size={18} />
                      </IconButton>
                    </Stack>
                  ))}
                </Stack>

                {form.purchaseBenefits.length < MAX_PURCHASE_BENEFITS && (
                  <Button
                    variant="outlined"
                    startIcon={<RiAddLine />}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        purchaseBenefits: [...current.purchaseBenefits, ''],
                      }))
                    }
                    sx={{ alignSelf: 'flex-start' }}
                  >
                    เพิ่มรายการที่ลูกค้าจะได้รับ
                  </Button>
                )}
                <Typography variant="caption" color="text.secondary">
                  บังคับอย่างน้อย 1 รายการ · สูงสุด {MAX_PURCHASE_BENEFITS} รายการ
                </Typography>
              </Stack>
            </FormSection>

            <FormSection
              number="02"
              title="กลุ่มเป้าหมายและการค้นหา"
              description="จัดหมวดหมู่เพื่อให้ครูค้นพบสินค้าได้ง่าย"
              icon={<RiPriceTag3Line />}
            >
              <Grid container spacing={2.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    required
                    select
                    label="หมวดหมู่สินค้า"
                    value={form.category}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, category: event.target.value }))
                    }
                  >
                    <MenuItem value="">เลือกหมวดหมู่</MenuItem>
                    {categories.map((item) => (
                      <MenuItem key={item} value={item}>
                        {item}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RiAddLine />}
                    disabled={saving}
                    sx={{ mt: 1 }}
                    onClick={() => {
                      categoryForm.reset();
                      setLookupDialogKind('category');
                    }}
                  >
                    เพิ่มหมวดหมู่
                  </Button>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Autocomplete
                    options={availableSubjectOptions}
                    groupBy={(option) => option.group}
                    getOptionLabel={(option) => option.label}
                    isOptionEqualToValue={(option, value) => option.value === value.value}
                    value={selectedSubject}
                    onChange={(_event, selected) =>
                      setForm((current) => ({
                        ...current,
                        subjectLabel: selected?.value ?? '',
                      }))
                    }
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="รายวิชา / กลุ่มสาระ"
                        placeholder="เลือกจากข้อมูล Master"
                        helperText="ดึงจากรายวิชาและกลุ่มสาระที่เปิดใช้งานใน e-Kru"
                      />
                    )}
                    noOptionsText="ยังไม่มีข้อมูลรายวิชาหรือกลุ่มสาระ"
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Autocomplete
                    multiple
                    options={gradeLevels}
                    getOptionLabel={(option) => option.name}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    value={gradeLevels.filter((item) => form.gradeLevelIds.includes(item.id))}
                    onChange={(_event, selected) =>
                      setForm((current) => ({
                        ...current,
                        gradeLevelIds: selected.map((item) => item.id),
                      }))
                    }
                    renderInput={(params) => <TextField {...params} label="ระดับชั้น" />}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RiAddLine />}
                    disabled={saving}
                    sx={{ mt: 1 }}
                    onClick={() => {
                      categoryForm.reset();
                      setLookupDialogKind('grade-levels');
                    }}
                  >
                    เพิ่มระดับชั้น
                  </Button>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    select
                    label="หลักสูตร"
                    value={form.curriculumId}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, curriculumId: event.target.value }))
                    }
                  >
                    <MenuItem value="">ไม่ระบุ</MenuItem>
                    {curricula.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RiAddLine />}
                    disabled={saving}
                    sx={{ mt: 1 }}
                    onClick={() => {
                      categoryForm.reset();
                      setLookupDialogKind('curricula');
                    }}
                  >
                    เพิ่มหลักสูตร
                  </Button>
                </Grid>
                <Grid size={12}>
                  <Autocomplete
                    multiple
                    options={tags}
                    getOptionLabel={(option) => option.name}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    value={tags.filter((item) => form.tagIds.includes(item.id))}
                    onChange={(_event, selected) =>
                      setForm((current) => ({
                        ...current,
                        tagIds: selected.map((item) => item.id),
                      }))
                    }
                    renderInput={(params) => (
                      <TextField {...params} label="แท็ก" placeholder="เลือกคำค้นที่เกี่ยวข้อง" />
                    )}
                  />
                  <Box
                    sx={{
                      p: 2,
                      mt: 1.5,
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.neutral',
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      alignItems={{ sm: 'flex-start' }}
                    >
                      <TextField
                        fullWidth
                        size="small"
                        label="สร้างแท็กชุมชน"
                        placeholder="เช่น ใบงานคณิตศาสตร์"
                        value={newTagName}
                        slotProps={{ htmlInput: { maxLength: 40 } }}
                        onChange={(event) => setNewTagName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return;
                          event.preventDefault();
                          void handleCreateSellerTag();
                        }}
                        helperText="2–40 ตัวอักษร"
                      />
                      <Button
                        variant="contained"
                        loading={tagSaving}
                        disabled={newTagName.trim().length < 2}
                        startIcon={<RiAddLine />}
                        onClick={() => void handleCreateSellerTag()}
                        sx={{ minWidth: 120, height: 40 }}
                      >
                        เพิ่มแท็ก
                      </Button>
                    </Stack>

                    <Typography variant="caption" color="text.secondary" display="block">
                      ผู้ขายทุกคนใช้แท็กเดียวกันได้ หากชื่อซ้ำระบบจะเลือกแท็กเดิมให้
                      แท็กที่ยังไม่เคยใช้จะถูกลบอัตโนมัติหลัง 24 ชั่วโมง
                    </Typography>
                    {!!ownTags.length && (
                      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.5 }}>
                        {ownTags.map((tag) => (
                          <Chip
                            key={tag.id}
                            size="small"
                            color={tag.can_delete ? 'primary' : 'default'}
                            variant="soft"
                            disabled={deletingTagId === tag.id}
                            label={tag.can_delete ? tag.name : `${tag.name} · ใช้งานแล้ว`}
                            onDelete={tag.can_delete ? () => setTagToDelete(tag) : undefined}
                          />
                        ))}
                      </Stack>
                    )}
                  </Box>
                </Grid>
              </Grid>
            </FormSection>

            <FormSection
              number="03"
              title="รูปแบบสินค้าและราคา"
              description="กำหนดวิธีส่งมอบและรูปแบบการจำหน่าย"
              icon={<RiPriceTag3Line />}
            >
              <Grid container spacing={2.5}>
                <Grid size={12}>
                  <TextField
                    fullWidth
                    required
                    select
                    label="รูปแบบสินค้า"
                    value={form.productKind}
                    onChange={(event) => {
                      const productKind = event.target.value as 'resource' | 'license';
                      setForm((current) => ({
                        ...current,
                        productKind,
                        mediaTypeId:
                          productKind === 'license'
                            ? (licenseMediaType?.id ?? '')
                            : current.productKind === 'license'
                              ? ''
                              : current.mediaTypeId,
                        grantsFeatureKeys:
                          productKind === 'license' ? current.grantsFeatureKeys : [],
                        licenseScope:
                          productKind === 'license' && current.licenseTargetSystem === 'marketplace'
                            ? 'individual'
                            : current.licenseScope,
                      }));
                    }}
                    helperText={
                      isLicenseProduct
                        ? 'ผู้ซื้อจะได้รับสิทธิ์ใช้งานระบบตามระยะเวลา ไม่ได้รับไฟล์ดาวน์โหลด'
                        : 'สินค้าสื่อการสอน ไฟล์ดาวน์โหลด สินค้าจัดส่ง หรือบริการ'
                    }
                  >
                    <MenuItem value="resource">สื่อการสอน / สินค้าทั่วไป</MenuItem>
                    {user?.role === 'master_admin' && (
                      <MenuItem value="license">แพ็กเกจ E-KRU / สิทธิ์ใช้งานระบบ</MenuItem>
                    )}
                  </TextField>
                </Grid>

                {!isLicenseProduct ? (
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      required
                      select
                      label="ประเภทสื่อ"
                      value={form.mediaTypeId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          mediaTypeId: event.target.value,
                        }))
                      }
                    >
                      <MenuItem value="">เลือกประเภทสื่อ</MenuItem>
                      {visibleMediaTypes.map((item) => (
                        <MenuItem key={item.id} value={item.id}>
                          {item.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                ) : (
                  <Grid size={12}>
                    <Alert severity={licenseMediaType ? 'info' : 'error'}>
                      {licenseMediaType
                        ? 'สินค้า License จะสร้างสิทธิ์ให้โรงเรียนหลังชำระเงินสำเร็จ และหมดอายุตามจำนวนวันที่กำหนด'
                        : 'ยังไม่มีประเภทสื่อ License ที่เปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ'}
                    </Alert>
                  </Grid>
                )}
                {isDocumentUnlock && canSelectDocumentUnlock && (
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      required
                      select
                      label="แม่แบบเอกสารใน E-KRU"
                      value={form.documentTemplateSlug}
                      disabled={['published', 'archived'].includes(productStatus)}
                      error={Boolean(documentTemplatesError)}
                      helperText={documentTemplatesError || 'ผู้ซื้อจะใช้แม่แบบนี้สร้างเอกสารได้หลังชำระเงิน'}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, documentTemplateSlug: event.target.value }))
                      }
                    >
                      <MenuItem value="">เลือกแม่แบบเอกสาร</MenuItem>
                      {form.documentTemplateSlug &&
                        !documentTemplates.some(({ slug }) => slug === form.documentTemplateSlug) && (
                          <MenuItem value={form.documentTemplateSlug}>{form.documentTemplateSlug}</MenuItem>
                        )}
                      {documentTemplates.map(({ slug, name }) => (
                        <MenuItem key={slug} value={slug}>{name || slug}</MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}
                {isPhysicalProduct && (
                  <Grid size={12}>
                    <Alert severity="info" sx={{ mb: 2 }}>
                      ข้อมูลนี้ใช้เปรียบเทียบค่าขนส่งใน Checkout กรุณาวัดรวมบรรจุภัณฑ์
                    </Alert>
                    <Grid container spacing={2}>
                      {(
                        [
                          ['shippingWeightGrams', 'น้ำหนัก (กรัม)'],
                          ['shippingWidthCm', 'กว้าง (ซม.)'],
                          ['shippingLengthCm', 'ยาว (ซม.)'],
                          ['shippingHeightCm', 'สูง (ซม.)'],
                        ] as const
                      ).map(([key, label]) => (
                        <Grid key={key} size={{ xs: 6, md: 3 }}>
                          <TextField
                            fullWidth
                            required
                            type="number"
                            label={label}
                            value={form[key]}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                [key]: normalizeNumberInput(event.target.value),
                              }))
                            }
                            slotProps={{
                              htmlInput: {
                                min: 0.01,
                                step: key === 'shippingWeightGrams' ? 1 : 0.1,
                              },
                            }}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Grid>
                )}
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    required
                    select
                    label="ประเภทการจำหน่าย"
                    value={form.saleTypeId}
                    onChange={(event) => {
                      const selected = saleTypes.find((item) => item.id === event.target.value);
                      setForm((current) => ({
                        ...current,
                        saleTypeId: event.target.value,
                        price: selected?.pricing_mode === 'free' ? '0' : current.price,
                        listPrice: selected?.pricing_mode === 'free' ? '' : current.listPrice,
                      }));
                    }}
                  >
                    <MenuItem value="">เลือกประเภทการจำหน่าย</MenuItem>
                    {saleTypes
                      .filter(
                        (item) => user?.role === 'master_admin' || !isSubscriptionSaleType(item)
                      )
                      .map((item) => (
                        <MenuItem key={item.id} value={item.id}>
                          {item.name}
                        </MenuItem>
                      ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 3 }}>
                  <TextField
                    fullWidth
                    type="number"
                    label="ราคาขาย (บาท)"
                    value={form.price}
                    disabled={selectedSaleType?.pricing_mode === 'free'}
                    slotProps={{
                      htmlInput: {
                        min:
                          selectedSaleType?.pricing_mode === 'paid'
                            ? MARKETPLACE_MINIMUM_PAID_PRICE_THB
                            : 0,
                        step: 1,
                      },
                    }}
                    onFocus={(event) => {
                      if (event.target.value === '0') event.target.select();
                    }}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        price: normalizeNumberInput(event.target.value),
                      }))
                    }
                    error={
                      selectedSaleType?.pricing_mode === 'paid' &&
                      Number(form.price) < MARKETPLACE_MINIMUM_PAID_PRICE_THB
                    }
                    helperText={
                      selectedSaleType?.pricing_mode === 'paid' &&
                      Number(form.price) < MARKETPLACE_MINIMUM_PAID_PRICE_THB
                        ? `ราคาขายหลังส่วนลดต้องไม่น้อยกว่า ${MARKETPLACE_MINIMUM_PAID_PRICE_THB} บาท`
                        : 'ยอดที่ผู้ซื้อชำระจริงหลังส่วนลด'
                    }
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 3 }}>
                  <TextField
                    fullWidth
                    type="number"
                    label="ราคาเต็ม (บาท)"
                    value={form.listPrice}
                    disabled={selectedSaleType?.pricing_mode === 'free'}
                    slotProps={{ htmlInput: { min: Number(form.price) || 0, step: 1 } }}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        listPrice: normalizeNumberInput(event.target.value),
                      }))
                    }
                    error={
                      form.listPrice !== '' && Number(form.listPrice) < Number(form.price || 0)
                    }
                    helperText={
                      form.listPrice !== '' && Number(form.listPrice) < Number(form.price || 0)
                        ? 'ราคาเต็มต้องไม่น้อยกว่าราคาขาย'
                        : previewPricing.hasDiscount
                          ? `ส่วนลด ${previewPricing.discountPercent}%`
                          : 'เว้นว่างเมื่อไม่มีส่วนลด'
                    }
                  />
                </Grid>
                <Grid size={12} sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RiInformationLine />}
                    onClick={() => setFeeNoteOpen(true)}
                  >
                    ดูค่าธรรมเนียมและตัวอย่างรายรับ
                  </Button>
                </Grid>
                {selectedSaleType?.pricing_mode === 'paid' && (
                  <Grid size={12}>
                    <Alert severity="info">
                      {commissionRateKnown ? (
                        <>
                          ราคาขาย {previewPricing.salePrice.toLocaleString('th-TH')} บาท ·
                          ค่าธรรมเนียมแพลตฟอร์ม {commissionRate}% ={' '}
                          {((previewPricing.salePrice * commissionRate) / 100).toLocaleString(
                            'th-TH',
                            {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }
                          )}{' '}
                          บาท · ผู้ขายได้รับประมาณ{' '}
                          {(previewPricing.salePrice * (1 - commissionRate / 100)).toLocaleString(
                            'th-TH',
                            {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }
                          )}{' '}
                          บาท (ยังไม่หักค่าธรรมเนียมช่องทางชำระเงิน)
                        </>
                      ) : (
                        'ยังไม่สามารถแสดงอัตราคอมมิชชันของร้านได้ กรุณาตรวจสอบที่หน้าการเงินและรับเงิน'
                      )}
                    </Alert>
                  </Grid>
                )}
                {isLicenseProduct && (
                  <>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="รูปแบบการเรียกเก็บเงิน"
                        value={form.licenseBillingCycle}
                        onChange={(event) => {
                          const cycle = event.target.value as
                            | 'one_time'
                            | 'monthly'
                            | 'yearly'
                            | 'contract';
                          setForm((current) => ({
                            ...current,
                            licenseBillingCycle: cycle,
                            licenseDurationType:
                              cycle === 'one_time' ? current.licenseDurationType : 'days',
                            grantDurationDays:
                              cycle === 'monthly'
                                ? '30'
                                : cycle === 'yearly'
                                  ? '365'
                                  : current.grantDurationDays,
                          }));
                        }}
                        helperText={
                          form.licenseBillingCycle === 'contract'
                            ? 'กำหนดระยะเวลาและเงื่อนไขเฉพาะในข้อเสนอ/สัญญา'
                            : ['monthly', 'yearly'].includes(form.licenseBillingCycle)
                              ? 'ตัดบัตรอัตโนมัติผ่าน Stripe จนกว่าจะยกเลิก'
                              : 'ชำระครั้งเดียว'
                        }
                      >
                        <MenuItem value="one_time">ครั้งเดียว / ซื้อขาด</MenuItem>
                        <MenuItem value="monthly">รายเดือน — ต่ออายุอัตโนมัติ</MenuItem>
                        <MenuItem value="yearly">รายปี — ต่ออายุอัตโนมัติ</MenuItem>
                        <MenuItem value="contract">ตามสัญญา — กำหนดจำนวนวัน</MenuItem>
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        required
                        select
                        label="ระบบที่นำ License ไปใช้"
                        value={form.licenseTargetSystem}
                        onChange={(event) => {
                          const licenseTargetSystem = event.target.value as 'marketplace' | 'ekru';
                          setForm((current) => ({
                            ...current,
                            licenseTargetSystem,
                            licenseScope:
                              licenseTargetSystem === 'marketplace' ? 'individual' : 'school',
                            grantsFeatureKeys: current.grantsFeatureKeys.filter((key) =>
                              licenseTargetSystem === 'marketplace'
                                ? key.startsWith('marketplace.')
                                : !key.startsWith('marketplace.')
                            ),
                            grantsPlanCode: '',
                          }));
                        }}
                        helperText={
                          form.licenseTargetSystem === 'marketplace'
                            ? 'เปิดใช้ภายใน E-KRU Marketplace นี้'
                            : 'เปิดใช้ในระบบ E-KRU ตามบทบาทผู้ใช้งาน'
                        }
                      >
                        <MenuItem value="marketplace">E-KRU Marketplace — แอปนี้</MenuItem>
                        <MenuItem value="ekru">ระบบ E-KRU — e-kru.com</MenuItem>
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        select
                        label="ขอบเขต License"
                        value={form.licenseScope}
                        disabled={form.licenseTargetSystem === 'marketplace'}
                        onChange={(event) => {
                          const licenseScope = event.target.value as
                            | 'individual'
                            | 'school'
                            | 'teacher'
                            | 'platform';
                          setForm((current) => ({
                            ...current,
                            licenseScope,
                            grantsPlanCode: '',
                            grantsFeatureKeys:
                              licenseScope === 'teacher'
                                ? current.grantsFeatureKeys.filter((key) =>
                                    key.startsWith('teacher.')
                                  )
                                : licenseScope === 'school'
                                  ? current.grantsFeatureKeys.filter(
                                      (key) => key !== MARKETPLACE_SELLER_LINE_FEATURE.key
                                    )
                                  : current.grantsFeatureKeys,
                            licenseMaxTeachers: '',
                            licenseMaxStudents: '',
                            licenseMaxSchoolAdmins: '',
                            licenseLineQuota: '',
                          }));
                        }}
                      >
                        {form.licenseTargetSystem === 'marketplace' ? (
                          <MenuItem value="individual">บุคคล — ใช้ใน Marketplace</MenuItem>
                        ) : (
                          [
                            <MenuItem key="individual" value="individual">
                              บุคคล — ไม่ต้องสังกัดโรงเรียน
                            </MenuItem>,
                            <MenuItem key="school" value="school">
                              ทั้งโรงเรียน
                            </MenuItem>,
                            <MenuItem key="teacher" value="teacher">
                              รายครูภายใต้โรงเรียน
                            </MenuItem>,
                            ...(user?.role === 'master_admin'
                              ? [
                                  <MenuItem key="platform" value="platform">
                                    ทุกคนในแพลตฟอร์ม
                                  </MenuItem>,
                                ]
                              : []),
                          ]
                        )}
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="รูปแบบระยะเวลา"
                        value={isPerpetualLicense ? 'perpetual' : form.licenseDurationType}
                        disabled={
                          form.grantsFeatureKeys.includes(MARKETPLACE_SELLER_LINE_FEATURE.key) ||
                          form.licenseBillingCycle !== 'one_time' ||
                          selectedSubscriptionPlan?.billing_cycle === 'monthly' ||
                          selectedSubscriptionPlan?.billing_cycle === 'yearly'
                        }
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            licenseDurationType: event.target.value as 'days' | 'perpetual',
                          }))
                        }
                      >
                        <MenuItem value="perpetual">ซื้อขาด — ไม่มีวันหมดอายุ</MenuItem>
                        <MenuItem value="days">กำหนดจำนวนวัน</MenuItem>
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      {isPerpetualLicense ? (
                        <Alert severity="success" sx={{ minHeight: 56, alignItems: 'center' }}>
                          ผู้ซื้อชำระครั้งเดียวและใช้งานได้ตลอด จนกว่าจะคืนเงินหรือเพิกถอนสิทธิ์
                        </Alert>
                      ) : (
                        <TextField
                          fullWidth
                          type="number"
                          label="ระยะเวลาปลดล็อก (วัน)"
                          value={form.grantDurationDays}
                          disabled={
                            selectedSubscriptionPlan?.billing_cycle === 'monthly' ||
                            selectedSubscriptionPlan?.billing_cycle === 'yearly'
                          }
                          slotProps={{ htmlInput: { min: 1 } }}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              grantDurationDays: event.target.value,
                            }))
                          }
                        />
                      )}
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="จำนวนสิทธิ์สูงสุด"
                        placeholder="ไม่ระบุ = ไม่จำกัด"
                        value={form.licenseQuota}
                        slotProps={{ htmlInput: { min: 1, step: 1 } }}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            licenseQuota: event.target.value,
                          }))
                        }
                        helperText="จำกัดจำนวนครั้งที่ซื้อ/รับสิทธิ์ได้ เช่น เปิดฟรีแค่ 10 สิทธิ์แรก เว้นว่างไว้หากไม่จำกัด"
                      />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      {['school', 'platform'].includes(form.licenseScope) && (
                        <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1 }}>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() =>
                              setForm((current) => ({
                                ...current,
                                grantsFeatureKeys: SCHOOL_FEATURES.map((feature) => feature.key),
                              }))
                            }
                          >
                            เลือกฟีเจอร์ E-KRU ทั้งระบบ
                          </Button>
                        </Stack>
                      )}
                      <Autocomplete
                        multiple
                        disableCloseOnSelect
                        disabled={Boolean(selectedSubscriptionPlan)}
                        options={licenseFeatures}
                        value={licenseFeatures.filter((feature) =>
                          form.grantsFeatureKeys.includes(feature.key)
                        )}
                        getOptionLabel={(option) => `${option.group} · ${option.label}`}
                        isOptionEqualToValue={(option, value) => option.key === value.key}
                        onChange={(_event, values) =>
                          setForm((current) => ({
                            ...current,
                            grantsFeatureKeys: values.map((feature) => feature.key),
                          }))
                        }
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            required
                            label="ฟีเจอร์ในแพ็กเกจ"
                            placeholder="เลือกได้หลายฟีเจอร์"
                            helperText={
                              selectedSubscriptionPlan
                                ? `ดึง ${selectedSubscriptionPlan.enabled_features.length} ฟีเจอร์จากแพ็กเกจ ${selectedSubscriptionPlan.name}`
                                : form.licenseScope === 'teacher'
                                  ? 'License รายครูเลือกได้เฉพาะฟีเจอร์สำหรับครู'
                                  : form.licenseScope === 'individual'
                                    ? 'สิทธิ์จะเปิดให้บัญชีผู้ซื้อรายบุคคล'
                                    : form.licenseScope === 'platform'
                                      ? 'Master Admin เปิดใช้ครั้งเดียว ผู้ใช้ปัจจุบันและผู้ใช้ใหม่ทุกคนจะได้รับสิทธิ์'
                                      : 'สิทธิ์จะเปิดให้ผู้ใช้ทั้งโรงเรียน'
                            }
                          />
                        )}
                      />
                    </Grid>
                    {form.licenseScope === 'teacher' && (
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          type="number"
                          label="จำนวน Seat ครู"
                          value={form.licenseSeatCount}
                          slotProps={{ htmlInput: { min: 1, step: 1 } }}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              licenseSeatCount: event.target.value,
                            }))
                          }
                          helperText="จำนวนครูสูงสุดที่โรงเรียนเพิ่มเข้า License นี้ได้"
                        />
                      </Grid>
                    )}
                    {form.licenseTargetSystem === 'ekru' && form.licenseScope !== 'teacher' && (
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          fullWidth
                          select
                          label="แพ็กเกจจากระบบ E-KRU"
                          value={form.grantsPlanCode}
                          disabled={subscriptionPlansLoading}
                          onChange={(event) => {
                            const plan = compatibleSubscriptionPlans.find(
                              (item) => item.code === event.target.value
                            );
                            setForm((current) =>
                              plan
                                ? {
                                    ...current,
                                    grantsPlanCode: plan.code,
                                    licenseBillingCycle:
                                      plan.billing_cycle === 'monthly'
                                        ? 'monthly'
                                        : plan.billing_cycle === 'yearly'
                                          ? 'yearly'
                                          : 'contract',
                                    grantsFeatureKeys: plan.enabled_features,
                                    price: String(plan.price),
                                    licenseDurationType:
                                      plan.billing_cycle === 'monthly' ||
                                      plan.billing_cycle === 'yearly'
                                        ? 'days'
                                        : current.licenseDurationType,
                                    grantDurationDays:
                                      plan.billing_cycle === 'monthly'
                                        ? '30'
                                        : plan.billing_cycle === 'yearly'
                                          ? '365'
                                          : current.grantDurationDays,
                                    licenseMaxTeachers: String(plan.max_teachers),
                                    licenseMaxStudents: String(plan.max_students),
                                    licenseMaxSchoolAdmins: String(plan.max_school_admins),
                                    licenseLineQuota: String(plan.max_line_notifications),
                                  }
                                : { ...current, grantsPlanCode: '' }
                            );
                          }}
                          helperText={
                            subscriptionPlansError ||
                            (selectedSubscriptionPlan
                              ? `${selectedSubscriptionPlan.code} · ${selectedSubscriptionPlan.billing_cycle === 'monthly' ? 'รายเดือน' : selectedSubscriptionPlan.billing_cycle === 'yearly' ? 'รายปี' : 'กำหนดเอง'} · ${Number(selectedSubscriptionPlan.price).toLocaleString('th-TH')} บาท`
                              : 'เลือกเพื่อดึง Feature และข้อจำกัดจาก subscription_plans อัตโนมัติ')
                          }
                        >
                          <MenuItem value="">ไม่เชื่อมแพ็กเกจ / กำหนดสิทธิ์เอง</MenuItem>
                          {!selectedSubscriptionPlan && form.grantsPlanCode && (
                            <MenuItem value={form.grantsPlanCode}>
                              {form.grantsPlanCode} (ไม่พบหรือปิดใช้งานแล้ว)
                            </MenuItem>
                          )}
                          {compatibleSubscriptionPlans.map((plan) => (
                            <MenuItem key={plan.id} value={plan.code}>
                              {plan.name} ({plan.code})
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                    )}
                    {form.licenseScope === 'school' &&
                      [
                        ['licenseMaxSchoolAdmins', 'จำนวนผู้ดูแลสูงสุด'],
                        ['licenseMaxTeachers', 'จำนวนครูสูงสุด'],
                        ['licenseMaxStudents', 'จำนวนนักเรียนสูงสุด'],
                        ['licenseLineQuota', 'LINE quota'],
                      ].map(([key, label]) => (
                        <Grid key={key} size={{ xs: 12, sm: 6 }}>
                          <TextField
                            fullWidth
                            type="number"
                            label={label}
                            disabled={Boolean(selectedSubscriptionPlan)}
                            value={form[key as keyof typeof form] as string}
                            slotProps={{ htmlInput: { min: 0, step: 1 } }}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                [key]: event.target.value,
                              }))
                            }
                          />
                        </Grid>
                      ))}
                  </>
                )}
              </Grid>
            </FormSection>

            <FormSection
              number="04"
              title="ตัวอย่างก่อนซื้อ — ภาพและไฟล์"
              description="ทุกคนเห็นก่อนซื้อ เพิ่มภาพพรีวิวและไฟล์ตัวอย่างเพื่อช่วยตัดสินใจ ส่วนไฟล์จริงอยู่ในส่วน 05"
              icon={<RiImageAddLine />}
            >
              <Stack spacing={2.5}>
                <Stack
                  spacing={1.5}
                  sx={{
                    p: { xs: 2, md: 2.5 },
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        display: 'grid',
                        borderRadius: 1,
                        placeItems: 'center',
                        color: 'primary.main',
                        bgcolor: 'primary.lighter',
                      }}
                    >
                      <RiImageAddLine size={18} />
                    </Box>
                    <Typography variant="subtitle1">04.1 ภาพพรีวิวสินค้า — เห็นก่อนซื้อ</Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    เพิ่มภาพรายละเอียดหรือภาพตัวอย่างที่ผู้ซื้อจะเห็นถัดจากภาพปก · อย่างน้อย 1 รูป ·
                    สูงสุด 8 รูป · ภาพละไม่เกิน 3 MB
                  </Typography>
                  <Upload
                    multiple
                    value={pendingPreviewImages}
                    accept={COVER_IMAGE_ACCEPT}
                    maxSize={MAX_PREVIEW_IMAGE_SIZE}
                    loading={imagesUploading}
                    disabled={imagesUploading}
                    onDrop={handlePreviewDrop}
                    onRemove={(file) =>
                      setPendingPreviewImages((current) => current.filter((item) => item !== file))
                    }
                    onRemoveAll={() => setPendingPreviewImages([])}
                    sx={{ height: 170 }}
                  />
                  {!!pendingPreviewImages.length && (
                    <Alert severity="info" variant="outlined">
                      ภาพพรีวิวใหม่ {pendingPreviewImages.length} รูปเป็นไฟล์ชั่วคราว
                      และจะอัปโหลดเมื่อกดบันทึกเท่านั้น
                    </Alert>
                  )}
                  {!!previewImages.length && (
                    <Grid container spacing={1.5}>
                      {previewImages.map((image) => (
                        <Grid key={image.id} size={{ xs: 6, sm: 4, md: 3 }}>
                          <Box
                            sx={{
                              position: 'relative',
                              borderRadius: 1.5,
                              overflow: 'hidden',
                              border: '1px solid',
                              borderColor: 'divider',
                            }}
                          >
                            <Box
                              component="img"
                              src={image.url}
                              alt={image.file_name}
                              sx={{
                                width: '100%',
                                height: 120,
                                objectFit: 'cover',
                                display: 'block',
                              }}
                            />
                            <IconButton
                              size="small"
                              onClick={() => handleImageDelete(image.id)}
                              sx={{
                                position: 'absolute',
                                top: 4,
                                right: 4,
                                bgcolor: 'background.paper',
                              }}
                            >
                              <RemixIcon icon="mingcute:close-line" width={14} />
                            </IconButton>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Stack>
                {!isLicenseProduct && (!skipsFileUpload || sampleFiles.length > 0) && renderFileUploadGroup(true)}
              </Stack>
            </FormSection>

            <FormSection
              number="05"
              title="ของที่ส่งมอบ — ให้ลูกค้าหลังซื้อ"
              description="แนบไฟล์จริง ลิงก์ใช้งาน หรือเขียนเนื้อหาฉบับเต็มที่ลูกค้าจะได้รับ"
              icon={<RiGiftLine />}
            >
              <Stack spacing={3}>
                <Alert severity="info" variant="outlined">
                  ลูกค้าเข้าถึงไฟล์ ลิงก์ และข้อความส่วนนี้ผ่านรายการซื้อหลังได้รับสิทธิ์
                </Alert>

                {!isLicenseProduct && (!skipsFileUpload || realFiles.length > 0) && renderFileUploadGroup(false)}

                <Stack
                  spacing={1.5}
                  sx={{
                    p: { xs: 2, md: 2.5 },
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        display: 'grid',
                        borderRadius: 1,
                        placeItems: 'center',
                        color: 'primary.main',
                        bgcolor: 'primary.lighter',
                      }}
                    >
                      <RemixIcon icon="eva:link-2-fill" width={18} />
                    </Box>
                    <Box>
                      <Typography variant="subtitle1">
                        {isLinkDelivery
                          ? 'ลิงก์สำหรับลูกค้าหลังซื้อ (อย่างน้อย 1 ลิงก์)'
                          : '05.2 ลิงก์สำหรับลูกค้าหลังซื้อ (ไม่บังคับ)'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      เช่น Google Drive, Canva หรือเว็บไซต์สำหรับเข้าใช้งาน · สูงสุด 3 ลิงก์
                    </Typography>
                  </Box>

                  {form.externalLinks.map((link, index) => {
                    const labelError = !link.label.trim() || link.label.trim().length > 80;
                    const urlError = !isValidExternalUrl(link.url.trim());

                    return (
                      <Stack
                        key={`external-link-${index}`}
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1}
                        alignItems={{ xs: 'stretch', sm: 'flex-start' }}
                      >
                        <TextField
                          fullWidth
                          label={`ชื่อลิงก์ ${index + 1}`}
                          placeholder="เช่น เปิดไฟล์ Canva"
                          value={link.label}
                          error={labelError}
                          helperText={
                            labelError
                              ? link.label.trim().length > 80
                                ? 'ชื่อลิงก์ต้องไม่เกิน 80 ตัวอักษร'
                                : 'กรุณากรอกชื่อลิงก์'
                              : ' '
                          }
                          slotProps={{ htmlInput: { maxLength: 80 } }}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              externalLinks: current.externalLinks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label: event.target.value } : item
                              ),
                            }))
                          }
                        />
                        <TextField
                          fullWidth
                          type="url"
                          label="URL"
                          placeholder="https://example.com"
                          value={link.url}
                          error={urlError}
                          helperText={
                            urlError ? 'กรุณากรอก URL ที่ขึ้นต้นด้วย http:// หรือ https://' : ' '
                          }
                          slotProps={{ htmlInput: { maxLength: 2048 } }}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              externalLinks: current.externalLinks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, url: event.target.value } : item
                              ),
                            }))
                          }
                        />
                        <IconButton
                          aria-label={`ลบลิงก์ ${index + 1}`}
                          color="error"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              externalLinks: current.externalLinks.filter(
                                (_, itemIndex) => itemIndex !== index
                              ),
                            }))
                          }
                          sx={{ mt: { sm: 1 } }}
                        >
                          <RiDeleteBinLine size={18} />
                        </IconButton>
                      </Stack>
                    );
                  })}

                  {form.externalLinks.length < MAX_EXTERNAL_LINKS && (
                    <Button
                      variant="outlined"
                      startIcon={<RiAddLine />}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          externalLinks: [...current.externalLinks, { label: '', url: '' }],
                        }))
                      }
                      sx={{ alignSelf: 'flex-start' }}
                    >
                      เพิ่มลิงก์
                    </Button>
                  )}
                  <Typography variant="caption" color="text.secondary">
                    เพิ่มแล้ว {form.externalLinks.length}/{MAX_EXTERNAL_LINKS} ลิงก์
                  </Typography>
                </Stack>

                <Stack
                  spacing={1.5}
                  sx={{
                    p: { xs: 2, md: 2.5 },
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        display: 'grid',
                        borderRadius: 1,
                        placeItems: 'center',
                        color: 'primary.main',
                        bgcolor: 'primary.lighter',
                      }}
                    >
                      <RemixIcon icon="solar:document-text-bold-duotone" width={18} />
                    </Box>
                    <Box>
                      <Typography variant="subtitle1">
                        05.3 เนื้อหาฉบับเต็ม / ข้อความหลังซื้อ (ไม่บังคับ)
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        ผู้ซื้อที่ชำระเงินแล้วเท่านั้นจึงจะเห็นข้อความนี้
                      </Typography>
                    </Box>
                  </Stack>
                  <Alert severity="info" variant="outlined">
                    ใช้สำหรับ Prompt, Template, รหัส, ขั้นตอนเข้าใช้งาน
                    หรือเนื้อหาที่ต้องส่งมอบเพิ่มเติมจากไฟล์และลิงก์
                  </Alert>
                  <Editor
                    fullItem
                    value={form.purchaseBenefitsHtml}
                    onChange={(value) =>
                      setForm((current) => ({ ...current, purchaseBenefitsHtml: value }))
                    }
                    placeholder={`ตัวอย่าง\nคุณคือครูผู้เชี่ยวชาญด้านการจัดการเรียนรู้\n\nวิชา: {{subject}}\nระดับชั้น: {{grade}}\nเวลา: {{duration}}`}
                    sx={{ minHeight: { xs: 320, md: 420 } }}
                  />
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={0.75}
                    justifyContent="space-between"
                  >
                    <Typography variant="caption" color="text.secondary">
                      ข้อความ เช่น {'{{subject}}'} จะถูกเก็บและส่งให้ลูกค้าตามที่พิมพ์
                    </Typography>
                    <Typography
                      variant="caption"
                      color={
                        form.purchaseBenefitsHtml.length > MAX_PURCHASE_BENEFITS_HTML_LENGTH
                          ? 'error'
                          : 'text.secondary'
                      }
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      {form.purchaseBenefitsHtml.length.toLocaleString('th-TH')}/
                      {MAX_PURCHASE_BENEFITS_HTML_LENGTH.toLocaleString('th-TH')} ตัวอักษร
                    </Typography>
                  </Stack>
                </Stack>

                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: 2,
                    bgcolor: (theme) => theme.palette.success.lighter,
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                    ระบบจะส่งมอบให้อัตโนมัติ
                  </Typography>
                  <Stack spacing={1.25}>
                    {isLicenseProduct ? (
                      <>
                        <Stack direction="row" spacing={1} alignItems="flex-start">
                          <RiCheckboxCircleLine size={20} color="#16A34A" />
                          <Typography variant="body2">
                            เปิดสิทธิ์ License หลังยืนยันการชำระเงินสำเร็จ
                          </Typography>
                        </Stack>
                        <Stack direction="row" spacing={1} alignItems="flex-start">
                          <RiCheckboxCircleLine size={20} color="#16A34A" />
                          <Typography variant="body2">
                            {isPerpetualLicense
                              ? `สิทธิ์ถาวร · ${form.grantsFeatureKeys.length} ฟีเจอร์`
                              : `ใช้งาน ${Number(form.grantDurationDays) || 0} วัน · ${
                                  form.grantsFeatureKeys.length
                                } ฟีเจอร์`}
                          </Typography>
                        </Stack>
                      </>
                    ) : (
                      <Stack direction="row" spacing={1} alignItems="flex-start">
                        <RiCheckboxCircleLine size={20} color="#16A34A" />
                        <Typography variant="body2">
                          {isDocumentUnlock
                            ? 'เปิดสิทธิ์ใช้แม่แบบใน E-KRU หลังยืนยันการชำระเงินสำเร็จ'
                            : realFileCount > 0
                            ? `ไฟล์สินค้าฉบับเต็ม ${realFileCount} ไฟล์ พร้อมดาวน์โหลดจากรายละเอียดการซื้อ`
                            : form.externalLinks.length > 0
                              ? `ลิงก์ส่งมอบ ${form.externalLinks.length} ลิงก์ พร้อมเปิดจากรายละเอียดการซื้อ`
                              : plainTextLength(form.purchaseBenefitsHtml) > 0
                                ? 'ข้อความส่งมอบเพิ่มเติม พร้อมแสดงในรายละเอียดการซื้อหลังชำระเงิน'
                                : isFileOptional
                                  ? 'ผู้ซื้อเข้าดูรายละเอียดและขั้นตอนรับสินค้าหรือบริการได้จากรายการซื้อ'
                                  : 'ยังไม่มีสิ่งที่จะส่งมอบ กรุณาเพิ่มไฟล์ ลิงก์ หรือข้อความอย่างน้อย 1 รายการ'}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Box>
              </Stack>
            </FormSection>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={3} sx={{ position: { lg: 'sticky' }, top: { lg: 96 } }}>
            <Card variant="outlined" sx={{ overflow: 'hidden' }}>
              <Upload
                value={pendingCover ?? coverImage?.url ?? null}
                accept={COVER_IMAGE_ACCEPT}
                maxSize={MAX_COVER_SIZE}
                loading={imagesUploading}
                disabled={imagesUploading}
                onDrop={handleCoverDrop}
                onDelete={
                  pendingCover
                    ? () => setPendingCover(null)
                    : coverImage
                      ? () => {
                          handleImageDelete(coverImage.id);
                        }
                      : undefined
                }
                placeholder={
                  <Stack alignItems="center" spacing={1}>
                    <RiImageAddLine size={48} />
                    <Typography variant="subtitle2">เพิ่มภาพปกสินค้า</Typography>
                    <Typography variant="caption" color="text.secondary">
                      คลิกหรือลากรูปภาพมาวาง
                    </Typography>
                  </Stack>
                }
                helperText={
                  <Typography variant="caption" color="text.secondary">
                    <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>
                      ขนาดแนะนำ 1,600 × 1,000 พิกเซล (16:10)
                    </Box>
                    {pendingCover
                      ? 'กำลังแสดงตัวอย่าง · รูปจะอัปโหลดเมื่อกดบันทึก'
                      : coverImage
                        ? 'คลิกที่ภาพเพื่อเปลี่ยนภาพปก · ปุ่ม × สำหรับลบ'
                        : 'PNG, JPEG หรือ WEBP ไม่เกิน 4 MB'}
                  </Typography>
                }
                sx={{
                  minHeight: 0,
                  aspectRatio: '16 / 10',
                  border: 0,
                  borderRadius: 0,
                  bgcolor: 'background.neutral',
                }}
              />
              <Box sx={{ p: 2.5 }}>
                <Typography variant="overline" color="text.secondary">
                  ตัวอย่างหน้าสินค้า
                </Typography>
                <Typography variant="h6" sx={{ mt: 0.5 }}>
                  {previewTitle || 'ชื่อสินค้าของคุณ'}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, minHeight: 42 }}>
                  {previewShortDescription || 'คำอธิบายสั้นจะแสดงบริเวณนี้'}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
                  <Typography variant="h5" color="primary.main">
                    {selectedSaleType?.pricing_mode === 'free'
                      ? 'ฟรี'
                      : `${previewPricing.salePrice.toLocaleString('th-TH')} บาท`}
                  </Typography>
                  {selectedSaleType?.pricing_mode !== 'free' && previewPricing.hasDiscount && (
                    <>
                      <Typography
                        variant="body2"
                        color="text.disabled"
                        sx={{ textDecoration: 'line-through' }}
                      >
                        {previewPricing.listPrice.toLocaleString('th-TH')} บาท
                      </Typography>
                      <Chip
                        size="small"
                        color="error"
                        label={`ลด ${previewPricing.discountPercent}%`}
                      />
                    </>
                  )}
                </Stack>
              </Box>
            </Card>

            <Card variant="outlined" sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="h6">ความพร้อมของสินค้า</Typography>
                <Chip
                  size="small"
                  color={requirements.length ? 'warning' : 'success'}
                  label={requirements.length ? `เหลือ ${requirements.length}` : 'พร้อมส่ง'}
                />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                รายการจำเป็นก่อนส่งตรวจ
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Stack spacing={1}>
                {readinessItems
                  .filter((item) => !item.optional || !item.completed)
                  .map((item) => (
                    <Stack
                      key={item.label}
                      direction="row"
                      spacing={1.25}
                      alignItems="center"
                      sx={{
                        px: 1.25,
                        py: 1,
                        borderRadius: 1.25,
                        bgcolor: item.completed ? 'success.lighter' : 'background.neutral',
                      }}
                    >
                      {item.completed ? (
                        <RiCheckboxCircleLine size={20} color="var(--palette-success-main)" />
                      ) : (
                        <RiCheckboxBlankCircleLine size={20} color="var(--palette-text-disabled)" />
                      )}
                      <Typography
                        variant="body2"
                        color={item.completed ? 'success.darker' : 'text.secondary'}
                        sx={{ fontWeight: item.completed ? 600 : 400 }}
                      >
                        {item.label}
                      </Typography>
                    </Stack>
                  ))}
              </Stack>
              {!requirements.length && (
                <Alert severity="success" variant="outlined" sx={{ mt: 2 }}>
                  ข้อมูลครบถ้วน พร้อมส่งให้ผู้ดูแลตรวจสอบ
                </Alert>
              )}

              <FormControlLabel
                sx={{ mt: 2, mr: 0, alignItems: 'flex-start' }}
                control={
                  <Checkbox
                    checked={form.facebookShareAllowed}
                    disabled={saving}
                    onChange={(_, checked) =>
                      setValue('facebookShareAllowed', checked, { shouldDirty: true })
                    }
                    sx={{ flexShrink: 0, width: 40, height: 40, mt: -1 }}
                  />
                }
                label={
                  <Stack spacing={0.5} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      อนุญาตให้ E-KRU แชร์ภาพหรือเนื้อหาของสินค้านี้บนเพจ Facebook ของ E-KRU
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ไม่บังคับ · ยกเลิกได้โดยเอาเครื่องหมายออกแล้วบันทึก
                      การยกเลิกจะไม่ลบโพสต์เดิม
                    </Typography>
                  </Stack>
                }
                disableTypography
              />

              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                ก่อนส่งตรวจ ระบบจะแสดงเงื่อนไขการเผยแพร่สินค้าและนโยบายฉบับล่าสุดให้ตรวจสอบตาม{' '}
                <Link
                  component={RouterLink}
                  href={paths.legal.productContentPolicy}
                  target="_blank"
                >
                  นโยบายสินค้า
                </Link>
                ,{' '}
                <Link component={RouterLink} href={paths.legal.copyrightTakedown} target="_blank">
                  นโยบายลิขสิทธิ์
                </Link>{' '}
                และ{' '}
                <Link
                  component={RouterLink}
                  href={paths.legal.digitalProductLicense}
                  target="_blank"
                >
                  สิทธิการใช้สินค้าดิจิทัล
                </Link>
              </Alert>

              <Stack spacing={1.25} sx={{ mt: 3 }}>
                <Button
                  fullWidth
                  variant="outlined"
                  loading={saveAction === 'draft'}
                  disabled={saving}
                  startIcon={<RiSaveLine />}
                  onClick={() => saveProduct(false)}
                >
                  บันทึกฉบับร่าง
                </Button>
                <Button
                  fullWidth
                  variant="contained"
                  loading={saveAction === 'submit'}
                  disabled={saving || Boolean(requirements.length)}
                  startIcon={<RiCheckboxCircleLine />}
                  onClick={() => {
                    if (saveInProgressRef.current) return;
                    setError('');
                    setSubmissionAcceptance(initialProductSubmissionAcceptance);
                    setSubmissionDialogOpen(true);
                  }}
                >
                  {user?.role === 'master_admin' ? 'เผยแพร่สินค้า' : 'ส่งตรวจอนุมัติ'}
                </Button>
              </Stack>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.5 }}>
                {user?.role === 'master_admin'
                  ? 'สินค้าจากร้านค้าทางการจะเผยแพร่ทันที'
                  : 'สินค้าจะแสดงใน Marketplace หลังผู้ดูแลอนุมัติ'}
              </Typography>
            </Card>
          </Stack>
        </Grid>
      </Grid>
      <Dialog
        open={feeNoteOpen}
        onClose={() => setFeeNoteOpen(false)}
        maxWidth="md"
        fullWidth
        aria-labelledby="product-fee-note-title"
      >
        <DialogTitle id="product-fee-note-title">ค่าธรรมเนียมและตัวอย่างรายรับผู้ขาย</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            ตัวอย่างขายสินค้า 100 บาท โดยหักค่าดำเนินการ Stripe และค่าคอมมิชชัน E-KRU
            ตามอัตราของร้าน
          </Typography>
          {!commissionRateKnown && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              ยังไม่ทราบอัตราคอมมิชชันของร้าน จึงยังประมาณรายรับสุทธิไม่ได้
            </Alert>
          )}
          <Stack spacing={2}>
            {[
              {
                label: 'ตัวอย่างที่ 1: บัตรผ่าน Stripe',
                detail: 'บัตรเครดิต/เดบิตในประเทศ',
                fee: 13.65,
                rate: '3.65% + 10 บาท',
              },
              {
                label: 'ตัวอย่างที่ 2: PromptPay ผ่าน Stripe',
                detail: 'ผู้ซื้อเลือก PromptPay บนหน้า Stripe แล้วสแกน QR ด้วยแอปธนาคาร',
                fee: 1.65,
                rate: '1.65% ของยอดชำระ',
              },
            ].map((example) => (
              <Card
                key={example.label}
                variant="outlined"
                sx={{ p: 2, bgcolor: 'warning.lighter', borderColor: 'warning.light' }}
              >
                <Typography variant="subtitle1">{example.label}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {example.detail}
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                    gap: 2,
                  }}
                >
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Stripe ได้รับโดยประมาณ
                    </Typography>
                    <Typography variant="h6" color="error.main">
                      ฿{example.fee.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {example.rate}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      ระบบ E-KRU ได้รับ
                    </Typography>
                    <Typography variant="h6" color="warning.dark">
                      {commissionRateKnown ? `฿${commissionRate.toFixed(2)}` : '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      คอมมิชชัน {commissionRateKnown ? `${commissionRate}%` : 'ยังไม่ทราบอัตรา'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      ผู้ขายได้รับประมาณ
                    </Typography>
                    <Typography variant="h5" color="success.main">
                      {commissionRateKnown
                        ? `฿${Math.max(0, 100 - example.fee - commissionRate).toFixed(2)}`
                        : '—'}
                    </Typography>
                  </Box>
                </Box>
              </Card>
            ))}
          </Stack>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
            ตัวเลขเป็นตัวอย่างก่อนทำรายการ ค่าธรรมเนียมจริงให้ยึดจาก Stripe Balance Transaction
            ของรายการนั้น และอาจต่างกันตามประเภทการชำระ ประเทศของบัตร การแปลงสกุลเงิน
            อัตราเฉพาะบัญชี หรือค่าบริการและภาษีที่เกี่ยวข้อง
          </Typography>
          <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
            <Link component={RouterLink} href={`${paths.marketplace.sellerFinance}?tab=sales`}>
              ดูยอดหักจริงในรายการขาย
            </Link>
            <Link href="https://stripe.com/th/pricing" target="_blank" rel="noopener noreferrer">
              อัตราค่าบริการ Stripe
            </Link>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFeeNoteOpen(false)}>ปิด</Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={lookupDialogKind !== null}
        maxWidth="xs"
        fullWidth
        onClose={() => {
          if (!categoryForm.formState.isSubmitting) setLookupDialogKind(null);
        }}
        aria-labelledby="create-category-title"
      >
        <DialogTitle id="create-category-title">เพิ่ม{lookupLabel}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {lookupLabel}ใช้ร่วมกันได้ทุกคน หากชื่อซ้ำจะเลือกรายการเดิม
            รายการที่ยังไม่เคยบันทึกกับสินค้าจะถูกลบหลัง 24 ชั่วโมง
          </Typography>
          <TextField
            fullWidth
            autoFocus
            label={`ชื่อ${lookupLabel}`}
            sx={{ mt: 1 }}
            {...categoryForm.register('name')}
            disabled={categoryForm.formState.isSubmitting}
            error={Boolean(categoryForm.formState.errors.name)}
            helperText={categoryForm.formState.errors.name?.message || '2–80 ตัวอักษร'}
            slotProps={{ htmlInput: { maxLength: 80 } }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void handleCreateCategory();
              }
            }}
          />
          {lookupDialogKind === 'grade-levels' && (
            <TextField
              select
              fullWidth
              label="กลุ่มระดับชั้น"
              {...categoryForm.register('gradeGroup')}
              defaultValue="other"
              disabled={categoryForm.formState.isSubmitting}
              sx={{ mt: 2 }}
              helperText="ใช้จัดกลุ่มตัวกรองค้นหาสินค้า"
            >
              <MenuItem value="kindergarten">อนุบาล</MenuItem>
              <MenuItem value="primary">ประถมศึกษา</MenuItem>
              <MenuItem value="secondary">มัธยมศึกษา</MenuItem>
              <MenuItem value="other">อื่น ๆ</MenuItem>
            </TextField>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            color="inherit"
            disabled={categoryForm.formState.isSubmitting}
            onClick={() => setLookupDialogKind(null)}
          >
            ยกเลิก
          </Button>
          <Button
            variant="contained"
            loading={categoryForm.formState.isSubmitting}
            startIcon={<RiAddLine />}
            onClick={() => void handleCreateCategory()}
          >
            สร้าง{lookupLabel}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        fullWidth
        maxWidth="xs"
        open={Boolean(tagToDelete)}
        onClose={() => {
          if (!deletingTagId) setTagToDelete(null);
        }}
      >
        <DialogTitle>ลบแท็กของฉัน</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            เมื่อลบแล้วจะไม่สามารถกู้คืนแท็กนี้ได้
          </Alert>
          <Typography>
            ต้องการลบแท็ก <strong>“{tagToDelete?.name}”</strong> ใช่หรือไม่
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            ระบบอนุญาตให้ลบได้เฉพาะแท็กที่ยังไม่เคยบันทึกใช้กับสินค้า
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button
            color="inherit"
            disabled={Boolean(deletingTagId)}
            onClick={() => setTagToDelete(null)}
          >
            ยกเลิก
          </Button>
          <Button
            color="error"
            variant="contained"
            loading={Boolean(deletingTagId)}
            onClick={() => tagToDelete && void handleDeleteSellerTag(tagToDelete)}
          >
            ลบแท็ก
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        fullWidth
        maxWidth="md"
        open={submissionDialogOpen}
        aria-labelledby="product-submission-terms-title"
        slotProps={{
          paper: {
            sx: {
              maxWidth: 680,
              m: { xs: 1.5, sm: 3 },
              width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 48px)' },
              maxHeight: { xs: 'calc(100dvh - 24px)', sm: 'min(800px, calc(100dvh - 48px))' },
              borderRadius: 2.5,
            },
          },
        }}
        onClose={() => {
          if (!saving) setSubmissionDialogOpen(false);
        }}
      >
        <DialogTitle id="product-submission-terms-title" sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
          เงื่อนไขการเผยแพร่สินค้า
        </DialogTitle>
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
          {!!error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {submissionTermsLoading ? (
            <Box sx={{ py: 4, display: 'grid', placeItems: 'center' }}>
              <CircularProgress size={28} />
            </Box>
          ) : submissionTermsError ? (
            <Alert severity="error">{submissionTermsError}</Alert>
          ) : !submissionTerms ? (
            <Alert severity="warning">
              ยังไม่มีเงื่อนไขการเผยแพร่สินค้าฉบับเผยแพร่ กรุณาให้ผู้ดูแลเผยแพร่เอกสารฉบับสมบูรณ์
            </Alert>
          ) : (
            <Stack
                sx={{
                  p: { xs: 1.5, sm: 2.5 },
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                }}
              >
                <Editor
                  editable={false}
                  value={submissionTerms.content_html}
                  sx={{
                    minHeight: 0,
                    border: 0,
                    opacity: '1 !important',
                    bgcolor: 'transparent',
                    [`.${editorClasses.toolbar.root}`]: { display: 'none' },
                    [`.${editorClasses.content.root}`]: {
                      overflow: 'visible',
                      bgcolor: 'transparent',
                      '& .tiptap.ProseMirror': {
                        p: 0,
                        overflowWrap: 'anywhere',
                        '& :is(h1, h2, h3, h4, h5, h6)': {
                          fontSize: { xs: '1rem', sm: '1.125rem' },
                          fontWeight: 700,
                          lineHeight: 1.45,
                          mt: 2.5,
                          mb: 0.75,
                        },
                        '& :is(p, li)': {
                          fontSize: '0.875rem',
                          lineHeight: 1.65,
                        },
                        '& p': { mb: 1.25 },
                        '& > :first-child': { mt: 0 },
                        '& > :last-child': { mb: 0 },
                      },
                    },
                  }}
                />
              </Stack>
          )}
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2.5 }}>
            ระบบจะบันทึกวันเวลา รอบการส่ง และเวอร์ชันของ{' '}
            <Link component={RouterLink} href={paths.legal.productContentPolicy} target="_blank">
              นโยบายสินค้า
            </Link>
            ,{' '}
            <Link component={RouterLink} href={paths.legal.copyrightTakedown} target="_blank">
              นโยบายลิขสิทธิ์
            </Link>
            ,{' '}
            <Link component={RouterLink} href={paths.legal.productSubmissionTerms} target="_blank">
              เงื่อนไขการเผยแพร่สินค้า
            </Link>{' '}
            และเอกสารที่เกี่ยวข้องไว้เป็นหลักฐาน
          </Typography>
        </DialogContent>
        {submissionTerms && !submissionTermsLoading && !submissionTermsError && (
          <Box sx={{ px: { xs: 2, sm: 3 }, pt: 1, bgcolor: 'background.paper' }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={submissionAcceptance.accepted}
                  onChange={(event) => setSubmissionAcceptance({ accepted: event.target.checked })}
                />
              }
              label={
                <Typography variant="body2" fontWeight={600}>
                  ฉันได้อ่านและยอมรับเงื่อนไขการเผยแพร่สินค้าพร้อมรายละเอียดข้างต้น
                </Typography>
              }
              sx={{ ml: -1, mr: 0, alignItems: 'center' }}
            />
          </Box>
        )}
        <DialogActions
          disableSpacing
          sx={{
            gap: 1,
            flexWrap: 'wrap',
            px: { xs: 2, sm: 3 },
            pt: 1,
            pb: 2,
            '& > .MuiButton-root': { flex: { xs: '1 1 auto', sm: '0 0 auto' } },
          }}
        >
          <Button color="inherit" disabled={saving} onClick={() => setSubmissionDialogOpen(false)}>
            กลับไปตรวจสอบ
          </Button>
          <Button
            variant="contained"
            loading={saving}
            disabled={saving || !submissionTerms || !submissionAcceptance.accepted}
            startIcon={<RiCheckboxCircleLine />}
            onClick={async () => {
              const submitted = await saveProduct(true);
              if (submitted) setSubmissionDialogOpen(false);
            }}
          >
            ยืนยันและ{user?.role === 'master_admin' ? 'เผยแพร่' : 'ส่งตรวจ'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

function ProductStatusChip({ status }: { status: ProductStatus }) {
  const config = {
    draft: { label: 'ฉบับร่าง', color: 'default' },
    pending_review: { label: 'รอตรวจสอบ', color: 'warning' },
    published: { label: 'เผยแพร่แล้ว', color: 'success' },
    rejected: { label: 'ไม่ผ่านการตรวจ', color: 'error' },
    archived: { label: 'ระงับชั่วคราว', color: 'default' },
  }[status] as {
    label: string;
    color: 'default' | 'warning' | 'success' | 'error';
  };

  return <Chip variant="soft" color={config.color} label={`สถานะ: ${config.label}`} />;
}

function FormSection({
  number,
  title,
  description,
  icon,
  children,
}: {
  number: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card
      id={`product-section-${number}`}
      variant="outlined"
      sx={{
        scrollMarginTop: 100,
        p: 0,
        overflow: 'hidden',
        borderRadius: 2.5,
        borderColor: 'divider',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.04)',
      }}
    >
      <Box
        sx={{
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 2.5 },
          bgcolor: 'background.neutral',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={2} alignItems="center">
          <Box
            sx={{
              width: 48,
              height: 48,
              flexShrink: 0,
              borderRadius: 2,
              color: 'primary.main',
              bgcolor: 'primary.lighter',
              display: 'grid',
              placeItems: 'center',
              border: '1px solid',
              borderColor: 'primary.light',
            }}
          >
            {icon}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="overline"
              color="primary.main"
              sx={{ display: 'block', lineHeight: 1.4, fontWeight: 700 }}
            >
              ส่วนที่ {number}
            </Typography>
            <Chip
              size="small"
              variant="soft"
              color={number === '05' ? 'success' : 'primary'}
              label={
                number === '05'
                  ? 'ของจริง · ได้รับหลังซื้อ'
                  : number === '04'
                    ? 'ตัวอย่าง · ทุกคนดูได้ก่อนซื้อ'
                    : 'ข้อมูลหน้าขาย · ทุกคนเห็นก่อนซื้อ'
              }
              sx={{
                my: 0.75,
                maxWidth: '100%',
                height: 'auto',
                '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 },
              }}
            />
            <Typography variant="h5">{title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              {description}
            </Typography>
          </Box>
        </Stack>
      </Box>
      <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: 'background.paper' }}>{children}</Box>
    </Card>
  );
}
