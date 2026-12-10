import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHandlingFeePlan,
  isHandlingFeeLine,
  planHandlingFeeChange,
  variantGidFromSetting,
} from '../src/handlingFee.js';

const VARIANT_ID = 'gid://shopify/ProductVariant/1001';
const INSTRUCTIONS = {
  lines: {
    canAddCartLine: true,
    canRemoveCartLine: true,
    canUpdateCartLine: true,
  },
};

test('variant setting accepts only a numeric id', () => {
  assert.equal(variantGidFromSetting('1001'), VARIANT_ID);
  assert.equal(variantGidFromSetting(' 1001 '), VARIANT_ID);
  assert.equal(variantGidFromSetting(''), null);
  assert.equal(variantGidFromSetting('gid://shopify/ProductVariant/1001'), null);
});

test('adds the fee when the qualifying subtotal is between $0.01 and $49.99', () => {
  assert.deepEqual(changesFor(cart(49.99)), [
    {type: 'addCartLine', merchandiseId: VARIANT_ID, quantity: 1},
  ]);
  assert.deepEqual(changesFor(cart(0.01)), [
    {type: 'addCartLine', merchandiseId: VARIANT_ID, quantity: 1},
  ]);
});

test('does not add the fee at $0 or at $50 and above', () => {
  assert.deepEqual(changesFor(cart(0)), []);
  assert.deepEqual(changesFor(cart(50)), []);
  assert.deepEqual(changesFor(cart(75.5)), []);
});

test('removes an existing fee when the qualifying subtotal leaves the range', () => {
  const withFee = cart(55, [feeLine({amount: 5})]);
  assert.deepEqual(changesFor(withFee), [
    {type: 'removeCartLine', id: 'fee-line', quantity: 1},
  ]);
});

test('keeps the fee when its own price would otherwise push the subtotal over $50', () => {
  const withFee = cart(54.99, [feeLine({amount: 5})]);
  assert.deepEqual(changesFor(withFee), []);
});

test('removes the fee when merchandise drops to $0 and does not add it back', () => {
  const onlyFee = cart(5, [feeLine({amount: 5})]);
  assert.deepEqual(changesFor(onlyFee), [
    {type: 'removeCartLine', id: 'fee-line', quantity: 1},
  ]);
});

test('sets the configured fee quantity back to 1', () => {
  const withFee = cart(30, [feeLine({amount: 5, quantity: 2})]);
  assert.deepEqual(changesFor(withFee), [
    {type: 'updateCartLine', id: 'fee-line', quantity: 1},
  ]);
});

test('removes other HandlingFee lines before ensuring the configured variant', () => {
  const otherFee = feeLine({
    id: 'other-fee',
    variantId: 'gid://shopify/ProductVariant/9999',
    amount: 3,
  });
  const withOtherFee = cart(20, [otherFee]);

  assert.deepEqual(changesFor(withOtherFee), [
    {type: 'removeCartLine', id: 'other-fee', quantity: 1},
    {type: 'addCartLine', merchandiseId: VARIANT_ID, quantity: 1},
  ]);
});

test('recognizes a handling fee line by product type or configured variant', () => {
  const fee = feeLine({amount: 7.99, productType: 'HandlingFee'});
  const other = {
    id: 'other',
    merchandise: {
      id: 'gid://shopify/ProductVariant/2002',
      product: {productType: 'Physical'},
    },
  };

  assert.equal(isHandlingFeeLine(fee, VARIANT_ID), true);
  assert.equal(isHandlingFeeLine(other, VARIANT_ID), false);
  assert.equal(
    isHandlingFeeLine(
      feeLine({amount: 7.99, productType: 'Other', variantId: VARIANT_ID}),
      VARIANT_ID,
    ),
    true,
  );
});

test('recognizes the fee by product type regardless of letter case', () => {
  const typedFee = feeLine({amount: 5, productType: 'handlingfee'});
  const overThreshold = cart(80, [typedFee]);
  assert.equal(planHandlingFeeChange({
    ...overThreshold,
    variantId: VARIANT_ID,
    instructions: INSTRUCTIONS,
  }).type, 'removeCartLine');
});

function changesFor(state) {
  return applyHandlingFeePlan({
    ...state,
    variantId: VARIANT_ID,
    instructions: INSTRUCTIONS,
  });
}

function cart(subtotal, lines = [merchandiseLine(subtotal)]) {
  return {
    lines,
    subtotalAmount: {amount: subtotal, currencyCode: 'USD'},
  };
}

function merchandiseLine(amount) {
  return {
    id: 'merchandise-line',
    quantity: 1,
    parentRelationship: null,
    merchandise: {
      id: 'gid://shopify/ProductVariant/2002',
      product: {productType: 'Physical'},
    },
    cost: {totalAmount: {amount}},
  };
}

function feeLine({
  id = 'fee-line',
  variantId = VARIANT_ID,
  amount,
  quantity = 1,
  productType = 'HandlingFee',
}) {
  return {
    id,
    quantity,
    parentRelationship: null,
    merchandise: {
      id: variantId,
      product: {productType},
    },
    cost: {totalAmount: {amount}},
  };
}
