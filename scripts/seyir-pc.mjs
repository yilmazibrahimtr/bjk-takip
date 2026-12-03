import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const assets = new URL('../docs/', import.meta.url);
const read = name => readFile(new URL(name, assets), 'utf8');
const digests = { script: [], style: [] };
const hash = source => "'sha256-" + createHash('sha256').update(source).digest('base64') + "'";
let html = await read('seyir.html');
for (const match of html.matchAll(/<link rel="stylesheet" href="([^"?]+)\?v=\d+">|<script defer src="([^"?]+)\?v=\d+"><\/script>/g)) {
  const type = match[1] ? 'style' : 'script';
  const source = '\n' + (await read(match[1] || match[2])).replace(/\r\n?/g, '\n');
  if (new RegExp('</' + type, 'i').test(source)) throw Error('Asset contains an HTML end tag: ' + (match[1] || match[2]));
  digests[type].push(hash(source));
  html = html.replace(match[0], () => '<' + type + '>' + source + '</' + type + '>');
}
for (const [type, values] of Object.entries(digests)) {
  if (!values.length) throw Error('Missing ' + type + ' assets');
  html = html.replace(type + "-src 'self'", () => type + '-src ' + values.join(' '));
}
// Inline scripts run after the standalone mount has been parsed.
const scripts = html.match(/  <script>[\s\S]*?<\/script>\r?\n/g);
if (!scripts || scripts.length !== digests.script.length) throw Error('Missing embedded scripts');
for (const script of scripts) html = html.replace(script, '');
html = html.replace('</body>', () => scripts.join('') + '</body>');
await writeFile(process.argv[2] || 'TAMGA-SEYIR.html', html);
