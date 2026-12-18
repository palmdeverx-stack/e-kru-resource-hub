import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getSellerProfileCompletion,
  getSellerCompletionDetails,
  isSellerProfileVerified,
} from '../../src/sections/marketplace/shared/seller-completion.ts';

const profile = {
  display_name: 'Store',
  bio: 'Bio',
  logo_url: '/logo',
  cover_url: '/cover',
  seller_name: 'Seller',
  phone: '123',
  contact_email: 'seller@example.com',
  has_payout_account: true,
  seller_agreement_accepted_at: 'yes',
  copyright_confirmed_at: 'yes',
  fee_agreement_accepted_at: 'yes',
  pdpa_accepted_at: 'yes',
};

test('document scoring agrees across seller summaries and full profiles', () => {
  for (const [types, expected] of [
    [[], 80],
    [['store_cover', 'store_logo', 'company_certificate', 'vat_certificate'], 80],
    [['bank_book'], 80],
    [['identity_card', 'identity_card'], 90],
    [['bank_book', 'identity_card'], 100],
  ]) {
    const documents = types.map((document_type) => ({ document_type }));
    assert.equal(getSellerProfileCompletion({ ...profile, documents }), expected);
    assert.equal(getSellerProfileCompletion({ ...profile, document_types: types }), expected);
    assert.equal(isSellerProfileVerified(expected), expected >= 90);
  }
  assert.equal(getSellerProfileCompletion({}), 0);
  assert.equal(isSellerProfileVerified(89), false);
  assert.ok(
    getSellerProfileCompletion({
      ...profile,
      bio: null,
      document_types: ['identity_card', 'bank_book'],
    }) < 100
  );
});

test('checklist matches missing fields and credits a previously uploaded bank book once ID is added', () => {
  const partial = { ...profile, bio: null, cover_url: null };
  assert.deepEqual(getSellerCompletionDetails(partial), {
    score: 62,
    missing: ['bio', 'cover_url', 'identity', 'bank'],
  });
  assert.deepEqual(getSellerCompletionDetails({ ...profile, document_types: ['bank_book'] }), {
    score: 80,
    missing: ['identity'],
  });
  assert.deepEqual(getSellerCompletionDetails({ ...profile, document_types: ['bank_book', 'identity_card'] }), {
    score: 100,
    missing: [],
  });
});
