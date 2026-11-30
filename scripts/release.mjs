#!/usr/bin/env node
// Publish an update to everyone's phones.
//
//   npm run release:web -- "What changed"    New screens / features (anything in www/).
//                                            Phones download it quietly and use it next launch.
//   npm run release:app -- "What changed"    A new APK (widgets, notifications, permissions,
//                                            anything in android/). Phones show "Update available".
//
// Add --dry-run to build everything into dist/ without uploading or changing versions.
//
// Needs your Supabase secret key in the environment (never put it in a file in this repo):
//   export SUPABASE_SERVICE_KEY='...'   Supabase → Project Settings → API Keys → service_role / secret
// The app build (release:app) also needs Java 21 and the Android SDK (JAVA_HOME, ANDROID_HOME).

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [kind, ...noteParts] = args.filter((a) => a !== '--dry-run');
const notes = noteParts.join(' ').trim();

if (!['web', 'app'].includes(kind)) {
  console.log('Usage: node scripts/release.mjs web|app "What changed" [--dry-run]');
  process.exit(1);
}

const configJs = readFileSync(join(root, 'www/js/config.js'), 'utf8');
const SUPABASE_URL = (configJs.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1];
if (!SUPABASE_URL) fail('SUPABASE_URL is empty in www/js/config.js.');
const KEY = process.env.SUPABASE_SERVICE_KEY;
if (!KEY && !dryRun) fail('Set SUPABASE_SERVICE_KEY first (see the top of this file).');
const PUBLIC = `${SUPABASE_URL}/storage/v1/object/public/releases/`;

const releasePath = join(root, 'release.json');
const release = JSON.parse(readFileSync(releasePath, 'utf8'));
const next = { ...release };
if (kind === 'web') {
  const [a, b, c] = release.web.split('.').map(Number);
  next.web = `${a}.${b}.${(c || 0) + 1}`;
} else {
  next.versionCode = release.versionCode + 1;
  next.versionName = `1.${next.versionCode}.0`;
  next.web = next.versionName;
}

const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });
const versionJs = (v) =>
  `// Made by scripts/release.mjs from release.json. The version of the screens (web part) of the app.\nexport const WEB_VERSION = '${v}';\n`;

console.log(`\n${dryRun ? '[dry run] ' : ''}Releasing ${kind === 'web' ? `screens ${next.web}` : `app ${next.versionName} (code ${next.versionCode})`}`);

// 1. The web bundle: a zip of www/ with the new version number inside.
const stage = mkdtempSync(join(tmpdir(), 'dayline-'));
cpSync(join(root, 'www'), join(stage, 'www'), { recursive: true });
writeFileSync(join(stage, 'www/js/version.js'), versionJs(next.web));
const zipPath = join(dist, `web-${next.web}.zip`);
rmSync(zipPath, { force: true });
execFileSync('zip', ['-qr', zipPath, '.', '-x', '*.DS_Store'], { cwd: join(stage, 'www') });
rmSync(stage, { recursive: true, force: true });
const zip = readFileSync(zipPath);
const checksum = createHash('sha256').update(zip).digest('hex');
console.log(`  ✓ screens bundle  dist/web-${next.web}.zip  (${(zip.length / 1024).toFixed(0)} KB)`);

// 2. The APK (app releases only).
let apkFile = null;
if (kind === 'app') {
  const oldRelease = readFileSync(releasePath, 'utf8');
  const oldVersionJs = readFileSync(join(root, 'www/js/version.js'), 'utf8');
  writeFileSync(releasePath, JSON.stringify(next, null, 2) + '\n');
  writeFileSync(join(root, 'www/js/version.js'), versionJs(next.web));
  try {
    execFileSync('npx', ['cap', 'sync', 'android'], { cwd: root, stdio: 'inherit' });
    execFileSync('./gradlew', ['assembleRelease', '--no-daemon', '-q'], { cwd: join(root, 'android'), stdio: 'inherit' });
  } catch (e) {
    writeFileSync(releasePath, oldRelease);
    writeFileSync(join(root, 'www/js/version.js'), oldVersionJs);
    fail('The APK build failed, so nothing was published.');
  }
  apkFile = join(dist, 'UltraHabit.apk');
  copyFileSync(join(root, 'android/app/build/outputs/apk/release/app-release.apk'), apkFile);
  console.log(`  ✓ app             dist/UltraHabit.apk`);
  if (dryRun) {
    writeFileSync(releasePath, oldRelease);
    writeFileSync(join(root, 'www/js/version.js'), oldVersionJs);
  }
}

// 3. latest.json: what phones compare themselves against.
let latest = {};
if (!dryRun) {
  const res = await fetch(`${PUBLIC}latest.json?t=${Date.now()}`, { cache: 'no-store' });
  if (res.ok) latest = await res.json();
}
latest.web = {
  version: next.web,
  url: `${PUBLIC}web/${next.web}.zip`,
  checksum,
  minNative: next.versionCode, // only phones with this app version or newer use these screens
  notes,
  date: new Date().toISOString(),
};
if (kind === 'app') {
  latest.apk = { versionCode: next.versionCode, version: next.versionName, url: `${PUBLIC}apk/${next.versionCode}.apk`, notes, date: latest.web.date };
}
writeFileSync(join(dist, 'latest.json'), JSON.stringify(latest, null, 2) + '\n');
console.log('  ✓ latest.json     dist/latest.json');

if (dryRun) {
  console.log('\nDry run: nothing uploaded, versions unchanged.\n');
  process.exit(0);
}

// 4. Upload. latest.json goes last, so phones never see a version before its files exist.
await upload(`web/${next.web}.zip`, zip, 'application/zip');
if (apkFile) await upload(`apk/${next.versionCode}.apk`, readFileSync(apkFile), 'application/vnd.android.package-archive');
await upload('latest.json', Buffer.from(JSON.stringify(latest, null, 2)), 'application/json', 'no-cache');

// 5. Remember the new version.
writeFileSync(releasePath, JSON.stringify(next, null, 2) + '\n');
writeFileSync(join(root, 'www/js/version.js'), versionJs(next.web));
console.log(`\nDone. Phones pick it up the next time UltraHabit is opened.${apkFile ? '\nThe APK is also in dist/ if you want to share it directly.' : ''}\n`);

async function upload(path, body, type, cache = 'max-age=31536000') {
  const headers = { apikey: KEY, 'content-type': type, 'x-upsert': 'true', 'cache-control': cache };
  if (KEY.startsWith('eyJ')) headers.authorization = `Bearer ${KEY}`; // legacy service_role key
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/releases/${path}`, { method: 'POST', headers, body });
  if (!res.ok) fail(`Upload of ${path} failed: ${res.status} ${await res.text()}`);
  console.log(`  ↑ uploaded        releases/${path}`);
}

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}
