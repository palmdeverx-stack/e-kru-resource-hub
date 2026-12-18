import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpile(
  readFileSync('src/app/api/marketplace/product-collections/route.ts', 'utf8'),
  { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
);
const id = '12345678-1234-4123-8123-123456789abc';
function setup({ user = 'me', hidden = false, csrf = false, active = true } = {}) {
  const calls = [];
  const query = {
    select() {
      return query;
    },
    order() {
      return query;
    },
    neq() {
      return query;
    },
    eq(k, v) {
      calls.push([k, v]);
      return query;
    },
    maybeSingle: async () => ({ data: hidden ? null : { id } }),
    range: async () => ({ data: [{ product_id: id, collection_type: 'bookmark' }] }),
    upsert(row) {
      calls.push(row);
      return {};
    },
    delete() {
      calls.push('delete');
      return query;
    },
  };
  const mocks = {
    NextResponse: Response,
    requireAuthenticated: () => (user ? { sub: user } : null),
    rejectCrossSiteMutation: () => (csrf ? new Response(null, { status: 403 }) : null),
    isActiveTokenAccount: async () => active,
    canViewSellerTools: async () => false,
    supabaseAdmin: { from: () => query },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, URL, require: () => mocks });
  return {
    calls,
    get: () => exports.GET({ url: 'https://example.test/?summary=1' }),
    put: (value, type = 'favorite') =>
      exports.PUT({
        json: async () => ({
          productId: id,
          collectionType: type,
          active: value,
          user_id: 'other',
        }),
      }),
  };
}
test('card summary and changes use the authenticated owner', async () => {
  const api = setup();
  assert.deepEqual(await (await api.get()).json(), { [id]: { bookmark: true } });
  assert.equal((await api.put(true)).status, 200);
  assert.equal(api.calls.find((c) => c.collection_type)?.user_id, 'me');
  await api.put(false, 'bookmark');
  assert.deepEqual(api.calls.slice(-4), [
    'delete',
    ['user_id', 'me'],
    ['product_id', id],
    ['collection_type', 'bookmark'],
  ]);
});
test('rejects unauthorized, invalid and unavailable additions', async () => {
  for (const [options, value, status] of [
    [{ user: null }, true, 401],
    [{ csrf: true }, true, 403],
    [{ active: false }, true, 401],
    [{}, 'false', 400],
    [{ hidden: true }, true, 404],
  ]) {
    const api = setup(options);
    assert.equal((await api.put(value)).status, status);
    assert.ok(!api.calls.some((c) => c.collection_type || c === 'delete'));
  }
});
