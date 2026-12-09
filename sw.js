/* Bite Book offline cache (service worker).
   On install it saves a copy of every app file and lake map on the phone; after that the app opens
   from that copy, with or without signal. build-app.ps1 changes VERSION on every build, which makes
   the phone fetch the new files once and drop the old copy. Your catches are not in here: they live
   in the app's own storage (IndexedDB) and are never touched by an update. */
const VERSION = "2026.12.09-1603";
const CACHE = "bitebook-" + VERSION;
const FILES = [
  "./", "index.html", "app.css", "app.js", "manifest.webmanifest",
  "data/lakes.json", "data/tackle-seed.json",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  // realistic fish pictures (2026-12-09), used in both looks
  ...["walleye", "yellow-perch", "black-crappie", "bluegill", "northern-pike", "largemouth-bass", "smallmouth-bass", "pumpkinseed",
      "muskellunge", "tiger-muskie", "lake-trout", "brook-trout", "rock-bass", "white-bass", "channel-catfish"].map(f => "fish/" + f + ".png")
];
const FONTS = "bitebook-fonts"; // Google Fonts, cached the first time they load so the look survives offline

self.addEventListener("install", e => {
  // cache:"reload" skips the browser's own HTTP cache, so a new version never mixes in stale files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("bitebook-") && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // app files: phone copy first (instant, works offline), network only for anything not cached
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
