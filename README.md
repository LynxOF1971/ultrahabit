# UltraHabit

(The code still uses the old working name, Dayline, in places like file and package names.)

A daily to-do app with three sections:

- **Today** starts empty every day. Write what you want to get done.
- **Past** collects anything you didn't finish on its day. Move it back to today, or delete it.
- **Future** holds tasks with a date. On that date they show up in Today by themselves. Finished one early? Tick it off in Future and it moves to Today and counts for today. Untick it and it goes back to its planned day.
- **Habits** tracks things you want to do every day, like 8 glasses of water, gym, 2 hours of study or 7 hours of sleep. Each habit has a daily goal, a 7-day view and its own streak. Habits are private and don't affect points.

Everyone signs in with a username and password, has a profile, and appears on a shared **discipline rank**. The rank shows points and task counts only. Nobody else sees your task names.

## How points work

| Rule | Points |
|---|---|
| Each task finished on its day | +10 |
| Finish 80% or more of the day's list | that day's task points × 1.5 |
| Streak bonus on days with 3+ tasks done | +2 per day of streak, up to +30 a day |
| Each task that slips into Past | −5 |
| Most tasks that count per day | 15 |

Every task can be deleted. In the first 15 minutes after adding it (to fix typos), or while it's still in Future, it's erased. After that it only leaves your lists and still counts for its day. That stops people deleting unfinished tasks to dodge the penalty. All the numbers live in `js/scoring.js` (`RULES`).

## Try it on your computer

No setup needed. With empty keys in `www/js/config.js` the app runs in **demo mode**: accounts and tasks are kept on that one device only.

```bash
npm run serve
```

Then open http://localhost:5173.

## Where people get it

- **iPhone, iPad and computers:** the website on GitHub Pages. On iPhone: Safari → Share → **Add to Home Screen**.
- **Android:** the **UltraHabit.apk** file from the newest GitHub Release. Android visitors to the website see a "Get the Android app" button. After downloading, open the file and allow installing from your browser when Android asks.

Every push to `main` runs [`.github/workflows/publish.yml`](.github/workflows/publish.yml), which updates the website and builds a new APK release. A new APK installs as an update over the old one, keeping the person's data.

## Shared accounts and rank (Supabase)

Until Supabase is set up, each phone and browser keeps its own separate data, so people won't see each other on the rank board. To share one rank board across the website and the Android app:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste everything from [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. (If you ran an older copy before habits existed, run just the "Habits" section at the bottom.)
3. Open **Authentication → Sign In / Providers → Email** and turn **off** "Confirm email". (People sign up with a username, so there's no real email to confirm.)
4. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.
5. Paste both into [`www/js/config.js`](www/js/config.js), then commit and push:

   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJ...',
   ```

   The anon key is meant to be public. Database rules keep each person's tasks private.

When you change web files, bump `VERSION` in `www/sw.js` so installed copies update.

## The APK signing key

The key that signs UltraHabit.apk (`android/app/dayline-shared.keystore`) is **not** in this public repo on purpose: with it, anyone could make a fake update that installs over the real app. Keep it on your own computer and back it up. Every update must be signed with the same key, or phones won't install it over the old version.

Build and publish APKs from your computer with `npm run release:app` (see UPDATES.md). To let GitHub build them instead, add the key as repository secrets (**Settings → Secrets and variables → Actions**): `ANDROID_KEYSTORE_BASE64` (the keystore file, base64-encoded), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`, then add a repository variable `BUILD_APK` set to `true`.

## Files

| Path | What it is |
|---|---|
| `www/` | The app itself (website, and what goes inside the APK) |
| `www/js/app.js` | Screens and actions |
| `www/js/scoring.js` | Point rules |
| `www/js/store-supabase.js` | Online storage (Supabase) |
| `www/js/store-local.js` | Demo storage (one device only) |
| `www/js/config.js` | Supabase keys and the APK download link |
| `android/` | Android app project (Capacitor) |
| `supabase/schema.sql` | Database tables (tasks, habits), privacy rules and anti-cheat checks |
| `.github/workflows/publish.yml` | Publishes the website and the APK |
