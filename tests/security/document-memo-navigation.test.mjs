import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';

const source = readFileSync(
  'src/sections/marketplace/account/view/marketplace-documents-view.tsx',
  'utf8'
);
const code = ts.transpile(source, {
  jsx: ts.JsxEmit.ReactJSX,
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2022,
});

async function visit(openMemo, { paid = false, active = true, published = true } = {}) {
  const exports = {};
  const slug = 'internal-memo';
  const mocks = {
    'react/jsx-runtime': jsx,
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'fixture' }) }) },
    'next/navigation': {
      redirect: (href) => {
        throw new URL(href, 'https://shop.test');
      },
    },
    'src/routes/paths': {
      paths: { marketplace: { dashboardDocumentExamples: '/dashboard/documents/examples' } },
    },
    'src/lib/auth-token': {
      verifyAppToken: () => ({ sub: 'id', role: 'marketplace_user' }),
      isActiveTokenAccount: async () => active,
    },
    '../server/document-unlock': {
      getPaidDocumentTemplates: async () =>
        paid ? [{ document_template_slug: slug, owned: false, forSale: false }] : [],
    },
    '../server/document-catalog': {
      getDocumentExamples: async () => ({
        metrics: [],
        templates: published ? [{ name: 'Memo', slug }] : [],
      }),
      documentThumbnailPath: () => undefined,
    },
  };
  vm.runInNewContext(code, {
    exports,
    require: (key) => mocks[key] ?? {},
    URL,
    URLSearchParams,
    process: { env: { NEXT_PUBLIC_EKRU_URL: 'https://editor.test' } },
  });
  try {
    await exports.MarketplaceDocumentsView({
      examples: true,
      searchParams: Promise.resolve({ openMemo }),
    });
    return null;
  } catch (error) {
    if (error instanceof URL) return error;
    throw error;
  }
}
test('memo opens the existing SSO editor launch for a published free template', async () => {
  const url = await visit('internal-memo');
  assert.equal(url.origin, 'https://editor.test');
  assert.equal(url.pathname, '/auth/marketplace/start');
  assert.equal(url.searchParams.get('returnTo'), '/account/free-documents?template=internal-memo');
});
test('invalid, missing and paid templates cannot trigger the free memo shortcut', async () => {
  assert.equal(await visit('https://other.test'), null);
  assert.equal(await visit('internal-memo', { paid: true }), null);
  assert.equal(await visit('internal-memo', { published: false }), null);
  assert.equal((await visit('internal-memo', { active: false })).pathname, '/auth/sign-in');
});
