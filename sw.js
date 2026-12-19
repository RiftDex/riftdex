// Service worker Riftdex : le site s'ouvre hors ligne. Seuls le code et les données sont gardés en cache,
// jamais les images des cartes (elles restent chargées depuis les serveurs officiels).
const VERSION = "riftdex-v3";
const COQUILLE = ["./", "./index.html", "./manifest.webmanifest", "./assets/style.css", "./assets/config.js", "./assets/compte.js", "./assets/app.js", "./assets/booster3d.js",
  "./assets/vendor/three.min.js", "./data/data.js", "./data/historique.js", "./assets/icones/icone-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(COQUILLE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// Même origine uniquement : réseau d'abord (prix à jour), cache si hors ligne.
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copie = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html"))));
});
