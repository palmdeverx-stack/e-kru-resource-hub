import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';

import { paths } from 'src/routes/paths';

import { verifyAppToken, ACCESS_TOKEN_COOKIE, isActiveTokenAccount } from 'src/lib/auth-token';

import { RiCloseLine, RiSearchLine, RiFileTextLine } from 'src/components/remix-icon';

import { getPaidDocumentTemplates } from '../server/document-unlock';
import { DocumentCollection } from '../components/document-collection';
import { DocumentNavigationButton } from '../components/document-navigation-button';
import { getDocumentExamples, documentThumbnailPath, requestDocumentCatalog } from '../server/document-catalog';

const TEMPLATES_PER_PAGE = 12;

type Catalog = {
  templates: {
    slug: string;
    name: string;
    description?: string | null;
    thumbnail_id?: string | null;
  }[];
  items: {
    id: string;
    template_slug: string;
    template_name?: string | null;
    title: string;
    updated_at: string;
  }[];
  hasMore: boolean;
};

async function getCatalog(
  base: URL,
  subject: string,
  page: number,
  documentsOnly: boolean
): Promise<Catalog | null> {
  const response = await requestDocumentCatalog(base, { subject, page, documentsOnly });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load EKRU documents');
  return response.json();
}

export type DocumentsSearchParams = Promise<{
  page?: string;
  templatePage?: string;
  openMemo?: string;
  q?: string;
  view?: string;
}>;

