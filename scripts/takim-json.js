// Tek bir takım Excel'ini (futbol ya da basketbol) okuyup docs/data/<spor>-<sezon>.json yazar.
// Kullanım: node scripts/takim-json.js "dosya.xlsx"   (görseller docs/img altına, CI ile aynı adlandırma)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const JSZip = require('jszip'), X = require('./excel.js');
let sharp = null; try { sharp = require('sharp'); } catch (e) { }
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs', 'data'), IMG = path.join(ROOT, 'docs', 'img');
async function saveImage(bytes, size) {
  const h = crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 14);
  const name = `${h}-${size}.png`, out = path.join(IMG, name);
  if (!fs.existsSync(out)) {
    if (sharp) await sharp(Buffer.from(bytes)).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out);
    else fs.writeFileSync(out, Buffer.from(bytes));
  }
  return 'img/' + name;
}
(async () => {
  const f = process.argv[2], buf = fs.readFileSync(f);
  const d = await X.parseExcel(buf, JSZip);
  const bytes = d.mediaBytes || {}, map = {};
  const conv = async (p, size) => { if (!p || !bytes[p]) return null; const k = p + size; if (!map[k]) map[k] = await saveImage(bytes[p], size); return map[k]; };
  for (const k of Object.keys(d.logos || {})) { const v = await conv(d.logos[k], 96); if (v) d.logos[k] = v; else delete d.logos[k]; }
  for (const pl of d.players) { if (pl.photo) pl.photo = await conv(pl.photo, 160); if (!pl.photo) delete pl.photo; }
  const file = `${d.sport}-${d.season || 'sezon'}.json`, prev = JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8'));
  d.source = prev.source; d.updated = new Date().toISOString();
  d.hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(d));
  const idx = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'));
  for (const s of idx.seasons[d.sport] || []) if (s.file === file) Object.assign(s, { updated: d.updated, matches: d.matches.length, players: d.players.length });
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx));
  console.log(file, d.matches.length, 'maç', d.players.length, 'oyuncu; önce', prev.matches.length, 'maç');
  const last = d.matches[d.matches.length - 1]; console.log('son maç:', JSON.stringify(last).slice(0, 300));
})();
