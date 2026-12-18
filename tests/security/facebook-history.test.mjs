import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpile(
  readFileSync('src/app/api/marketplace/admin/facebook-posts/route.ts', 'utf8'),
  { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
);
const id = '87e7360f-eba6-4f1c-b996-dd23feef27a1';
const other = '87e7360f-eba6-4f1c-b996-dd23feef27a2';
const origin = 'https://example.org';
const link = origin + '/product/' + id;
async function run(pages, role = 'master_admin', active = true) {
  const exports = {};
  const urls = [];
  vm.runInNewContext(code, {
    exports,
    URL,
    Response,
    AbortSignal,
    require: () => ({
      requireRole: (_, roles) => roles.includes(role),
      isActiveTokenAccount: async () => active,
    }),
    process: {
      env: {
        FACEBOOK_PAGE_ID: '123',
        FACEBOOK_PAGE_ACCESS_TOKEN: 'secret',
        NEXT_PUBLIC_MARKETPLACE_URL: origin,
      },
    },
    fetch: async (url) => {
      urls.push(url);
      return pages.shift() ?? new Response(null, { status: 401 });
    },
  });
  const response = await exports.GET({});
  return { response, urls };
}
test('history requires an active master admin before requesting Meta', async () => {
  for (const [role, active] of [
    ['marketplace_admin', true],
    ['master_admin', false],
  ]) {
    const { response, urls } = await run([], role, active);
    assert.equal(response.status, 403);
    assert.equal(urls.length, 0);
  }
});
const first = () =>
  Response.json({
    data: [
      { id: '123_9', message: 'https://other.example/product/' + other },
      { id: '123_8', message: 'title\n' + link + '?a=1\n#EKRU' },
      { id: '456_2', message: origin + '/product/' + other },
    ],
    paging: { next: 'https://other.example/?access_token=secret', cursors: { after: 'more' } },
  });
test('matches latest message and attachment from the configured page without returning private data', async () => {
  const { response, urls } = await run([
    first(),
    Response.json({
      data: [
        { id: '123_7', message: link },
        { id: '123_6', attachments: { data: [{ target: { url: origin + '/product/' + other } }] } },
      ],
    }),
  ]);
  assert.deepEqual(await response.json(), {
    posts: { [id]: '123_8', [other]: '123_6' },
    partial: false,
  });
  assert.equal(new URL(urls[1]).hostname, 'graph.facebook.com');
  assert.equal(new URL(urls[1]).searchParams.get('after'), 'more');
  assert.ok(!urls.join('').includes('secret'));
});
test('provider failures never report a known empty history', async () => {
  assert.equal((await run([])).response.status, 502);
  assert.deepEqual(await (await run([first()])).response.json(), {
    posts: { [id]: '123_8' },
    partial: true,
  });
});
