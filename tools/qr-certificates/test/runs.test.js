import test from 'node:test';
import assert from 'node:assert/strict';
import { runSizes, withRunSizeColumn } from '../src/runs.js';

const item = (serial, product, pairNumber) => ({ serial, product, pairNumber });

test('runSizes counts the pairs of each model', () => {
  const { sizes, errors } = runSizes([
    item('EVX-A', 'The Silent Grind', 2), item('EVX-B', 'The Silent Grind', 1),
    item('EVX-C', 'A Fresh Start', 1),
  ]);
  assert.deepEqual(errors, []);
  assert.deepEqual([...sizes], [['The Silent Grind', 2], ['A Fresh Start', 1]]);
});

test('runSizes rejects numbers outside 1..N (e.g. a second run continuing at 119)', () => {
  const { errors } = runSizes([item('EVX-A', 'The Silent Grind', 119), item('EVX-B', 'The Silent Grind', 1)]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /EVX-A.*119.*1–2/);
});

test('runSizes rejects a pair number used twice, and rows without a product', () => {
  const { errors } = runSizes([item('EVX-A', 'M', 1), item('EVX-B', 'M', 1), { serial: 'EVX-C' }]);
  assert.equal(errors.length, 2);
  assert.ok(errors.some((e) => /used twice/.test(e)));
  assert.ok(errors.some((e) => /EVX-C: no product/.test(e)));
});

test('runSizes with a fixed total uses it for every model and allows unprinted numbers', () => {
  const { sizes, errors } = runSizes([item('EVX-A', 'M', 1), item('EVX-B', 'M', 118), item('EVX-C', 'N', 2)], { total: 120 });
  assert.deepEqual(errors, []);
  assert.deepEqual([...sizes], [['M', 120], ['N', 120]]);
  assert.equal(runSizes([item('EVX-A', 'M', 121)], { total: 120 }).errors.length, 1);
  assert.equal(runSizes([item('EVX-A', 'M', 1), item('EVX-B', 'M', 2)], { total: 1 }).errors.length, 2);
});

const MANIFEST = 'serial,handle,url,batch,created_at,product,color,size,pair_number\n'
  + 'EVX-A,evx-a,https://x/a,B,2026-11-17T07:44:41.841Z,The Silent Grind,Black,UK 10,1\n'
  + 'EVX-B,evx-b,https://x/b,B,2026-11-17T07:44:41.841Z,"Grind, The",Black,UK 9,1\n';

test('withRunSizeColumn appends run_size and keeps every other cell as written', () => {
  const sizes = new Map([['The Silent Grind', 118], ['Grind, The', 5]]);
  const out = withRunSizeColumn(MANIFEST, sizes);
  const lines = out.split('\n');
  assert.equal(lines[0], 'serial,handle,url,batch,created_at,product,color,size,pair_number,run_size');
  assert.equal(lines[1], 'EVX-A,evx-a,https://x/a,B,2026-11-17T07:44:41.841Z,The Silent Grind,Black,UK 10,1,118');
  assert.equal(lines[2], 'EVX-B,evx-b,https://x/b,B,2026-11-17T07:44:41.841Z,"Grind, The",Black,UK 9,1,5');
  assert.ok(out.endsWith('\n'));
  // Running it again replaces the column instead of adding a second one.
  const again = withRunSizeColumn(out, new Map([['The Silent Grind', 120], ['Grind, The', 5]]));
  assert.equal(again.split('\n')[0].match(/run_size/g).length, 1);
  assert.match(again.split('\n')[1], /,1,120$/);
});
