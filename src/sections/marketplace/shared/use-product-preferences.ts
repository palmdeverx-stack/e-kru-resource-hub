'use client';

import type { ProductPreferences } from './api';

import { useQuery, useMutation, useIsMutating, useQueryClient } from '@tanstack/react-query';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';

import { toast } from 'src/components/snackbar';

import { useAuthContext } from 'src/auth/hooks';

import { getProductPreferences, updateProductCollection } from './api';

type Action = 'favorite' | 'bookmark';

export function useProductPreferences(productId: string) {
  const { user, authenticated, loading } = useAuthContext();
  const { currentLang } = useTranslate('marketplace');
  const router = useRouter();
  const client = useQueryClient();
  const queryKey = ['product-preferences', user?.id, user?.role];
  const mutationKey = [...queryKey, productId];
  const sample = productId.startsWith('sample-');
  const enabled = Boolean(authenticated && user?.id && !sample);
  const preferences = useQuery({
    queryKey,
    enabled,
    queryFn: ({ signal }) => getProductPreferences(signal),
    staleTime: 60_000,
    retry: 1,
    select: (data) => data[productId] ?? null,
  });
  const selected = enabled ? preferences.data : null;
  const pending = useIsMutating({ mutationKey }) > 0;
  const showError = () =>
    toast.error(
      currentLang.value.startsWith('en')
        ? 'Could not update your list. Please try again.'
        : 'อัปเดตรายการไม่สำเร็จ กรุณาลองอีกครั้ง'
    );
  const mutation = useMutation({
    mutationKey,
    mutationFn: (type: Action) => updateProductCollection(productId, type, !selected?.[type]),
    onSuccess: async (result, type) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<ProductPreferences>(
        queryKey,
        (previous) =>
          previous && {
            ...previous,
            [productId]: {
              ...previous[productId],
              [type]: result.active,
              ...(result.likes !== undefined && { likes: result.likes }),
            },
          }
      );
      void client.invalidateQueries({ queryKey: ['dashboard-collections', user?.id, user?.role] });
    },
    onError: showError,
  });

  function toggle(type: Action) {
    if (loading || sample || client.isMutating({ mutationKey })) return;
    if (!authenticated) {
      const { pathname, search, hash } = window.location;
      router.push(
        `${paths.auth.jwt.signIn}?returnTo=${encodeURIComponent(pathname + search + hash)}`
      );
      return;
    }
    if (!enabled || preferences.data === undefined) {
      void preferences.refetch();
      showError();
      return;
    }
    mutation.mutate(type);
  }

  return {
    favorite: Boolean(selected?.favorite),
    saved: Boolean(selected?.bookmark),
    likes: selected?.likes,
    busy: loading || sample || pending || (enabled && preferences.isPending),
    toggle,
  };
}
