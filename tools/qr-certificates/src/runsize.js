// npm run run-size -- --batch NOV26-PRINT [--total 120] [--dry-run]
//
// Sets each certificate's `run_size` (pairs of its model in this numbered run) from a print set's manifest,
// so tags and certificate pages can show "1/118". Writes the run_size field in Shopify and a run_size column
// in out/<batch>/manifest.csv. --total sets one fixed run size for every model (default: pairs counted per model).
// Then redraw the tags with `npm run generate -- --rerender <batch>`.
// See docs/spec/qr-tooling.md §2.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fail, ROOT } from './config.js';
import { parseManifest } from './output.js';
import { runSizes, withRunSizeColumn } from './runs.js';

const { values: args } = parseArgs({
  options: {
    batch: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    total: { type: 'string' },
  },
});
const batch = (args.batch || '').trim();
if (!batch) fail('Usage: npm run run-size -- --batch NOV26-PRINT [--total 120] [--dry-run]');
const total = args.total === undefined ? undefined : Number(args.total);
if (total !== undefined && (!Number.isInteger(total) || total < 1)) fail('--total must be a whole number, e.g. 120.');

const file = path.join(ROOT, 'out', batch, 'manifest.csv');
if (!existsSync(file)) fail(`No manifest at ${file}. Check the batch name.`);
const text = readFileSync(file, 'utf8');
const items = parseManifest(text);
const { sizes, errors } = runSizes(items, { total });
if (errors.length) fail(`Can't set run sizes for ${batch}:\n  ${errors.join('\n  ')}`);

for (const [model, n] of sizes) {
  const count = items.filter((i) => i.product === model).length;
  console.log(`  ${model.padEnd(28)} ${String(count).padStart(4)} pairs → run_size ${n}`);
}
if (args['dry-run']) {
  console.log('\nDry run: nothing written.');
  process.exit(0);
}

{
  const { listCertificates, updateCertificate } = await import('./shopify.js');
  console.log('\nReading certificates from Shopify…');
  const byHandle = new Map((await listCertificates()).map((c) => [c.handle, c]));
  const missing = items.filter((i) => !byHandle.has(i.handle)).map((i) => i.serial);
  if (missing.length) fail(`${missing.length} serial(s) of ${batch} are not in Shopify: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' …' : ''}`);

  let updated = 0;
  let unchanged = 0;
  for (const item of items) {
    const want = String(sizes.get(item.product));
    const cert = byHandle.get(item.handle);
    if (String(cert.runSize ?? '') === want) {
      unchanged++;
      continue;
    }
    await updateCertificate(cert.id, [{ key: 'run_size', value: want }], item.serial);
    updated++;
    if (updated % 10 === 0) process.stdout.write(`  ${updated} updated\r`);
  }
  console.log(`✔ Shopify: ${updated} certificate(s) updated, ${unchanged} already correct.`);
}

writeFileSync(file, withRunSizeColumn(text, sizes));
console.log(`✔ ${file}: run_size column written.`);
console.log(`  Next: npm run generate -- --rerender ${batch}`);
