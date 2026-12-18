'use client';

import type { MarketplaceProduct } from './types';

import { useState, useEffect } from 'react';

import Chip from '@mui/material/Chip';

import { useTranslate } from 'src/locales';

import { remainingNewProductTime } from './product-newness';

type Props = {
  product: MarketplaceProduct;
  reviewCount: number;
  inline?: boolean;
};

export function NewProductLabel({ product, reviewCount, inline }: Props) {
  const { t } = useTranslate('marketplace');
  const { status, reviewed_at: approvedAt } = product;
  const [now, setNow] = useState(Date.now);
  const remaining = remainingNewProductTime(product, reviewCount, now);

  useEffect(() => {
    const current = Date.now();
    setNow(current);
    const delay = remainingNewProductTime({ status, reviewed_at: approvedAt }, reviewCount, current);
    if (!delay) return undefined;
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [approvedAt, reviewCount, status]);

  if (inline) return remaining ? t('productCard.new') : t('productCard.noReviews');
  return remaining ? (
    <Chip size="small" variant="soft" color="primary" label={t('productCard.new')} />
  ) : null;
}
