import {
  requestDocumentCatalog,
  documentThumbnailParams,
} from 'src/sections/marketplace/account/server/document-catalog';

type Context = { params: Promise<{ slug: string; id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const parsed = documentThumbnailParams.safeParse(await params);
  if (!parsed.success) return new Response(null, { status: 404 });

  try {
    const base = new URL(process.env.NEXT_PUBLIC_EKRU_URL || 'https://e-kru.com');
    const response = await requestDocumentCatalog(base, {
      operation: 'template-thumbnail',
      ...parsed.data,
    });
    if (response.status === 404) return new Response(null, { status: 404 });
    if (!response.ok || response.headers.get('content-type') !== 'image/webp' || !response.body) {
      return new Response(null, { status: 502 });
    }
    return new Response(response.body, {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=60',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
