import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { requireAuthenticated } from 'src/lib/auth-token';
import { rejectCrossSiteMutation } from 'src/lib/request-security';
import { ALL_SCHOOL_FEATURE_KEYS } from 'src/lib/school-subscription-config';

import { isSubscriptionSaleType } from 'src/sections/marketplace/shared/sale-type-access';
import { managedProductSeller } from 'src/sections/marketplace/seller/server/owned-seller';
import { MARKETPLACE_MINIMUM_PAID_PRICE_THB } from 'src/sections/marketplace/shared/payment';
import { removeProductFiles } from 'src/sections/marketplace/seller/server/product-file-storage';
import { notifyMarketplaceAdmins } from 'src/sections/marketplace/admin/server/line-notifications';
import {
  withMediaUrls,
  PRODUCT_MANAGE_SELECT,
} from 'src/sections/marketplace/seller/server/product-media';
import {
  MARKETPLACE_SELLER_LINE_FEATURE_KEY,
  MARKETPLACE_SELLER_LINE_MANAGED_FEATURE_KEY,
} from 'src/sections/marketplace/seller/line-feature';
import {
  getMarketplaceShippingConfig,
  isMarketplaceShippingSetupEnabledForOfficialSeller,
} from 'src/sections/marketplace/shipping/server/config';
import {
  REQUIRED_PRODUCT_LEGAL_DOCUMENT_TYPES,
  PRODUCT_SUBMISSION_TERMS_DOCUMENT_TYPE,
} from 'src/sections/marketplace/shared/product-submission-attestation';
import {
  hasUnsafePurchaseBenefitsHtml,
  MAX_PURCHASE_BENEFITS_HTML_LENGTH,
  MAX_PURCHASE_BENEFITS_TEXT_LENGTH,
} from 'src/sections/marketplace/shared/purchase-benefits';
import { isValidExternalUrl, DOCUMENT_TEMPLATE_SLUG, canSellDocumentTemplates, productDeliveryLinksSchema, LINK_DELIVERY_MEDIA_TYPE_CODE, DOCUMENT_UNLOCK_MEDIA_TYPE_CODE } from 'src/sections/marketplace/shared/product-delivery-links';

const MAX_EXTERNAL_LINKS = 3;
const MAX_PURCHASE_BENEFITS = 10;
const ALLOWED_FEATURE_KEYS = new Set<string>([
  ...ALL_SCHOOL_FEATURE_KEYS,
  MARKETPLACE_SELLER_LINE_FEATURE_KEY,
  MARKETPLACE_SELLER_LINE_MANAGED_FEATURE_KEY,
]);
const SELLER_LINE_FEATURE_KEYS = new Set<string>([
  MARKETPLACE_SELLER_LINE_FEATURE_KEY,
  MARKETPLACE_SELLER_LINE_MANAGED_FEATURE_KEY,
]);

type Context = { params: Promise<{ id: string }> };

function plainTextLength(html: string) {
  return html.replace(/<[^>]*>/g, '').trim().length;
}

async function getProductUsage(productId: string) {
  const [{ data: orderItems, error: orderItemsError }, { count: dealCount, error: dealsError }] =
    await Promise.all([
      supabaseAdmin
        .from('marketplace_order_items')
        .select('quantity, order:marketplace_orders!inner(status)')
        .eq('product_id', productId),
      supabaseAdmin
        .from('marketplace_sales_deals')
        .select('id', { count: 'exact', head: true })
        .eq('product_id', productId),
    ]);
  if (orderItemsError || dealsError) throw orderItemsError ?? dealsError;

  let purchases = 0;
  for (const item of orderItems ?? []) {
    const order = Array.isArray(item.order) ? item.order[0] : item.order;
    if (order && ['paid', 'completed', 'refunded'].includes(String(order.status))) {
      purchases += Number(item.quantity || 0);
    }
  }
  return {
    purchases,
    hasOrderReferences: Boolean(orderItems?.length),
    hasDealReferences: (dealCount ?? 0) > 0,
  };
}

export async function GET(request: Request, { params }: Context) {
  const caller = requireAuthenticated(request);
  if (!caller) return NextResponse.json({ message: 'กรุณาเข้าสู่ระบบ' }, { status: 401 });

  const { id } = await params;
  const seller = await managedProductSeller(caller, id);
  if (!seller) return NextResponse.json({ message: 'ไม่พบร้านค้า' }, { status: 404 });

  const { data: product, error } = await supabaseAdmin
    .from('marketplace_products')
    .select(PRODUCT_MANAGE_SELECT)
    .eq('id', id)
    .eq('seller_id', seller.id)
    .maybeSingle();
  if (error || !product) {
    return NextResponse.json(
      { message: error?.message ?? 'ไม่พบสินค้า' },
      { status: error ? 500 : 404 }
    );
  }
  return NextResponse.json({ product: await withMediaUrls(product) });
}

