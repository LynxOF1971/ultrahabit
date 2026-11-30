# Sending updates to everyone

Everyone with UltraHabit version 1.9.0 (code 9) or newer gets updates without hunting for a new APK.

## One-time setup on your computer

1. Supabase → your **dayline** project → Project Settings → API Keys → copy the **service_role** (or secret) key.
   Keep it private. Never put it in a file in this project or on GitHub.
2. In the terminal, inside the project folder:

```bash
npm install
```

## Changed screens or features (anything in `www/`)

```bash
SUPABASE_SERVICE_KEY='paste-key-here' npm run release:web -- "What changed"
```

Phones download it quietly and use it the next time Dayline is opened. Nobody has to do anything.

## Changed widgets, notifications or permissions (anything in `android/`)

Needs Java 21 and the Android SDK on your computer (JAVA_HOME and ANDROID_HOME set).

```bash
SUPABASE_SERVICE_KEY='paste-key-here' npm run release:app -- "What changed"
```

Phones show **Update available → Update now**. One tap downloads it; Android asks "Install?" and their data stays.
The new APK is also saved as `dist/UltraHabit.apk` if you want to share it directly.

## Good to know

- Add `--dry-run` to either command to build everything into `dist/` without publishing.
- Versions live in `release.json`. The script bumps them; don't edit by hand.
- If a screens update is broken and the app can't start, phones go back to the previous version by themselves.
- Phones only accept updates from your Supabase `releases` folder, and Android only installs APKs signed with this project's key.
- People on versions older than 1.9.0 need to install this APK by hand once. After that, updates are automatic.
