# UltraHabit (formerly Dayline): where things stand

The app was renamed UltraHabit in 1.18.0. Only what people see changed: the package id `app.dayline.tasks`, storage keys, the login email domain and code names still say dayline, so updates and existing accounts keep working.

Notes for continuing this project somewhere else, for example in another Claude account. Hand this file to the next assistant first.

## The idea

A daily to-do app with three sections:

- **Past**: tasks not finished on their day. Move one back to today, or delete it.
- **Today**: starts empty every day.
- **Future**: tasks with a date. They appear in Today on that date. They can also be finished early, which moves them to Today and counts them today.

Also in the app:

- **Habits**: daily goals like water (8 glasses), gym, study (2 hours) and sleep (7 hours), each with a 7-day view and a streak. Habits are private and don't affect points.
- **Accounts**: username and password, with separate Sign in and Create account pages and an optional profile photo.
- **Profile**: points this week, streak, how often tasks are finished on time, a 5-week activity grid and the list of members.
- **Discipline rank**: everyone is ranked by points. Other people only see your username, photo, points and counts, never task names.

## Point rules (`www/js/scoring.js`)

| Rule | Points |
|---|---|
| Each task finished on its day | +10 |
| Finish 80% or more of the day's list | that day's task points × 1.5 |
| Streak bonus on days with 3+ tasks done | +2 per day of streak, up to +30 a day |
| Each task that slips into Past | −5 |
| Most tasks that count per day | 15 |

Every task has a delete button. Tasks are erased only in the first 15 minutes after adding them, or while still in Future; later ones are hidden (`dropped`) and still count for their day. The database enforces the same rules (`supabase/schema.sql`).

## Look

Premium lime-on-black glass (1.10.0). Accent lime `#B8F35A`, deep teal `#0E3B3A` for selected chips, near-black background. Headings in Lexend (heavy, tight), body in Inter. Frosted top bar with rounded bottom corners and round buttons (bell → Settings, avatar with lime ring → Profile); big greeting + uppercase date; gradient hero card on Today with progress and a lime pill button; Quick access tiles; floating "Up next" bar (finish the next task in one tap, skip to another); floating pill bottom bar where only the active tab shows its label. Past is amber, Future is teal. The logo is in `design-concept/logo/`.

## What's built

