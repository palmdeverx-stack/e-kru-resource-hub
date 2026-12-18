'use client';

import type { MarketplaceProduct } from '../../shared/types';

import dynamic from 'next/dynamic';
import { useRef, useMemo, useState, useEffect } from 'react';
import { useQuery, useInfiniteQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import CircularProgress from '@mui/material/CircularProgress';

import { paths } from 'src/routes/paths';
import { useRouter, useSearchParams } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { apiFetch } from 'src/lib/api-fetch';

import { toast } from 'src/components/snackbar';
import { SplashScreen } from 'src/components/loading-screen';
import {
  RiApps2Line,
  RiSearchLine,
  RiRepeatLine,
  RiFacebookFill,
  RiFileCopyLine,
  RiBookOpenLine,
  RiEqualizer2Line,
  RiExternalLinkLine,
  RiCheckboxCircleFill,
} from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getProductShareUrl } from '../product-share-url';
import { getMarketplacePricing } from '../../shared/pricing';
import { MARKETPLACE_CATEGORIES } from '../../shared/constants';
import { MarketplaceProductCard } from '../../shared/product-card';
import { formatPrice, getProducts, getCategories, getLocalizedProduct } from '../../shared/api';

const MarketplaceProductDetailDialog = dynamic(() =>
  import('../components/product-detail-dialog').then(
    (module) => module.MarketplaceProductDetailDialog
  )
);

const categoryTranslationKeys: Record<string, string> = {
  แผนการสอน: 'lessonPlans',
  ใบงาน: 'worksheets',
  สื่อประกอบ: 'supplementary',
  แบบทดสอบ: 'quizzes',
  คอร์สเรียน: 'courses',
  ซอฟต์แวร์และระบบการศึกษา: 'educationSoftware',
  'Prompt AI': 'aiPrompts',
  'AI Prompts': 'aiPrompts',
};

type PriceFilter = 'all' | 'free' | 'paid';

