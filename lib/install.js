'use strict';
// Downloads a Fission release for this machine, checks its published SHA-256, and unpacks it.
// Uses only Node's standard library and the system `tar` (bsdtar on Windows 10+ also reads .zip).

const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const path = require('path');
const { execFile } = require('child_process');
const core = require('./core');

const USER_AGENT = 'fission-vscode-extension';

/** GET a URL into a Buffer, following redirects (GitHub release assets redirect to a CDN). */
function get(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT, Accept: '*/*' } }, (res) => {
      const { statusCode = 0, headers } = res;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error(`too many redirects for ${url}`));
        return resolve(get(new URL(headers.location, url).toString(), redirects - 1));
      }
      if (statusCode !== 200) {
        res.resume();
        return reject(new Error(`GET ${url}: HTTP ${statusCode}`));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(120000, () => req.destroy(new Error(`timed out downloading ${url}`)));
  });
}

/** The tag of the latest Fission release. */
async function latestTag() {
  const body = await get(`https://api.github.com/repos/${core.REPO}/releases/latest`);
  const tag = JSON.parse(body.toString('utf8')).tag_name;
  if (!core.isReleaseTag(tag)) throw new Error(`unexpected latest release tag: ${tag}`);
  return tag;
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true }, (err, _stdout, stderr) => {
      if (err) reject(new Error(`${cmd} ${args.join(' ')} failed: ${stderr || err.message}`));
      else resolve();
    });
  });
}

/**
 * Installs a release under `root/<tag>/` and returns the path of fission_cli.
 * An existing complete install of the same tag is reused.
 * @param {string} root directory the extension owns (its global storage)
 * @param {string} version a release tag or 'latest'
 * @param {(msg: string) => void} [progress]
 */
async function install(root, version, progress = () => {}) {
  const target = core.releaseTarget(process.platform, process.arch);
  if (!target) throw new Error(`Fission publishes no build for ${process.platform} ${process.arch}`);

  const tag = version === 'latest' || !version ? await latestTag() : version;
  if (!core.isReleaseTag(tag)) throw new Error(`not a release tag: ${tag}`);

  const dir = path.join(root, tag);
  const exe = path.join(dir, `fission-${target.target}`, 'bin', target.exe);
  if (fs.existsSync(exe)) return { tag, exe };

  const asset = core.assetName(target.target, target.ext);
  const url = core.assetUrl(tag, asset);
  progress(`Downloading ${asset} (${tag})`);
  const [archive, shaText] = await Promise.all([get(url), get(`${url}.sha256`)]);

  const want = core.parseSha256File(shaText.toString('utf8'));
  const got = crypto.createHash('sha256').update(archive).digest('hex');
  if (!want || want !== got) {
    throw new Error(`SHA-256 mismatch for ${asset}: release says ${want}, download is ${got}`);
  }

  progress(`Unpacking ${asset}`);
  const staging = `${dir}.partial-${process.pid}`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const archivePath = path.join(staging, asset);
  fs.writeFileSync(archivePath, archive);
  await run('tar', ['-xf', archivePath, '-C', staging]);
  fs.rmSync(archivePath, { force: true });
  if (!fs.existsSync(path.join(staging, `fission-${target.target}`, 'bin', target.exe))) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw new Error(`${asset} does not contain bin/${target.exe}`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(staging, dir);
  return { tag, exe };
}

/** The newest complete install under `root`, or null. */
function installed(root) {
  const target = core.releaseTarget(process.platform, process.arch);
  if (!target || !fs.existsSync(root)) return null;
  const tags = fs
    .readdirSync(root)
    .filter((t) => core.isReleaseTag(t))
    .filter((t) => fs.existsSync(path.join(root, t, `fission-${target.target}`, 'bin', target.exe)))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const tag = tags[tags.length - 1];
  return tag ? { tag, exe: path.join(root, tag, `fission-${target.target}`, 'bin', target.exe) } : null;
}

module.exports = { install, installed, latestTag };
