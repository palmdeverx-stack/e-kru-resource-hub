import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';

const source = readFileSync(
  'src/app/api/marketplace/admin/products/[id]/facebook/route.ts',
  'utf8'
);
const code = ts.transpile(source, {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2022,
});
const id = '12345678-1234-4123-8123-123456789abc';

async function run(options = {}) {
  const calls = [];
  const exports = {};
  const mocks = {
    z,
    paths: { marketplace: { product: (key) => '/product/' + key } },
    rejectCrossSiteMutation: () => options.crossSite && Response.json({}, { status: 403 }),
    requireRole: (_, roles) => roles.includes(options.role ?? 'master_admin'),
    isActiveTokenAccount: async () => !options.revoked,
    isActionAllowed: async () => !options.duplicate,
    getPublicProductSeo: async () => (options.hidden ? null : { title: 'ใบงาน', price: 59, facebookShareAllowed: 'consent' in options ? options.consent : true }),
  };
  vm.runInNewContext(code, {
    exports,
    require: () => mocks,
    URL,
    URLSearchParams,
    AbortSignal,
    Response,
    process: {
      env: {
        FACEBOOK_PAGE_ID: '123',
        FACEBOOK_PAGE_ACCESS_TOKEN: options.disabled ? '' : 'test-token',
        NEXT_PUBLIC_MARKETPLACE_URL: 'https://shop.example',
      },
    },
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (options.timeout) throw new Error('test-token');
      if (options.meta)
        return Response.json(
          { error: { message: 'test-token', ...options.meta } },
          { status: 401 }
        );
      return options.reject
        ? Response.json({ error: 'test-token' }, { status: 400 })
        : Response.json({ id: '123_456' });
    },
  });
  const response = await exports.POST({}, { params: Promise.resolve({ id: options.id ?? id }) });
  const result = await response.json();
  assert.ok(!JSON.stringify(result).includes('test-token'));
  return { calls, result, status: response.status };
}

test('posts the public product to the configured page once', async () => {
  const { calls, result } = await run();
  assert.equal(result.postId, '123_456');
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.equal(url, 'https://graph.facebook.com/v24.0/123/feed');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer test-token');
  assert.equal(init.body.get('link'), 'https://shop.example/product/' + id);
  assert.match(init.body.get('message'), /ใบงาน.*59/s);
});

test('rejects invalid requests before contacting Meta', async () => {
  for (const [options, expected] of [
    [{ crossSite: true }, 403],
    [{ role: 'marketplace_admin' }, 403],
    [{ revoked: true }, 403],
    [{ id: 'bad' }, 400],
    [{ hidden: true }, 404],
    [{ consent: false }, 403],
    [{ consent: undefined }, 403],
    [{ consent: 'true' }, 403],
    [{ duplicate: true }, 429],
    [{ disabled: true }, 503],
  ]) {
    const { status, calls } = await run(options);
    assert.equal(status, expected);
    assert.equal(calls.length, 0);
  }
});

test('does not retry or leak provider errors', async () => {
  for (const options of [{ timeout: true }, { reject: true }]) {
    const { status, calls } = await run(options);
    assert.equal(status, 502);
    assert.equal(calls.length, 1);
  }
});

test('explains expired tokens, permissions and throttling without echoing Meta details', async () => {
  for (const [meta, expected] of [
    [{ code: 190, error_subcode: 463 }, /หมดอายุ.*190\/463/],
    [{ code: 200 }, /pages_manage_posts/],
    [{ code: 4 }, /จำกัดจำนวน/],
    [{ code: 'test-token', error_subcode: 'test-token' }, /HTTP 401/],
  ]) {
    const { status, result, calls } = await run({ meta });
    assert.equal(status, 502);
    assert.equal(calls.length, 1);
    assert.match(result.message, expected);
  }
});
