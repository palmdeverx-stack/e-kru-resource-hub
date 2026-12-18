'use client';

import type { MarketplaceSeller } from '../../shared/types';

import { useRef, useState, useEffect } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Rating from '@mui/material/Rating';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import CircularProgress from '@mui/material/CircularProgress';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { apiFetch as fetch } from 'src/lib/api-fetch';

import { SplashScreen } from 'src/components/loading-screen';
import {
  RiEyeLine,
  RiCloseLine,
  RiSearchLine,
  RiStore2Line,
  RiArrowRightLine,
  RiShieldStarFill,
  RiShoppingBag3Line,
  RiVerifiedBadgeFill,
} from 'src/components/remix-icon';

import { MarketplaceSellerBadges } from '../../shared/seller-badges';
import { isSellerProfileVerified, getMarketplaceSellerLogo } from '../../shared/seller-completion';

type PublicStore = Pick<
  MarketplaceSeller,
  | 'id'
  | 'display_name'
  | 'display_name_en'
  | 'slug'
  | 'logo_url'
  | 'cover_url'
  | 'bio'
  | 'seller_type'
  | 'profile_completion'
  | 'is_system_store'
  | 'badges'
> & {
  product_count: number;
  view_count: number;
  review_count: number;
  average_rating: number;
};

type StoreResponse = {
  updatedAt?: string;
  stores: PublicStore[];
  total: number;
  page: number;
  totalPages: number;
};

export function MarketplaceStoreListView({
  initialStores,
}: {
  initialStores?: StoreResponse | null;
}) {
  const { t, currentLang } = useTranslate('marketplace');
  const [search, setSearch] = useState('');
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const {
    data,
    isPending: loading,
    isError,
    isFetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery({
    queryKey: ['public-stores', 'infinite', debouncedSearch],
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
    initialData: !debouncedSearch && initialStores ? { pages: [initialStores], pageParams: [1] } : undefined,
    initialDataUpdatedAt: initialStores?.updatedAt
      ? Date.parse(initialStores.updatedAt)
      : undefined,
    queryFn: async ({ pageParam, signal }): Promise<StoreResponse> => {
      const params = new URLSearchParams({ page: String(pageParam), limit: '24' });
      if (debouncedSearch) params.set('q', debouncedSearch);
      const response = await fetch(`/api/marketplace/stores?${params}`, { signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'Unable to load stores');
      return result;
    },
    staleTime: 60_000,
    enabled: search.trim() === debouncedSearch,
  });
  const stores = data?.pages.flatMap((result) => result.stores) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasNextPage || isFetching || isError || search.trim() !== debouncedSearch || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void fetchNextPage();
    }, { rootMargin: '300px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isError, search, debouncedSearch, fetchNextPage]);

  const handleSearch = (value: string) => {
    setSearch(value);
  };

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
      {loading && !debouncedSearch && <SplashScreen />}
      <Stack spacing={{ xs: 3, md: 4 }}>
        <Box
          sx={{
            p: { xs: 3, md: 4 },
            borderRadius: 3,
            bgcolor: 'primary.lighter',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 3,
          }}
        >
          <Box sx={{ maxWidth: 680 }}>
            <Typography
              variant="h2"
              color="primary.dark"
              sx={{ typography: { xs: 'h3', md: 'h2' } }}
            >
              {t('stores.heading')}
            </Typography>
            <Typography sx={{ mt: 1.5, color: 'grey.700' }}>{t('stores.description')}</Typography>
          </Box>
          <Box
            sx={{
              display: { xs: 'none', md: 'grid' },
              width: 104,
              height: 104,
              flexShrink: 0,
              borderRadius: 3,
              placeItems: 'center',
              bgcolor: 'background.paper',
              color: 'primary.main',
            }}
          >
            <RiStore2Line size={48} aria-hidden />
          </Box>
        </Box>

        <Stack spacing={2.5}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            alignItems={{ xs: 'stretch', sm: 'center' }}
            justifyContent="space-between"
          >
            <Box aria-live="polite">
              <Typography component="h2" variant="h6">
                {t(debouncedSearch ? 'stores.searchResults' : 'stores.allStores')}
              </Typography>
              {!loading && !isError && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {t('stores.resultCount', {
                    count: total,
                    formattedCount: (total).toLocaleString(
                      currentLang.numberFormat.code
                    ),
                  })}
                </Typography>
              )}
            </Box>
            <TextField
              value={search}
              onChange={(event) => handleSearch(event.target.value)}
              placeholder={t('stores.searchPlaceholder')}
              size="small"
              sx={{ width: { xs: 1, sm: 380 }, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              slotProps={{
                htmlInput: { 'aria-label': t('stores.searchPlaceholder') },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <RiSearchLine size={20} />
                    </InputAdornment>
                  ),
                  endAdornment: search ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label={t('stores.clearSearch')}
                        onClick={() => handleSearch('')}
                      >
                        <RiCloseLine size={18} />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                },
              }}
            />
          </Stack>

          <Grid container spacing={{ xs: 2, md: 2.5 }} aria-busy={loading}>
            {loading
              ? Array.from({ length: 6 }).map((_, index) => (
                  <Grid key={index} size={{ xs: 12, sm: 6, md: 4 }}>
                    <StoreCardSkeleton />
                  </Grid>
                ))
              : stores.map((store) => (
                  <Grid key={store.id} size={{ xs: 12, sm: 6, md: 4 }}>
                    <StoreCard store={store} />
                  </Grid>
                ))}
          </Grid>

          {!loading && !isError && stores.length === 0 && (
            <Card
              variant="outlined"
              sx={{ py: 8, px: 3, textAlign: 'center', borderStyle: 'dashed' }}
            >
              <RiStore2Line size={52} color="#919EAB" aria-hidden />
              <Typography variant="h5" sx={{ mt: 2 }}>
                {t('stores.empty.title')}
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                {t('stores.empty.description')}
              </Typography>
              {!!search && (
                <Button variant="outlined" onClick={() => handleSearch('')} sx={{ mt: 2.5 }}>
                  {t('stores.clearSearch')}
                </Button>
              )}
            </Card>
          )}
        </Stack>

        <Box ref={loadMoreRef} sx={{ display: 'flex', justifyContent: 'center', minHeight: 1 }}>
          {isFetchingNextPage ? (
            <CircularProgress size={28} aria-label={t('stores.loadingMore')} />
          ) : isError ? (
            <Stack alignItems="center" spacing={1}>
              <Typography role="alert" color="error.main">{t('stores.loadError')}</Typography>
              <Button onClick={() => { void (isFetchNextPageError ? fetchNextPage() : refetch()); }}>
                {t('stores.retry')}
              </Button>
            </Stack>
          ) : hasNextPage ? (
            <Button disabled={isFetching || search.trim() !== debouncedSearch} onClick={() => { void fetchNextPage(); }}>
              {t('stores.loadMore')}
            </Button>
          ) : null}
        </Box>
      </Stack>
    </Container>
  );
}