| Part | State |
|---|---|
| Web app (`www/`) | Done. Tested in the browser in demo mode. |
| Demo mode | Works when Supabase keys are empty. Data stays on that one device only. |
| Online mode (Supabase) | **Live.** Project `dayline` (https://isxpsbqulrbgrfejxrll.supabase.co), keys in `www/js/config.js`, schema run, "Confirm email" off. Tested in the browser: sign-up, tasks, habits, rank and photo upload. |
| Offline + online at once (`www/js/store-offline.js`) | Every change is saved on the device first and synced to Supabase when back online. Tested with a stand-in server (`offline-test`); not yet tried by turning off Wi-Fi on a real phone. |
| Android app (`android/`, Capacitor 8.6.0) | **Built** (`Dayline.apk`, signed with the shared key, online build). Not yet installed on a real phone. |
| Publish workflow (`.github/workflows/publish.yml`) | Written. **Never run.** On push to `main` it should publish `www/` to GitHub Pages and attach `Dayline.apk` to a GitHub Release. |
| Android home-screen widgets (6 since 1.34.0) | **1.34.0 adds Notes.** **1.33.0 kept five:** Tasks (`DaylineWidget`), Pomodoro, Gym, Roadmap, Namaz; Progress, Habits, Coming up, Rank, Quote and Consistency were removed. Corners now follow the phone's own widget radius (`system_app_widget_background_radius`, about 20 dp; `Art.CORNER_DP`) instead of the big squircle. Tasks was redesigned: a big "N tasks left", a small progress ring and the next tasks as rows; from 8 pm with tasks open it turns orange and shows hours to midnight; "All done" when finished. Colour follows the app theme (Pearl by default). Earlier history: **redesigned** in 1.17.0: each widget paints a glowing glass tile (`Art.java`) at its real size and shows it as a picture. Dark squircle lit from the bottom edge in one colour, thin bright rim, huge thin numbers. Today (lime, 3/5 + next tasks), Progress (gauge with ticks), Habits (blue capsules), Coming up (teal), Rank (orange ruler + needle), Quote (green, typewriter), Consistency (neon line + dots). Browser mock-up of the same drawing: `design-concept/widgets-mockup.html`. Compiles and passes lint; not yet seen on a phone. |
| Gym, Roadmap and Pomodoro widgets (1.31.0) | `GymWidget` and `RoadmapWidget` are painted like the others from the summary (`gym`, `roadmap` in `syncWidget`). `PomodoroWidget` uses a real layout (`widget_pomo.xml`): Android's Chronometer ticks the clock, and its buttons send `FocusTimer` broadcasts (start/pause/resume, skip, stop) without opening the app. The phone runs the Pomodoro too (`Pomodoro.java`); when a notification or widget button changes the timer, `FocusTimer` sets a `stamp` and `timer.syncFromNative()` copies the timer and Pomodoro state back into the app. On Android 16+ the countdown is a Live Update with a segmented progress bar (focus and breaks). Not yet tried on a phone. |
| Namaz (1.32.0) | `www/js/namaz.js` works out the five prayer times on the phone (sun-angle method; methods MWL, Karachi, ISNA, Egypt, Umm al-Qura, Singapore, Turkey; Standard or Hanafi Asr) from the GPS or a city list, and keeps which prayers were prayed (60 days). Checked against published Dhaka, London and Makkah times (within a minute). `#namaz` screen: day arc with the sun, live countdown, tap to mark prayed, streak, reminders. Alerts in `notify.js` (channel `ultrahabit-namaz`, own switch, independent of task reminders): at each time plus a "Have you prayed?" check 25 min later, with Prayed ✓ / In 10 min buttons (`onNotificationAction`). `NamazWidget` paints the next prayer and the five times and redraws itself at each prayer time. Not yet tried on a phone. |
| Reels counter (1.32.0) | `ReelsWatch.java`, an accessibility service limited to Instagram, YouTube, Facebook and TikTok scroll events (`res/xml/reels_service.xml`). Counts a swipe to a new item in a full-screen player whose view id mentions clips/reel/short (any full-screen pager in TikTok); warns every `limit` reels (default 10) and can go to the home screen. Settings → Reels counter (`www/js/reels.js`, `ReelsPlugin`). On Android 13+ a sideloaded app needs "Allow restricted settings" in App info first. The view-id heuristic is untested on real apps and may need tuning per app version. |
| Vision board (screens 1.36.8) | UltraVision inside UltraHabit: Habits → Vision board (`#vision`). `www/js/vision.js` is the editor, in UltraHabit's cards and sheets; `www/js/vision/render.js` + `data.js` are UltraVision's renderer and dreams, unchanged except sticker paths (`www/vision/stickers/*.webp`, shrunk from 12 MB to 1 MB) and its Inter renamed "UV Inter" (`www/vision/fonts.css`) so the app's own font isn't touched. Saved on the phone (`ultrahabit-vision`, photos in IndexedDB `ultrahabit-vision`). A dream can be one of your Roadmaps (`g.rm`): steps and ticks come from the roadmap both ways, stickers are kept per step id (`rmImgs`); `vision.sync()` runs on every render. Android: `VisionPlugin` (set wallpaper from 14 pre-rendered days, save to Pictures, share, backup), `VisionWallpaper`, `VisionJob` (midnight + every 3 h). **The plugin needs a new APK**: until then the app works like the website, except Save and Backup, which show "comes with the next app update". Checked in the browser (demo mode) with a stand-in plugin; the Android code compiles but has never run on a phone. |
| Task descriptions and rename (1.35.1) | Tap a task's name to open it (`state.openTask`, `taskMore`): its description and an Edit button (`taskEditSheet`: name + description). The checkbox has its own tap area, so tapping the name no longer ticks the task. Descriptions live in `tasks.details` once the column exists (`supabase/schema.sql`: `alter table public.tasks add column if not exists details text check (char_length(details) <= 2000);`, run it in the Supabase SQL editor). Until then they're kept on the phone (`www/js/taskinfo.js`) and moved up by themselves after the column appears (`moveDetailsUp`). Renaming works without it. |
| Priority tasks (1.35.0) | Up to 3 (`www/js/priority.js`, saved as a list; the old single entry is read too). Ordered as flagged; they sit at the top of Today. They never go to Past: `carryPriority()` (after each load) moves an unfinished one to today with `moved_from` = the day it was first planned ("Kept from Dec 9" badge), and `sections()` keeps it in Today even before that's saved. Android: `PriorityTask` posts one ongoing notification each (ids 8301–8303); the first is the Live Update, and its chip / island text is one word from the title (`priority.keyword`: last word that names a thing, skipping verbs, small words and times; "Go bazar and buy fruits" → "Fruits"). "Mark done" on any of them is passed back as `doneTasks`. |
| Notes (1.34.0) | `www/js/notes.js` (kept on the phone, like roadmaps) and the Notes tab (`renderNotes`, `renderNoteEditor` in app.js). Writing: Enter carries on numbered lists, bullets and checklists (Enter on an empty item ends the list); "- ", "* " and "[] " at the start of a line become • and ☐; toolbar for heading, bullets, numbers, checklist and a divider; **Clean up** (`beautify`) tidies spacing, capitals, markers and numbering. Checkboxes can be ticked on the cards. Smart: `detectTime` spots times in the text ("tomorrow at 5pm", "in 2 hours", "friday 9:30", "15 dec", "tonight") and offers them as the reminder. Only **priority** notes remind: at their time (once, daily or weekly) with Done ✓ / In 1 hour buttons, or, without a time, a daily nudge (one note a day, taking turns; time and switch on the Notes screen). Channel `ultrahabit-notes`, independent of the task reminder switches. `NotesWidget` paints the top note big and the rest as rows; its + corner opens a new note. Not yet tried on a phone. |
| Widget taps (1.34.0) | Each widget opens its own screen: `BaseWidget.opens()` puts a route on the tap; `MainActivity.keepRoute` saves it and `WidgetPlugin.opened()` hands it to `widget.js openedRoute()` once. |
| Update news (1.34.0) | `UpdateWatch` (every 3 h, always on, no longer tied to the reminder switch) announces a new APK and also new screens (web updates) with the release notes as a brief. After updating, the app shows "What's new" once (`www/js/whatsnew.js`, one entry per version; `showWhatsNew` in app.js, remembers `ultrahabit-seen-version`). Add an entry to `whatsnew.js` for each release worth announcing. |
| Widget picker previews (all five) | Drawn with a canvas port of `Art.java` (not on a phone), saved as `drawable-nodpi/widget_preview_*.png` and shown through `layout/picker_*.xml`. |
| Android pop-up reminders (`www/js/notify.js`, @capacitor/local-notifications 8.3.1) | **Built.** 07:00 invite to write today's tasks; every hour 08:00–22:00 one pending task pops up, in shuffled turns; 23:01 red-tinted alert "N tasks remaining · 59 min to go". Planned on the phone for today and tomorrow and re-planned when tasks change. Schedule logic tested; not yet seen on a real phone. |
| Loading screen | **Built** (`#splash` in `www/index.html`): logo with spinning ring, a random quote, fades out after at least 1.4 s. Tested in the browser. |
| Settings page (`#settings`, `www/js/settings.js`) | **Built.** Switches for all notifications, 7:00 plan, hourly task reminders, 23:01 alert; quote notifications Off / once (9:30) / 3 times (9:30, 14:30, 19:30); test buttons. Saved per device. Tested in the browser with a fake Android layer. |
| Quotes | 46 quotes in `scripts/quotes.json`. Run `python3 scripts/make-quotes.py` after editing to update `www/js/quotes.js` (the Quote widget was removed in 1.33.0). |
| Animations (`www/js/morph.js`, `www/js/motion.js`, "Motion & liquid glass" in `style.css`) | **Built.** Screens are drawn into a draft and morphed into the page (`morph.js`), so elements that stay keep their state and CSS transitions play: no flashing. Switches slide, ticks and strike-throughs draw, progress bars grow, a glass pill glides under tabs. Past/Today/Future: header and tabs stay, the list slides in from the side; other screens cross-fade. Tasks glide when reordered (FLIP) and shrink away when removed. Springy press and a finger-following glass reflection on buttons. Off with reduced motion. Tested in the browser. |
| In-app updates (`www/js/updater.js`, `AppUpdatePlugin.java`, `scripts/release.mjs`, see `UPDATES.md`) | **Built** in 1.9.0 (code 9). Screens updates: Capgo updater (manual mode, stats off) downloads `releases/web/<v>.zip` and uses it next launch, rolls back if broken. App updates: "Update available" sheet downloads `releases/apk/<code>.apk` and opens Android's installer. Both read `releases/latest.json` in Supabase storage. Decision logic and the prompt tested in the browser; never run on a real phone, nothing published yet. |
| Task timer (`www/js/timer.js`, `FocusTimer.java`, `FocusTimerPlugin.java`) | **Built** (APK 1.21.0, not released yet). Timer button on each of today's pending tasks → sheet (5–240 min, presets) → black "island" at the top of the app (tap to open: pause, +5 min, stop, Done). Saved on the device, survives closing. Android: ongoing countdown notification with Mark done / Stop, asks to be a Live Update (status-bar chip) on Android 16+, "Time's up" alarm with Mark done. Tested in the browser; the notification hasn't been seen on a phone. iPhone: no Dynamic Island (needs a native iOS app), in-app island only. |
| Consistency graph (`www/js/chart.js`) | **Built** in 1.12.0. Points per day as a glowing pink→blue→green→lime curve with a white end dot; grey dashed line = this week's top member (or #2 if you're top). Finished days up to yesterday are solid; today is a dotted "live" segment. Week / Month / Year switch (year = 52 weekly averages); the graph draws itself in again on every switch. On Profile only (Rank shows just the members). The Consistency widget was removed in 1.33.0. App graph checked in the browser. |
| Streak card (Profile) | **Built** in 1.14.0. Flickering flame, count rolling up from 0, last 7 days lighting up in turn (a day counts with 3+ tasks done), today pulsing until it counts. The top-bar streak flame flickers too. Checked in the browser. |
| Streak intro (after opening) | **Built** in 1.16.0. When you have a streak, after the loading screen: big flickering flame, count-up, week lighting up, then it pops away (scale + fade) as the app grows into place. About 2.6 s; tap to skip; skipped with reduced motion or no streak. Checked in the browser. |
| GitHub repo | **Not created.** Sign-in kept failing on the original Mac. |

