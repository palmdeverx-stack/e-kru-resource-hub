import type {
  ProductInput,
  MarketplaceTag,
  MarketplaceOrder,
  MarketplaceSeller,
  MarketplaceProduct,
  MarketplaceSaleType,
  MarketplaceCategory,
  MarketplaceMediaType,
  MarketplaceGradeLevel,
  MarketplaceCurriculum,
  MarketplaceProductFile,
  MarketplaceProductImage,
  MarketplaceSubjectOption,
  MarketplaceSchoolLicense,
  MarketplacePaymentSession,
  MarketplaceLicenseTeacher,
  MarketplaceSubscriptionPlan,
  MarketplaceProductEngagement,
} from './types';

import { apiFetch as fetch } from 'src/lib/api-fetch';

import { PRODUCT_FILE_MAX_BYTES } from './product-upload-policy';

async function parseResponse<T>(response: Response): Promise<T> {
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'ไม่สามารถดำเนินการได้');
  return result as T;
}

export async function getCategories(includeInactive = false) {
  const response = await fetch(`/api/marketplace/categories${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ categories: MarketplaceCategory[]; setupRequired?: boolean }>(response);
}

export async function getMediaTypes(includeInactive = false) {
  const response = await fetch(`/api/marketplace/media-types${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ items: MarketplaceMediaType[]; setupRequired?: boolean }>(response);
}

export async function createSellerCategory(name: string) {
  const response = await fetch('/api/marketplace/seller/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return parseResponse<{ category: MarketplaceCategory; reused: boolean }>(response);
}

export async function createSellerLookup(
  kind: 'grade-levels' | 'curricula',
  name: string,
  gradeGroup: 'kindergarten' | 'primary' | 'secondary' | 'other'
) {
  const response = await fetch(`/api/marketplace/seller/lookups/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, gradeGroup }),
  });
  return parseResponse<{ item: MarketplaceGradeLevel; reused: boolean }>(response);
}

export async function getSaleTypes(includeInactive = false) {
  const response = await fetch(`/api/marketplace/sale-types${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ items: MarketplaceSaleType[]; setupRequired?: boolean }>(response);
}

export async function getGradeLevels(includeInactive = false) {
  const response = await fetch(`/api/marketplace/grade-levels${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ items: MarketplaceGradeLevel[]; setupRequired?: boolean }>(response);
}

export async function getCurricula(includeInactive = false) {
  const response = await fetch(`/api/marketplace/curricula${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ items: MarketplaceCurriculum[]; setupRequired?: boolean }>(response);
}

export async function getTags(includeInactive = false) {
  const response = await fetch(`/api/marketplace/tags${includeInactive ? '?all=1' : ''}`);
  return parseResponse<{ items: MarketplaceTag[]; setupRequired?: boolean }>(response);
}

export async function getSellerTags() {
  const response = await fetch('/api/marketplace/seller/tags', { cache: 'no-store' });
  return parseResponse<{ items: MarketplaceTag[] }>(response);
}

export async function createSellerTag(name: string) {
  const response = await fetch('/api/marketplace/seller/tags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return parseResponse<{ item: MarketplaceTag; reused: boolean }>(response);
}

export async function deleteSellerTag(id: string) {
  const response = await fetch(`/api/marketplace/seller/tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseResponse<{ success: true }>(response);
}

export async function getMarketplaceSubjects() {
  const response = await fetch('/api/marketplace/subjects');
  return parseResponse<{ items: MarketplaceSubjectOption[] }>(response);
}

export async function getSubscriptionPlans() {
  const response = await fetch('/api/subscription-plans', { cache: 'no-store' });
  return parseResponse<{ plans: MarketplaceSubscriptionPlan[] }>(response);
}

export async function getProducts(
  params?: {
    q?: string;
    category?: string;
    sellerId?: string;
    official?: boolean;
    excludeOfficial?: boolean;
    festival?: string;
    trending?: boolean;
    bestSeller?: boolean;
    price?: 'all' | 'free' | 'paid';
    gradeGroup?: 'kindergarten' | 'primary' | 'secondary';
    mine?: boolean;
    cards?: boolean;
    status?: MarketplaceProduct['status'] | 'all';
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal }
) {
  const searchParams = new URLSearchParams();
  if (params?.q) searchParams.set('q', params.q);
  if (params?.category && params.category !== 'all') {
    searchParams.set('category', params.category);
  }
  if (params?.sellerId) searchParams.set('sellerId', params.sellerId);
  if (params?.official) searchParams.set('official', '1');
  if (params?.excludeOfficial) searchParams.set('excludeOfficial', '1');
  if (params?.festival) searchParams.set('festival', params.festival);
  if (params?.trending) searchParams.set('trending', '1');
  if (params?.bestSeller) searchParams.set('bestSeller', '1');
  if (params?.price && params.price !== 'all') searchParams.set('price', params.price);
  if (params?.gradeGroup) searchParams.set('grade', params.gradeGroup);
  if (params?.mine) searchParams.set('mine', '1');
  if (params?.cards) searchParams.set('cards', '1');
  if (params?.status && params.status !== 'all') searchParams.set('status', params.status);
  if (params?.page) searchParams.set('page', String(params.page));
  if (params?.limit) searchParams.set('limit', String(params.limit));

  const response = await fetch(`/api/marketplace/products?${searchParams}`, {
    cache: params?.mine ? 'reload' : 'no-store',
    signal: options?.signal,
  });
  return parseResponse<{
    products: MarketplaceProduct[];
    hasMore?: boolean;
    nextPage?: number | null;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
    counts?: Record<MarketplaceProduct['status'] | 'all', number>;
    setupRequired?: boolean;
  }>(response);
}

export async function getRelatedProducts(productId: string, viewerKey?: string) {
  const searchParams = new URLSearchParams();
  if (viewerKey) searchParams.set('viewer', viewerKey);
  const suffix = searchParams.size ? `?${searchParams}` : '';
  const response = await fetch(`/api/marketplace/products/${productId}/related${suffix}`, {
    cache: 'no-store',
  });
  return parseResponse<{ products: MarketplaceProduct[] }>(response);
}

export async function getProduct(id: string, options?: { cart?: boolean; signal?: AbortSignal }) {
  const response = await fetch(
    `/api/marketplace/products/${id}${options?.cart ? '?view=cart' : ''}`,
    { cache: 'no-store', signal: options?.signal }
  );
  return parseResponse<{ product: MarketplaceProduct }>(response);
}

export async function getProductCollections(options?: { signal?: AbortSignal }) {
  const response = await fetch('/api/marketplace/product-collections', {
    cache: 'no-store',
    signal: options?.signal,
  });
  return parseResponse<{
    favorites: MarketplaceProduct[];
    bookmarks: MarketplaceProduct[];
    setupRequired?: boolean;
  }>(response);
}

export type ProductPreferences = Record<string, {
  favorite?: boolean;
  bookmark?: boolean;
  likes?: number;
}>;

export async function getProductPreferences(signal: AbortSignal) {
  const response = await fetch('/api/marketplace/product-collections?summary=1', {
    cache: 'no-store',
    signal,
  });
  return parseResponse<ProductPreferences>(response);
}

export async function getProductPreference(productId: string) {
  const response = await fetch(
    `/api/marketplace/product-collections?productId=${encodeURIComponent(productId)}`,
    { cache: 'no-store' }
  );
  return parseResponse<{
    preference: { favorite: boolean; bookmark: boolean };
    setupRequired?: boolean;
  }>(response);
}

export async function updateProductCollection(
  productId: string,
  collectionType: 'favorite' | 'bookmark',
  active: boolean
) {
  const response = await fetch('/api/marketplace/product-collections', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId, collectionType, active }),
  });
  return parseResponse<{ active: boolean; likes?: number }>(response);
}

export async function recordProductView(id: string, visitorId: string) {
  const response = await fetch(`/api/marketplace/products/${id}/view`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitorId }),
  });
  return parseResponse<{ views: number }>(response);
}

export async function getProductPreviewFiles(id: string) {
  const response = await fetch(`/api/marketplace/products/${id}/preview-files`);
  return parseResponse<{
    files: Array<{
      id: string;
      file_name: string;
      mime_type: string;
      position: number;
      url: string | null;
    }>;
  }>(response);
}

export async function saveProductReview(
  id: string,
  rating: number,
  comment: string,
  images: File[] = [],
  keepImageIds: string[] = []
) {
  const formData = new FormData();
  formData.set('rating', String(rating));
  formData.set('comment', comment);
  images.forEach((image) => formData.append('images', image));
  keepImageIds.forEach((imageId) => formData.append('keepImageIds', imageId));
  const response = await fetch(`/api/marketplace/products/${id}/reviews`, {
    method: 'POST',
    body: formData,
  });
  return parseResponse<{
    engagement: MarketplaceProductEngagement;
    message: string;
  }>(response);
}

export async function replyProductReview(id: string, reviewId: string, comment: string) {
  const response = await fetch(`/api/marketplace/products/${id}/reviews/${reviewId}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment }),
  });
  return parseResponse<{
    engagement: MarketplaceProductEngagement;
    message: string;
  }>(response);
}

export async function getSeller(options?: {
  sellerId?: string | null;
  edit?: boolean;
  summary?: boolean;
  signal?: AbortSignal;
}) {
  const params = new URLSearchParams();
  if (options?.sellerId) params.set('sellerId', options.sellerId);
  if (options?.edit) params.set('edit', '1');
  if (options?.summary) params.set('summary', '1');
  const response = await fetch(`/api/marketplace/seller${params.size ? `?${params}` : ''}`, {
    cache: 'no-store',
    signal: options?.signal,
  });
  return parseResponse<{ seller: MarketplaceSeller | null }>(response);
}

export async function saveSeller(input: Record<string, unknown>) {
  const response = await fetch('/api/marketplace/seller', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseResponse<{ seller: MarketplaceSeller; message: string }>(response);
}

export async function createProduct(input: ProductInput) {
  const response = await fetch('/api/marketplace/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseResponse<{ product: MarketplaceProduct }>(response);
}

export async function uploadProductImages(productId: string, files: File[], isPreview = false) {
  const formData = new FormData();
  formData.append('isPreview', String(isPreview));
  files.forEach((file) => formData.append('files', file));
  const response = await fetch(`/api/marketplace/seller/products/${productId}/images`, {
    method: 'POST',
    body: formData,
  });
  return parseResponse<{ images: MarketplaceProductImage[] }>(response);
}

export async function deleteProductImage(productId: string, imageId: string) {
  const response = await fetch(`/api/marketplace/seller/products/${productId}/images/${imageId}`, {
    method: 'DELETE',
  });
  return parseResponse<{ images: MarketplaceProductImage[] }>(response);
}

export async function setProductCoverImage(productId: string, imageId: string) {
  const response = await fetch(`/api/marketplace/seller/products/${productId}/images/${imageId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isCover: true }),
  });
  return parseResponse<{ images: MarketplaceProductImage[] }>(response);
}

const pendingDirectUploads = new WeakMap<
  File,
  { productId: string; isPreview: boolean; ticket: string }
>();

export async function uploadProductFiles(productId: string, files: File[], isPreview = false) {
  if (files.length !== 1 || files[0].size <= 0 || files[0].size > PRODUCT_FILE_MAX_BYTES) {
    throw new Error('กรุณาเลือกไฟล์ครั้งละ 1 ไฟล์ ขนาดไม่เกิน 10 MB');
  }
  const file = files[0];
  const endpoint = `/api/marketplace/seller/products/${productId}/files/direct-upload`;
  let transfer = pendingDirectUploads.get(file);
  if (!transfer || transfer.productId !== productId || transfer.isPreview !== isPreview) {
    const init = await parseResponse<{ signedUrl: string; ticket: string }>(
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'init',
          name: file.name,
          mime: file.type,
          size: file.size,
          isPreview,
        }),
      })
    );
    // The file body goes directly to Supabase, never through a Vercel Function.
    const uploaded = await globalThis.fetch(init.signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file,
      credentials: 'omit',
    });
    if (!uploaded.ok) throw new Error('อัปโหลดไฟล์เข้า Storage ไม่สำเร็จ กรุณาลองอีกครั้ง');
    transfer = { productId, isPreview, ticket: init.ticket };
    pendingDirectUploads.set(file, transfer);
  }
  const completed = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'complete', ticket: transfer.ticket }),
  });
  if ([401, 403, 422].includes(completed.status)) pendingDirectUploads.delete(file);
  const result = await parseResponse<{ files: MarketplaceProductFile[] }>(completed);
  pendingDirectUploads.delete(file);
  return result;
}

export async function deleteProductFile(productId: string, fileId: string) {
  const response = await fetch(`/api/marketplace/seller/products/${productId}/files/${fileId}`, {
    method: 'DELETE',
  });
  return parseResponse<{ files: MarketplaceProductFile[] }>(response);
}

export async function setProductFilePreview(productId: string, fileId: string, isPreview: boolean) {
  const response = await fetch(`/api/marketplace/seller/products/${productId}/files/${fileId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isPreview }),
  });
  return parseResponse<{ files: MarketplaceProductFile[] }>(response);
}

export async function getManagedProduct(id: string) {
  const response = await fetch(`/api/marketplace/products/${id}/manage`, { cache: 'no-store' });
  return parseResponse<{ product: MarketplaceProduct }>(response);
}

export async function updateProduct(id: string, input: ProductInput) {
  const response = await fetch(`/api/marketplace/products/${id}/manage`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseResponse<{ product: MarketplaceProduct }>(response);
}

export async function deleteProduct(id: string) {
  const response = await fetch(`/api/marketplace/products/${id}/manage`, { method: 'DELETE' });
  return parseResponse<{ success: true }>(response);
}

export async function setProductHidden(id: string, hidden: boolean) {
  const response = await fetch(`/api/marketplace/products/${id}/manage`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visibilityAction: hidden ? 'hide' : 'restore' }),
  });
  return parseResponse<{ product: MarketplaceProduct }>(response);
}

