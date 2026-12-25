// App shell for offline use: network first, cache as fallback.
const CACHE = "skywash-v4";
const FILES = ["./", "index.html", "styles.css", "logic.js", "puff.js", "paint.js", "app.js", "features.js", "icon.svg", "manifest.webmanifest",
  "fonts/fraunces-latin-full-normal.woff2", "fonts/nunito-latin-wght-normal.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