## Next steps

1. Create a public GitHub repo (for example `dayline`) and push this folder, including the hidden `.github` folder.
2. In the repo, go to **Settings → Pages → Source: GitHub Actions**. Then check that the first workflow run succeeds for both the website and the APK. The APK build is the least certain part.
3. In `www/js/config.js`, replace `OWNER` in `ANDROID_APK_URL` with the GitHub username.
4. Supabase is already set up. Delete the test account `test_pilot` in Supabase → Authentication → Users if it's still there.
5. Install the APK on a phone and try it with Wi-Fi off and back on.

## Ideas discussed but not built

- **Dynamic Island / Live Activity on iPhone, and a live progress notification on Android.** These need native code. iPhone would need a native iOS app built in Xcode, plus an Apple Developer account to share it. iPhone users currently use the website, added to the Home Screen.
- **Home-screen widget on iPhone.** Needs a native iOS app. (The Android widget is built: see below.)
- **A private signing key for the APK.** The current key (`android/app/dayline-shared.keystore`) is in the repo so that updates install over earlier versions. `README.md` explains how to switch to a private key.

## Design concept (`design-concept/`)

These are the original design boards, made on a Claude design canvas: How tasks move, Sign in, Today, Past, Future, Profile, Rank, Widgets and How points work. They're kept for reference. They don't open as normal web pages, because they depend on that canvas. The real app in `www/` is what to build on. Habits and the separate Create account page exist only in the app, not in these boards.

## Run it locally

```bash
npm run serve
```

Then open http://localhost:5173. Run this from inside this folder.
