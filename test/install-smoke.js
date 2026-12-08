'use strict';
// Network smoke test, run in CI on each OS: install a release with the extension's own code and run it.
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const installer = require('../lib/install');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fission-vscode-'));
  for (const version of [process.argv[2] || 'latest']) {
    const { tag, exe } = await installer.install(root, version, (m) => console.log(m));
    const out = execFileSync(exe, ['--version'], { encoding: 'utf8' });
    console.log(out.trim());
    assert.ok(out.includes(`(${tag},`), `version output names ${tag}`);
    assert.deepEqual(installer.installed(root), { tag, exe });
    const again = await installer.install(root, tag);
    assert.equal(again.exe, exe, 'a second install of the same tag reuses the first');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
