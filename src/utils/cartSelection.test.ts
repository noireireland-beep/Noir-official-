import test from 'node:test';
import assert from 'node:assert/strict';
import { addCartVariantItem, CartSelectionItem, MAX_QUANTITY_PER_VARIANT } from './cartSelection';

test('addCartVariantItem rejects Archive Closed Size S', () => {
  const initial: CartSelectionItem[] = [];
  const res = addCartVariantItem(initial, 'carbon', 'S');
  assert.equal(res.added, false);
  assert.equal(res.totalCount, 0);
  assert.deepEqual(res.nextItems, []);
});

test('addCartVariantItem adds a new variant and updates totalCount cleanly', () => {
  const res = addCartVariantItem([], 'carbon', 'L');
  assert.equal(res.added, true);
  assert.equal(res.maxReached, false);
  assert.equal(res.itemQuantity, 1);
  assert.equal(res.totalCount, 1);
  assert.deepEqual(res.nextItems, [{ colorway: 'carbon', size: 'L', quantity: 1 }]);
});

test('addCartVariantItem increments existing variant up to cap and signals maxReached at cap', () => {
  let state: CartSelectionItem[] = [];
  for (let i = 1; i <= MAX_QUANTITY_PER_VARIANT; i++) {
    const res = addCartVariantItem(state, 'blue-charcoal', 'XL');
    assert.equal(res.added, true);
    assert.equal(res.maxReached, false);
    assert.equal(res.itemQuantity, i);
    state = res.nextItems;
  }

  const capped = addCartVariantItem(state, 'blue-charcoal', 'XL');
  assert.equal(capped.added, true);
  assert.equal(capped.maxReached, true);
  assert.equal(capped.itemQuantity, MAX_QUANTITY_PER_VARIANT);
  assert.equal(capped.totalCount, MAX_QUANTITY_PER_VARIANT);
});
