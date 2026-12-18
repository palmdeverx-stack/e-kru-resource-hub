import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as festivals from '../../src/sections/marketplace/catalog/festivals.ts';

function catalog({ rankings = [], databaseError = null, officialSellerIds = ['official-seller'], caller = null } = {}) {
  const calls = [];
  const filters = [];
  const products = Array.from({ length: 14 }, (_, index) => ({
    id: `product-${index}`, seller_id: index % 2 ? 'seller' : 'official-seller', title: `Resource ${index}`, status: 'published',
    price: 100, list_price: 150, currency: 'THB', images: [], cover_url: '/cover.png',
    reviews: [{ rating: 4 }, { rating: 5 }], seller: { owner_role: 'master_admin' },
  }));
  const database = {
    from: table => {
      assert.ok(['marketplace_products', 'marketplace_product_collections', 'marketplace_sellers'].includes(table), table);
      let rows = products;
      let from = 0;
      let to = products.length - 1;
      const query = {
        select: columns => { calls.push({ table, columns }); return query; },
        order: () => query, returns: () => query,
        eq: (key, value) => { filters.push(['eq', key, value]); return query; },
        neq: (key, value) => { filters.push(['neq', key, value]); return query; },
        in: (key, values) => { filters.push(['in', key, values]); if (table === 'marketplace_products' && key === 'seller_id') rows = rows.filter(row => values.includes(row.seller_id)); return query; },
        not: (key, operator, value) => { filters.push(['not', key, operator, value]); if (key === 'seller_id') rows = rows.filter(row => !value.slice(1, -1).split(',').includes(row.seller_id)); return query; },
        or: value => { filters.push(['or', value]); return query; }, gt: () => query,
        range: (start, end) => { from = start; to = end; return query; },
        then: resolve => resolve({ data: table === 'marketplace_products' ? rows.slice(from, to + 1) : table === 'marketplace_sellers' ? officialSellerIds.map(id => ({ id })) : [], error: databaseError }),
      };
      return query;
    },
    rpc: async name => {
      if (name === 'marketplace_trending_products') {
        return { data: rankings.map(product_id => ({ product_id })), error: databaseError };
      }
      assert.equal(name, 'marketplace_product_engagement_counts');
      return { data: products.map(product => ({ product_id: product.id, views: 3, purchases: 2 })) };
    },
  };
  const mocks = {
    'src/sections/marketplace/catalog/festivals': festivals,
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) } },
    'src/lib/auth-token': { requireAuthenticated: () => caller },
    'src/lib/supabase-admin': { supabaseAdmin: database },
    'src/lib/request-security': {},
    'src/sections/marketplace/shipping/server/config': { getCatalogShippingVisibility: async () => ({ enabled: false, officialSellerIds: [] }) },
    'src/sections/marketplace/seller/server/owned-seller': {},
    'src/sections/marketplace/seller/server/system-seller': {
      getEkruSystemSeller: async () => ({ data: null, error: databaseError }),
    },
    'src/sections/marketplace/seller/server/public-seller': { withPublicSystemStoreFlag: seller => { const { owner_role, ...rest } = seller; return { ...rest, is_system_store: owner_role === 'master_admin' }; } },
    'src/sections/marketplace/seller/server/seller-tools-access': { canViewSellerTools: async () => false, SELLER_TOOLS_CATEGORY: 'seller-tools' },
    'src/sections/marketplace/seller/server/product-media': { withMediaUrls: async product => product, getOfficialProductCoverFallback: async () => null },
  };
  const exports = {};
  const source = readFileSync(new URL('../../src/app/api/marketplace/products/route.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, URL, require: name => { assert.ok(mocks[name], name); return mocks[name]; },
  });
  return { ...exports, calls, filters };
}

test('official inventory requires the owner and reports a missing or unavailable store', async () => {
  const request = { url: 'https://example.test/products?mine=1&official=1&sellerId=ignored' };
  assert.equal((await catalog().GET(request)).status, 401);
  assert.equal((await catalog({ caller: { role: 'marketplace_user' } }).GET(request)).status, 403);
  const caller = { role: 'master_admin' };
  assert.equal((await catalog({ caller }).GET(request)).status, 404);
  assert.equal((await catalog({ caller, databaseError: { message: 'unavailable' } }).GET(request)).status, 503);
});

