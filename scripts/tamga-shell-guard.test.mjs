import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const android = new URL('../android/app/src/main/', import.meta.url);
const read = relative => readFile(new URL(relative, android), 'utf8');

test('ERG-29: MainActivity replaces fixed postDelayed widget routing with pendingActions queue', async () => {
  const main = await read('java/com/bjk/takip/MainActivity.kt');
  assert.doesNotMatch(main, /postDelayed\s*\(/);
  assert.match(main, /private val pendingActions = ArrayDeque<ShellLaunchGuard\.PendingAction>\(\)/);
  assert.match(main, /override fun onPageFinished\(view: WebView, url: String\?\)/);
  assert.match(main, /flushPendingActions\(\)/);
  assert.match(main, /enqueueAction\(ShellLaunchGuard\.PendingAction/);
});

test('ERG-72: MainActivity consumes intent extras and updates intent in onNewIntent', async () => {
  const main = await read('java/com/bjk/takip/MainActivity.kt');
  assert.match(main, /if \(intent != null\) setIntent\(intent\)/);
  assert.match(main, /ShellLaunchGuard\.consumeExtras\(intent\)/);
  assert.match(main, /outState\.putBoolean\("launchExtrasConsumed", launchExtrasConsumed\)/);
  assert.match(main, /outState\.putString\("pendingActions", ShellLaunchGuard\.serializeQueue\(pendingActions\)\)/);
  assert.match(main, /launchExtrasConsumed = savedInstanceState\.getBoolean\("launchExtrasConsumed", false\)/);
});

test('ERG-54: internal intents carry per-install nonce and MainActivity enforces allowlist and safe routes', async () => {
  const guard = await read('java/com/bjk/takip/ShellLaunchGuard.kt');
  assert.match(guard, /MessageDigest\.isEqual/);
  assert.match(guard, /ALLOWED_WIDGET_ACTIONS/);
  for (const action of ['boru-kamera', 'boru-dosya', 'boru-yazi', 'form-exp', 'form-cal', 'form-fuel', 'note-new']) {
    assert.ok(guard.includes(`"${action}"`), `Missing allowed action: ${action}`);
  }
  assert.match(guard, /fun isSafeRoute\(route: String\?\): Boolean/);

  const main = await read('java/com/bjk/takip/MainActivity.kt');
  assert.match(main, /ShellLaunchGuard\.isAuthorizedInternalIntent\(this, intent\)/);
  assert.match(main, /ShellLaunchGuard\.isSafeRoute/);
  assert.match(main, /if \(it\.`package` == packageName\) return true/);

  for (const file of [
    'java/com/bjk/takip/TamgaWidgets.kt',
    'java/com/bjk/takip/GunlukWidget.kt',
    'java/com/bjk/takip/ListWidgets.kt',
    'java/com/bjk/takip/BesiktasOdakWidget.kt',
    'java/com/bjk/takip/SaglikOdakWidget.kt',
    'java/com/bjk/takip/BtReceiver.kt',
    'java/com/bjk/takip/TripService.kt',
    'java/com/bjk/takip/TamgaProaktif.kt',
  ]) {
    const content = await read(file);
    assert.match(content, /ShellLaunchGuard\.stampInternalIntent/, `${file} must stamp internal intents`);
  }

  const proaktif = await read('java/com/bjk/takip/TamgaProaktif.kt');
  assert.match(proaktif, /intent\.action == TamgaAlarm\.ACTION && ShellLaunchGuard\.isAuthorizedInternalIntent/);
});

test('ERG-71: every remaining res/xml file is referenced by AndroidManifest.xml', async () => {
  const manifest = await read('AndroidManifest.xml');
  const files = (await readdir(new URL('res/xml/', android))).filter(name => name.endsWith('.xml')).sort();
  assert.ok(files.length > 0);
  for (const file of files) {
    const name = file.replace(/\.xml$/, '');
    assert.ok(manifest.includes(`@xml/${name}`), `Unreferenced XML file remains: res/xml/${file}`);
  }
});

test('ERG-18: photo filenames avoid timestamp collisions and lifecycle resources are safely released', async () => {
  const main = await read('java/com/bjk/takip/MainActivity.kt');
  const fis = await read('java/com/bjk/takip/FisAlici.kt');
  assert.doesNotMatch(main, /System\.currentTimeMillis\(\)\s*\+\s*"\.jpg"/);
  assert.doesNotMatch(main, /\$\{System\.currentTimeMillis\(\)\}\.jpg/);
  assert.doesNotMatch(fis, /System\.currentTimeMillis\(\)\s*\+\s*"\.jpg"/);
  assert.match(main, /Regex\("\\\\d\+\(\?:-\[a-f0-9\]\{8\}\)\?\\\\\.jpg"\)/);
  assert.match(main, /if \(!bmp\.isRecycled\) bmp\.recycle\(\)/);
  assert.match(fis, /if \(!bmp\.isRecycled\) bmp\.recycle\(\)/);
  assert.match(main, /webFileCallback\?\.onReceiveValue\(null\)/);
  assert.match(main, /web\.destroy\(\)/);
});

test('İP-4a · restoreState tek başına hazır sayılmaz, yeni rota tek kanaldan ilerler', async () => {
  const main = await read('java/com/bjk/takip/MainActivity.kt');
  const yeni = main.split('override fun onNewIntent')[1].split('if (webPageReady) flush')[0];
  assert.doesNotMatch(yeni, /web\.loadUrl/);
  assert.match(yeni, /enqueueAction.*KIND_HASH/);
  assert.equal(main.match(/webPageReady = true/g)?.length, 1);
  assert.match(main, /if \(web\.restoreState\(savedInstanceState\) == null\)/);
  assert.match(main, /onPageStarted[\s\S]*?webPageReady = false/);
});

test('İP-4a · JS çağrı ifadesi işlev yoksa false, varsa bir çağrı üretir', async () => {
  const {runInNewContext} = await import('node:vm');
  const main = await read('java/com/bjk/takip/MainActivity.kt');
  for (const name of ['bjkEylem','bjkNavigate']) {
    const line = main.split('\n').find(l => l.includes('typeof window.' + name));
    const expr = line.trim().slice(1,-1).replace('$arg', '"demo"').replace('$ticket', '"fold-1"');
    const claims = new Set();
    const calls = [], window = {Android:{claimWidgetDelivery(id){
      if(claims.has(id)) return false;
      claims.add(id); return true;
    }}};
    assert.equal(runInNewContext(expr,{window}),false);
    assert.equal(claims.size,0);
    window[name] = v => calls.push(v);
    assert.equal(runInNewContext(expr,{window}),true);
    assert.deepEqual(calls,['demo']);
    assert.equal(runInNewContext(expr,{window}),true);
    assert.deepEqual(calls,['demo']);
    assert.equal(runInNewContext(expr.replace('fold-1','fold-2'),{window}),true);
    assert.deepEqual(calls,['demo','demo']);
  }
  assert.match(main,/generation != pageGeneration/);
  assert.match(main,/result == "true"[\s\S]*?pendingActions\.removeFirst/);
});

test('W1/W2: resume probes DOM independently and retries missing JS with bounded backoff',async()=>{
  const m=await read('java/com/bjk/takip/MainActivity.kt');
  assert.match(m,/super\.onResume\(\)\s+wakeQueue\(\)/);
  assert.match(m,/document.readyState === 'complete'/);
  assert.match(m,/result == "false"\) retryProbe\(\)/);
  assert.match(m,/attempts >= 15/);
  assert.match(m,/override fun onDestroy\(\) \{\s+probe.removeMessages/);
});
test('W3: queued identity survives Activity recreation and is claimed under a shared lock',async()=>{
  const m=await read('java/com/bjk/takip/MainActivity.kt');
  const g=await read('java/com/bjk/takip/ShellLaunchGuard.kt');
  assert.match(g,/put\("delivery", item.delivery\)/);
  assert.match(g,/fromString\(obj.optString\("delivery"\)\)/);
  assert.match(m,/private companion object[\s\S]*synchronized\(delivered\)/);
  assert.match(m,/activeDelivery == id && claimOnce\(id\)/);
});

test('W3: aynı hedefte iki ayrı dokunuş kuyrukta yalnız teslim kimliğiyle ayrılır',async()=>{
  const m=await read('java/com/bjk/takip/MainActivity.kt');
  const enqueue=m.split('private fun enqueueAction(')[1].split('pendingActions.addLast(action)')[0];
  assert.match(enqueue,/pendingActions\.any \{ it\.delivery == action\.delivery \}/);
  assert.doesNotMatch(enqueue,/it\.(kind|value)\s*==/);
});
