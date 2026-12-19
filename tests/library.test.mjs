import test from 'node:test';
import assert from 'node:assert/strict';
import { freshLibrary, safeUrl, isLocalMedia, bestSource, validateLibrary, getProgress, progressPercent, directionalIndex, pageFromHash } from '../library.mjs';
import { makeServer } from '../server.mjs';

test('navigation hashes resolve to supported views', () => {
  assert.equal(pageFromHash('#library'), 'library');
  assert.equal(pageFromHash('#settings'), 'settings');
  assert.equal(pageFromHash('#discover'), 'discover');
  assert.equal(pageFromHash('#unknown'), 'home');
  assert.equal(pageFromHash(), 'home');
});

test('fresh libraries are independent and valid', () => {
  const first = freshLibrary(); first.items[0].title = 'Changed';
  assert.equal(freshLibrary().items[0].title, 'The Quiet Orbit');
  assert.equal(validateLibrary(first), true);
});
test('URL validation rejects executable and credential URLs', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('https://user:pass@example.com/video'), null);
  assert.equal(safeUrl('https://example.com/video'), 'https://example.com/video');
});
test('backup rejects duplicate IDs and unsafe sources', () => {
  const data = freshLibrary(); data.items.push(structuredClone(data.items[0]));
  assert.equal(validateLibrary(data), false);
  data.items.pop(); data.items[0].sources[0].url = 'javascript:alert(1)';
  assert.equal(validateLibrary(data), false);
});
test('quality selection does not mutate sources', () => {
  const sources = [{ quality: 720 }, { quality: 1080 }];
  assert.equal(bestSource(sources).quality, 1080); assert.equal(sources[0].quality, 720);
});
test('progress is bounded and missing values are safe', () => {
  assert.deepEqual(getProgress({}), { time: 0, duration: 0 });
  assert.equal(progressPercent({ time: 12, duration: 10 }), 100);
  assert.equal(progressPercent({ time: 2, duration: 0 }), 0);
});
test('local references are limited to generated IDs', () => {
  assert.equal(isLocalMedia('local:12345678-1234-1234-1234-123456789abc'), true);
  assert.equal(isLocalMedia('local:../../file'), false);
});
test('directional navigation prefers aligned controls', () => {
  const origin = { left: 0, right: 50, top: 0, bottom: 50 };
  const candidates = [{ left: 60, right: 110, top: 70, bottom: 120 }, { left: 120, right: 170, top: 0, bottom: 50 }];
  assert.equal(directionalIndex(origin, candidates, 'right'), 1);
  assert.equal(directionalIndex(origin, candidates, 'left'), -1);
});
test('local server supports byte ranges and rejects private files', async (t) => {
  const server = makeServer(); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base)).status, 200);
  const range = await fetch(`${base}/index.html`, { headers: { Range: 'bytes=0-9' } });
  assert.equal(range.status, 206); assert.equal((await range.text()).length, 10);
  assert.equal((await fetch(`${base}/package.json`)).status, 404);
});
