import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../docs/tamga-ulak.js', import.meta.url), 'utf8');

function setup({ native = true, theme = 'dark' } = {}) {
  const requests = [], listeners = new Map(), attributes = new Map();
  const badge = {
    hidden: true, textContent: '',
    setAttribute: (key, value) => attributes.set(key, value),
    removeAttribute: key => attributes.delete(key),
  };
  const root = {
    document: {
      documentElement: { dataset: { theme } },
      addEventListener: (kind, listener) => listeners.set(kind, listener),
      querySelectorAll: () => [badge],
    },
    TamgaUlak: native ? { postMessage: json => requests.push(JSON.parse(json)) } : undefined,
  };
  runInNewContext(script, root);
  return { ulak: root.TAMGA.ulak, bridge: root.TamgaUlak, requests, listeners, badge, attributes };
}

test('requests a count and renders bounded numeric messages only', () => {
  const { ulak, bridge, requests, badge, attributes } = setup();
  ulak.refresh();
  assert.deepEqual(requests, [{ action: 'unread' }]);
  bridge.onmessage({ data: '12' });
  assert.equal(badge.textContent, '12');
  assert.equal(attributes.get('aria-label'), '12 okunmamış');
  bridge.onmessage({ data: '{"unread":8,"message":"sentetik"}' });
  bridge.onmessage({ data: '1800' });
  assert.equal(badge.textContent, '12');
  assert.match(ulak.badge(), />12<\/span>$/);
  bridge.onmessage({ data: '0' });
  assert.equal(badge.hidden, true);
  assert.equal(attributes.has('aria-label'), false);
});

test('launches only named ULAK routes without transferring a query from URLs', () => {
  const { ulak, requests } = setup({ theme: 'light' });
  assert.equal(ulak.openRoute('ulak'), true);
  assert.equal(ulak.openRoute('ulak/ayarlar'), true);
  assert.equal(ulak.openRoute('ulak/aramalar?query=Örnek'), false);
  assert.equal(ulak.openRoute('finans/harcamalar'), false);
  assert.deepEqual(requests, [
    { action: 'open', tab: 'gelen', dark: false },
    { action: 'open', tab: 'ayarlar', dark: false },
  ]);
});

test('submits a typed person to the native Calls view only after explicit submission', () => {
  const { ulak, requests, listeners } = setup();
  assert.match(ulak.peopleSearch(), /data-ulak-people/);
  assert.equal(requests.length, 0);
  const field = { value: '  Örnek Kişi  ' };
  const feedback = { textContent: '' };
  let prevented = false;
  const event = {
    target: { hasAttribute: key => key === 'data-ulak-people', elements: { person: field },
      querySelector: () => feedback },
    preventDefault: () => { prevented = true; },
  };
  listeners.get('submit')(event);
  assert.equal(prevented, true);
  assert.equal(field.value, '');
  assert.deepEqual(requests, [{ action: 'open', tab: 'aramalar', dark: true, query: 'Örnek Kişi' }]);
  field.value = 'a';
  listeners.get('submit')(event);
  assert.equal(requests.length, 1);
  assert.match(feedback.textContent, /iki harf/);
});

test('keeps the launcher and people-search fallback private in the browser', () => {
  const { ulak, requests } = setup({ native: false });
  assert.equal(ulak.openRoute('ulak'), false);
  assert.match(ulak.view('gelen'), /Android/);
  assert.match(ulak.peopleSearch(), /Android/);
  assert.doesNotMatch(ulak.peopleSearch(), /<input/);
  assert.deepEqual(requests, []);
});

const nativeRead = file => readFile(new URL('../android/app/src/main/' + file, import.meta.url), 'utf8');
const kotlinRead = file => nativeRead('java/com/bjk/takip/' + file + '.kt');