export async function createOrder(
  items: Array<{ productId: string }>,
  paymentMethod: string,
  licenseSchoolId?: string,
  salesDealToken?: string,
  acceptedPurchaseTerms = false,
  shipping?: {
    address: {
      name: string;
      phone: string;
      address: string;
      subdistrict: string;
      district: string;
      province: string;
      postalCode: string;
    };
    quoteTokens: string[];
  }
) {
  const response = await fetch('/api/marketplace/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items,
      paymentMethod,
      licenseSchoolId,
      salesDealToken,
      acceptedPurchaseTerms,
      shipping,
    }),
  });
  return parseResponse<{ orders: MarketplaceOrder[]; paymentSession: MarketplacePaymentSession }>(
    response
  );
}

export async function getEligibleLicenseSchools() {
  const response = await fetch('/api/marketplace/checkout/schools', { cache: 'no-store' });
  return parseResponse<{ schools: Array<{ id: string; name: string }> }>(response);
}

export async function getPaymentSession(id: string) {
  const response = await fetch(`/api/marketplace/payments/${id}`, { cache: 'no-store' });
  return parseResponse<{ paymentSession: MarketplacePaymentSession }>(response);
}

export async function uploadPaymentSlip(id: string, file: File) {
  const formData = new FormData();
  formData.set('slip', file);
  const response = await fetch(`/api/marketplace/payments/${id}/slip`, {
    method: 'POST',
    body: formData,
  });
  return parseResponse<{ paymentSession: MarketplacePaymentSession; message: string }>(response);
}

