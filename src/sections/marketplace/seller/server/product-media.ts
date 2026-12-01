import 'server-only';

import { supabaseAdmin } from 'src/lib/supabase-admin';

import { getPublicPlatformSettings } from '../../admin/server/platform-settings';

export const PRODUCT_MANAGE_SELECT = `*,
  media_type:marketplace_media_types(id,name,code,delivery_mode),
  curriculum:marketplace_curricula(id,name),
  grade_levels:marketplace_product_grade_levels(grade_level:marketplace_grade_levels(id,name)),
  tags:marketplace_product_tags(tag:marketplace_tags(id,name)),
  images:marketplace_product_images(*),
  files:marketplace_product_files(*)`;

type StoredMedia = {
  id?: string;
  is_cover?: boolean;
  file_name?: string;
  storage_bucket: string;
  storage_path: string;
  [key: string]: unknown;
};

type ProductSeller = {
  owner_role?: unknown;
  is_system_store?: unknown;
};

export function withoutFileScanMetadata<T extends Record<string, unknown>>(file: T) {
  const publicFile = { ...file };
  delete publicFile.scan_status;
  delete publicFile.scan_engine;
  delete publicFile.scan_result;
  delete publicFile.scanned_at;
  return publicFile;
}

function productImageUrl(imageId: string) {
  return `/api/marketplace/images/${encodeURIComponent(imageId)}`;
}

function isSupabaseStorageUrl(value: unknown): value is string {
  return typeof value === 'string' && value.includes('/storage/v1/object/');
}

function isOfficialSeller(seller: unknown) {
  const candidate = Array.isArray(seller) ? seller[0] : seller;
  const resolvedSeller =
    candidate && typeof candidate === 'object' ? (candidate as ProductSeller) : null;
  return resolvedSeller?.owner_role === 'master_admin' || resolvedSeller?.is_system_store === true;
}

export async function getOfficialProductCoverFallback() {
  const settings = await getPublicPlatformSettings();
  return (
    settings?.official_product_thumbnail_url?.trim() ||
    settings?.og_image_url?.trim() ||
    settings?.logo_url?.trim() ||
    settings?.transparent_logo_url?.trim() ||
    null
  );
}

/** Keeps storage details server-side: images use the app proxy and files use short-lived signed URLs. */
export async function withMediaUrls<
  T extends {
    images?: StoredMedia[];
    files?: StoredMedia[];
    cover_url?: string | null;
    seller?: unknown;
  },
>(
  product: T,
  options: {
    includeScanMetadata?: boolean;
    officialCoverFallback?: () => Promise<string | null>;
  } = {}
): Promise<T> {
  const images = (product.images ?? []).map((image) => ({
    ...image,
    url: image.id ? productImageUrl(image.id) : null,
  }));

  const files = await Promise.all(
    (product.files ?? []).map(async (file) => {
      const scanStatus = file.scan_status;
      const publicFile = withoutFileScanMetadata(file);
      const data =
        scanStatus === 'rejected'
          ? null
          : (
              await supabaseAdmin.storage
                .from(file.storage_bucket)
                .createSignedUrl(file.storage_path, 10 * 60, { download: file.file_name })
            ).data;
      const resolvedFile = { ...file, url: data?.signedUrl ?? null };
      return options.includeScanMetadata
        ? resolvedFile
        : {
            ...publicFile,
            url: resolvedFile.url,
          };
    })
  );

  const coverImage = images.find((image) => image.is_cover) ?? images[0];
  const storedCoverUrl = product.cover_url?.trim() || null;
  let coverUrl = isSupabaseStorageUrl(storedCoverUrl) ? (coverImage?.url ?? null) : storedCoverUrl;

  if (!coverUrl && !coverImage?.url && isOfficialSeller(product.seller)) {
    coverUrl = await (options.officialCoverFallback ?? getOfficialProductCoverFallback)();
  }

  return { ...product, cover_url: coverUrl, images, files };
}

export async function refreshedImages(productId: string) {
  const { data: images } = await supabaseAdmin
    .from('marketplace_product_images')
    .select('*')
    .eq('product_id', productId)
    .order('position');
  const { images: resolved } = await withMediaUrls({ images: images ?? [], files: [] });
  return resolved;
}

export async function refreshedFiles(productId: string) {
  const { data: files } = await supabaseAdmin
    .from('marketplace_product_files')
    .select('*')
    .eq('product_id', productId)
    .order('position');
  const { files: resolved } = await withMediaUrls({ images: [], files: files ?? [] });
  return resolved;
}
