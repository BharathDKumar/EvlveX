// Run size per model ("1/118" on tags): pure helpers for `npm run run-size`, unit-tested (test/runs.test.js).
import { csvCells } from './output.js';

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/**
 * Count the pairs of each model (product title) in a print set and check they are numbered 1..N without gaps.
 * @param {{serial:string, product?:string, pairNumber?:number}[]} items  from parseManifest
 * @returns {{ sizes: Map<string, number>, errors: string[] }}
 */
export function runSizes(items) {
  const byModel = new Map();
  const errors = [];
  for (const item of items) {
    if (!item.product) {
      errors.push(`${item.serial}: no product in the manifest.`);
      continue;
    }
    if (!byModel.has(item.product)) byModel.set(item.product, []);
    byModel.get(item.product).push(item);
  }
  const sizes = new Map();
  for (const [model, list] of byModel) {
    const n = list.length;
    const seen = new Map();
    for (const item of list) {
      const p = item.pairNumber;
      if (!Number.isInteger(p) || p < 1 || p > n) {
        errors.push(`${model}: ${item.serial} has pair number ${p ?? '(none)'}, outside 1–${n}.`);
      } else if (seen.has(p)) {
        errors.push(`${model}: pair number ${p} is used twice (${seen.get(p)} and ${item.serial}).`);
      } else {
        seen.set(p, item.serial);
      }
    }
    sizes.set(model, n);
  }
  return { sizes, errors };
}

/**
 * Add (or replace) the `run_size` column of a manifest.csv text. Every other cell is kept exactly as written.
 * @param {string} text
 * @param {Map<string, number>} sizes  model (product title) → run size
 */
export function withRunSizeColumn(text, sizes) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const trailing = lines[lines.length - 1] === '' ? lines.pop() : null;
  const header = csvCells(lines[0]).map((h) => h.trim());
  const productCol = header.indexOf('product');
  if (productCol < 0) throw new Error('The manifest has no product column.');
  const runCol = header.indexOf('run_size');

  const out = lines.map((line, i) => {
    if (!line.trim()) return line;
    const value = i === 0 ? 'run_size' : String(sizes.get((csvCells(line)[productCol] ?? '').trim()) ?? '');
    if (runCol < 0) return `${line},${csvCell(value)}`;
    const cells = csvCells(line);
    cells[runCol] = value;
    return cells.map(csvCell).join(',');
  });
  return out.join('\n') + (trailing !== null ? '\n' : '');
}
