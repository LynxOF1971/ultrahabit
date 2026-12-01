# Sending updates to everyone

Updates go through your GitHub repo (LynxOF1971/ultrahabit):
- `www/updates.json` on the website says what the newest version is,
- the files (APK and screens bundle) live on the repo's **Releases** page.

Android phones with UltraHabit **1.20.0 or newer** check this when the app opens
(and from **Settings → App version → Check for updates**). iPhone and website users
always get the newest screens automatically.

## One-time setup on your computer

1. Install the GitHub CLI and sign in to the account that owns the repo:

```bash
gh auth login
```

2. In the project folder:

```bash
npm install
```

## Changed screens or features (anything in `www/`)

```bash
npm run release:web -- "What changed"
```

Android phones download it quietly and use it the next time UltraHabit is opened. The website updates within about a minute.

## Changed widgets, notifications or permissions (anything in `android/`)

Needs Java 21, the Android SDK (JAVA_HOME and ANDROID_HOME set) and the signing key at `android/app/dayline-shared.keystore`.

```bash
npm run release:app -- "What changed"
```

Android phones show **Update available → Update now**. One tap downloads it; Android asks "Install?" and their data stays.

## Good to know

- Add `--dry-run` to either command to build everything into `dist/` without publishing.
- Versions live in `release.json`. The script bumps them; don't edit by hand.
- If a screens update is broken and the app can't start, phones go back to the previous version by themselves.
- Phones only accept files from this repo's Releases, and Android only installs APKs signed with this project's key.
- Phones on a version older than 1.20.0 need to install the APK by hand once. After that, updates come by themselves.
