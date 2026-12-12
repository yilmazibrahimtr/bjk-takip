import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  allowedImageUrl, downloadPlayerImage, footballSquad, matchFootballPlayer,
  migrateBundledPhotos, preservePlayerPhotos, updatePlayerPhotos,
} from './oyuncu-gorsel.mjs';

const football = 'https://media.api-sports.io/football/players/73.png';
const basketball = 'https://media-cdn.cortextech.io/1dU3kpCqReRp93/1BSdBWIjCjnONz/2c8a51e8-7003-4d2f-909f-208cb763fd00.png';
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const webp = Buffer.from('524946460000000057454250', 'hex');
const localA = 'img/oyuncu/000000000000000000000001.webp';
const localB = 'img/oyuncu/000000000000000000000002.webp';
const bundle = (name, extra = {}) => ({ name, ...extra });

test('player photos only accept the configured provider paths and image payloads', async () => {
  assert.equal(allowedImageUrl(football, 'futbol')?.href, football);
  assert.equal(allowedImageUrl(basketball, 'basketbol')?.href, basketball);
  for (const url of [
    'http://media.api-sports.io/football/players/73.png', football + '?redirect=anywhere',
    football.replace('/players/', '/teams/'), football.replace('media.api-sports.io', 'media.api-sports.io.example.test'),
    football.replace('https://', 'https://person@'), basketball.replace('1dU3kpCqReRp93','another-tenant'),
  ]) {
    assert.equal(allowedImageUrl(url, 'futbol'), null);
    assert.equal(allowedImageUrl(url, 'basketbol'), null);
  }
  assert.deepEqual(await downloadPlayerImage(football, 'futbol', async (url, options) => {
    assert.equal(url.href, football);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers, undefined);
    return new Response(png, { headers: { 'Content-Type': 'image/png' } });
  }), png);
  await assert.rejects(() => downloadPlayerImage(football, 'futbol',
    async () => new Response('<html>', { headers: { 'Content-Type': 'image/png' } })), /Portre biçimi/);
  await assert.rejects(() => downloadPlayerImage(football, 'futbol',
    async () => new Response(png, { headers: { 'Content-Type': 'image/png', 'Content-Length': String(2 ** 21 + 1) } })), /boyut/);
});

test('the secret stays on the squad request and a shortened name also needs its shirt number', async () => {
  const matches = await footballSquad('fixture-key', async (url, options) => {
    assert.equal(url.href, 'https://v3.football.api-sports.io/players/squads?team=549');
    assert.equal(options.headers['x-apisports-key'], 'fixture-key');
    assert.equal(options.redirect, 'error');
    return Response.json({ response: [{ team: { id: 549 }, players: [
      { id: 73, name: 'D. Örnek', number: 7, photo: football },
      { id: 74, name: 'Mahir Örnek', number: 26, photo: football },
    ] }] });
  });
  assert.equal(matches.length, 1, 'the photo identifier must agree with the player identifier');
  assert.equal(matchFootballPlayer(bundle('Doğan Örnek', { no: '7' }), matches)?.id, 73);
  assert.equal(matchFootballPlayer(bundle('Doğan Örnek', { no: '2' }), matches), null);
  assert.equal(matchFootballPlayer(bundle('Deniz Örnek', { no: '7' }), [...matches, { ...matches[0], id: 80 }]), null);
  // Kaynakta forma numarası boşsa baş harf + tek soyad yeterli; numara farklıysa eşleşmez
  const numarasiz = [{ id: 90, name: 'D. Alemdar', number: null, photo: football }];
  assert.equal(matchFootballPlayer(bundle('Doğan Alemdar', { no: '80' }), numarasiz)?.id, 90);
  assert.equal(matchFootballPlayer(bundle('Doğan Alemdar', { no: '80' }), [{ ...numarasiz[0], number: 1 }]), null);
});

