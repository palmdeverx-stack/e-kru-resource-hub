import * as z from 'zod';

export const LINK_DELIVERY_MEDIA_TYPE_CODE = 'internal-link';
export const DOCUMENT_UNLOCK_MEDIA_TYPE_CODE = 'unlock-document';
export function canSellDocumentTemplates(role?: string | null, sellerRole?: string | null) {
  return role === 'master_admin' && sellerRole === 'master_admin';
}

export const DOCUMENT_TEMPLATE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidExternalUrl(value: string) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}


export const productDeliveryLinkSchema = z.object({
  label: z.string().trim().min(1, 'กรุณากรอกชื่อลิงก์').max(80),
  url: z.string().trim().max(2048).refine(
    isValidExternalUrl,
    'กรุณากรอก URL แบบ http:// หรือ https:// ที่ไม่มีชื่อผู้ใช้หรือรหัสผ่าน'
  ),
});

export const productDeliveryLinksSchema = z.array(productDeliveryLinkSchema).max(3);
