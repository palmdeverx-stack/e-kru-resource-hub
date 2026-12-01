import 'server-only';

import { unstable_cache } from 'next/cache';

import { supabaseAdmin } from 'src/lib/supabase-admin';

import { getCatalogShippingVisibility } from 'src/sections/marketplace/shipping/server/config';
import { SELLER_TOOLS_CATEGORY } from 'src/sections/marketplace/seller/server/seller-tools-access';

async function countPublicProducts() {
  const shipping = await getCatalogShippingVisibility();
  let query = supabaseAdmin
    .from('marketplace_products')
    .select('id, seller:marketplace_sellers!inner(id)', { count: 'exact', head: true })
    .eq('status', 'published')
    .eq('seller.status', 'active')
    .eq('seller.is_hidden', false)
    .neq('category', SELLER_TOOLS_CATEGORY);
  if (!shipping.enabled) {
    query = shipping.officialSellerIds.length
      ? query.or(`resource_type.neq.physical,seller_id.in.(${shipping.officialSellerIds.join(',')})`)
      : query.neq('resource_type', 'physical');
  }
  return query;
}

async function loadPublicMarketplaceStats() {
  const [
    teachersResult,
    productsResult,
    schoolsResult,
    externalMembersResult,
    sellersResult,
    completedOrdersResult,
  ] = await Promise.all([
    supabaseAdmin
      .from('app_users')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'teacher')
      .eq('is_active', true),
    countPublicProducts(),
    supabaseAdmin
      .from('schools')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true),
    supabaseAdmin
      .from('marketplace_users')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true),
    supabaseAdmin
      .from('marketplace_sellers')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabaseAdmin
      .from('marketplace_orders')
      .select('id', { count: 'exact', head: true })
      .in('status', ['paid', 'completed']),
  ]);

  const error = [
    teachersResult,
    productsResult,
    schoolsResult,
    externalMembersResult,
    sellersResult,
    completedOrdersResult,
  ].find((result) => result.error)?.error;
  if (error) throw new Error(error.message);

  return {
    teachers: teachersResult.count ?? 0,
    products: productsResult.count ?? 0,
    schools: schoolsResult.count ?? 0,
    externalMembers: externalMembersResult.count ?? 0,
    activeSellers: sellersResult.count ?? 0,
    completedOrders: completedOrdersResult.count ?? 0,
    updatedAt: new Date().toISOString(),
  };
}

// Use one server cache for the landing page and the public statistics endpoint.
export const getPublicMarketplaceStats = unstable_cache(
  loadPublicMarketplaceStats,
  ['marketplace-public-stats-v2'],
  { revalidate: 300 }
);