export async function MarketplaceDocumentsView({
  searchParams,
  examples = false,
}: {
  searchParams: DocumentsSearchParams;
  examples?: boolean;
}) {
  const route = examples
    ? paths.marketplace.dashboardDocumentExamples
    : paths.marketplace.dashboardDocuments;
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const caller = token ? verifyAppToken(token) : null;
  if (!caller || !(await isActiveTokenAccount(caller))) {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(route)}`);
  }
  const query = await searchParams;
  const requested = examples ? 1 : Number(query.page);
  const page = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, 1000) : 1;
  const namespace = caller.role === 'marketplace_user' ? 'marketplace_users' : 'app_users';
  const base = new URL(process.env.NEXT_PUBLIC_EKRU_URL || 'https://e-kru.com');
  const [highlights, paidTemplates] = await Promise.all([
    examples ? getDocumentExamples().catch(() => null) : null,
    examples ? getPaidDocumentTemplates(caller.sub).catch(() => []) : [],
  ]);
  const catalog = highlights
    ? { templates: highlights.templates, items: [], hasMore: false }
    : await getCatalog(base, `${namespace}:${caller.sub}`, page, !examples).catch(() => undefined);
  const unavailable = catalog === null;
  const metricsBySlug = new Map(highlights?.metrics.map((metrics) => [metrics.slug, metrics]));
  const numbers = new Intl.NumberFormat('th-TH');
  const table = query.view === 'table';
  const search = examples && typeof query.q === 'string' ? query.q.trim().slice(0, 200) : '';
  const keyword = search.toLocaleLowerCase('th');
  const paidSlugs = new Set(paidTemplates.map(({ document_template_slug }) => document_template_slug));
  const templates = (
    examples
      ? [
          ...(catalog?.templates ?? [])
            .filter(({ slug }) => !paidSlugs.has(slug))
            .map((template) => ({ ...template, purchase: null })),
          ...paidTemplates
            .filter((product) => product.owned || product.forSale)
            .map((product) => ({
              slug: product.document_template_slug as string,
              name: product.title,
              description: product.short_description,
              thumbnail_id: null,
              purchase: product,
            })),
        ]
      : []
  ).filter(({ name, description }) =>
    [name, description].filter(Boolean).join(' ').toLocaleLowerCase('th').includes(keyword)
  );
  // The editor records the view after it resolves the template and checks access.
  const memo = query.openMemo;
  if (
    examples &&
    (memo === 'internal-memo' || memo === 'memo') &&
    templates.some((template) => template.slug === memo && !template.purchase)
  ) {
    redirect(editorLink({ template: memo }));
  }

  const templatePageCount = Math.max(1, Math.ceil(templates.length / TEMPLATES_PER_PAGE));
  const requestedTemplatePage = Number(query.templatePage);
  const templatePage = Number.isInteger(requestedTemplatePage)
    ? Math.min(Math.max(requestedTemplatePage, 1), templatePageCount)
    : 1;
  const templateOffset = (templatePage - 1) * TEMPLATES_PER_PAGE;

  function listLink(
    pageNumber: number,
    mode: 'table' | 'grid' = table ? 'table' : 'grid',
    templatePageNumber = templatePage,
    keywordFilter = search
  ) {
    const params = new URLSearchParams();
    if (pageNumber > 1) params.set('page', String(pageNumber));
    if (examples && templatePageNumber > 1) params.set('templatePage', String(templatePageNumber));
    if (mode === 'table') params.set('view', mode);
    if (keywordFilter) params.set('q', keywordFilter);
    const suffix = params.toString();
    return suffix ? `${route}?${suffix}` : route;
  }

  function editorLink(params: { template: string } | { id: string }) {
    const launch = new URL('/auth/marketplace/start', base);
    launch.searchParams.set('returnTo', `/account/free-documents?${new URLSearchParams(params)}`);
    return launch.href;
  }

  const formatDate = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  });

  return (
    <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 2.5, lg: 4 }, py: { xs: 2, md: 3 } }}>
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <Stack
          direction="row"
          spacing={1.5}
          useFlexGap
          sx={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Typography component="h1" variant="h3">
            {examples ? 'เอกสารตัวอย่าง' : 'เอกสารของฉัน'}
          </Typography>
          {(catalog || templates.length > 0) && (
            <Stack
              direction="row"
              role="group"
              aria-label="รูปแบบการแสดง"
              sx={{
                gap: 0.5,
                p: 0.5,
                alignSelf: 'center',
                border: 1,
                borderColor: 'primary.main',
                borderRadius: 999,
                '& .MuiButton-root': { minWidth: 64, borderRadius: 999 },
              }}
            >
              <DocumentNavigationButton
                href={listLink(page, 'table')}
                color="primary"
                size="small"
                variant={table ? 'contained' : 'text'}
                aria-current={table ? 'true' : undefined}
              >
                ตาราง
              </DocumentNavigationButton>
              <DocumentNavigationButton
                href={listLink(page, 'grid')}
                color="primary"
                size="small"
                variant={!table ? 'contained' : 'text'}
                aria-current={!table ? 'true' : undefined}
              >
                กริด
              </DocumentNavigationButton>
            </Stack>
          )}
        </Stack>
        {catalog || templates.length > 0 ? (
          examples ? (
            <Stack spacing={2}>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={1.5}
                alignItems={{ md: 'center' }}
                justifyContent="space-between"
              >
                <Box>
                  <Typography component="h2" variant="h6">
                    แม่แบบเอกสาร
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    พบ {templates.length} รายการ
                  </Typography>
                </Box>
                <Stack component="form" action={route} method="get" direction="row" spacing={1}>
                  {table && <input type="hidden" name="view" value="table" />}
                  <TextField
                    key={search}
                    name="q"
                    placeholder="ค้นหาแม่แบบ"
                    defaultValue={search}
                    slotProps={{
                      htmlInput: { 'aria-label': 'ค้นหาแม่แบบ', maxLength: 200 },
                      input: {
                        startAdornment: (
                          <InputAdornment position="start" aria-hidden="true">
                            <RiSearchLine size={18} />
                          </InputAdornment>
                        ),
                        endAdornment: search ? (
                          <InputAdornment position="end">
                            <IconButton
                              href={listLink(1, undefined, 1, '')}
                              aria-label="ล้างคำค้นหา"
                              title="ล้างคำค้นหา"
                              size="small"
                            >
                              <RiCloseLine size={18} />
                            </IconButton>
                          </InputAdornment>
                        ) : undefined,
                      },
                    }}
                    sx={{
                      width: { xs: 1, sm: 280 },
                      '& .MuiOutlinedInput-root': { borderRadius: 999 },
                    }}
                  />
                  <Button type="submit" variant="outlined">
                    ค้นหา
                  </Button>
                </Stack>
              </Stack>
              {templatePage > 1 && (
                <Button href={listLink(page, undefined, 1)} sx={{ alignSelf: 'flex-start' }}>
                  กลับไปต้นรายการ
                </Button>
              )}
              <DocumentCollection
                key={JSON.stringify([search, table, templatePage])}
                batchSize={TEMPLATES_PER_PAGE}
                table={table}
                badge="แม่แบบกลาง"
                action="ใช้แม่แบบ"
                opensNewTab
                empty={search ? 'ไม่พบแม่แบบที่ตรงกับคำค้นหา' : 'ยังไม่มีแม่แบบเอกสารที่เปิดให้ใช้งาน'}
                items={templates.slice(templateOffset).map((template) => {
                  const metrics = metricsBySlug.get(template.slug);
                  const thumbnail = template.purchase?.cover_url ??
                    documentThumbnailPath(template.slug, template.thumbnail_id);
                  const buy = template.purchase && !template.purchase.owned ? template.purchase : null;
                  return {
                    key: template.slug,
                    title: template.name,
                    description: template.description,
                    href: buy ? paths.marketplace.product(buy.id) : editorLink({ template: template.slug }),
                    action: buy
                      ? `ซื้อแม่แบบ ${new Intl.NumberFormat('th-TH', { style: 'currency', currency: buy.currency || 'THB', maximumFractionDigits: 2 }).format(Number(buy.price))}`
                      : undefined,
                    opensNewTab: buy ? false : undefined,
                    preview: thumbnail
                      ? { src: thumbnail, alt: `ภาพปก ${template.name}`, uploaded: true }
                      : undefined,
                    metrics: {
                      created: `สร้างแล้ว ${metrics ? numbers.format(metrics.created_count) : '—'} เอกสาร`,
                      views: `เข้าดู ${metrics ? numbers.format(metrics.view_count) : '—'} ครั้ง`,
                    },
                  };
                })}
              />
            </Stack>
          ) : (
            <Stack spacing={2}>
              <Typography component="h2" variant="h6">
                เอกสารที่บันทึก
              </Typography>
              <DocumentCollection
                table={table}
                badge="เอกสารส่วนตัว"
                action="เปิดเอกสาร"
                empty="ยังไม่มีเอกสารในหน้านี้"
                items={(catalog?.items ?? []).map((item) => ({
                  key: item.id,
                  title: item.title,
                  description: [
                    item.template_name ??
                      catalog?.templates.find(({ slug }) => slug === item.template_slug)?.name,
                    `แก้ไขล่าสุด ${formatDate.format(new Date(item.updated_at))}`,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  href: editorLink({ id: item.id }),
                }))}
              />
              {(page > 1 || (catalog?.hasMore && page < 1000)) && (
                <Stack
                  component="nav"
                  aria-label="แบ่งหน้าเอกสารที่บันทึก"
                  direction="row"
                  spacing={1}
                  sx={{ justifyContent: 'flex-end', alignItems: 'center' }}
                >
                  {page > 1 && (
                    <DocumentNavigationButton href={listLink(page - 1)}>
                      หน้าก่อน
                    </DocumentNavigationButton>
                  )}
                  <Typography variant="body2" color="text.secondary">
                    หน้า {page}
                  </Typography>
                  {catalog?.hasMore && page < 1000 && (
                    <DocumentNavigationButton href={listLink(page + 1)}>
                      หน้าถัดไป
                    </DocumentNavigationButton>
                  )}
                </Stack>
              )}
            </Stack>
          )
        ) : (
          <Card variant="outlined" sx={{ py: { xs: 4, sm: 6 }, px: 3, textAlign: 'center' }}>
            <Stack spacing={2} alignItems="center">
              <Box
                aria-hidden
                sx={{
                  width: 56,
                  height: 56,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: 2,
                  bgcolor: 'background.neutral',
                  color: 'text.secondary',
                }}
              >
                <RiFileTextLine size={28} />
              </Box>
              <Typography component="h2" variant="h6">
                {unavailable ? 'ระบบเอกสาร E-KRU ยังไม่พร้อมใช้งาน' : 'โหลดรายการเอกสารไม่สำเร็จ'}
              </Typography>
              <Button href={listLink(page)} variant="outlined">
                ลองใหม่
              </Button>
            </Stack>
          </Card>
        )}
      </Stack>
    </Container>
  );
}
