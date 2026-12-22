// Service worker Riftdex : le site s'ouvre hors ligne. Seuls le code et les données sont gardés en cache,
// jamais les images des cartes (elles restent chargées depuis les serveurs officiels).
const VERSION = "riftdex-v4";
const COQUILLE = ["./", "./index.html", "./manifest.webmanifest", "./assets/style.css", "./assets/app.js", "./assets/app.en.js", "./assets/booster3d.js",
  "./assets/vendor/three.min.js", "./data/data.js", "./data/historique.js", "./assets/icones/icone-192.png"];
// Le code est appelé avec un numéro de version (?v=…) : on range et on cherche sans lui, pour n'en garder qu'un exemplaire.
const cle = (url) => { const u = new URL(url); u.search = ""; u.hash = ""; return u.href; };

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
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put(cle(e.request.url), copie))); }
    return r;
  }).catch(async () => (await caches.match(cle(e.request.url)))
    || (e.request.mode === "navigate" && await caches.match("./index.html")) || Response.error()));
});
