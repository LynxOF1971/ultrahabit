#!/usr/bin/env node
// Publish an update to everyone's phones, through your GitHub repo.
//
//   npm run release:web -- "What changed"    New screens / features (anything in www/).
//                                            Android phones download it quietly and use it
//                                            next launch. The website updates for everyone.
//   npm run release:app -- "What changed"    A new APK (widgets, notifications, permissions,
//                                            anything in android/). Android shows "Update available".
//
// Add --dry-run to build everything into dist/ without publishing or changing versions.
//
// Needs: the GitHub CLI signed in to the repo's account (`gh auth login`), and for
// release:app also Java 21 + the Android SDK (JAVA_HOME, ANDROID_HOME) and the signing
// key at android/app/dayline-shared.keystore (kept out of git on purpose).
// Set GH=/path/to/gh if the GitHub CLI isn't on your PATH.
//
// How phones find updates: www/updates.json (served by GitHub Pages) says what's newest,
// and the files live on the repo's GitHub Releases.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [kind, ...noteParts] = args.filter((a) => a !== '--dry-run');
const notes = noteParts.join(' ').trim();
const GH = process.env.GH || 'gh';

if (!['web', 'app'].includes(kind)) {
  console.log('Usage: node scripts/release.mjs web|app "What changed" [--dry-run]');
  process.exit(1);
}

const configJs = readFileSync(join(root, 'www/js/config.js'), 'utf8');
const FILES = (configJs.match(/UPDATE_FILES:\s*'([^']+)'/) || [])[1];
if (!FILES) fail('UPDATE_FILES is missing in www/js/config.js.');
const REPO = (FILES.match(/github\.com\/([^/]+\/[^/]+)\/releases/) || [])[1];
if (!REPO) fail('UPDATE_FILES must look like https://github.com/OWNER/REPO/releases/download/');

const run = (cmd, a, opts = {}) => execFileSync(cmd, a, { cwd: root, stdio: 'inherit', ...opts });
const releasePath = join(root, 'release.json');
const updatesPath = join(root, 'www/updates.json');
const versionPath = join(root, 'www/js/version.js');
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
const versionJs = (v) =>
  `// Made by scripts/release.mjs from release.json. The version of the screens (web part) of the app.\nexport const WEB_VERSION = '${v}';\n`;
let updatesText = '{}\n';
try {
  updatesText = readFileSync(updatesPath, 'utf8');
} catch {}
const updates = JSON.parse(updatesText);

console.log(`\n${dryRun ? '[dry run] ' : ''}Releasing ${kind === 'web' ? `screens ${next.web}` : `app ${next.versionName} (code ${next.versionCode})`} to ${REPO}`);
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });

// Remember the old versions, so a failed build leaves nothing half-changed.
const saved = { release: readFileSync(releasePath, 'utf8'), version: readFileSync(versionPath, 'utf8') };
const restore = () => {
  writeFileSync(releasePath, saved.release);
  writeFileSync(versionPath, saved.version);
  writeFileSync(updatesPath, updatesText);
};
writeFileSync(releasePath, JSON.stringify(next, null, 2) + '\n');
writeFileSync(versionPath, versionJs(next.web));

try {
  // 1. The screens bundle: a zip of www/.
  const stage = mkdtempSync(join(tmpdir(), 'ultrahabit-'));
  cpSync(join(root, 'www'), join(stage, 'www'), { recursive: true });
  const zipPath = join(dist, 'web.zip');
  rmSync(zipPath, { force: true });
  execFileSync('zip', ['-qr', zipPath, '.', '-x', '*.DS_Store'], { cwd: join(stage, 'www') });
  rmSync(stage, { recursive: true, force: true });
  const checksum = createHash('sha256').update(readFileSync(zipPath)).digest('hex');
  console.log('  ✓ screens bundle  dist/web.zip');

  // 2. The APK (app releases only).
  let apk = null;
  if (kind === 'app') {
    run('npx', ['cap', 'sync', 'android']);
    run('./gradlew', ['assembleRelease', '--no-daemon', '-q'], { cwd: join(root, 'android') });
    apk = join(dist, 'UltraHabit.apk');
    copyFileSync(join(root, 'android/app/build/outputs/apk/release/app-release.apk'), apk);
    copyFileSync(apk, join(dist, `UltraHabit-${next.versionName}.apk`));
    console.log(`  ✓ app             dist/UltraHabit.apk + UltraHabit-${next.versionName}.apk`);
  }

  // 3. updates.json: what phones compare themselves against.
  const tag = kind === 'app' ? `v${next.versionName}` : `web-${next.web}`;
  const date = new Date().toISOString();
  updates.web = { version: next.web, url: `${FILES}${tag}/web.zip`, checksum, minNative: next.versionCode, notes, date };
  if (kind === 'app') {
    // `download`: the same APK with the version in its name, for the website's download button,
    // so a phone never opens an older UltraHabit.apk still sitting in Downloads.
    updates.apk = {
      versionCode: next.versionCode,
      version: next.versionName,
      url: `${FILES}${tag}/UltraHabit.apk`,
      download: `${FILES}${tag}/UltraHabit-${next.versionName}.apk`,
      notes,
      date,
    };
  }
  writeFileSync(updatesPath, JSON.stringify(updates, null, 2) + '\n');
  console.log('  ✓ updates file    www/updates.json');

  if (dryRun) {
    restore();
    console.log('\nDry run: nothing published, versions unchanged.\n');
    process.exit(0);
  }

  // 4. Files first (GitHub Release), then the update file (push → GitHub Pages),
  //    so phones never see a version before its files exist.
  const title = kind === 'app' ? `UltraHabit ${next.versionName}` : `Screens update ${next.web}`;
  const body = (notes || (kind === 'app' ? 'New version.' : 'Screens update.')) +
    (kind === 'app' ? `\n\nDownload **UltraHabit-${next.versionName}.apk** below, or update from inside the app.` : '\n\nInstalled automatically by the app.');
  const files = apk ? [apk, join(dist, `UltraHabit-${next.versionName}.apk`), zipPath] : [zipPath];
  run(GH, ['release', 'create', tag, ...files, '-R', REPO, '--title', title, '--notes', body, ...(kind === 'app' ? ['--latest'] : ['--latest=false'])]);
  run('git', ['add', 'release.json', 'www/updates.json', 'www/js/version.js']);
  run('git', ['commit', '-q', '-m', `Release ${kind === 'app' ? next.versionName : `screens ${next.web}`}`]);
  run('git', ['push', '-q']);
  console.log(`\nDone. Phones pick it up the next time UltraHabit is opened (the website needs about a minute).\n`);
} catch (e) {
  restore();
  fail(`Something failed, so versions were put back. ${e.message || ''}`);
}

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}
