import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeOutputs } from '../src/output.js';
import { TAG } from '../src/qr.js';

test('writeOutputs writes one label-size PDF per tag, named by serial', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'evx-out-'));
  try {
    const items = ['EVX-AAAAAAAA', 'EVX-BBBBBBBB'].map((serial, i) => ({
      serial, handle: serial.toLowerCase(), url: `https://evlvex.in/pages/authentic/${serial.toLowerCase()}`,
      product: 'The Silent Grind', color: 'Black', size: 'UK 10', pairNumber: i + 1, runSize: 118, group: 'The Silent Grind · Black · UK 10',
    }));
    await writeOutputs(dir, items, { batch: 'TEST' });
    for (const { serial } of items) {
      const file = path.join(dir, 'pdf', `${serial}.pdf`);
      assert.ok(existsSync(file), file);
      const box = readFileSync(file, 'latin1').match(/MediaBox \[([^\]]+)\]/)[1].trim().split(/\s+/).map(Number);
      assert.ok(Math.abs((box[2] / 72) * 25.4 - TAG.width) < 0.01 && Math.abs((box[3] / 72) * 25.4 - TAG.height) < 0.01);
      assert.ok(existsSync(path.join(dir, 'svg', `${serial}.svg`)));
    }
    assert.match(readFileSync(path.join(dir, 'manifest.csv'), 'utf8').split('\n')[0], /,run_size$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tags.pdf puts each model + size group on one A3 page', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'evx-out-'));
  try {
    const mk = (n, size, start) => Array.from({ length: n }, (_, i) => {
      const serial = `EVX-${size.replace(/\W/g, '')}${String(start + i).padStart(4, '0')}`;
      return { serial, handle: serial.toLowerCase(), url: `https://evlvex.in/pages/authentic/${serial.toLowerCase()}`,
        product: 'The Silent Grind', color: 'Black', size, pairNumber: start + i, runSize: 120, group: `The Silent Grind · Black · ${size}` };
    });
    await writeOutputs(dir, [...mk(30, 'UK 7', 1), ...mk(3, 'UK 8', 31)], { batch: 'TEST', manifest: false });
    const pdf = readFileSync(path.join(dir, 'tags.pdf'), 'latin1');
    assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, 2, 'one page per group');
    const box = pdf.match(/MediaBox \[([^\]]+)\]/)[1].trim().split(/\s+/).map(Number);
    assert.ok(Math.abs((box[3] / 72) * 25.4 - 420) < 0.5, 'A3 height');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