export async function PATCH(request: Request, { params }: Context) {
  const csrfError = rejectCrossSiteMutation(request);
  if (csrfError) return csrfError;
  const caller = requireAuthenticated(request);
  if (!caller) return NextResponse.json({ message: 'กรุณาเข้าสู่ระบบ' }, { status: 401 });

  const { id } = await params;
  const seller = await managedProductSeller(caller, id);
  if (!seller) return NextResponse.json({ message: 'ไม่พบร้านค้า' }, { status: 404 });
  if (seller.status !== 'active') {
    return NextResponse.json(
      { message: 'ร้านต้องได้รับการอนุมัติก่อนจึงจะแก้ไขและส่งสินค้าได้' },
      { status: 403 }
    );
  }

  const body = await request.json();
  if (body.facebookShareAllowed !== undefined && typeof body.facebookShareAllowed !== 'boolean') {
    return NextResponse.json({ message: 'ค่าการอนุญาตแชร์บน Facebook ไม่ถูกต้อง' }, { status: 400 });
  }
  const visibilityAction = String(body.visibilityAction ?? '');

  if (visibilityAction === 'hide' || visibilityAction === 'restore') {
    const { data: currentProduct, error: currentProductError } = await supabaseAdmin
      .from('marketplace_products')
      .select('id, title, status')
      .eq('id', id)
      .eq('seller_id', seller.id)
      .maybeSingle();
    if (currentProductError || !currentProduct) {
      return NextResponse.json(
        { message: currentProductError?.message ?? 'ไม่พบสินค้า' },
        { status: currentProductError ? 500 : 404 }
      );
    }

    if (visibilityAction === 'hide') {
      if (currentProduct.status !== 'published') {
        return NextResponse.json({ message: 'ซ่อนได้เฉพาะสินค้าที่กำลังเผยแพร่' }, { status: 409 });
      }
    } else if (currentProduct.status !== 'archived') {
      return NextResponse.json({ message: 'สินค้านี้ไม่ได้ถูกซ่อนอยู่' }, { status: 409 });
    }

    const now = new Date().toISOString();
    const nextStatus = visibilityAction === 'hide' ? 'archived' : 'published';
    const { data: visibilityProduct, error: visibilityError } = await supabaseAdmin
      .from('marketplace_products')
      .update({
        status: nextStatus,
        updated_at: now,
      })
      .eq('id', id)
      .eq('seller_id', seller.id)
      .select(PRODUCT_MANAGE_SELECT)
      .single();
    if (visibilityError || !visibilityProduct) {
      return NextResponse.json(
        { message: visibilityError?.message ?? 'เปลี่ยนการแสดงสินค้าไม่สำเร็จ' },
        { status: 500 }
      );
    }
    return NextResponse.json({ product: await withMediaUrls(visibilityProduct) });
  }

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (title.length < 3) {
      return NextResponse.json({ message: 'กรุณากรอกชื่อสินค้าอย่างน้อย 3 ตัวอักษร' }, { status: 400 });
    }
    update.title = title;
  }
  if (body.titleEn !== undefined) {
    update.title_en = String(body.titleEn).trim() || null;
  }
  if (body.facebookShareAllowed !== undefined) {
    update.facebook_share_allowed = body.facebookShareAllowed;
  }
  if (body.shortDescription !== undefined) {
    const shortDescription = String(body.shortDescription).trim();
    if (shortDescription.length > 150) {
      return NextResponse.json({ message: 'คำอธิบายสั้นต้องไม่เกิน 150 ตัวอักษร' }, { status: 400 });
    }
    update.short_description = shortDescription || null;
  }
  if (body.shortDescriptionEn !== undefined) {
    const shortDescriptionEn = String(body.shortDescriptionEn).trim();
    if (shortDescriptionEn.length > 150) {
      return NextResponse.json(
        { message: 'คำอธิบายสั้นภาษาอังกฤษต้องไม่เกิน 150 ตัวอักษร' },
        { status: 400 }
      );
    }
    update.short_description_en = shortDescriptionEn || null;
  }
  if (body.description !== undefined) {
    update.description = String(body.description).trim();
  }
  if (body.descriptionEn !== undefined) {
    update.description_en = String(body.descriptionEn).trim() || null;
  }
  if (body.externalLinks !== undefined) {
    if (!Array.isArray(body.externalLinks) || body.externalLinks.length > MAX_EXTERNAL_LINKS) {
      return NextResponse.json(
        { message: `เพิ่มลิงก์สินค้าได้ไม่เกิน ${MAX_EXTERNAL_LINKS} ลิงก์` },
        { status: 400 }
      );
    }

    const externalLinks: Array<{ label: string; url: string }> = [];
    for (const value of body.externalLinks as unknown[]) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return NextResponse.json({ message: 'ข้อมูลลิงก์สินค้าไม่ถูกต้อง' }, { status: 400 });
      }
      const link = value as Record<string, unknown>;
      const label = String(link.label ?? '').trim();
      const urlValue = String(link.url ?? '').trim();
      if (!label || label.length > 80) {
        return NextResponse.json({ message: 'ชื่อลิงก์ต้องมีข้อมูลและไม่เกิน 80 ตัวอักษร' }, { status: 400 });
      }
      if (urlValue.length > 2048) {
        return NextResponse.json({ message: 'URL ต้องไม่เกิน 2,048 ตัวอักษร' }, { status: 400 });
      }
      if (!isValidExternalUrl(urlValue)) {
        return NextResponse.json(
          { message: 'URL ต้องถูกต้องและขึ้นต้นด้วย http:// หรือ https://' },
          { status: 400 }
        );
      }
      externalLinks.push({ label, url: urlValue });
    }
    update.external_links = externalLinks;
  }
  if (body.purchaseBenefits !== undefined) {
    if (
      !Array.isArray(body.purchaseBenefits) ||
      body.purchaseBenefits.length > MAX_PURCHASE_BENEFITS
    ) {
      return NextResponse.json(
        { message: `ระบุสิ่งที่ลูกค้าจะได้รับได้ไม่เกิน ${MAX_PURCHASE_BENEFITS} รายการ` },
        { status: 400 }
      );
    }
    const purchaseBenefits = body.purchaseBenefits.map((value: unknown) => String(value).trim());
    if (purchaseBenefits.some((value: string) => !value || value.length > 120)) {
      return NextResponse.json(
        { message: 'แต่ละรายการที่ลูกค้าจะได้รับต้องมีข้อมูลและไม่เกิน 120 ตัวอักษร' },
        { status: 400 }
      );
    }
    update.purchase_benefits = purchaseBenefits;
  }
  if (body.purchaseBenefitsHtml !== undefined) {
    const purchaseBenefitsHtml = String(body.purchaseBenefitsHtml ?? '').trim();
    if (
      purchaseBenefitsHtml.length > MAX_PURCHASE_BENEFITS_HTML_LENGTH ||
      plainTextLength(purchaseBenefitsHtml) > MAX_PURCHASE_BENEFITS_TEXT_LENGTH
    ) {
      return NextResponse.json({ message: 'รายละเอียดสิ่งที่ลูกค้าจะได้รับยาวเกินกำหนด' }, { status: 400 });
    }
    if (hasUnsafePurchaseBenefitsHtml(purchaseBenefitsHtml)) {
      return NextResponse.json(
        { message: 'รายละเอียดสิ่งที่ลูกค้าจะได้รับมีเนื้อหาที่ไม่รองรับ' },
        { status: 400 }
      );
    }
    update.purchase_benefits_html = purchaseBenefitsHtml || null;
  }
  if (body.category !== undefined) {
    const category = String(body.category).trim();
    const { data: selectedCategory } = await supabaseAdmin
      .from('marketplace_categories')
      .select('id')
      .eq('name', category)
      .eq('is_active', true)
      .maybeSingle();
    if (!selectedCategory) {
      return NextResponse.json({ message: 'หมวดหมู่นี้ไม่มีอยู่หรือถูกปิดใช้งาน' }, { status: 400 });
    }
    update.category = category;
  }
  if (body.subjectLabel !== undefined) {
    update.subject_label = String(body.subjectLabel).trim() || null;
  }
  if (body.curriculumId !== undefined) {
    const curriculumId = String(body.curriculumId).trim();
    if (curriculumId) {
      const { data: curriculum } = await supabaseAdmin
        .from('marketplace_curricula')
        .select('id')
        .eq('id', curriculumId)
        .eq('is_active', true)
        .maybeSingle();
      if (!curriculum) {
        return NextResponse.json({ message: 'หลักสูตรนี้ไม่มีอยู่หรือถูกปิดใช้งาน' }, { status: 400 });
      }
      update.curriculum_id = curriculum.id;
    } else {
      update.curriculum_id = null;
    }
  }

  let gradeLevelIds: string[] | undefined;
  if (Array.isArray(body.gradeLevelIds)) {
    const ids: string[] = body.gradeLevelIds.map((value: unknown) => String(value));
    gradeLevelIds = ids;
    if (ids.length) {
      const { data: rows } = await supabaseAdmin
        .from('marketplace_grade_levels')
        .select('id')
        .in('id', ids)
        .eq('is_active', true);
      if ((rows?.length ?? 0) !== ids.length) {
        return NextResponse.json({ message: 'ระดับชั้นที่เลือกไม่ถูกต้อง' }, { status: 400 });
      }
    }
  }

  let tagIds: string[] | undefined;
  if (Array.isArray(body.tagIds)) {
    const ids: string[] = body.tagIds.map((value: unknown) => String(value));
    tagIds = ids;
    if (ids.length) {
      const { data: rows } = await supabaseAdmin
        .from('marketplace_tags')
        .select('id, created_by')
        .in('id', ids)
        .eq('is_active', true);
      if ((rows?.length ?? 0) !== ids.length) {
        return NextResponse.json({ message: 'แท็กที่เลือกไม่ถูกต้อง' }, { status: 400 });
      }
    }
  }

  let resolvedSaleType: { id: string; pricing_mode: string } | null = null;
  if (body.mediaTypeId !== undefined) {
    const mediaTypeId = String(body.mediaTypeId).trim();
    if (mediaTypeId) {
      const { data: mediaType } = await supabaseAdmin
        .from('marketplace_media_types')
        .select('id, code, delivery_mode')
        .eq('id', mediaTypeId)
        .eq('is_active', true)
        .maybeSingle();
      if (!mediaType) {
        return NextResponse.json({ message: 'ประเภทสื่อไม่มีอยู่หรือถูกปิดใช้งาน' }, { status: 400 });
      }
      if (mediaType.code === DOCUMENT_UNLOCK_MEDIA_TYPE_CODE) {
        if (!canSellDocumentTemplates(caller.role, seller.owner_role)) {
          return NextResponse.json({ message: 'เฉพาะร้านค้าทางการเท่านั้นที่ขายแม่แบบเอกสารได้' }, { status: 403 });
        }
        if (body.submit && !body.documentTemplateSlug) {
          return NextResponse.json({ message: 'กรุณาเลือกแม่แบบเอกสารก่อนเผยแพร่' }, { status: 400 });
        }
        if (body.documentTemplateSlug !== undefined) {
          const slug = body.documentTemplateSlug;
          if (slug !== null) {
            if (typeof slug !== 'string' || slug.length > 80 || !DOCUMENT_TEMPLATE_SLUG.test(slug)) {
              return NextResponse.json({ message: 'รหัสแม่แบบเอกสารไม่ถูกต้อง' }, { status: 400 });
            }
            const { data: template, error } = await supabaseAdmin
              .from('system_document_templates')
              .select('slug')
              .eq('slug', slug)
              .eq('version', 'published')
              .maybeSingle();
            if (error || !template) {
              return NextResponse.json(
                { message: error ? 'ตรวจสอบแม่แบบเอกสารไม่สำเร็จ' : 'แม่แบบเอกสารยังไม่เผยแพร่' },
                { status: error ? 503 : 400 }
              );
            }
            update.document_template_slug = slug;
          } else {
            update.document_template_slug = null;
          }
        }
      } else if (body.documentTemplateSlug !== undefined) {
        return NextResponse.json({ message: 'เลือกประเภทปลดล็อกแม่แบบเอกสารก่อน' }, { status: 400 });
      }
      if (mediaType.delivery_mode === 'feature_unlock' && caller.role !== 'master_admin') {
        return NextResponse.json(
          { message: 'เฉพาะร้าน E-KRU เท่านั้นที่ลงสินค้าประเภทปลดล็อกฟีเจอร์ระบบได้' },
          { status: 403 }
        );
      }
      if (
        mediaType.delivery_mode === 'physical' &&
        !isMarketplaceShippingSetupEnabledForOfficialSeller(
          await getMarketplaceShippingConfig(),
          caller.role
        )
      ) {
        return NextResponse.json({ message: 'ระบบจัดส่งยังไม่เปิดใช้งาน' }, { status: 409 });
      }
      if (mediaType.code !== DOCUMENT_UNLOCK_MEDIA_TYPE_CODE) {
        const { data: current, error } = await supabaseAdmin
          .from('marketplace_products')
          .select('document_template_slug')
          .eq('id', id)
          .eq('seller_id', seller.id)
          .maybeSingle();
        if (error && !['42703', 'PGRST204'].includes(error.code ?? '')) {
          return NextResponse.json({ message: 'ตรวจสอบแม่แบบของสินค้าไม่สำเร็จ' }, { status: 503 });
        }
        if (current?.document_template_slug) update.document_template_slug = null;
      }
      update.media_type_id = mediaType.id;
      update.resource_type = mediaType.delivery_mode;
      if (mediaType.delivery_mode !== 'feature_unlock') {
        update.license_target_system = null;
      }
    } else {
      update.media_type_id = null;
    }
  }
  if (body.grantsFeatureKey !== undefined) {
    const grantsFeatureKey = String(body.grantsFeatureKey).trim();
    if (grantsFeatureKey) {
      if (!ALLOWED_FEATURE_KEYS.has(grantsFeatureKey)) {
        return NextResponse.json({ message: 'ฟีเจอร์ที่เลือกไม่ถูกต้อง' }, { status: 400 });
      }
      update.grants_feature_key = grantsFeatureKey;
    } else {
      update.grants_feature_key = null;
    }
  }
  if (body.grantsFeatureKeys !== undefined) {
    if (!Array.isArray(body.grantsFeatureKeys)) {
      return NextResponse.json({ message: 'รายการฟีเจอร์ไม่ถูกต้อง' }, { status: 400 });
    }
    const featureKeys: string[] = [
      ...new Set<string>(
        body.grantsFeatureKeys.map((value: unknown) => String(value).trim()).filter(Boolean)
      ),
    ];
    const invalidFeatureKeys = featureKeys.filter(
      (featureKey) => !ALLOWED_FEATURE_KEYS.has(featureKey)
    );
    if (invalidFeatureKeys.length) {
      return NextResponse.json(
        {
          message: `มีฟีเจอร์ในแพ็กเกจที่ไม่ถูกต้อง: ${invalidFeatureKeys.join(', ')}`,
          invalidFeatureKeys,
        },
        { status: 400 }
      );
    }
    const licenseScope = String(body.licenseScope ?? 'school');
    if (
      licenseScope === 'teacher' &&
      featureKeys.some((featureKey) => !featureKey.startsWith('teacher.'))
    ) {
      return NextResponse.json(
        { message: 'License รายครูเลือกได้เฉพาะฟีเจอร์สำหรับครู' },
        { status: 400 }
      );
    }
    if (
      licenseScope !== 'individual' &&
      featureKeys.some((featureKey) => SELLER_LINE_FEATURE_KEYS.has(featureKey))
    ) {
      return NextResponse.json(
        { message: 'LINE แจ้งเตือนยอดขายเลือกได้เฉพาะ License แบบบุคคล' },
        { status: 400 }
      );
    }
    update.grants_feature_keys = featureKeys;
    update.grants_feature_key = featureKeys[0] ?? null;
  }
  if (body.licenseScope !== undefined) {
    const licenseScope = String(body.licenseScope);
    if (!['individual', 'school', 'teacher', 'platform'].includes(licenseScope)) {
      return NextResponse.json({ message: 'รูปแบบ License ไม่ถูกต้อง' }, { status: 400 });
    }
    if (licenseScope === 'platform' && caller.role !== 'master_admin') {
      return NextResponse.json(
        { message: 'เฉพาะ Master Admin เท่านั้นที่กำหนดสิทธิ์ทุกคนในแพลตฟอร์มได้' },
        { status: 403 }
      );
    }
    if (licenseScope === 'platform' && String(body.licenseTargetSystem ?? '') !== 'ekru') {
      return NextResponse.json(
        { message: 'License สำหรับทุกคนในแพลตฟอร์มใช้ได้กับระบบ E-KRU เท่านั้น' },
        { status: 400 }
      );
    }
    update.license_scope = licenseScope;
  }
  if (body.licenseTargetSystem !== undefined) {
    const licenseTargetSystem = String(body.licenseTargetSystem);
    if (!['marketplace', 'ekru'].includes(licenseTargetSystem)) {
      return NextResponse.json({ message: 'ระบบปลายทางของ License ไม่ถูกต้อง' }, { status: 400 });
    }
    const requestedFeatureKeys: string[] = Array.isArray(body.grantsFeatureKeys)
      ? body.grantsFeatureKeys.map((value: unknown) => String(value))
      : [];
    const hasMarketplaceFeature = requestedFeatureKeys.some((key) =>
      key.startsWith('marketplace.')
    );
    if (
      licenseTargetSystem === 'marketplace' &&
      requestedFeatureKeys.some((key) => !key.startsWith('marketplace.'))
    ) {
      return NextResponse.json(
        { message: 'License ของ Marketplace เลือกได้เฉพาะฟีเจอร์ใน Marketplace' },
        { status: 400 }
      );
    }
    if (licenseTargetSystem === 'ekru' && hasMarketplaceFeature) {
      return NextResponse.json(
        { message: 'License ของระบบ E-KRU ไม่สามารถใช้ฟีเจอร์ Marketplace' },
        { status: 400 }
      );
    }
    if (
      licenseTargetSystem === 'marketplace' &&
      body.licenseScope !== undefined &&
      body.licenseScope !== 'individual'
    ) {
      return NextResponse.json(
        { message: 'License ที่ใช้ใน Marketplace ต้องเป็นสิทธิ์บุคคล' },
        { status: 400 }
      );
    }
    update.license_target_system = licenseTargetSystem;
  }
  if (body.licenseSeatCount !== undefined) {
    const seatCount = Number(body.licenseSeatCount);
    if (!Number.isInteger(seatCount) || seatCount <= 0 || seatCount > 10000) {
      return NextResponse.json(
        { message: 'จำนวน Seat ต้องเป็นเลขจำนวนเต็มระหว่าง 1–10,000' },
        { status: 400 }
      );
    }
    update.license_seat_count = seatCount;
  }
  if (body.grantDurationDays !== undefined) {
    const requestedFeatureKeys: string[] = Array.isArray(body.grantsFeatureKeys)
      ? body.grantsFeatureKeys.map((value: unknown) => String(value))
      : [];
    if (body.grantDurationDays === null && requestedFeatureKeys.length > 0) {
      update.grant_duration_days = null;
    } else {
      const grantDurationDays = Number(body.grantDurationDays);
      if (!Number.isFinite(grantDurationDays) || grantDurationDays <= 0) {
        return NextResponse.json({ message: 'ระยะเวลาปลดล็อกต้องมากกว่า 0 วัน' }, { status: 400 });
      }
      update.grant_duration_days = grantDurationDays;
    }
  }
  for (const [inputKey, column] of [
    ['shippingWeightGrams', 'shipping_weight_grams'],
    ['shippingWidthCm', 'shipping_width_cm'],
    ['shippingLengthCm', 'shipping_length_cm'],
    ['shippingHeightCm', 'shipping_height_cm'],
  ] as const) {
    if (body[inputKey] === undefined) continue;
    const value = Number(body[inputKey]);
    if (!Number.isFinite(value) || value <= 0 || value > 100000) {
      return NextResponse.json({ message: 'น้ำหนักหรือขนาดพัสดุไม่ถูกต้อง' }, { status: 400 });
    }
    update[column] = value;
  }
  if (body.licenseBillingCycle !== undefined) {
    const billingCycle = String(body.licenseBillingCycle);
    if (!['one_time', 'monthly', 'yearly', 'contract'].includes(billingCycle)) {
      return NextResponse.json({ message: 'รูปแบบการเรียกเก็บเงินไม่ถูกต้อง' }, { status: 400 });
    }
    update.license_billing_cycle = billingCycle;
    if (billingCycle === 'monthly') update.grant_duration_days = 30;
    if (billingCycle === 'yearly') update.grant_duration_days = 365;
    if (billingCycle === 'contract' && !(Number(body.grantDurationDays) > 0)) {
      return NextResponse.json({ message: 'License ตามสัญญาต้องกำหนดจำนวนวัน' }, { status: 400 });
    }
  }
  const requestedPlanCode =
    body.grantsPlanCode !== undefined ? String(body.grantsPlanCode).trim() : undefined;
  if (requestedPlanCode === '') update.grants_plan_code = null;
  for (const [inputKey, column] of [
    ['licenseMaxTeachers', 'license_max_teachers'],
    ['licenseMaxStudents', 'license_max_students'],
    ['licenseMaxSchoolAdmins', 'license_max_school_admins'],
    ['licenseLineQuota', 'license_line_quota'],
  ] as const) {
    if (body[inputKey] === undefined) continue;
    const value = Number(body[inputKey]);
    if (!Number.isInteger(value) || value < 0) {
      return NextResponse.json(
        { message: 'ข้อจำกัด License ต้องเป็นเลขจำนวนเต็มตั้งแต่ 0' },
        { status: 400 }
      );
    }
    update[column] = value;
  }
  if (body.licenseQuota !== undefined) {
    if (body.licenseQuota === null || body.licenseQuota === '') {
      update.license_quota = null;
    } else {
      const licenseQuota = Number(body.licenseQuota);
      if (!Number.isInteger(licenseQuota) || licenseQuota < 1) {
        return NextResponse.json(
          { message: 'จำนวนสิทธิ์ต้องเป็นเลขจำนวนเต็มตั้งแต่ 1 หรือเว้นว่างไว้หากไม่จำกัด' },
          { status: 400 }
        );
      }
      update.license_quota = licenseQuota;
    }
  }
  if (requestedPlanCode) {
    if (caller.role !== 'master_admin') {
      return NextResponse.json(
        { message: 'เฉพาะร้าน E-KRU เท่านั้นที่เชื่อมแพ็กเกจจากระบบได้' },
        { status: 403 }
      );
    }
    const licenseScope = String(body.licenseScope ?? 'school');
    if (licenseScope === 'teacher') {
      return NextResponse.json(
        { message: 'แพ็กเกจ E-KRU ไม่รองรับ License แบบ Seat รายครู' },
        { status: 400 }
      );
    }
    const { data: plan, error: planError } = await supabaseAdmin
      .from('subscription_plans')
      .select(
        'code,plan_scope,billing_cycle,max_school_admins,max_teachers,max_students,max_line_notifications,enabled_features'
      )
      .eq('code', requestedPlanCode)
      .eq('is_active', true)
      .maybeSingle();
    if (planError || !plan) {
      return NextResponse.json(
        { message: planError?.message ?? 'ไม่พบแพ็กเกจ E-KRU ที่เปิดใช้งาน' },
        { status: planError ? 500 : 400 }
      );
    }
    const expectedPlanScope = licenseScope === 'individual' ? 'individual' : 'school';
    if (plan.plan_scope !== expectedPlanScope) {
      return NextResponse.json(
        {
          message:
            expectedPlanScope === 'individual'
              ? 'แพ็กเกจนี้สำหรับโรงเรียน ไม่สามารถขายเป็นสิทธิ์บุคคลได้'
              : 'แพ็กเกจนี้สำหรับบุคคล ไม่สามารถขายให้โรงเรียนได้',
        },
        { status: 400 }
      );
    }
    update.grants_plan_code = plan.code;
    update.grants_feature_keys = plan.enabled_features;
    update.grants_feature_key = plan.enabled_features[0] ?? null;
    update.license_max_school_admins = plan.max_school_admins;
    update.license_max_teachers = plan.max_teachers;
    update.license_max_students = plan.max_students;
    update.license_line_quota = plan.max_line_notifications;
    if (plan.billing_cycle === 'monthly') update.grant_duration_days = 30;
    if (plan.billing_cycle === 'yearly') update.grant_duration_days = 365;
  }
  if (body.saleTypeId !== undefined) {
    const saleTypeId = String(body.saleTypeId).trim();
    if (saleTypeId) {
      const { data: saleType } = await supabaseAdmin
        .from('marketplace_sale_types')
        .select('id, code, name, pricing_mode')
        .eq('id', saleTypeId)
        .eq('is_active', true)
        .maybeSingle();
      if (!saleType) {
        return NextResponse.json({ message: 'ประเภทการจำหน่ายไม่มีอยู่หรือถูกปิดใช้งาน' }, { status: 400 });
      }
      if (caller.role !== 'master_admin' && isSubscriptionSaleType(saleType)) {
        return NextResponse.json({ message: 'Subscription ใช้ได้เฉพาะร้านค้าทางการ' }, { status: 403 });
      }
      resolvedSaleType = saleType;
      update.sale_type_id = saleType.id;
    } else {
      update.sale_type_id = null;
    }
  }
  if (body.price !== undefined) {
    let price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ message: 'ราคาต้องไม่ต่ำกว่า 0' }, { status: 400 });
    }
    if (resolvedSaleType?.pricing_mode === 'free') price = 0;
    if (resolvedSaleType?.pricing_mode === 'paid' && price < MARKETPLACE_MINIMUM_PAID_PRICE_THB) {
      return NextResponse.json(
        {
          message: `สินค้าจำหน่ายแบบมีราคาต้องมีราคาขายหลังส่วนลดอย่างน้อย ${MARKETPLACE_MINIMUM_PAID_PRICE_THB} บาท`,
        },
        { status: 400 }
      );
    }
    if (price > 0 && price < MARKETPLACE_MINIMUM_PAID_PRICE_THB) {
      return NextResponse.json(
        {
          message: `ราคาขายหลังส่วนลดต้องเป็น 0 บาทสำหรับสินค้าแจกฟรี หรืออย่างน้อย ${MARKETPLACE_MINIMUM_PAID_PRICE_THB} บาท`,
        },
        { status: 400 }
      );
    }
    update.price = price;
  }
  if (body.listPrice !== undefined) {
    if (
      body.listPrice === null ||
      body.listPrice === '' ||
      resolvedSaleType?.pricing_mode === 'free'
    ) {
      update.list_price = null;
    } else {
      const listPrice = Number(body.listPrice);
      const salePrice = Number(update.price ?? body.price);
      if (
        !Number.isFinite(listPrice) ||
        listPrice < 0 ||
        !Number.isFinite(salePrice) ||
        listPrice < salePrice
      ) {
        return NextResponse.json({ message: 'ราคาเต็มต้องไม่น้อยกว่าราคาขาย' }, { status: 400 });
      }
      update.list_price = listPrice > salePrice ? listPrice : null;
    }
  }

  const step = Number(body.step);
  if (Number.isFinite(step) && step > 0) {
    update.wizard_step = Math.min(4, Math.max(1, step));
  }

  const { data: updated, error } = await supabaseAdmin
    .from('marketplace_products')
    .update(update)
    .eq('id', id)
    .eq('seller_id', seller.id)
    .select('id')
    .maybeSingle();
  if (error || !updated) {
    if (
      Object.hasOwn(update, 'document_template_slug') &&
      ['PGRST204', '42703'].includes(error?.code ?? '')
    ) {
      return NextResponse.json(
        { message: 'ฐานข้อมูล Marketplace ยังไม่ได้ติดตั้งระบบปลดล็อกแม่แบบเอกสาร' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { message: error?.message ?? 'ไม่พบสินค้า' },
      { status: error ? 500 : 404 }
    );
  }

  if (gradeLevelIds) {
    await supabaseAdmin.from('marketplace_product_grade_levels').delete().eq('product_id', id);
    if (gradeLevelIds.length) {
      await supabaseAdmin
        .from('marketplace_product_grade_levels')
        .insert(gradeLevelIds.map((grade_level_id) => ({ product_id: id, grade_level_id })));
    }
  }
  if (tagIds) {
    await supabaseAdmin.from('marketplace_product_tags').delete().eq('product_id', id);
    if (tagIds.length) {
      await supabaseAdmin
        .from('marketplace_product_tags')
        .insert(tagIds.map((tag_id) => ({ product_id: id, tag_id })));
      await supabaseAdmin
        .from('marketplace_tags')
        .update({ first_used_at: new Date().toISOString(), expires_at: null })
        .in('id', tagIds)
        .not('created_by', 'is', null)
        .is('first_used_at', null);
    }
  }

  const { data: product, error: reloadError } = await supabaseAdmin
    .from('marketplace_products')
    .select(PRODUCT_MANAGE_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (reloadError || !product) {
    return NextResponse.json({ message: reloadError?.message ?? 'ไม่พบสินค้า' }, { status: 500 });
  }

  if (body.submit) {

    const submissionAcceptance =
      body.submissionAcceptance && typeof body.submissionAcceptance === 'object'
        ? (body.submissionAcceptance as Record<string, unknown>)
        : null;
    if (!submissionAcceptance || submissionAcceptance.accepted !== true) {
      return NextResponse.json(
        { message: 'กรุณาอ่านและยอมรับเงื่อนไขการเผยแพร่สินค้าก่อนดำเนินการ' },
        { status: 400 }
      );
    }

    const { data: legalDocuments, error: legalDocumentsError } = await supabaseAdmin
      .from('marketplace_legal_documents')
      .select('id, document_type, title, version, effective_at, published_at, content_html')
      .in('document_type', [...REQUIRED_PRODUCT_LEGAL_DOCUMENT_TYPES])
      .eq('status', 'published');
    if (legalDocumentsError) {
      return NextResponse.json({ message: legalDocumentsError.message }, { status: 500 });
    }
    const missingDocumentTypes = REQUIRED_PRODUCT_LEGAL_DOCUMENT_TYPES.filter(
      (documentType) => !legalDocuments?.some((document) => document.document_type === documentType)
    );
    if (missingDocumentTypes.length) {
      return NextResponse.json(
        {
          message: 'ยังไม่มีเอกสารนโยบายฉบับเผยแพร่ครบถ้วน กรุณาให้ผู้ดูแลเผยแพร่เอกสารฉบับสมบูรณ์',
        },
        { status: 409 }
      );
    }

    if (String(product.title ?? '').trim().length < 3) {
      return NextResponse.json({ message: 'กรุณากรอกชื่อสินค้าอย่างน้อย 3 ตัวอักษร' }, { status: 400 });
    }
    if (plainTextLength(String(product.description ?? '')) < 10) {
      return NextResponse.json(
        { message: 'กรุณากรอกรายละเอียดสินค้าอย่างน้อย 10 ตัวอักษร' },
        { status: 400 }
      );
    }
    if (!product.category) {
      return NextResponse.json({ message: 'กรุณาเลือกหมวดหมู่สินค้า' }, { status: 400 });
    }
    if (!product.media_type_id) {
      return NextResponse.json({ message: 'กรุณาเลือกประเภทสื่อ' }, { status: 400 });
    }
    if (!product.sale_type_id) {
      return NextResponse.json({ message: 'กรุณาเลือกประเภทการจำหน่าย' }, { status: 400 });
    }
    const { data: productSaleType } = await supabaseAdmin
      .from('marketplace_sale_types')
      .select('code, name, pricing_mode')
      .eq('id', product.sale_type_id)
      .maybeSingle();
    if (
      caller.role !== 'master_admin' &&
      productSaleType &&
      isSubscriptionSaleType(productSaleType)
    ) {
      return NextResponse.json({ message: 'Subscription ใช้ได้เฉพาะร้านค้าทางการ' }, { status: 403 });
    }
    if (
      productSaleType?.pricing_mode === 'paid' &&
      Number(product.price) < MARKETPLACE_MINIMUM_PAID_PRICE_THB
    ) {
      return NextResponse.json(
        {
          message: `สินค้าจำหน่ายแบบมีราคาต้องมีราคาขายหลังส่วนลดอย่างน้อย ${MARKETPLACE_MINIMUM_PAID_PRICE_THB} บาท`,
        },
        { status: 400 }
      );
    }
    if (!Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
      return NextResponse.json({ message: 'ราคาสินค้าไม่ถูกต้อง' }, { status: 400 });
    }
    if (product.list_price != null && Number(product.list_price) < Number(product.price)) {
      return NextResponse.json({ message: 'ราคาเต็มต้องไม่น้อยกว่าราคาขาย' }, { status: 400 });
    }
    if (!(product.images as unknown[] | null)?.length) {
      return NextResponse.json({ message: 'กรุณาอัปโหลดรูปปกอย่างน้อย 1 รูป' }, { status: 400 });
    }
    const productImages = (product.images ?? []) as Array<{
      id?: string;
      is_cover?: boolean;
      file_size?: number;
    }>;
    const cover = productImages.find((image) => image.is_cover) ?? productImages[0];
    const previewImages = productImages.filter((image) => image !== cover);
    if (
      !previewImages.length ||
      previewImages.length > 8 ||
      previewImages.some((image) => Number(image.file_size) > 3 * 1024 * 1024)
    ) {
      return NextResponse.json(
        { message: 'กรุณาเพิ่มภาพพรีวิวอย่างน้อย 1 ภาพ สูงสุด 8 ภาพ ภาพละไม่เกิน 3 MB' },
        { status: 400 }
      );
    }
    const purchaseBenefits = product.purchase_benefits;
    if (
      !Array.isArray(purchaseBenefits) ||
      purchaseBenefits.length < 1 ||
      purchaseBenefits.length > MAX_PURCHASE_BENEFITS ||
      purchaseBenefits.some(
        (item) => typeof item !== 'string' || !item.trim() || item.trim().length > 120
      )
    ) {
      return NextResponse.json(
        { message: 'กรุณาระบุรายการที่ลูกค้าจะได้รับอย่างน้อย 1 รายการ สูงสุด 10 รายการ' },
        { status: 400 }
      );
    }
    const productFiles = (product.files ?? []) as Array<{
      scan_status?: string;
      is_preview?: boolean;
      file_size?: number;
    }>;
    const actualFiles = productFiles.filter((file) => !file.is_preview);
    const sampleFiles = productFiles.filter((file) => file.is_preview);
    if (
      actualFiles.length > 5 ||
      actualFiles.some((file) => Number(file.file_size) > 10 * 1024 * 1024) ||
      sampleFiles.length > 1 ||
      sampleFiles.some((file) => Number(file.file_size) > 10 * 1024 * 1024) ||
      (product.images as unknown[]).length > 9
    ) {
      return NextResponse.json(
        { message: 'กรุณาตรวจจำนวนและขนาดไฟล์จริง ไฟล์ตัวอย่าง และภาพพรีวิวให้ตรงตามข้อกำหนด' },
        { status: 400 }
      );
    }
    if (productFiles.some((file) => file.scan_status === 'rejected')) {
      return NextResponse.json({ message: 'ยังส่งสินค้าไม่ได้ เนื่องจากมีไฟล์ที่ถูกระงับ' }, { status: 409 });
    }
    const isDocumentUnlock = product.media_type?.code === DOCUMENT_UNLOCK_MEDIA_TYPE_CODE;
    if (isDocumentUnlock) {
      if (!canSellDocumentTemplates(caller.role, seller.owner_role)) {
        return NextResponse.json({ message: 'เฉพาะร้านค้าทางการเท่านั้นที่ขายแม่แบบเอกสารได้' }, { status: 403 });
      }
      if (!product.document_template_slug || productSaleType?.pricing_mode !== 'paid') {
        return NextResponse.json(
          { message: 'เลือกแม่แบบเอกสารและประเภทจำหน่ายแบบมีค่าใช้จ่ายก่อนเผยแพร่' },
          { status: 400 }
        );
      }
      const { data: template, error: templateError } = await supabaseAdmin
        .from('system_document_templates')
        .select('slug')
        .eq('slug', product.document_template_slug)
        .eq('version', 'published')
        .maybeSingle();
      if (templateError || !template) {
        return NextResponse.json(
          { message: templateError ? 'ตรวจสอบแม่แบบเอกสารไม่สำเร็จ' : 'แม่แบบเอกสารยังไม่เผยแพร่' },
          { status: templateError ? 503 : 400 }
        );
      }
    }
    const isLinkDelivery = product.media_type?.code === LINK_DELIVERY_MEDIA_TYPE_CODE;
    if (isLinkDelivery && !productDeliveryLinksSchema.min(1).safeParse(product.external_links).success) {
      return NextResponse.json(
        { message: 'กรุณาเพิ่มลิงก์ส่งมอบที่ถูกต้องอย่างน้อย 1 ลิงก์' },
        { status: 400 }
      );
    }
    if (!isLinkDelivery && !isDocumentUnlock && product.resource_type !== 'feature_unlock' && actualFiles.length < 1) {
      return NextResponse.json(
        { message: 'กรุณาเพิ่มไฟล์จริงอย่างน้อย 1 ไฟล์ สูงสุด 5 ไฟล์ ไม่นับไฟล์ตัวอย่าง' },
        { status: 400 }
      );
    }
    if (product.resource_type === 'feature_unlock') {
      const featureKeys = (product.grants_feature_keys ?? []) as string[];
      if (!featureKeys.length) {
        return NextResponse.json(
          { message: 'กรุณาเลือกฟีเจอร์ในแพ็กเกจอย่างน้อย 1 รายการ' },
          { status: 400 }
        );
      }
      if (!product.license_target_system) {
        return NextResponse.json({ message: 'กรุณาเลือกระบบที่นำ License ไปใช้' }, { status: 400 });
      }
      if (
        product.license_target_system === 'marketplace' &&
        product.license_scope !== 'individual'
      ) {
        return NextResponse.json(
          { message: 'License ที่ใช้ใน Marketplace ต้องเป็นสิทธิ์บุคคล' },
          { status: 400 }
        );
      }
      if (product.license_scope === 'platform' && caller.role !== 'master_admin') {
        return NextResponse.json(
          { message: 'เฉพาะ Master Admin เท่านั้นที่ส่ง License สำหรับทั้งแพลตฟอร์มได้' },
          { status: 403 }
        );
      }
      // A null duration is an explicit perpetual (one-time purchase) license.
      if (
        ['monthly', 'yearly'].includes(product.license_billing_cycle ?? 'one_time') &&
        Number(product.price) < MARKETPLACE_MINIMUM_PAID_PRICE_THB
      ) {
        return NextResponse.json(
          { message: 'License ต่ออายุอัตโนมัติต้องมีราคาตั้งแต่ 10 บาทขึ้นไป' },
          { status: 400 }
        );
      }
      if (product.license_scope === 'teacher' && !(Number(product.license_seat_count) > 0)) {
        return NextResponse.json({ message: 'กรุณาระบุจำนวน Seat ครู' }, { status: 400 });
      }
      const isFullSystem =
        product.license_scope === 'school' && featureKeys.length === ALL_SCHOOL_FEATURE_KEYS.length;
      if (
        isFullSystem &&
        (!product.grants_plan_code ||
          product.license_max_teachers == null ||
          product.license_max_students == null ||
          product.license_max_school_admins == null ||
          product.license_line_quota == null)
      ) {
        return NextResponse.json(
          {
            message: 'แพ็กเกจ E-KRU ทั้งระบบต้องระบุ Plan Code จำนวนครู นักเรียน ผู้ดูแล และ LINE quota ให้ครบ',
          },
          { status: 400 }
        );
      }
    }
    if (product.resource_type === 'physical') {
      if (
        !isMarketplaceShippingSetupEnabledForOfficialSeller(
          await getMarketplaceShippingConfig(),
          caller.role
        )
      ) {
        return NextResponse.json(
          { message: 'ระบบจัดส่งยังไม่เปิดใช้งาน จึงยังส่งสินค้ากายภาพตรวจไม่ได้' },
          { status: 409 }
        );
      }
      if (
        ![
          product.shipping_weight_grams,
          product.shipping_width_cm,
          product.shipping_length_cm,
          product.shipping_height_cm,
        ].every((value) => Number(value) > 0)
      ) {
        return NextResponse.json({ message: 'กรุณาระบุน้ำหนักและขนาดพัสดุให้ครบ' }, { status: 400 });
      }
    }

    const now = new Date().toISOString();
    const submissionTerms = legalDocuments?.find(
      (document) => document.document_type === PRODUCT_SUBMISSION_TERMS_DOCUMENT_TYPE
    );
    const attestationSnapshot = {
      accepted: {
        accepted: true,
        label: `ยอมรับ${submissionTerms?.title ?? 'เงื่อนไขการเผยแพร่สินค้า'}`,
      },
    };
    const legalDocumentSnapshot = Object.fromEntries(
      (legalDocuments ?? []).map((document) => [
        document.document_type,
        {
          id: document.id,
          title: document.title,
          version: document.version,
          effective_at: document.effective_at,
          published_at: document.published_at,
          content_html: document.content_html,
        },
      ])
    );
    const { data: submitted, error: submitError } = await supabaseAdmin
      .from('marketplace_products')
      .update({
        status: caller.role === 'master_admin' ? 'published' : 'pending_review',
        submitted_at: now,
        reviewed_at: caller.role === 'master_admin' ? now : null,
        reviewed_by: caller.role === 'master_admin' ? caller.sub : null,
        rejection_reason: null,
        submission_acceptance_snapshot: {
          version: submissionTerms?.version ?? 'ไม่ระบุ',
          attestations: attestationSnapshot,
          legal_documents: legalDocumentSnapshot,
        },
        updated_at: now,
      })
      .eq('id', id)
      .eq('seller_id', seller.id)
      .select(PRODUCT_MANAGE_SELECT)
      .maybeSingle();
    if (submitError || !submitted) {
      return NextResponse.json(
        { message: submitError?.message ?? 'ไม่สามารถส่งสินค้าได้' },
        { status: 500 }
      );
    }

    if (submitted.status === 'pending_review') {
      await notifyMarketplaceAdmins({
        event: 'product_approval',
        sourceId: submitted.id,
        message: [
          '📚 มีสินค้ารออนุมัติ',
          `ชื่อสินค้า: ${submitted.title}`,
          `หมวดหมู่: ${submitted.category}`,
        ].join('\n'),
        actionUrl: `${new URL(request.url).origin}/dashboard/product-approvals`,
      });
    }

    return NextResponse.json({ product: await withMediaUrls(submitted) });
  }

  return NextResponse.json({ product: await withMediaUrls(product) });
}

export async function DELETE(request: Request, { params }: Context) {
  const csrfError = rejectCrossSiteMutation(request);
  if (csrfError) return csrfError;
  const caller = requireAuthenticated(request);
  if (!caller) return NextResponse.json({ message: 'กรุณาเข้าสู่ระบบ' }, { status: 401 });

  const { id } = await params;
  const seller = await managedProductSeller(caller, id);
  if (!seller) return NextResponse.json({ message: 'ไม่พบร้านค้า' }, { status: 404 });

  const { data: product, error } = await supabaseAdmin
    .from('marketplace_products')
    .select(
      'id, status, images:marketplace_product_images(storage_bucket, storage_path), files:marketplace_product_files(storage_bucket, storage_path)'
    )
    .eq('id', id)
    .eq('seller_id', seller.id)
    .maybeSingle();
  if (error || !product) {
    return NextResponse.json(
      { message: error?.message ?? 'ไม่พบสินค้า' },
      { status: error ? 500 : 404 }
    );
  }
  const usage = await getProductUsage(id).catch(() => null);
  if (!usage) {
    return NextResponse.json({ message: 'ตรวจสอบประวัติการซื้อไม่สำเร็จ' }, { status: 500 });
  }
  if (usage.purchases > 0) {
    return NextResponse.json(
      { message: 'ไม่สามารถลบสินค้าที่มีผู้ซื้อแล้ว เพื่อรักษาประวัติคำสั่งซื้อและสิทธิ์ใช้งาน' },
      { status: 409 }
    );
  }
  if (usage.hasOrderReferences || usage.hasDealReferences) {
    return NextResponse.json(
      {
        message: 'สินค้านี้มีคำสั่งซื้อที่ยังไม่เสร็จหรือข้อเสนอขายอ้างอิงอยู่ จึงลบไม่ได้ แต่สามารถซ่อนสินค้าได้',
      },
      { status: 409 }
    );
  }

  const { error: deleteError } = await supabaseAdmin
    .from('marketplace_products')
    .delete()
    .eq('id', id)
    .eq('seller_id', seller.id);
  if (deleteError) {
    return NextResponse.json({ message: deleteError.message }, { status: 500 });
  }

  const byBucket = new Map<string, string[]>();
  for (const media of [...(product.images ?? []), ...(product.files ?? [])]) {
    const paths = byBucket.get(media.storage_bucket) ?? [];
    paths.push(media.storage_path);
    byBucket.set(media.storage_bucket, paths);
  }
  await Promise.all(
    [...byBucket.entries()].map(([bucket, paths]) => removeProductFiles(bucket, paths))
  );

  return NextResponse.json({ success: true });
}