const coverPalettes = [
  ['#d8ecff', '#a6ceff', '#79aaf2', '#356cd1'],
  ['#d6f6f0', '#9ce3d9', '#5ec5b7', '#16897f'],
  ['#ece5ff', '#d2c3ff', '#ae99ed', '#7854ca'],
  ['#ffedd7', '#ffcfb2', '#f9a685', '#d06045'],
];

function StoreCoverArt({ id }: { id: string }) {
  const [sky, far, near, ink] = coverPalettes[id.charCodeAt(0) % coverPalettes.length];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 -25 360 135"
      preserveAspectRatio="xMidYMid slice"
      width="100%"
      height="100%"
      style={{ display: 'block', backgroundColor: sky }}
    >
      <circle cx="72" cy="32" r="19" fill="#ffda83" />
      <path fill="white" opacity=".85" d="M22 53a11 11 0 0 1 12-11 17 17 0 0 1 32 3 9 9 0 0 1 11 8Z M260 31a8 8 0 0 1 9-7 12 12 0 0 1 23 2 7 7 0 0 1 8 5Z" />
      <path fill={far} d="M0 73Q49 39 121 78T254 79Q314 38 360 58V110H0Z" />
      <path fill={near} d="M0 92Q58 69 138 94T295 89Q339 74 360 77V110H0Z" />
      <path d="M85 88C177 96 181 33 153 44S165 91 217 45" fill="none" stroke={ink} strokeLinecap="round" strokeDasharray="4 5" strokeWidth="1.6"/>
      <path fill={ink} d="M207 32 253 15 232 57 226 40 215 48 219 38Z" />
      <path fill="white" d="M207 32 253 15 219 38ZM226 40 253 15 232 57Z"/>
      <path fill={near} d="M219 38 253 15 226 40 215 48Z"/>
    </svg>
  );
}

