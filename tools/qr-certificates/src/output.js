// Writes a batch's artwork: one SVG and one label-size PDF per tag, a print sheet PDF and a CSV manifest.
// tags.pdf: stock-list batches get one A3 page per model · colour · size; blank batches get A4 sheets.
// Tags from a stock list also carry the model name, colour, size and pair of run ("1/118") beside the QR.
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { A3, A4, drawTagPdf, sheetSlots, tagSvg, TAG } from './qr.js';

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/**
 * @param {string} outDir
 * @param {{serial:string, handle:string, url:string, product?:string, color?:string, size?:string, pairNumber?:number, group?:string}[]} items
 *   Items from a stock list (generate --from) carry product details: the manifest gets extra columns and the
 *   PDF starts every group (model · colour · size) on a new sheet.
 * @param {{batch:string, note?:string, manifest?:boolean}} meta  manifest:false re-renders artwork only (keeps manifest.csv)
 */
export async function writeOutputs(outDir, items, meta) {
  mkdirSync(path.join(outDir, 'svg'), { recursive: true });

  for (const item of items) {
    writeFileSync(path.join(outDir, 'svg', `${item.serial}.svg`), tagSvg(item.serial, item.url, item));
  }

  if (meta.manifest !== false) writeManifest(outDir, items, meta);
  await writePdf(path.join(outDir, 'tags.pdf'), items, meta);
  await writeTagPdfs(path.join(outDir, 'pdf'), items);
}

/** One PDF per tag, page exactly the tag size (for label printers): pdf/EVX-XXXXXXXX.pdf. */
async function writeTagPdfs(dir, items) {
  mkdirSync(dir, { recursive: true });
  const MM = 72 / 25.4;
  for (const item of items) {
    const doc = new PDFDocument({
      size: [TAG.width * MM, TAG.height * MM],
      margin: 0,
      info: { Title: `EvlveX certificate tag ${item.serial}`, Author: 'EvlveX' },
    });
    const stream = createWriteStream(path.join(dir, `${item.serial}.pdf`));
    doc.pipe(stream);
    drawTagPdf(doc, 0, 0, item.serial, item.url, item, { guide: false });
    doc.end();
    await new Promise((resolve, reject) => {
      stream.on('finish', resolve);
      stream.on('error', reject);
    });
  }
}

/** Split one CSV line (quoted cells allowed). */
export function csvCells(line) {
  const cells = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { cells.push(cur); cur = ''; }
    else cur += ch;
  }
  cells.push(cur);
  return cells;
}

/** Read a batch's manifest.csv back into items for writeOutputs (used by `generate --rerender`). */
export function parseManifest(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim());
  if (!lines.length) return [];
  const header = csvCells(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = csvCells(line);
    const row = Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()]));
    const item = { serial: row.serial, handle: row.handle, url: row.url };
    if (row.product || row.size) {
      Object.assign(item, {
        product: row.product || '', color: row.color || '', size: row.size || '',
        pairNumber: row.pair_number ? Number(row.pair_number) : undefined,
        runSize: row.run_size ? Number(row.run_size) : undefined,
      });
      item.group = [item.product, item.color, item.size].filter(Boolean).join(' · ');
    }
    return item;
  });
}

function writeManifest(outDir, items, meta) {
  const createdAt = new Date().toISOString();
  const detailed = items.some((i) => i.group);
  const withRun = detailed && items.some((i) => i.runSize);
  let header = detailed ? 'serial,handle,url,batch,created_at,product,color,size,pair_number' : 'serial,handle,url,batch,created_at';
  if (withRun) header += ',run_size';
  const lines = [header];
  for (const item of items) {
    const row = [item.serial, item.handle, item.url, meta.batch, createdAt];
    if (detailed) row.push(item.product || '', item.color || '', item.size || '', item.pairNumber ?? '');
    if (withRun) row.push(item.runSize ?? '');
    lines.push(row.map(csvCell).join(','));
  }
  writeFileSync(path.join(outDir, 'manifest.csv'), lines.join('\n') + '\n');
}

async function writePdf(file, items, meta) {
  const MM = 72 / 25.4;
  // Stock lists: one page per model · colour · size, on A3 so even the largest group (30) fits one page.
  const grouped = items.some((i) => i.group);
  const sheet = grouped ? A3 : A4;
  const doc = new PDFDocument({
    size: grouped ? 'A3' : 'A4',
    margin: 0,
    autoFirstPage: false,
    info: { Title: `EvlveX certificate tags — ${meta.batch}`, Author: 'EvlveX' },
  });
  const stream = createWriteStream(file);
  doc.pipe(stream);

  const slots = sheetSlots(sheet);
  // Pages: a new sheet every ${slots.length} tags, and (for stock lists) whenever the group changes.
  const pagesOf = [];
  let current = null;
  items.forEach((item) => {
    if (!current || current.items.length === slots.length || current.group !== (item.group || '')) {
      current = { group: item.group || '', items: [] };
      pagesOf.push(current);
    }
    current.items.push(item);
  });
  const groupTotals = new Map();
  for (const item of items) if (item.group) groupTotals.set(item.group, (groupTotals.get(item.group) || 0) + 1);

  pagesOf.forEach((page, p) => {
    doc.addPage();
    const header = `EvlveX · batch ${meta.batch} · sheet ${p + 1}/${pagesOf.length} · ${grouped ? 'A3' : 'A4'} · tags ${TAG.label} (${TAG.width}×${TAG.height} mm) — print at 100% (no "fit to page")${meta.note ? ' · ' + meta.note : ''}`;
    doc.font('Helvetica').fontSize(6.5).fillColor('#888888')
      .text(header, sheet.margin * MM, 5 * MM, { width: (sheet.width - 2 * sheet.margin) * MM, align: 'center', lineBreak: false });
    if (page.group) {
      const first = page.items[0];
      const last = page.items[page.items.length - 1];
      const label = `${page.group} — ${page.items.length} of ${groupTotals.get(page.group)} tags · pair no. ${first.pairNumber}–${last.pairNumber}`;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#111111')
        .text(label, sheet.margin * MM, 8.5 * MM, { width: (sheet.width - 2 * sheet.margin) * MM, align: 'center', lineBreak: false });
    }
    page.items.forEach((item, i) => {
      const [x, y] = slots[i];
      drawTagPdf(doc, x, y, item.serial, item.url, item);
    });
  });

  doc.end();
  await new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}
