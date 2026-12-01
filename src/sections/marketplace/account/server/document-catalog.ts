import 'server-only';

import { z } from 'zod';
import { createHmac } from 'node:crypto';
import { unstable_cache } from 'next/cache';

export async function requestDocumentCatalog(base: URL, payload: object) {
  const secret = process.env.MARKETPLACE_SSO_SECRET;
  if (!secret || secret.trim().length < 32) throw new Error('Missing integration configuration');
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret)
    .update(`marketplace-documents:v1\n${timestamp}\n${body}`)
    .digest('hex');
  return fetch(new URL('/api/internal/marketplace/documents', base), {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      'x-ekru-timestamp': timestamp,
      'x-ekru-signature': signature,
    },
    body,
  });
}

export const documentThumbnailParams = z.object({
  slug: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  id: z.uuid(),
});

export function documentThumbnailPath(slug: string, id: unknown) {
  const parsed = documentThumbnailParams.safeParse({ slug, id });
  return parsed.success
    ? `/api/marketplace/document-thumbnails/${parsed.data.slug}/${parsed.data.id}`
    : undefined;
}

const highlightsSchema = z.object({
  metrics: z.array(
    z.object({
      slug: z.string(),
      created_count: z.number().int().nonnegative(),
      view_count: z.number().int().nonnegative(),
    })
  ),
  templates: z
    .array(
      z.object({
        slug: z.string(),
        name: z.string(),
        description: z.string().nullish(),
        thumbnail_id: z.string().nullish(),
      })
    )
    .optional(),
});

export async function getDocumentHighlights() {
  const base = new URL(process.env.NEXT_PUBLIC_EKRU_URL || 'https://e-kru.com');
  const response = await requestDocumentCatalog(base, { operation: 'template-metrics' });
  if (!response.ok) return null;
  const result = highlightsSchema.safeParse(await response.json());
  return result.success ? result.data : null;
}


// Cache only the published template list and its aggregate statistics.
export const getDocumentExamples = unstable_cache(
  async () => {
    const highlights = await getDocumentHighlights();
    if (!highlights?.templates?.length) throw new Error('Published template listing unavailable');
    return { metrics: highlights.metrics, templates: highlights.templates };
  },
  ['marketplace-document-examples-v1'],
  { revalidate: 30 }
);
