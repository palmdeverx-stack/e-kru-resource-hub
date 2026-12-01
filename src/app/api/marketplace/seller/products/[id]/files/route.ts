import type { MalwareScanResult } from 'src/lib/malware-scanner';

import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { requireAuthenticated } from 'src/lib/auth-token';
import { isActionAllowed } from 'src/lib/auth-rate-limit';
import { rejectCrossSiteMutation } from 'src/lib/request-security';
import { optimizeUploadedImage } from 'src/lib/server-image-optimizer';
import { scanBufferForMalware, MalwareScannerUnavailableError } from 'src/lib/malware-scanner';

import { refreshedFiles } from 'src/sections/marketplace/seller/server/product-media';
import { removeProductFiles } from 'src/sections/marketplace/seller/server/product-file-storage';
import { ownedProduct, managedProductSeller } from 'src/sections/marketplace/seller/server/owned-seller';

const BUCKET = 'marketplace-product-files';
const MAX_SIZE = 4 * 1024 * 1024;
const MAX_FILES = 5;

class MalwareDetectedError extends Error {}

const EXTENSION_BY_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const csrfError = rejectCrossSiteMutation(request);
  if (csrfError) return csrfError;
  const caller = requireAuthenticated(request);
  if (!caller) return NextResponse.json({ message: 'กรุณาเข้าสู่ระบบ' }, { status: 401 });

  if (
    !(await isActionAllowed({
      request,
      action: 'marketplace-product-file-upload',
      subject: caller.sub,
      maxAttempts: 30,
      windowSeconds: 5 * 60,
    }))
  ) {
    return NextResponse.json({ message: 'อัปโหลดไฟล์บ่อยเกินไป' }, { status: 429 });
  }

  const { id: productId } = await params;
  const seller = await managedProductSeller(caller, productId);
  if (!seller) return NextResponse.json({ message: 'ไม่พบร้านค้า' }, { status: 404 });

  const product = await ownedProduct(productId, seller.id);
  if (!product) return NextResponse.json({ message: 'ไม่พบสินค้า' }, { status: 404 });

  const formData = await request.formData();
  const isPreview = formData.get('isPreview') === 'true';
  const maxSize = MAX_SIZE;
  const maxFiles = isPreview ? 1 : MAX_FILES;
  const files = formData
    .getAll('files')
    .filter((file): file is File => file instanceof File && file.size > 0);
  if (!files.length) {
    return NextResponse.json({ message: 'กรุณาเลือกไฟล์' }, { status: 400 });
  }

  if (files.length > 1) {
    return NextResponse.json(
      { message: 'กรุณาอัปโหลดทีละไฟล์ เพื่อให้ขนาด request ไม่เกิน 4.5 MB' },
      { status: 400 }
    );
  }

  const invalid = files.find((file) => !EXTENSION_BY_TYPE[file.type] || file.size > maxSize);
  if (invalid) {
    return NextResponse.json(
      { message: `ไฟล์ "${invalid.name}" ไม่รองรับหรือมีขนาดเกิน 4 MB (ไฟล์ใหญ่ให้ใช้อัปโหลดตรง)` },
      { status: 400 }
    );
  }

  const { count: existingCount, error: countError } = await supabaseAdmin
    .from('marketplace_product_files')
    .select('*', { count: 'exact', head: true })
    .eq('product_id', productId)
    .eq('is_preview', isPreview);
  if (countError) return NextResponse.json({ message: countError.message }, { status: 500 });
  if ((existingCount ?? 0) + files.length > maxFiles) {
    return NextResponse.json(
      {
        message: `อัปโหลดไฟล์${isPreview ? 'ตัวอย่าง' : 'จริง'}ได้สูงสุด ${maxFiles} ไฟล์ต่อสินค้า`,
      },
      { status: 400 }
    );
  }

  const { data: maxPositionRow } = await supabaseAdmin
    .from('marketplace_product_files')
    .select('position')
    .eq('product_id', productId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle();
  let nextPosition = (maxPositionRow?.position ?? -1) + 1;

  const uploadedPaths: string[] = [];
  const rows: Record<string, unknown>[] = [];
  try {
    for (const file of files) {
      const image =
        file.type === 'image/png'
          ? await optimizeUploadedImage(file, { output: 'original', resize: false })
          : null;
      const fileBuffer = image?.data
        ? Buffer.from(image.data)
        : Buffer.from(await file.arrayBuffer());
      let scan: MalwareScanResult | null = null;
      let pendingScanReason: string | null = null;
      try {
        scan = await scanBufferForMalware(fileBuffer);
      } catch (scanError) {
        if (!(scanError instanceof MalwareScannerUnavailableError)) throw scanError;
        pendingScanReason = scanError.message;
      }
      if (scan?.status === 'rejected') {
        throw new MalwareDetectedError(`ไฟล์ "${file.name}" ถูกปฏิเสธ เนื่องจากตรวจพบไฟล์อันตราย`);
      }
      const extension = image?.extension ?? EXTENSION_BY_TYPE[file.type];
      const path = `${productId}/file-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(path, fileBuffer, { contentType: image?.contentType ?? file.type });
      if (uploadError) throw new Error(uploadError.message);
      uploadedPaths.push(path);
      rows.push({
        product_id: productId,
        storage_bucket: BUCKET,
        storage_path: path,
        file_name: file.name.slice(0, 255),
        mime_type: image?.contentType ?? file.type,
        file_size: image?.size ?? file.size,
        position: nextPosition++,
        is_preview: isPreview,
        scan_status: scan?.status ?? 'pending_scan',
        scan_engine: scan?.engine ?? null,
        scan_result: scan?.detail.slice(0, 1000) ?? pendingScanReason?.slice(0, 1000) ?? null,
        scanned_at: scan ? new Date().toISOString() : null,
      });
    }
    const { error: insertError } = await supabaseAdmin
      .from('marketplace_product_files')
      .insert(rows);
    if (insertError) throw new Error(insertError.message);
  } catch (uploadError) {
    if (uploadedPaths.length) await removeProductFiles(BUCKET, uploadedPaths);
    if (uploadError instanceof MalwareDetectedError) {
      return NextResponse.json({ message: uploadError.message }, { status: 422 });
    }
    return NextResponse.json(
      { message: uploadError instanceof Error ? uploadError.message : 'อัปโหลดไฟล์ไม่สำเร็จ' },
      { status: 500 }
    );
  }

  return NextResponse.json({ files: await refreshedFiles(productId) });
}