test('only an unambiguous local photo is carried forward during a data refresh', () => {
  const previous = { players: [
    bundle('ÖRNEK, Deniz', { team: 'Takım A', photo: localA }),
    bundle('Deniz Örnek', { team: 'Takım B', photo: localB }),
    bundle('Hayal Sporcu', { team: 'Takım A', photo: 'https://example.test/avatar.png' }),
  ] };
  const current = { players: [
    bundle('Deniz Örnek', { team: 'Takım A', games: 14 }),
    bundle('Deniz Örnek', { team: 'Takım C' }),
    bundle('Hayal Sporcu', { team: 'Takım A' }),
  ] };
  preservePlayerPhotos(previous, current, true);
  assert.equal(current.players[0].photo, localA);
  assert.equal(current.players[0].games, 14);
  assert.equal(current.players[1].photo, undefined);
  assert.equal(current.players[2].photo, undefined);
  const ambiguous = { players: [bundle('Deniz Örnek')] };
  preservePlayerPhotos(previous, ambiguous);
  assert.equal(ambiguous.players[0].photo, undefined);
});

test('only opted-in providers publish and missing portraits leave their player data intact', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tamga-gorsel-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'docs/data');
  await mkdir(dataDir, { recursive: true });
  const apiPath = path.join(dataDir, 'api-basketbol.json');
  const before = { players: [
    bundle('DENİZ, ÖRNEK', { teamCode: 'BES', img: basketball, points: 12 }),
    bundle('Oyuncu İki', { teamCode: 'AAA', img: 'https://example.test/image.png', points: 19 }),
  ] };
  await writeFile(apiPath, JSON.stringify(before));
  const rosterPath = path.join(dataDir, 'basketbol-2026-27.json');
  await writeFile(rosterPath, JSON.stringify({ players: [bundle('Örnek Deniz', { matches: 23 })] }));

  const calls = [];
  const fetcher = async url => {
    calls.push(url.href);
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  };
  const options = { fetcher, convert: async () => webp };
  assert.deepEqual(await updatePlayerPhotos(root, { API_SPORTS_KEY: 'fixture-key' }, options), {});
  assert.deepEqual(calls, []);
  const results = await updatePlayerPhotos(root, { TAMGA_EUROLEAGUE_GORSEL_YAYIN: 'true' }, options);
  assert.deepEqual(results, { basketbol: { success: 1, failed: 0 } });
  assert.deepEqual(calls, [basketball]);
  const { players } = JSON.parse(await readFile(apiPath, 'utf8'));
  const { photo } = players[0];
  assert.match(photo, /^img\/oyuncu\/[a-f0-9]{24}\.webp$/);
  assert.deepEqual(players, [{ ...before.players[0], photo }, before.players[1]]);
  assert.deepEqual(await readFile(path.join(root, 'docs', photo)), webp);
  const latest = JSON.parse(await readFile(rosterPath, 'utf8'));
  assert.equal(latest.players[0].photo, photo);
  assert.equal(latest.players[0].matches, 23);
});

test('bundled files migrate without network access and retain all unrelated season fields', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tamga-yerel-gorsel-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'docs/data');
  await mkdir(dataDir, { recursive: true });
  await mkdir(path.join(root,'docs/img'), { recursive: true });
  const legacy = 'img/0123456789abcd-160.png';
  await writeFile(path.join(root, 'docs', legacy), png);
  const before = { season: '2026-27', players: [
    bundle('Deniz Örnek', { photo: legacy, bio: 'Örnek' }),
    bundle('Diğer Oyuncu', { no: 16 }),
  ], matchStats: [42] };
  const file = path.join(dataDir, 'futbol-2026-27.json');
  await writeFile(file, JSON.stringify(before));
  assert.equal(await migrateBundledPhotos(root, root, async bytes => {
    assert.deepEqual(bytes, png);
    return webp;
  }), 1);
  const after = JSON.parse(await readFile(file, 'utf8'));
  assert.match(after.players[0].photo, /^img\/oyuncu\/[a-f0-9]{24}\.webp$/);
  assert.deepEqual({ ...after, players: [{ ...after.players[0], photo: legacy }, after.players[1]] }, before);
});