test('keeps ULAK opt-in, unexported and out of Android backup and device transfer', async () => {
  const [manifest, backup, extraction, store] = await Promise.all([
    nativeRead('AndroidManifest.xml'), nativeRead('res/xml/tamga_backup_rules.xml'),
    nativeRead('res/xml/tamga_data_extraction_rules.xml'), kotlinRead('UlakStore'),
  ]);
  assert.match(manifest, /android:name="\.UlakActivity"[^>]*android:exported="false"/);
  assert.match(manifest, /android:fullBackupContent="@xml\/tamga_backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/tamga_data_extraction_rules"/);
  assert.match(backup, /<exclude domain="root" path="no_backup\/ulak"/);
  assert.equal([...extraction.matchAll(/<exclude domain="root" path="no_backup\/ulak"/g)].length, 2);
  assert.match(store, /File\(app\.noBackupFilesDir, "ulak"\)/);
  assert.match(store, /RETENTION_MS = 30L \* 24 \* 60 \* 60 \* 1_000/);
});

test('removes device notification capture and keeps calls and Gmail', async () => {
  const [manifest, activity, device, store] = await Promise.all([
    nativeRead('AndroidManifest.xml'), ...['UlakActivity', 'UlakDeviceData', 'UlakStore'].map(kotlinRead),
  ]);
  for (const source of [manifest, activity, device, store]) {
    assert.doesNotMatch(source, /NotificationListenerService|BIND_NOTIFICATION_LISTENER_SERVICE|UlakNotifications|ACTION_NOTIFICATION_LISTENER_SETTINGS|READ_SMS|RECEIVE_SMS|READ_CALL_LOG/);
  }
  await assert.rejects(kotlinRead('UlakNotifications'), { code: 'ENOENT' });
  assert.match(activity, /UlakGmail\.inbox\(token\)/);
  assert.match(activity, /store\.favorites\(\)/);
  assert.doesNotMatch(activity, /Son aramalar|Arama geçmişine izin ver/);
  assert.match(device, /Manifest\.permission\.CALL_PHONE[^\n]+\n\s+start\(Intent\(Intent\.ACTION_DIAL, uri\)\)/);
  assert.match(device, /vnd\.com\.whatsapp\.voip\.call/);
});

test('separates Gmail authorization from Sheets and limits the native bridge to numeric replies', async () => {
  const [main, gmail, bridge] = await Promise.all(['MainActivity', 'UlakGmail', 'UlakWebBridge'].map(kotlinRead));
  assert.match(main, /setRequestedScopes\(scopes\)\s+\.setOptOutIncludingGrantedScopes\(true\)/);
  assert.match(main, /if \(gmailScope\.scopeUri in granted/);
  assert.match(main, /val required = listOf\(sheetsScope\)[\s\S]+?else googleDataToken\(result, required\)\.orEmpty\(\)/);
  assert.match(gmail, /setRequestedScopes\(listOf\(Scope\(SCOPE\)\)\)/);
  assert.match(gmail, /setOptOutIncludingGrantedScopes\(true\)/);
  assert.match(gmail, /gmail\.readonly/);
  assert.match(bridge, /!main \|\| origin\.toString\(\)\.trimEnd\('\/'\) != ORIGIN/);
  assert.deepEqual([...bridge.matchAll(/\.postMessage\(([^\r\n]+)/g)].map(match => match[1]), ['count.toString())']);
});

test('imports plaintext only after confirmation and keeps favorite photos and unread rows on-device', async () => {
  const [manifest, share, activity, store] = await Promise.all([
    nativeRead('AndroidManifest.xml'), ...['UlakShareActivity', 'UlakActivity', 'UlakStore'].map(kotlinRead),
  ]);
  assert.match(manifest, /name="\.UlakShareActivity"[\s\S]*?mimeType="text\/plain"/);
  assert.match(share, /source.action == Intent.ACTION_SEND && source.type == "text\/plain"/);
  assert.doesNotMatch(share, /UlakStore/);
  assert.match(activity, /if \(!unlocked\) return[\s\S]*?Okunmamış olarak kaydet[\s\S]*?store.addSharedMessage/);
  assert.match(activity, /!unreadOnly \|\| it.unread/);
  assert.match(store, /photo-.*digest/);
  assert.match(store, /File\(app.noBackupFilesDir, "ulak"\)/);
});
