'use strict';
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const core = require('./lib/core');
const installer = require('./lib/install');

const PROVIDER_ID = 'fission.mcp';
const BINARY = process.platform === 'win32' ? 'fission_cli.exe' : 'fission_cli';

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  const storage = context.globalStorageUri.fsPath;
  const changed = new vscode.EventEmitter();
  context.subscriptions.push(changed);

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('fission')) changed.fire();
    }),
  );

  if (vscode.lm && typeof vscode.lm.registerMcpServerDefinitionProvider === 'function') {
    context.subscriptions.push(
      vscode.lm.registerMcpServerDefinitionProvider(PROVIDER_ID, {
        onDidChangeMcpServerDefinitions: changed.event,
        provideMcpServerDefinitions: async () => {
          if (!config().get('mcp.enabled', true)) return [];
          const found = findBinary(storage);
          // Without a binary the server is still listed; resolve offers the install.
          return [new vscode.McpStdioServerDefinition('Fission', found ? found.exe : BINARY, ['mcp'], {}, found && found.tag)];
        },
        resolveMcpServerDefinition: async (server) => {
          const found = findBinary(storage) || (await offerInstall(storage, changed));
          if (!found) return undefined;
          server.command = found.exe;
          // Agents pass paths relative to the workspace, so the server starts there when there is one.
          const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
          server.cwd = folder ? folder.uri : vscode.Uri.file(ensureDir(storage));
          return server;
        },
      }),
    );
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('fission.install', async () => {
      const found = await runInstall(storage, config().get('version', 'latest'));
      if (found) {
        changed.fire();
        vscode.window.showInformationMessage(`Fission ${found.tag} is installed: ${found.exe}`);
      }
    }),
    vscode.commands.registerCommand('fission.showVersion', async () => {
      const found = findBinary(storage);
      if (!found) return void offerInstall(storage, changed);
      const out = await exec(found.exe, ['--version'], storage);
      vscode.window.showInformationMessage(`${out.trim()} (${found.exe})`);
    }),
    vscode.commands.registerCommand('fission.decompileFunction', (uri) => decompileFunction(uri, storage, changed)),
  );
}

function config() {
  return vscode.workspace.getConfiguration('fission');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** fission.path setting, then PATH, then the copy this extension installed. */
function findBinary(storage) {
  const configured = String(config().get('path', '') || '').trim();
  if (configured) return fs.existsSync(configured) ? { exe: configured, tag: undefined } : null;
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, BINARY);
    if (fs.existsSync(candidate)) return { exe: candidate, tag: undefined };
  }
  return installer.installed(path.join(storage, 'releases'));
}

async function offerInstall(storage, changed) {
  const pick = await vscode.window.showInformationMessage(
    'Fission needs fission_cli. Download the release for this machine from GitHub (checked by SHA-256)?',
    'Download',
    'Set path…',
  );
  if (pick === 'Set path…') {
    await vscode.commands.executeCommand('workbench.action.openSettings', 'fission.path');
    return null;
  }
  if (pick !== 'Download') return null;
  const found = await runInstall(storage, config().get('version', 'latest'));
  if (found) changed.fire();
  return found;
}

async function runInstall(storage, version) {
  try {
    return await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Fission', cancellable: false },
      (progress) => installer.install(path.join(storage, 'releases'), version, (message) => progress.report({ message })),
    );
  } catch (e) {
    vscode.window.showErrorMessage(`Fission install failed: ${e.message}`);
    return null;
  }
}

/** Runs fission_cli with a neutral working directory, so no project fission.toml changes the result. */
function exec(exe, args, storage) {
  return new Promise((resolve, reject) => {
    execFile(
      exe,
      args,
      { cwd: ensureDir(storage), maxBuffer: 512 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        // Contract mode reports failures in the JSON envelope with a non-zero exit; prefer the envelope.
        if (stdout && stdout.trim().startsWith('{')) return resolve(stdout);
        if (err) return reject(new Error(stderr || err.message));
        resolve(stdout);
      },
    );
  });
}

async function decompileFunction(uri, storage, changed) {
  const found = findBinary(storage) || (await offerInstall(storage, changed));
  if (!found) return;

  let binary = uri && uri.fsPath;
  if (!binary) {
    const picked = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: 'Decompile' });
    if (!picked || !picked[0]) return;
    binary = picked[0].fsPath;
  }

  try {
    const rows = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Fission: listing functions in ${path.basename(binary)}` },
      async () => core.contractData(await exec(found.exe, ['--contract', 'v1', 'list', binary, '--json'], storage)),
    );
    const items = core.functionPickItems(Array.isArray(rows) ? rows : []);
    if (items.length === 0) {
      vscode.window.showWarningMessage(`Fission found no functions in ${path.basename(binary)}.`);
      return;
    }
    const choice = await vscode.window.showQuickPick(items, {
      placeHolder: `${items.length} functions: type a name or an address`,
      matchOnDescription: true,
    });
    if (!choice) return;

    const data = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Fission: decompiling ${choice.label}` },
      async () =>
        core.contractData(
          await exec(found.exe, ['--contract', 'v1', 'decomp', binary, '--addr', choice.address, '--json'], storage),
        ),
    );
    const row = Array.isArray(data) ? data[0] : data;
    const doc = await vscode.workspace.openTextDocument({
      language: 'c',
      content: core.decompDocument(row, path.basename(binary)),
    });
    await vscode.window.showTextDocument(doc, { preview: false });
  } catch (e) {
    vscode.window.showErrorMessage(`Fission: ${e.message}`);
  }
}

function deactivate() {}

module.exports = { activate, deactivate };
