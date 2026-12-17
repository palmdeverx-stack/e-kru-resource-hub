import { paths } from 'src/routes/paths';

export function getProductShareUrl(productId: string) {
  const configuredOrigin =
    process.env.NEXT_PUBLIC_MARKETPLACE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SERVER_URL?.trim() ||
    window.location.origin;
  const publicOrigin = /^https?:\/\//i.test(configuredOrigin)
    ? configuredOrigin
    : `https://${configuredOrigin}`;

  return new URL(paths.marketplace.product(productId), `${publicOrigin}/`).toString();
}