export function MarketplaceDashboardProductsView() {
  const { t, currentLang } = useTranslate('marketplace');
  const { user, loading: authLoading } = useAuthContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get('category') || 'all';
  const requestedSearch = searchParams.get('q')?.trim() || '';
  const [category, setCategory] = useState(requestedCategory);
  const [search, setSearch] = useState(requestedSearch);
  const [sort, setSort] = useState('popular');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState(requestedSearch);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCategory(requestedCategory);
  }, [requestedCategory]);
  useEffect(() => {
    setSearch(requestedSearch);
  }, [requestedSearch]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  const isMaster = user?.role === 'master_admin';
  const history = useQuery({
    queryKey: ['facebook-product-posts', user?.id],
    enabled: isMaster,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }): Promise<{ posts: Record<string, string>; partial: boolean }> => {
      const response = await apiFetch('/api/marketplace/admin/facebook-posts', { signal });
      if (!response.ok) throw new Error('Facebook history unavailable');
      return response.json();
    },
  });
  const [newPosts, setNewPosts] = useState<Record<string, string>>({});
  const { data: categories = [...MARKETPLACE_CATEGORIES] } = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: async () => {
      const result = await getCategories();
      return result.categories.length
        ? ['all', ...result.categories.map((item) => item.name)]
        : [...MARKETPLACE_CATEGORIES];
    },
    staleTime: 5 * 60_000,
  });
  const {
    data,
    isPending: loading,
    isFetchingNextPage: loadingMore,
    hasNextPage: hasMore,
    fetchNextPage,
    error,
    refetch,
  } = useInfiniteQuery({
    queryKey: [
      'dashboard-products',
      user?.id ?? 'guest',
      user?.role ?? 'guest',
      debouncedSearch,
      category,
      priceFilter,
    ],
    enabled: !authLoading,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      getProducts(
        {
          q: debouncedSearch,
          category,
          price: priceFilter,
          page: pageParam,
          limit: 12,
          cards: true,
        },
        { signal }
      ),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextPage ?? undefined) : undefined,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const products = useMemo(() => {
    const unique = new Map<string, MarketplaceProduct>();
    data?.pages.forEach((entry) =>
      entry.products.forEach((product) => unique.set(product.id, product))
    );
    return [...unique.values()];
  }, [data]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || loading || loadingMore || error || !hasMore) return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, fetchNextPage, loading, loadingMore, error]);

  const displayedProducts = useMemo(() => {
    const filtered = products.filter(
      (product) =>
        (category === 'all' || product.category === category) &&
        (priceFilter === 'all' ||
          (priceFilter === 'free' ? Number(product.price) === 0 : Number(product.price) > 0)) &&
        (!search ||
          getLocalizedProduct(product, currentLang.value)
            .title.toLowerCase()
            .includes(search.toLowerCase()))
    );
    const sorted = [...filtered];

    if (sort === 'latest') {
      return sorted.sort(
        (first, second) =>
          new Date(second.created_at).getTime() - new Date(first.created_at).getTime()
      );
    }
    if (sort === 'rating') {
      return sorted.sort(
        (first, second) =>
          (second.engagement?.averageRating ?? 0) - (first.engagement?.averageRating ?? 0)
      );
    }
    if (sort === 'price-low') {
      return sorted.sort((first, second) => first.price - second.price);
    }

    return sorted.sort((first, second) => {
      const firstScore = (first.engagement?.purchases ?? 0) * 10 + (first.engagement?.views ?? 0);
      const secondScore =
        (second.engagement?.purchases ?? 0) * 10 + (second.engagement?.views ?? 0);
      return secondScore - firstScore;
    });
  }, [category, currentLang.value, priceFilter, products, search, sort]);

  const handleCategoryChange = (nextCategory: string) => {
    if (nextCategory === category) return;
    setCategory(nextCategory);
    router.replace(
      nextCategory === 'all'
        ? paths.marketplace.dashboardProducts
        : `${paths.marketplace.dashboardProducts}?category=${encodeURIComponent(nextCategory)}`,
      { scroll: false }
    );
  };

  return (
    <Container maxWidth={false} sx={{ py: { xs: 3 } }}>
      <Stack spacing={3.5}>
        {isMaster && (history.isError || history.data?.partial) && (
          <Alert
            severity="warning"
            action={
              <Button
                color="inherit"
                disabled={history.isFetching}
                onClick={() => void history.refetch()}
              >
                {t('dashboardUi.tryAgain')}
              </Button>
            }
          >
            {currentLang.value.startsWith('en')
              ? 'Facebook history is incomplete. Check the Page before posting.'
              : 'ตรวจประวัติ Facebook ได้ไม่ครบ กรุณาเช็กเพจก่อนโพสต์ซ้ำ'}
          </Alert>
        )}
        {!!error && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={() => void refetch()}>
                {t('dashboardUi.tryAgain')}
              </Button>
            }
          >
            {t('dashboardUi.unableToLoadResourcesPleaseTryAgain')}
          </Alert>
        )}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'center' }}
          spacing={2}
        >
          <Box>
            <Chip
              size="medium"
              icon={<RiBookOpenLine />}
              label={t('dashboardUi.catalog')}
              color="primary"
              variant="soft"
              sx={{ mb: 1.5 }}
            />
            <Typography variant="h3">{t('dashboardUi.allResources')}</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75 }}>
              {t('dashboardUi.findAndBuyTeachingResourcesWithYourE')}
            </Typography>
          </Box>

          <Chip
            icon={<RiApps2Line />}
            label={t('dashboardUi.resourceCount', {
              count: displayedProducts.length,
              formattedCount: displayedProducts.length.toLocaleString(
                currentLang.numberFormat.code
              ),
            })}
            variant="outlined"
          />
        </Stack>

        <Card variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, borderRadius: 3 }}>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
              <TextField
                fullWidth
                value={search}
                placeholder={t('dashboardUi.searchByTitleSubjectOrGradeLevel')}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <RiSearchLine size={20} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              />

              <Select
                value={sort}
                aria-label={t('dashboardUi.sortResources')}
                onChange={(event) => setSort(String(event.target.value))}
                startAdornment={<RiEqualizer2Line size={19} />}
                sx={{
                  gap: 1,
                  minWidth: { xs: 1, md: 190 },
                  borderRadius: 2,
                  '& .MuiSelect-select': { pl: 1 },
                }}
              >
                <MenuItem value="popular">{t('dashboardUi.mostPopular')}</MenuItem>
                <MenuItem value="latest">{t('dashboardUi.newest')}</MenuItem>
                <MenuItem value="rating">{t('dashboardUi.topRated')}</MenuItem>
                <MenuItem value="price-low">{t('dashboardUi.lowestPrice')}</MenuItem>
              </Select>
            </Stack>

            <Stack
              direction={{ xs: 'column', md: 'row' }}
              alignItems={{ xs: 'stretch', md: 'center' }}
              spacing={1.5}
            >
              <Box
                component="nav"
                aria-label={t('dashboardUi.resourceCategories')}
                sx={{
                  minWidth: 0,
                  flex: 1,
                  overflowX: 'auto',
                  scrollbarWidth: 'none',
                  '&::-webkit-scrollbar': { display: 'none' },
                }}
              >
                <Stack direction="row" spacing={1} sx={{ width: 'max-content' }}>
                  {categories.map((item) => {
                    const active = item === category;
                    return (
                      <Button
                        key={item}
                        type="button"
                        size="small"
                        color={active ? 'primary' : 'inherit'}
                        variant={active ? 'contained' : 'outlined'}
                        onClick={() => handleCategoryChange(item)}
                        sx={{ px: 2, flexShrink: 0, borderRadius: 8 }}
                      >
                        {item === 'all'
                          ? t('dashboardUi.all')
                          : categoryTranslationKeys[item]
                            ? t(`categories.items.${categoryTranslationKeys[item]}`)
                            : item}
                      </Button>
                    );
                  })}
                </Stack>
              </Box>

              <Stack
                direction="row"
                spacing={0.25}
                role="group"
                aria-label={t('dashboardUi.filterByPrice')}
                sx={{
                  p: 0.5,
                  width: { xs: 1, md: 'auto' },
                  flexShrink: 0,
                  borderRadius: 999,
                  bgcolor: 'background.neutral',
                }}
              >
                {(
                  [
                    ['all', t('dashboardUi.allPrices')],
                    ['free', t('dashboardUi.free')],
                    ['paid', t('dashboardUi.paid')],
                  ] as const
                ).map(([value, label]) => {
                  const active = priceFilter === value;

                  return (
                    <Button
                      key={value}
                      size="small"
                      type="button"
                      variant={active ? 'contained' : 'text'}
                      color={active ? 'primary' : 'inherit'}
                      aria-pressed={active}
                      onClick={() => {
                        if (active) return;
                        setPriceFilter(value);
                      }}
                      sx={{
                        px: { xs: 0.75, sm: 1.5 },
                        py: 0.75,
                        minWidth: 0,
                        flex: { xs: 1, md: '0 0 auto' },
                        borderRadius: 999,
                        whiteSpace: 'nowrap',
                        color: active ? 'common.white' : 'text.secondary',
                        fontWeight: 700,
                        boxShadow: active ? '0 5px 14px rgba(21,101,245,0.24)' : 'none',
                        '&:hover': {
                          color: active ? 'common.white' : 'text.primary',
                          bgcolor: active ? 'primary.dark' : 'action.hover',
                        },
                      }}
                    >
                      {label}
                    </Button>
                  );
                })}
              </Stack>
            </Stack>
          </Stack>
        </Card>

        {loading && !products.length ? (
          <Box sx={{ py: 12, display: 'grid', placeItems: 'center' }}>
            <SplashScreen />
          </Box>
        ) : displayedProducts.length ? (
          <Box sx={{ minHeight: 360, position: 'relative' }}>
            {loading && (
              <Box
                sx={{
                  inset: 0,
                  zIndex: 2,
                  display: 'grid',
                  position: 'absolute',
                  placeItems: 'start center',
                  pointerEvents: 'none',
                }}
              >
                <CircularProgress size={28} sx={{ mt: 3 }} />
              </Box>
            )}

            <Grid
              container
              spacing={2.5}
              sx={{
                opacity: loading ? 0.45 : 1,
                pointerEvents: loading ? 'none' : 'auto',
                transition: 'opacity 160ms ease',
              }}
            >
              {displayedProducts.map((product, index) => (
                <Grid
                  key={product.id}
                  size={{ xs: 12, sm: 6, lg: 4, xl: 3 }}
                  sx={{ display: 'flex', flexDirection: 'column' }}
                >
                  <Box
                    sx={{ flex: '1 0 auto' }}
                    onClickCapture={(event) => {
                      if ((event.target as HTMLElement).closest('[data-marketplace-seller-link], [data-product-actions]')) {
                        return;
                      }
                      event.preventDefault();
                      event.stopPropagation();
                      setSelectedProduct(product);
                    }}
                  >
                    <MarketplaceProductCard product={product} colorIndex={index} />
                  </Box>
                  {isMaster && (
                    <ProductShareActions
                      product={product}
                      checking={history.isLoading}
                      postId={newPosts[product.id] ?? history.data?.posts[product.id]}
                      onPublished={(id) => setNewPosts((prev) => ({ ...prev, [product.id]: id }))}
                    />
                  )}
                </Grid>
              ))}
            </Grid>

            <Box ref={loadMoreRef} sx={{ height: 1 }} />
            {loadingMore && (
              <Stack direction="row" spacing={1.25} justifyContent="center" sx={{ py: 4 }}>
                <CircularProgress size={22} />
                <Typography variant="body2" color="text.secondary">
                  {t('dashboardUi.loadingMoreResources')}
                </Typography>
              </Stack>
            )}
          </Box>
        ) : (
          <Card variant="outlined" sx={{ py: 10, px: 3, textAlign: 'center', borderRadius: 3 }}>
            <RiSearchLine size={42} />
            <Typography variant="h5" sx={{ mt: 1.5 }}>
              {t('dashboardUi.noMatchingResources')}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              {t('dashboardUi.tryAnotherSearchOrChooseADifferentCategory')}
            </Typography>
          </Card>
        )}
      </Stack>

      {selectedProduct && (
        <MarketplaceProductDetailDialog
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </Container>
  );
}

