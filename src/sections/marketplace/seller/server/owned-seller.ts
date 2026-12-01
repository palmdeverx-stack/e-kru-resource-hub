import 'server-only';

import type { AppTokenPayload } from 'src/lib/auth-token';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { isActiveTokenAccount } from 'src/lib/auth-token';

import { provisionEkruSystemSeller } from './system-seller';

export async function ownedSellerId(ownerId: string, ownerRole?: string | null) {
  const { data } = await supabaseAdmin
    .from('marketplace_sellers')
    .select('id, status, owner_role')
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (data || ownerRole !== 'master_admin') return data ?? null;

  const provisioned = await provisionEkruSystemSeller(ownerId);
  return provisioned.data
    ? { id: provisioned.data.id, status: provisioned.data.status, owner_role: provisioned.data.owner_role }
    : null;
}

export async function ownedProduct(productId: string, sellerId: string) {
  const { data } = await supabaseAdmin
    .from('marketplace_products')
    .select('id')
    .eq('id', productId)
    .eq('seller_id', sellerId)
    .maybeSingle();
  return data ?? null;
}


export async function managedProductSeller(caller: AppTokenPayload, productId: string) {
  if (caller.role === 'master_admin') {
    if (!(await isActiveTokenAccount(caller))) return null;
    const { data, error } = await supabaseAdmin
      .from('marketplace_products')
      .select('seller:marketplace_sellers!inner(id,status,owner_role)')
      .eq('id', productId)
      .eq('seller.owner_role', 'master_admin')
      .eq('seller.status', 'active')
      .maybeSingle();
    if (error) return null;
    const official = Array.isArray(data?.seller) ? data.seller[0] : data?.seller;
    if (official) return official;
  }
  return ownedSellerId(caller.sub);
}

export async function managedOfficialSeller(caller: AppTokenPayload, sellerId: string) {
  if (
    caller.role !== 'master_admin' ||
    !/^[0-9a-f-]{36}$/i.test(sellerId) ||
    !(await isActiveTokenAccount(caller))
  ) return null;

  const { data, error } = await supabaseAdmin
    .from('marketplace_sellers')
    .select('id,status,owner_role')
    .eq('id', sellerId)
    .eq('owner_role', 'master_admin')
    .eq('status', 'active')
    .maybeSingle();
  return error ? null : data;
}
