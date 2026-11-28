// Minimal service worker. Its only job is to make the app installable as a
// PWA (a home-screen / desktop app icon). It intentionally does NOT cache
// anything: this app always needs a live connection to the workshop's data,
// so serving stale data offline would be actively misleading.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // No-op: let the browser handle every request normally.
});
