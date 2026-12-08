'use strict';
// Pure helpers with no VS Code or network dependency, so they can be unit-tested with node:test.

const REPO = 'fission-systems/Fission';

/**
 * The Fission release build for a Node.js platform/arch pair, or null when Fission publishes none.
 * @param {string} platform process.platform
 * @param {string} arch process.arch
 * @returns {{target: string, ext: string, exe: string} | null}
 */
function releaseTarget(platform, arch) {
  const table = {
    'linux/x64': ['x86_64-unknown-linux-gnu', 'tar.gz'],
    'linux/arm64': ['aarch64-unknown-linux-gnu', 'tar.gz'],
    'darwin/arm64': ['aarch64-apple-darwin', 'tar.gz'],
    'darwin/x64': ['x86_64-apple-darwin', 'tar.gz'],
    'win32/x64': ['x86_64-pc-windows-msvc', 'zip'],
  };
  const hit = table[`${platform}/${arch}`];
  if (!hit) return null;
  return { target: hit[0], ext: hit[1], exe: platform === 'win32' ? 'fission_cli.exe' : 'fission_cli' };
}

/** @param {string} target @param {string} ext */
function assetName(target, ext) {
  return `fission-${target}.${ext}`;
}

/** @param {string} tag @param {string} asset */
function assetUrl(tag, asset) {
  return `https://github.com/${REPO}/releases/download/${tag}/${asset}`;
}

/**
 * A release tag the extension is willing to put in a URL: `v` + digit, then tag characters only.
 * @param {string} tag
 */
function isReleaseTag(tag) {
  return typeof tag === 'string' && /^v[0-9][A-Za-z0-9._-]*$/.test(tag);
}

/**
 * The digest from a `.sha256` file. Accepts `<hex>  name`, `<hex> *name` and a bare `<hex>`.
 * @param {string} text
 * @returns {string | null} lowercase hex, or null when the file holds no SHA-256
 */
function parseSha256File(text) {
  const first = String(text).trim().split(/\s+/)[0] || '';
  const hex = first.replace(/^\\/, '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(hex) ? hex : null;
}

/**
 * Reads a `--contract v1 --json` envelope and returns its data, or throws with the envelope's error.
 * @param {string} stdout
 */
function contractData(stdout) {
  let envelope;
  try {
    envelope = JSON.parse(stdout);
  } catch (e) {
    throw new Error(`fission_cli did not print a JSON envelope: ${String(stdout).slice(0, 200)}`);
  }
  if (!envelope || envelope.ok !== true) {
    const err = envelope && envelope.error;
    const what = err ? `${err.code || 'error'}: ${err.message || JSON.stringify(err)}` : 'unknown error';
    throw new Error(`fission_cli failed (${what})`);
  }
  return envelope.data;
}

/**
 * Quick-pick rows for `list` data: named functions first, then by address.
 * @param {Array<{address: string, name: string, size?: number, name_is_generic?: boolean, is_import?: boolean}>} rows
 */
function functionPickItems(rows) {
  return rows
    .filter((r) => r && typeof r.address === 'string' && !r.is_import)
    .map((r) => ({
      label: r.name || r.address,
      description: r.address,
      detail: typeof r.size === 'number' ? `${r.size} bytes` : undefined,
      address: r.address,
      generic: Boolean(r.name_is_generic),
    }))
    .sort((a, b) => (a.generic === b.generic ? compareHex(a.address, b.address) : a.generic ? 1 : -1));
}

function compareHex(a, b) {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * The C text for one `decomp` row, with a header comment naming the function.
 * @param {{address: string, name: string, code?: string, error?: string}} row
 * @param {string} binaryLabel
 */
function decompDocument(row, binaryLabel) {
  if (!row) throw new Error('fission_cli returned no function');
  if (typeof row.code !== 'string') {
    throw new Error(`no code for ${row.name || row.address}${row.error ? `: ${row.error}` : ''}`);
  }
  return `// ${row.name} @ ${row.address} in ${binaryLabel}\n// decompiled by Fission (fission_cli decomp)\n\n${row.code}`;
}

module.exports = {
  REPO,
  releaseTarget,
  assetName,
  assetUrl,
  isReleaseTag,
  parseSha256File,
  contractData,
  functionPickItems,
  decompDocument,
};