function StoreCard({ store }: { store: PublicStore }) {
  const { t, currentLang } = useTranslate('marketplace');
  const storeIdentifier = store.slug || store.id;
  const storeName =
    currentLang.value === 'en' && store.display_name_en?.trim()
      ? store.display_name_en
      : store.display_name;

  return (
    <Card
      variant="outlined"
      sx={{
        height: 1,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 2.5,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 6px 22px rgba(28, 51, 85, 0.07)',
        transition: 'transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease',
        '&:hover': {
          transform: 'translateY(-2px)',
          borderColor: 'primary.light',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
        },
      }}
    >
      <Box
        sx={{
          top: 14,
          right: 14,
          zIndex: 2,
          maxWidth: 'calc(100% - 28px)',
          position: 'absolute',
          '& .MuiStack-root': { justifyContent: 'flex-end' },
          '& .MuiChip-root': { backdropFilter: 'blur(6px)' },
        }}
      >
        <MarketplaceSellerBadges badges={store.badges} limit={3} variant="seal" />
      </Box>

      <Box
        component={RouterLink}
        href={paths.marketplace.store(storeIdentifier)}
        aria-label={storeName}
        sx={{
          aspectRatio: '16 / 6',
          minHeight: 0,
          flexShrink: 0,
          display: 'block',
          position: 'relative',
          textDecoration: 'none',
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: -2,
          },
          bgcolor: 'primary.lighter',
        }}
      >
        {store.cover_url ? (
          <Box
            component="img"
            src={store.cover_url}
            alt=""
            loading="lazy"
            decoding="async"
            sx={{ width: 1, height: 1, objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <StoreCoverArt id={store.id} />
        )}
        <Avatar
          variant="rounded"
          src={getMarketplaceSellerLogo(store)}
          alt={storeName}
          slotProps={{ img: { loading: 'lazy', decoding: 'async' } }}
          sx={{
            left: 20,
            bottom: -32,
            width: 76,
            height: 76,
            position: 'absolute',
            bgcolor: 'background.paper',
            borderRadius: 2.25,
            boxShadow: '0 3px 12px rgba(20, 38, 66, 0.15)',
            '& img': { objectFit: store.is_system_store ? 'contain' : 'cover' },
            color: 'primary.main',
            border: '4px solid',
            borderColor: 'background.paper',
          }}
        >
          <RiStore2Line size={31} />
        </Avatar>
      </Box>

      <Stack sx={{ p: 2.5, pt: 5.5, flex: 1, minWidth: 0 }}>
        <Box>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="flex-start"
            sx={{ '& > svg': { flexShrink: 0, mt: 0.5 } }}
          >
            <Typography
              component={RouterLink}
              href={paths.marketplace.store(storeIdentifier)}
              variant="h6"
              sx={{
                color: 'text.primary',
                textDecoration: 'none',
                minWidth: 0,
                overflowWrap: 'anywhere',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                lineHeight: 1.4,
                '&:hover': { color: 'primary.main' },
              }}
            >
              {storeName}
            </Typography>
            {isSellerProfileVerified(store.profile_completion) && (
              <RiVerifiedBadgeFill
                size={20}
                color="#1565F5"
                aria-label={t('stores.card.verifiedProfile')}
              />
            )}
            {store.is_system_store && (
              <RiShieldStarFill
                size={20}
                color="#1565F5"
                aria-label={t('stores.card.systemStore')}
              />
            )}
          </Stack>
        </Box>

        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            mt: 0.75,
            mb: 2,
            overflowWrap: 'anywhere',
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {store.bio || t('stores.card.defaultBio')}
        </Typography>

        {store.review_count > 0 && (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 1.5 }}>
            <Rating
              value={store.average_rating}
              precision={0.1}
              readOnly
              size="small"
              sx={{ '& .MuiRating-icon': { fontSize: 17 } }}
            />
            <Typography variant="caption" color="text.secondary">
              ({store.review_count.toLocaleString(currentLang.numberFormat.code)})
            </Typography>
          </Stack>
        )}

        <Box
          sx={{
            mt: 'auto',
            borderTop: '1px solid',
            borderColor: 'divider',
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            py: 1.75,
            color: 'text.secondary',
            '& svg': { color: 'primary.main', flexShrink: 0 },
            gap: 1,
          }}
        >
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
            <RiShoppingBag3Line size={18} aria-hidden />
            <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>
              {t('stores.card.products', {
                count: store.product_count,
                formattedCount: store.product_count.toLocaleString(currentLang.numberFormat.code),
              })}
            </Typography>
          </Stack>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ minWidth: 0, pl: 1.5, borderLeft: '1px solid', borderColor: 'divider' }}
          >
            <RiEyeLine size={18} aria-hidden />
            <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>
              {t('stores.card.visitors', {
                count: store.view_count,
                formattedCount: store.view_count.toLocaleString(currentLang.numberFormat.code),
              })}
            </Typography>
          </Stack>
        </Box>
        <Button
          size="small"
          variant="text"
          color="inherit"
          component={RouterLink}
          href={paths.marketplace.store(storeIdentifier)}
          endIcon={<RiArrowRightLine size={16} />}
          sx={{
            alignSelf: 'center',
            minHeight: 36,
            px: 1.5,
            fontWeight: 500,
            color: 'text.secondary',
            '&:hover, &:focus-visible': { color: 'primary.main', bgcolor: 'action.hover' },
          }}
        >
          {t('stores.card.viewStore')}
        </Button>
      </Stack>
    </Card>
  );
}

function StoreCardSkeleton() {
  return (
    <Card variant="outlined" sx={{ overflow: 'hidden', borderRadius: 2.5 }}>
      <Skeleton variant="rectangular" sx={{ aspectRatio: '16 / 6', height: 'auto' }} />
      <Stack spacing={1} sx={{ px: 2.5, pb: 2.5, mt: -5.5 }}>
        <Skeleton variant="rounded" width={76} height={76} />
        <Skeleton width="70%" height={28} />
        <Skeleton width="85%" height={22} />
        <Skeleton width="90%" height={38} />
        <Skeleton width={100} height={36} sx={{ alignSelf: 'center' }} />
      </Stack>
    </Card>
  );
}
