import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import '../docs/radar-api.js';

export const { collectPlayer, officialClient } = globalThis.TAMGA.radarApi;

async function main(argv) {
  const [mode, input, year, output, limit] = argv;
  if (mode !== 'ara' && mode !== 'indir') {
    console.log('node scripts/radar-veri.mjs ara "Oyuncu soyadı"\nnode scripts/radar-veri.mjs indir <oyuncu-kimliği> <sezon-yılı> [çıktı.json] [en-fazla-maç]');
    return;
  }
  const request = officialClient(process.env.API_FOOTBALL_KEY || process.env.API_SPORTS_KEY);
  if (mode === 'ara') {
    if ((input?.trim().length || 0) < 4) throw Error('Oyuncunun soyadı veya arama metni en az dört karakter olmalı.');
    const profiles = await request('players/profiles', { search: input.trim() });
    const players = profiles.response.map(row => row.player).filter(Boolean);
    if (!players.length) { console.log('Eşleşen oyuncu bulunamadı.'); return; }
    for (const player of players) console.log([player.id, player.name, player.birth?.date, player.nationality].filter(Boolean).join(' · '));
    return;
  }
  const value = await collectPlayer(request, Number(input), Number(year), limit === undefined ? 12 : Number(limit));
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const target = output || `TAMGA-Oyuncu-${value.profile.id}-${value.season}-${stamp}.json`;
  await writeFile(target, JSON.stringify(value), { encoding: 'utf8', flag: 'wx' });
  console.log(`${target} · ${value.profile.name} · ${value.statistics.length} kulvar, ${value.matches.length} maç`);
  for (const warning of value.warnings) console.log(warning);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
