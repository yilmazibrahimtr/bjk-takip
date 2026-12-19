// Salt okunur. Karşılaştırma tabanı CI olayından gelir. Dosya içeriği yazdırılmaz.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const index = 'docs/index.html', worker = 'docs/sw.js';
const gradle = 'android/app/build.gradle.kts', merkez = 'docs/tamga-merkez.js';
function assets(text) {
  const map = new Map();
  for (const [, name, v] of text.matchAll(/["'](?:\.\/)?([\w./-]+)\?v=(\d+)["']/g)) {
    if (map.has(name) && map.get(name) !== +v) throw Error('Çelişen kaynak sürümü');
    map.set(name, +v);
  }
  return map;
}
const cache = text => Number(text.match(/const\s+C\s*=\s*['"]tamga-v(\d+)['"]/)?.[1]);
const release = text => text.match(/const\s+RELEASES\s*=\s*\[\s*\[\s*['"]([\d.]+)['"]/)?.[1];
const version = text => text.match(/versionName\s*=\s*"([\d.]+)"/)?.[1];

export function check(old, now, changed, present) {
  const before = assets(old(index)), after = assets(now(index)), sw = assets(now(worker));
  const errors = [];
  if (!after.size || !sw.size) errors.push('Sürüm listesi boş');
  for (const [name, v] of after) {
    if (sw.get(name) !== v) errors.push('HTML ve SW sürümleri farklı');
    if (v < before.get(name)) errors.push('Kaynak sürümü geriledi');
  }
  for (const name of sw.keys()) {
    if (!present('docs/' + name)) errors.push('Önbellek kaynağı bulunamadı');
    if (/\.(js|css)$/.test(name) && !after.has(name)) errors.push('HTML kaynağı eksik');
  }
  let refresh = changed.includes(index) || changed.includes(worker);
  for (const path of changed) {
    if (!path.startsWith('docs/') || path === worker) continue;
    const name = path.slice(5);
    if (!before.has(name) && !after.has(name) && !/\.(js|css)$/.test(name)) continue;
    refresh = true;
    if (!present(path)) {
      if (after.has(name) || sw.has(name)) errors.push('Silinen kaynağa başvuru var');
    } else if (!(after.get(name) > (before.get(name) ?? 0))) errors.push('Kaynak sürümü artırılmadı');
  }
  if (cache(now(worker)) !== cache(old(worker)) + Number(refresh)) errors.push('Önbellek sürümünü kontrol edin');
  if (!release(now(merkez)) || release(now(merkez)) !== version(now(gradle))) errors.push('Android ve web yayın sürümleri uyuşmuyor');
  return errors;
}

// Yalnız yeni satırlarda yüksek güvenli biçimler. İnsan incelemesinin yerine geçmez.
export function sensitive(line) {
  return /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|\b(?:gh[pousr]_[\w]{30,}|github_pat_[\w]{40,}|AIza[\w-]{35})\b|(?:spreadsheets\/d\/|drive\/folders\/)[\w-]{25,}|\bTR(?: *\d){24}\b/i.test(line)
    || /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(line.replace(/[\w.+-]+@users\.noreply\.github\.com\b/gi, ''))
    || /(?:password|client_secret|api_key|spreadsheetId|folderId)["']?\s*[:=]\s*["'][\w./+=-]{12,}["']/i.test(line);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  if (!/^[0-9a-f]{40}$/.test(base)) throw Error('Tam taban SHA gerekli');
  const git = (...a) => execFileSync('git', a, { encoding:'utf8', maxBuffer:64*1024*1024 });
  const paths = git('diff','--no-renames','--name-only','-z',base,'HEAD').split('\0').filter(Boolean);
  const old = p => git('show', base + ':' + p);
  const now = p => readFileSync(p,'utf8');
  const errors = check(old, now, paths, existsSync);
  const diff = git('diff','--no-ext-diff','--no-textconv','--no-renames','-U0',base,'HEAD');
  if (diff.split('\n').some(l => l.startsWith('+') && !l.startsWith('+++ ') && sensitive(l.slice(1)))
      || paths.some(p => /\.(keystore|jks|p12|pfx|pem)$|(^|\/)\.env($|\.)/i.test(p) && existsSync(p)))
    errors.push('Yeni içerikte olası kişisel bilgi veya sır. Değişikliği yerelde inceleyin.');
  if (errors.length) throw Error([...new Set(errors)].join(' / '));
  console.log('Sürüm ve eklenen satır kontrolleri geçti.', paths.length, 'dosya');
}
