// Caches the app's own files so it opens fast and works offline.
// Bump VERSION whenever you change any file, so phones pick up the update.
const VERSION = 'dayline-v49';
const FILES = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/config.js',
  './js/dates.js',
  './js/scoring.js',
  './js/store.js',
  './js/store-local.js',
  './js/store-supabase.js',
  './js/store-offline.js',
  './js/widget.js',
  './js/notify.js',
  './js/settings.js',
  './js/quotes.js',
  './js/motion.js',
  './js/morph.js',
  './js/updater.js',
  './js/chart.js',
  './js/timer.js',
  './js/theme.js',
  './js/habit-look.js',
  './js/gym.js',
  './js/pomodoro.js',
  './js/flipclock.js',
  './js/priority.js',
  './js/roadmap.js',
  './js/namaz.js',
  './js/notes.js',
  './js/taskinfo.js',
  './js/whatsnew.js',
  './js/reels.js',
  './js/version.js',
  './js/vision.js',
  './js/vision/render.js',
  './js/vision/data.js',
  './vision/fonts.css',
  './js/vendor/supabase.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Only handle our own files. Supabase, fonts and the CDN go straight to the network.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network first, so updates show up right away; fall back to the cache offline.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./index.html')))
  );
});
