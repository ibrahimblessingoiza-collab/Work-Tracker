/* ZDM Tracker service worker: offline app shell + notification clicks.
   Bump CACHE when you upload a new index.html so phones pick up the update. */
const CACHE = "zdm-tracker-v18";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./badge-96.png", "./sc-task.png", "./sc-spend.png", "./sc-note.png", "./sc-habit.png"];

self.addEventListener("install", e => {
  // Cache each file on its own, so one missing file can never stop the app from installing.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept Firebase sign-in or database traffic.
  if (url.hostname.endsWith("googleapis.com") && !url.hostname.startsWith("fonts.")) return;

  // The page itself: network first so updates show, cached copy when offline.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); return res;
    }).catch(() => caches.match("./index.html")));
    return;
  }

  // Own files, Firebase SDK scripts and Google Fonts: cache first, refresh in the background.
  const cacheable = url.origin === location.origin || url.hostname === "www.gstatic.com" || url.hostname.startsWith("fonts.");
  if (!cacheable) return;
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => {
      if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});

// Tapping a reminder opens (or focuses) the tracker.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const tag = e.notification.tag || "";
  const target = tag === "zdm-weekly" ? "./#report" : tag === "zdm-mweekly" || tag === "zdm-month" ? "./#m-report" : tag === "zdm-money" ? "./#m-today" : tag === "zdm-content" ? "./#c-today" : tag === "zdm-habit" ? "./#habits" : tag === "zdm-skills" ? "./#s-plan" : tag === "zdm-mplan" ? "./#m-plan" : "./#dashboard";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(wins => {
    for (const w of wins) { if ("focus" in w) { w.navigate && w.navigate(target).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(target);
  }));
});
