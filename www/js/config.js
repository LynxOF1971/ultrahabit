// Fill these in after creating your Supabase project (see README.md).
// Supabase → Project Settings → API.
// Leave them empty to run in demo mode: everything is saved in this browser only.
// The anon key is meant to be public; row level security in supabase/schema.sql protects the data.
export const config = {
  SUPABASE_URL: 'https://isxpsbqulrbgrfejxrll.supabase.co',
  SUPABASE_ANON_KEY:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzeHBzYnF1bHJiZ3JmZWp4cmxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NDM5NDMsImV4cCI6MjExMTUxOTk0M30.9OpDZmu4CjPjcwOKq2LPaqoSYlhxKX_jOCjhc42ARLE',
  // Usernames are turned into a login email behind the scenes: <username>@<EMAIL_DOMAIN>.
  // No email is ever sent. Only change this before anyone has signed up.
  EMAIL_DOMAIN: 'users.dayline.app',
  // Where Android visitors download the app. Always points at the newest GitHub Release.
  ANDROID_APK_URL: 'https://github.com/LynxOF1971/ultrahabit/releases/latest/download/UltraHabit.apk',
  // App updates. The Android app reads this small file from the website (GitHub Pages)
  // and downloads new versions from the repo's GitHub Releases. scripts/release.mjs keeps it current.
  UPDATES_URL: 'https://lynxof1971.github.io/ultrahabit/updates.json',
  UPDATE_FILES: 'https://github.com/LynxOF1971/ultrahabit/releases/download/',
};
