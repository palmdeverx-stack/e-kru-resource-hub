'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import Grid from '@mui/material/Grid';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';

import { EmptyContent } from 'src/components/empty-content';
import { RiArrowRightLine } from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getProducts } from '../../shared/api';
import { useNearViewport } from '../hooks/use-near-viewport';
import { findFestival, festivalsByMonth } from '../festivals';
import { MarketplaceProductCard } from '../../shared/product-card';

export function FestivalProducts() {
  const { user, loading } = useAuthContext();
  const { t, currentLang } = useTranslate('marketplace');
  const en = currentLang.value.startsWith('en');
  const { ref, enabled } = useNearViewport();
  const [festival, setFestival] = useState('all');
  const selected = findFestival(festival);
  const all = festival === 'all';
  const month = enabled
    ? Number(
        new Intl.DateTimeFormat('en', {
          timeZone: 'Asia/Bangkok',
          month: 'numeric',
        }).format(new Date())
      )
    : 1;
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['landing', 'festival', user?.id, user?.role, festival],
    enabled: enabled && !loading,
    queryFn: ({ signal }) =>
      getProducts({ festival, excludeOfficial: true, cards: true, limit: 4 }, { signal }),
    staleTime: 60_000,
  });

  return (
    <Container ref={ref} maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={2.5}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap">
          <Typography variant="h3">{en ? 'Seasonal resources' : 'สื่อตามเทศกาล'}</Typography>
          {Boolean(data?.products.length) && (
            <Button
              component={RouterLink}
              href={`${paths.marketplace.products}?festival=${festival}#products`}
              endIcon={<RiArrowRightLine />}
            >
              {t('actions.viewAll')}
            </Button>
          )}
        </Stack>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          {[{ id: 'all', th: 'ทุกเทศกาล', en: 'All occasions' }, ...festivalsByMonth(month)].map(
            (item) => (
              <Chip
                key={item.id}
                label={en ? item.en : item.th}
                aria-pressed={festival === item.id}
                onClick={() => setFestival(item.id)}
                variant={festival === item.id ? 'filled' : 'outlined'}
                color={festival === item.id ? 'primary' : 'default'}
              />
            )
          )}
        </Stack>
        {isError ? (
          <Alert
            severity="warning"
            action={<Button onClick={() => refetch()}>{en ? 'Retry' : 'ลองอีกครั้ง'}</Button>}
          >
            {en ? 'Unable to load resources.' : 'โหลดสื่อตามเทศกาลไม่สำเร็จ'}
          </Alert>
        ) : !isPending && !data.products.length ? (
          <EmptyContent
            filled
            role="status"
            sx={{ py: 4, borderColor: 'divider' }}
            slotProps={{
              img: { alt: '', sx: { maxWidth: 96 } },
              description: { sx: { color: 'text.secondary' } },
            }}
            title={
              all
                ? en
                  ? 'No seasonal resources yet'
                  : 'ยังไม่มีสื่อตามเทศกาล'
                : en
                  ? `No resources for ${selected?.en} yet`
                  : `ยังไม่มีสื่อสำหรับ${selected?.th}`
            }
            description={
              all
                ? undefined
                : en
                  ? 'Try another occasion or browse all seasonal resources.'
                  : 'ลองเลือกเทศกาลอื่น หรือดูสื่อจากทุกเทศกาลรวมกัน'
            }
            action={
              all ? (
                <Button
                  component={RouterLink}
                  href={paths.marketplace.products}
                  sx={{ mt: 2 }}
                  variant="soft"
                  color="primary"
                >
                  {en ? 'Browse all products' : 'ดูสินค้าทั้งหมด'}
                </Button>
              ) : (
                <Button
                  sx={{ mt: 2 }}
                  variant="soft"
                  color="primary"
                  onClick={() => setFestival('all')}
                >
                  {en ? 'Browse all occasions' : 'ดูสื่อทุกเทศกาล'}
                </Button>
              )
            }
          />
        ) : (
          <Grid container spacing={2.5}>
            {isPending
              ? [0, 1, 2, 3].map((key) => (
                  <Grid key={key} size={{ xs: 12, sm: 6, md: 3 }}>
                    <Skeleton variant="rounded" height={290} />
                  </Grid>
                ))
              : data.products.map((product, index) => (
                  <Grid key={product.id} size={{ xs: 12, sm: 6, md: 3 }}>
                    <MarketplaceProductCard product={product} colorIndex={index} />
                  </Grid>
                ))}
          </Grid>
        )}
      </Stack>
    </Container>
  );
}
