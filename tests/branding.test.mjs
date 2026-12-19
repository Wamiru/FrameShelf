import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = (name) => readFile(new URL(`../${name}`, import.meta.url));

test('platform PNGs have the declared dimensions', async () => {
  for (const size of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) {
    const png = await file(`assets/icon-${size}.png`);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  const logo = await file('assets/logo.png');
  assert.equal(logo.readUInt32BE(16), 1328);
  assert.equal(logo.readUInt32BE(20), 320);
});

test('Windows and macOS icon containers contain valid resource entries', async () => {
  const ico = await file('assets/frameshelf.ico');
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 7);
  for (let i = 0; i < 7; i++) {
    const entry = 6 + 16*i, length = ico.readUInt32LE(entry+8), offset = ico.readUInt32LE(entry+12);
    assert.ok(offset+length <= ico.length);
    assert.equal(ico.subarray(offset, offset+8).toString('hex'), '89504e470d0a1a0a');
  }
  const icns = await file('assets/frameshelf.icns');
  assert.equal(icns.toString('ascii', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
  const syso = await file('frameshelf_windows_amd64.syso');
  assert.equal(syso.readUInt16LE(0), 0x8664);
});

test('web manifest and Android resources use the brand icons', async () => {
  const manifest = JSON.parse(await file('manifest.webmanifest'));
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
  for (const icon of manifest.icons) assert.ok((await file(icon.src.replace(/^\.\//, ''))).length);
  const adaptive = (await file('android/res/drawable-v26/icon.xml')).toString();
  assert.match(adaptive, /adaptive-icon/);
  assert.match(adaptive, /icon_foreground/);
  assert.match((await file('android/res/drawable/banner.xml')).toString(), /viewportWidth="320"/);
  const banner = await file('android/res/drawable-xhdpi/banner.png');
  assert.equal(banner.readUInt32BE(16), 320);
  assert.equal(banner.readUInt32BE(20), 180);
});