test('compact catalog keeps pagination, prices, ratings and sales while selecting only card data', async () => {
  const api = catalog();
  const result = await api.GET({ url: 'https://example.test/products?cards=1&limit=12' });
  assert.equal(result.status, 200);
  assert.equal(result.body.products.length, 12);
  assert.equal(result.body.hasMore, true);
  assert.equal(result.body.nextPage, 2);
  const product = result.body.products[0];
  assert.equal(product.price, 100);
  assert.equal(product.list_price, 150);
  assert.equal(product.engagement.averageRating, 4.5);
  assert.equal(product.engagement.purchases, 2);
  assert.equal(product.seller.owner_role, undefined);
  const columns = api.calls.find(call => call.table === 'marketplace_products').columns;
  assert.ok(!columns.includes('*'));
  assert.ok(!columns.includes('purchase_benefits_html'));
  assert.ok(!columns.includes('file_url'));
  assert.ok(columns.includes('short_description'));
});

test('catalog retains publication, seller-tool, shipping and category filters', async () => {
  const api = catalog();
  await api.GET({ url: 'https://example.test/products?cards=1&category=worksheets' });
  for (const expected of [['eq', 'status', 'published'], ['neq', 'category', 'seller-tools'], ['neq', 'resource_type', 'physical'], ['eq', 'category', 'worksheets']]) {
    assert.ok(api.filters.some(value => JSON.stringify(value) === JSON.stringify(expected)), JSON.stringify(expected));
  }
});

test('catalog reports database failures instead of a successful empty response', async () => {
  assert.equal((await catalog({ databaseError: { message: 'unavailable' } }).GET({ url: 'https://example.test/products?cards=1' })).status, 500);
});

test('community catalog excludes official sellers before applying pagination', async () => {
  const api = catalog();
  const result = await api.GET({ url: 'https://example.test/products?cards=1&excludeOfficial=1&limit=5' });
  assert.equal(result.status, 200);
  assert.equal(result.body.products.length, 5);
  assert.equal(result.body.hasMore, true);
  assert.ok(result.body.products.every(product => product.seller_id === 'seller'));
  assert.ok(api.filters.some(filter => filter[0] === 'not' && filter[1] === 'seller_id'));
});
test('official catalog still includes official sellers and takes precedence over exclusion', async () => {
  const result = await catalog().GET({ url: 'https://example.test/products?cards=1&official=1&excludeOfficial=1' });
  assert.equal(result.status, 200);
  assert.equal(result.body.products.length, 7);
  assert.ok(result.body.products.every(product => product.seller_id === 'official-seller'));
});
test('community catalog remains populated when no official sellers exist', async () => {
  const result = await catalog({ officialSellerIds: [] }).GET({ url: 'https://example.test/products?cards=1&excludeOfficial=1' });
  assert.equal(result.status, 200);
  assert.equal(result.body.products.length, 14);
});

test('festival filters are allowlisted and combined with publication and price filters', async () => {
  const api = catalog();
  const url = 'https://example.test/products?cards=1&price=free&festival=';
  assert.equal((await api.GET({ url: url + 'bad,price.gt.0' })).status, 400);
  assert.equal(api.calls.length, 0);
  assert.equal((await api.GET({ url: url + 'christmas' })).status, 200);
  assert.ok(api.filters.some(([op, key, value]) => op === 'eq' && key === 'status' && value === 'published'));
  assert.ok(api.filters.some(([op, key, value]) => op === 'eq' && key === 'price' && value === 0));
  const filter = api.filters.find(([op, expr]) => op === 'or' && expr.includes('Christmas'))[1];
  assert.match(filter, /คริสต์มาส/);
  assert.match(filter, /short_description_en/);
  assert.doesNotMatch(filter, /สงกรานต์/);
  assert.equal(festivals.festivalsByMonth(4)[0].id, 'songkran');
  assert.ok(festivals.festivalFilter('all').includes('สงกรานต์'));
});

test('trending preserves ranked order across pages, skips hidden rows and retains engagement', async () => {
  const api = catalog({ rankings: ['product-7', 'hidden', 'product-3', 'product-9'] });
  const url = 'https://example.test/products?trending=1&cards=1&limit=2';
  const first = await api.GET({ url });
  assert.deepEqual(Array.from(first.body.products, p => p.id), ['product-7', 'product-3']);
  assert.equal(first.body.products[0].engagement.purchases, 2);
  assert.equal(first.body.hasMore, true);
  const last = await api.GET({ url: url + '&page=2' });
  assert.deepEqual(Array.from(last.body.products, p => p.id), ['product-9']);
  assert.equal(last.body.hasMore, false);
  assert.equal((await catalog().GET({ url })).body.products.length, 0);
  assert.equal((await catalog({ databaseError: {} }).GET({ url })).status, 503);
});
