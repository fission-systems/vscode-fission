'use strict';
// Runs inside the extension host.
const assert = require('assert');
const vscode = require('vscode');

async function run() {
  const ext = vscode.extensions.getExtension('fission-systems.fission-decompiler');
  assert.ok(ext, 'extension is installed in the test instance');
  await ext.activate();
  assert.ok(ext.isActive, 'extension activates');

  const commands = await vscode.commands.getCommands(true);
  for (const id of ['fission.decompileFunction', 'fission.install', 'fission.showVersion']) {
    assert.ok(commands.includes(id), `${id} is registered`);
  }
  assert.equal(typeof vscode.lm.registerMcpServerDefinitionProvider, 'function', 'the MCP provider API exists');
  console.log('extension host checks passed');
}

module.exports = { run };