export async function getMyOrders(options?: { summary?: boolean; signal?: AbortSignal }) {
  const response = await fetch(`/api/marketplace/orders${options?.summary ? '?summary=1' : ''}`, {
    cache: 'no-store',
    signal: options?.signal,
  });
  return parseResponse<{ orders: MarketplaceOrder[] }>(response);
}

export async function getMyOrder(id: string) {
  const response = await fetch(`/api/marketplace/orders/${id}`, { cache: 'no-store' });
  return parseResponse<{ order: MarketplaceOrder }>(response);
}

export async function getSchoolLicenses() {
  const response = await fetch('/api/marketplace/licenses', { cache: 'no-store' });
  return parseResponse<{
    licenses: MarketplaceSchoolLicense[];
    teachers: MarketplaceLicenseTeacher[];
  }>(response);
}

export async function assignTeacherLicense(licenseId: string, teacherId: string) {
  const response = await fetch(`/api/marketplace/licenses/${licenseId}/assignments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherId }),
  });
  return parseResponse<{ success: true; message: string }>(response);
}

export async function revokeTeacherLicense(licenseId: string, teacherId: string) {
  const response = await fetch(`/api/marketplace/licenses/${licenseId}/assignments`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherId }),
  });
  return parseResponse<{ success: true; message: string }>(response);
}

/** Strips HTML tags for safe plain-text display of rich-text product descriptions (no sanitizer/dangerouslySetInnerHTML in this codebase yet). */
export function stripHtml(html: string) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getLocalizedProduct(product: MarketplaceProduct, language: string) {
  const english = language.toLowerCase().startsWith('en');
  return {
    title: english && product.title_en?.trim() ? product.title_en : product.title,
    shortDescription:
      english && product.short_description_en?.trim()
        ? product.short_description_en
        : product.short_description,
    description:
      english && product.description_en?.trim() ? product.description_en : product.description,
  };
}

export function formatPrice(value: number, currency = 'THB', locale = 'th-TH') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(value);
}
