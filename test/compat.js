'use strict';
// Compatibility test, run in CI on each OS against a Fission release: install it with the extension's own
// code, then make every fission_cli call the extension makes and read the answers with the extension's own
// parsers. Usage: node test/compat.js <tag|latest> [commit-sha]
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const core = require('../lib/core');
const installer = require('../lib/install');

/** `--contract v1 ... --json`, as extension.js runs it: neutral cwd, envelope on stdout even on failure. */
function contract(exe, args, cwd) {
  let stdout;
  try {
    stdout = execFileSync(exe, ['--contract', 'v1', ...args, '--json'], { cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  } catch (e) {
    stdout = e.stdout;
  }
  return core.contractData(stdout);
}

/** `fission_cli mcp` over stdio, as VS Code starts it: initialize, then tools/list. */
function mcpTools(exe, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ['mcp'], { cwd, stdio: ['pipe', 'pipe', 'inherit'] });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('fission_cli mcp did not answer within 60 s'));
    }, 60000);
    let buf = '';
    const send = (msg) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id === 1) {
          assert.ok(msg.result && msg.result.serverInfo, `initialize answered: ${line.slice(0, 200)}`);
          send({ method: 'notifications/initialized' });
          send({ id: 2, method: 'tools/list', params: {} });
        } else if (msg.id === 2) {
          clearTimeout(timer);
          child.stdin.end();
          child.kill();
          resolve(msg.result.tools);
        }
      }
    });
    child.on('error', reject);
    send({
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vscode-fission-compat', version: '0' } },
    });
  });
}

(async () => {
  const [version = 'latest', sha = ''] = process.argv.slice(2);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fission-compat-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'fission-cwd-'));
  const { tag, exe } = await installer.install(root, version, (m) => console.log(m));

  const out = execFileSync(exe, ['--version'], { encoding: 'utf8' }).trim();
  console.log(out);
  assert.ok(out.includes(`(${tag},`), `--version names ${tag}`);
  if (sha) assert.ok(out.includes(`(${tag}, commit ${sha})`), `--version names commit ${sha}`);

  // The binary the extension just installed is a real executable for this OS: analyse it.
  const rows = contract(exe, ['list', exe], cwd);
  const items = core.functionPickItems(Array.isArray(rows) ? rows : []);
  assert.ok(items.length > 0, 'list finds functions the quick pick can show');
  console.log(`list: ${items.length} functions`);

  // A single function can hit fission_cli's per-function time limit on a slow runner; that is still a
  // well-formed contract answer (ok: false, typed code), which the extension shows as an error. The
  // contract holds if one of the first few functions decompiles; a contract break fails all of them.
  const failures = [];
  let decompiled = null;
  for (const item of items.slice(0, 5)) {
    try {
      const data = contract(exe, ['decomp', exe, '--addr', item.address], cwd);
      const row = Array.isArray(data) ? data[0] : data;
      const doc = core.decompDocument(row, path.basename(exe));
      assert.ok(doc.includes(item.address), 'decomp document names the function');
      decompiled = { item, doc };
      break;
    } catch (e) {
      failures.push(`${item.address}: ${e.message}`);
    }
  }
  for (const f of failures) console.log(`decomp failed for ${f}`);
  assert.ok(decompiled, `no function decompiled:\n${failures.join('\n')}`);
  const { item, doc } = decompiled;
  console.log(`decomp ${item.label} @ ${item.address}: ${doc.split('\n').length} lines`);

  const tools = await mcpTools(exe, cwd);
  assert.ok(Array.isArray(tools) && tools.length > 0, 'mcp lists tools');
  console.log(`mcp: ${tools.length} tools (${tools.slice(0, 5).map((t) => t.name).join(', ')}, ...)`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
