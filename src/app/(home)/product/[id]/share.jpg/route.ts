import { supabaseAdmin } from 'src/lib/supabase-admin';

import { getPublicProductSeo } from 'src/sections/marketplace/seo/server';
import { renderShareImage } from 'src/sections/marketplace/seo/share-image';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getPublicProductSeo(id);
  if (!product?.shareCover) return new Response(null, { status: 404 });

  const { data, error } = await supabaseAdmin.storage
    .from('marketplace-product-covers')
    .download(product.shareCover.path);

  if (error || !data) return new Response(null, { status: 502 });

  try {
    const image = await renderShareImage(Buffer.from(await data.arrayBuffer()));
    return new Response(new Uint8Array(image), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=300, s-maxage=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 500 });
  }
}