function ProductShareActions({
  product,
  checking,
  postId,
  onPublished,
}: {
  product: MarketplaceProduct;
  checking: boolean;
  postId?: string;
  onPublished: (id: string) => void;
}) {
  const { currentLang } = useTranslate('marketplace');
  const english = currentLang.value.startsWith('en');
  const { title, shortDescription } = getLocalizedProduct(product, currentLang.value);

  const [posting, setPosting] = useState(false);

  const publish = async () => {
    if (posting || checking || product.facebook_share_allowed !== true) return;
    if (
      postId &&
      !window.confirm(
        english
          ? 'Publish this product again to E-KRU?'
          : 'สินค้านี้เคยโพสต์แล้ว ต้องการโพสต์ซ้ำลงเพจ E-KRU หรือไม่?'
      )
    )
      return;
    setPosting(true);
    try {
      const response = await apiFetch(`/api/marketplace/admin/products/${product.id}/facebook`, {
        method: 'POST',
      });
      const result = await response.json();
      if (!response.ok || !result.postId) {
        toast.error(result.message || 'โปรดตรวจเพจ E-KRU ก่อนโพสต์ซ้ำ');
        return;
      }
      onPublished(result.postId);
      toast.success(english ? 'Published to E-KRU' : 'โพสต์ลงเพจ E-KRU แล้ว');
    } catch {
      toast.error('ยังยืนยันผลไม่ได้ โปรดตรวจเพจ E-KRU ก่อนโพสต์ซ้ำ');
    } finally {
      setPosting(false);
    }
  };

  const copyCaption = async () => {
    const { salePrice } = getMarketplacePricing(product);
    const price = formatPrice(salePrice, product.currency, currentLang.numberFormat.code);
    const caption = [
      title,
      shortDescription?.trim(),
      salePrice === 0 ? (english ? 'Free' : 'ฟรี') : price,
      getProductShareUrl(product.id),
      '#EKRU #สื่อการสอน',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(caption);
      toast.success(english ? 'Caption and link copied' : 'คัดลอกแคปชันพร้อมลิงก์แล้ว');
    } catch {
      window.prompt(english ? 'Copy caption and link' : 'เลือกและคัดลอกแคปชันพร้อมลิงก์', caption);
    }
  };

  const copyLabel = english ? 'Copy caption and link' : 'คัดลอกแคปชันพร้อมลิงก์';
  const pageLabel = english ? 'Open E-KRU Facebook Page' : 'เปิดเพจ E-KRU';
  const repostLabel = english ? 'Post again to E-KRU' : 'โพสต์ซ้ำลงเพจ E-KRU';
  const publishLabel = english ? 'Post to E-KRU' : 'โพสต์ลงเพจ E-KRU';
  const viewLabel = english ? 'Posted · View post' : 'โพสต์แล้ว · ดูโพสต์';

  if (product.facebook_share_allowed !== true) {
    return (
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {english ? 'No Facebook sharing permission' : 'ยังไม่ได้รับอนุญาตให้แชร์บน Facebook'}
        </Typography>
        {postId && (
          <Button size="small" href={`https://www.facebook.com/${encodeURIComponent(postId)}`}
            target="_blank" rel="noopener noreferrer">
            {viewLabel}
          </Button>
        )}
      </Stack>
    );
  }

  return (
    <Stack
      direction="row"
      spacing={0.5}
      alignItems="center"
      useFlexGap
      role="group"
      aria-label={`Facebook · ${title}`}
      sx={{
        mt: 1,
        containerType: 'inline-size',
        '& .compact-label': { display: 'none' },
        '@container (max-width: 299px)': {
          '& .compact-label': { display: 'inline' },
          '& .full-label': { display: 'none' },
        },
        '& .MuiButton-root': {
          flex: 1,
          minWidth: 0,
          minHeight: 36,
          px: 1,
          borderRadius: 1.5,
          lineHeight: 1.35,
        },
        '& .MuiIconButton-root': { width: 36, height: 36, borderRadius: 1.5 },
      }}
    >
      {postId ? (
        <>
          <Button
            size="small"
            color="success"
            variant="soft"
            startIcon={<RiCheckboxCircleFill size={17} />}
            href={`https://www.facebook.com/${encodeURIComponent(postId)}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${viewLabel} · ${title}`}
          >
            <span className="full-label">{viewLabel}</span>
            <span className="compact-label">{english ? 'Posted' : 'ดูโพสต์'}</span>
          </Button>
          <Tooltip title={repostLabel}>
            <IconButton
              aria-label={`${repostLabel} · ${title}`}
              color="info"
              loading={posting}
              onClick={publish}
            >
              <RiRepeatLine size={19} />
            </IconButton>
          </Tooltip>
        </>
      ) : (
        <Button
          size="small"
          color="info"
          variant="soft"
          startIcon={<RiFacebookFill size={17} />}
          disabled={checking}
          loading={posting}
          aria-label={`${publishLabel} · ${title}`}
          onClick={publish}
        >
          <span className="full-label">
            {checking ? (english ? 'Checking…' : 'กำลังตรวจสอบ…') : publishLabel}
          </span>
          <span className="compact-label">
            {checking ? '…' : english ? 'Post to E-KRU' : 'โพสต์ E-KRU'}
          </span>
        </Button>
      )}
      <Tooltip title={copyLabel}>
        <IconButton aria-label={`${copyLabel} · ${title}`} onClick={copyCaption}>
          <RiFileCopyLine size={19} />
        </IconButton>
      </Tooltip>
      <Tooltip title={pageLabel}>
        <IconButton
          aria-label={pageLabel}
          href="https://www.facebook.com/profile.php?id=61592805112243"
          target="_blank"
          rel="noopener noreferrer"
        >
          <RiExternalLinkLine size={19} />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
