import assert from 'node:assert/strict';
import test from 'node:test';

import { remainingNewProductTime } from '../../src/sections/marketplace/shared/product-newness.ts';

const product = { status: 'published', reviewed_at: '2026-12-01T09:00:00+07:00' };
const start = Date.parse(product.reviewed_at);
const end = Date.parse('2026-12-08T02:00:00Z');

test('new label ends exactly seven days after publication or upon the first review', () => {
  assert.equal(remainingNewProductTime(product, 0, start), end - start);
  assert.equal(remainingNewProductTime(product, 0, end - 1), 1);
  assert.equal(remainingNewProductTime(product, 0, end), 0);
  assert.equal(remainingNewProductTime(product, 0, end + 1), 0);
  assert.equal(remainingNewProductTime(product, 1, start + 1), 0);
});

test('no new label for unavailable products or unknown and future approval dates', () => {
  assert.equal(remainingNewProductTime(product, 0, start - 1), 0);
  for (const patch of [{ status: 'draft' }, { reviewed_at: null }, { reviewed_at: 'invalid' }]) {
    assert.equal(remainingNewProductTime({ ...product, ...patch }, 0, start), 0);
  }
});
