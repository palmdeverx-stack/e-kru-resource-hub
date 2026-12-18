'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

import { RiFireFill } from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getProducts } from '../../shared/api';
import { useNearViewport } from '../hooks/use-near-viewport';
import { MarketplaceProductCard } from '../../shared/product-card';

export function TrendingProducts() {
  const { user, loading } = useAuthContext();
  const { currentLang } = useTranslate('marketplace');
  const en = currentLang.value.startsWith('en');
  const { ref, enabled } = useNearViewport();
  const [expanded, setExpanded] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['landing', 'trending', user?.id, user?.role],
    enabled: enabled && !loading,
    queryFn: ({ signal }) => getProducts({ trending: true, cards: true, limit: 12 }, { signal }),
    staleTime: 300_000,
    retry: 1,
  });
  const products = data?.products ?? [];

  if (data && !products.length) return null;

  return (
    <Container ref={ref} maxWidth="lg" sx={{ pt: { xs: 4, md: 6 }, pb: 2 }}>
      <Stack spacing={2.5}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} alignItems="center">
            <RiFireFill size={30} color="#F97316" aria-hidden />
            <Typography variant="h3">{en ? 'Trending products' : 'สินค้ากำลังมาแรง'}</Typography>
          </Stack>
          <Typography color="text.secondary">
            {en
              ? 'Ranked by unique visitors and sales over the last 7 days'
              : 'จัดอันดับจากจำนวนผู้เข้าชมไม่ซ้ำและยอดขายใน 7 วันที่ผ่านมา'}
          </Typography>
        </Stack>
        {isError ? (
          <Button onClick={() => refetch()}>
            {en ? 'Retry loading trending products' : 'ลองโหลดสินค้ากำลังมาแรงอีกครั้ง'}
          </Button>
        ) : (
          <Grid container spacing={2.5}>
            {isPending
              ? [1, 2, 3, 4].map((n) => (
                  <Grid key={n} size={{ xs: 12, sm: 6, md: 3 }}>
                    <Skeleton variant="rounded" height={290} />
                  </Grid>
                ))
              : products.slice(0, expanded ? 12 : 4).map((product, index) => (
                  <Grid
                    key={product.id}
                    size={{ xs: 12, sm: 6, md: 3 }}
                    sx={{ display: 'grid', gridTemplateRows: 'auto 1fr', rowGap: 1 }}
                  >
                    <Typography variant="subtitle2" sx={{ color: 'warning.dark' }}>
                      {en ? 'Trending' : 'อันดับ'} #{index + 1}
                    </Typography>
                    <MarketplaceProductCard product={product} colorIndex={index} />
                  </Grid>
                ))}
          </Grid>
        )}
        {products.length > 4 && (
          <Button
            variant="soft"
            color="primary"
            aria-expanded={expanded}
            sx={{ alignSelf: 'center' }}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? en
                ? 'Show less'
                : 'แสดงน้อยลง'
              : en
                ? 'Show all rankings'
                : 'ดูทุกอันดับ'}
          </Button>
        )}
      </Stack>
    </Container>
  );
}
