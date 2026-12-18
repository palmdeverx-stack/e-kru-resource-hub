import { requireRole, isActiveTokenAccount } from 'src/lib/auth-token';

type Post = {
  id: string;
  message?: string;
  attachments?: { data?: { url?: string; target?: { url?: string } }[] };
};

function productId(value: string, origin: string) {
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  if (url.origin !== origin) return undefined;
  return url.pathname
    .match(/^\/product\/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})\/?$/i)?.[1]
    .toLowerCase();
}

export async function GET(request: Request) {
  const admin = requireRole(request, ['master_admin']);
  if (!admin || !(await isActiveTokenAccount(admin))) return new Response(null, { status: 403 });
  const page = process.env.FACEBOOK_PAGE_ID?.trim();
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
  const site = process.env.NEXT_PUBLIC_MARKETPLACE_URL?.trim();
  if (!page || !/^\d+$/.test(page) || !token || !site || !URL.canParse(site))
    return new Response(null, { status: 503 });

  const origin = new URL(site).origin;
  const posts: Record<string, string> = {};
  const endpoint = new URL(`https://graph.facebook.com/v24.0/${page}/posts`);
  endpoint.searchParams.set('fields', 'id,message,attachments{url,target}');
  endpoint.searchParams.set('limit', '100');
  const signal = AbortSignal.timeout(12000);
  let partial = true;
  // Never follow paging.next: it can contain the page access token.
  try {
    for (let batch = 0; batch < 10; batch++) {
      const response = await fetch(endpoint.href, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: 'error',
        cache: 'no-store',
        signal,
      });
      if (!response.ok) break;
      const result = await response.json();
      if (!Array.isArray(result?.data)) break;
      for (const post of result.data as Post[]) {
        if (!/^\d+_\d+$/.test(post.id) || !post.id.startsWith(page + '_')) continue;
        const links: string[] = post.message?.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
        for (const attachment of post.attachments?.data ?? []) {
          if (attachment.url) links.push(attachment.url);
          if (attachment.target?.url) links.push(attachment.target.url);
        }
        for (const link of links) {
          const id = productId(link, origin);
          if (id) posts[id] ??= post.id;
        }
      }
      if (!result.paging?.next) {
        partial = false;
        break;
      }
      const cursor = result.paging.cursors?.after;
      if (!cursor || cursor === endpoint.searchParams.get('after')) break;
      endpoint.searchParams.set('after', cursor);
    }
  } catch {
    // Retain matches from completed batches if a later page times out.
  }
  if (partial && !Object.keys(posts).length) return new Response(null, { status: 502 });
  return Response.json({ posts, partial }, { headers: { 'Cache-Control': 'private, no-store' } });
}
