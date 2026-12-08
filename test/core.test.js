'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../lib/core');

test('release targets match the assets a Fission release publishes', () => {
  assert.deepEqual(core.releaseTarget('linux', 'x64'), { target: 'x86_64-unknown-linux-gnu', ext: 'tar.gz', exe: 'fission_cli' });
  assert.deepEqual(core.releaseTarget('darwin', 'arm64'), { target: 'aarch64-apple-darwin', ext: 'tar.gz', exe: 'fission_cli' });
  assert.deepEqual(core.releaseTarget('win32', 'x64'), { target: 'x86_64-pc-windows-msvc', ext: 'zip', exe: 'fission_cli.exe' });
  assert.equal(core.releaseTarget('win32', 'arm64'), null);
  assert.equal(core.releaseTarget('freebsd', 'x64'), null);
  assert.equal(
    core.assetUrl('v0.8.0', core.assetName('x86_64-pc-windows-msvc', 'zip')),
    'https://github.com/fission-systems/Fission/releases/download/v0.8.0/fission-x86_64-pc-windows-msvc.zip',
  );
});

test('only release tags reach a URL', () => {
  assert.ok(core.isReleaseTag('v0.8.0'));
  assert.ok(core.isReleaseTag('v1.0.0-rc.1'));
  for (const bad of ['latest', '0.8.0', 'v0.8.0/../x', 'v0.8.0 x', 'v', '', null]) assert.equal(core.isReleaseTag(bad), false, String(bad));
});

test('sha256 files in every form the releases use', () => {
  const hex = 'e8c10bafc6aa6686ee0d6c56b5f2b835d3ea8e4913decd324d2520ea5e674631';
  assert.equal(core.parseSha256File(`${hex} *fission-x86_64-pc-windows-msvc.zip\n`), hex);
  assert.equal(core.parseSha256File(`${hex}  fission-aarch64-apple-darwin.tar.gz\n`), hex);
  assert.equal(core.parseSha256File(hex.toUpperCase()), hex);
  assert.equal(core.parseSha256File(`\\${hex}  C:\\a\\b.zip`), hex);
  assert.equal(core.parseSha256File('not a hash'), null);
  assert.equal(core.parseSha256File(''), null);
});

test('contract envelopes: data on ok, the error code otherwise', () => {
  assert.deepEqual(core.contractData('{"ok":true,"data":[1]}'), [1]);
  assert.throws(
    () => core.contractData('{"ok":false,"error":{"code":"input_not_found","message":"binary path does not exist: /x"}}'),
    /input_not_found: binary path does not exist/,
  );
  assert.throws(() => core.contractData('[fission] not json'), /did not print a JSON envelope/);
});

test('function picker: named first, then by address; imports left out', () => {
  const items = core.functionPickItems([
    { address: '0x2000', name: 'sub_2000', name_is_generic: true, size: 4 },
    { address: '0x10', name: 'main', name_is_generic: false, size: 30 },
    { address: '0x1000', name: 'sub_1000', name_is_generic: true },
    { address: '0x5', name: 'puts', is_import: true },
  ]);
  assert.deepEqual(items.map((i) => i.label), ['main', 'sub_1000', 'sub_2000']);
  assert.equal(items[0].detail, '30 bytes');
});

test('decomp document carries the code, or a clear error', () => {
  const text = core.decompDocument({ address: '0x10', name: 'main', code: 'int main(void) { return 0; }' }, 'app');
  assert.match(text, /^\/\/ main @ 0x10 in app/);
  assert.match(text, /int main\(void\)/);
  assert.throws(() => core.decompDocument({ address: '0x10', name: 'main', error: 'timeout' }, 'app'), /no code for main: timeout/);
});
