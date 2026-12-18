/* ════════════════════════════════════════════════════════════════════════
   Vivodepot — Service Worker (D43 / U2-ADR-015, Etappe 8) — PAGES-AUSLIEFERUNG
   ────────────────────────────────────────────────────────────────────────
   Auslieferungs-MECHANIK, KEIN Daten-Pfad. Echte Offline-Fähigkeit der
   gehosteten Mobil-Auslieferung (GitHub Pages).

   Diese Fassung liegt im Pages-Bundle (pages/) NEBEN der ausgelieferten
   vivodepot.html. Sie ist identisch in Logik zur Repo-Wurzel-sw.js und adressiert
   die Schale unter demselben Dateinamen `vivodepot.html` (U2-ADR-020, Weg 1: die
   Datei ist selbst der Pages-Einstieg, KEINE index.html-Kopie). Alle Pfade sind
   RELATIV → das Bundle funktioniert an jedem Unterpfad (z. B. https://<org>.github.io/<repo>/),
   ohne dass Scope oder Verweise angefasst werden müssen.

   HARTE GRENZE:
   • Gecacht wird AUSSCHLIESSLICH die App-Schale: die eine HTML-Datei (vivodepot.html),
     das Manifest, die Icons (Icons sind inline/data: → reisen mit HTML/Manifest).
   • NIE gecacht: Depot-Daten, IndexedDB-Inhalte, Templates, Bürger-Inhalte.
     Daten leben getrennt in IndexedDB; der SW berührt IndexedDB NICHT.
   • Kein erfundener Netz-Pfad für Inhalte (ADR-066). Der SW lädt keine Inhalte
     aus dem Netz nach — nur die Schale.

   VERSIONS-BUMP: Cache-Name trägt ein Versions-Suffix. `activate` löscht alle
   alten `vivodepot-shell-*`-Caches → sauberer Schnitt. Ein neuer SW erneuert NUR
   die Schale; IndexedDB bleibt unberührt (Daten liegen außerhalb jedes Caches).
   Schema-Migrationen der Daten laufen separat über IndexedDB-onupgradeneeded.
   ════════════════════════════════════════════════════════════════════════ */
'use strict';

// Cache-Name mit Versions-Suffix. Bei Schalen-Update HOCHZÄHLEN (v1 → v2 …).
// v3 (U2-ADR-024): Schalen-Schnitt für U2-ADR-021/022/023 + Sammel-Fix-Cluster. Diese pages/-Kopie
// ist mit der Wurzel-`sw.js` (Auslieferungsquelle) bewusst byte-logik-gleich zu halten.
// v4 (2026-07-03): a11y-Schnitt (aria-label-Felder, vertiefter Topbar-Kontrast) + RC-Sammelstand (s. Wurzel-sw.js).
// v5 (2026-07-04): Schema 24 (U2-ADR-045) — autoritative Original-Ablage + fhir-lab-Import (s. Wurzel-sw.js).
// v6 (2026-07-05): Schema 26 (U2-ADR-050/051) + iOS/Desktop-Test-Runde (U2-ADR-052/053/054) — RC-Blocker
// „SW-Cache-Bump" (v1-RC-DoD §2). Byte-logik-gleich zur Wurzel-sw.js zu halten.
// v7 (2026-07-05): „Ganzes Depot" in beide Türen (U2-ADR-058, 4a §4) — Gesamt-Exporte in „Daten herausgeben".
// v8 (2026-07-05): Chooser-Bündel (U2-ADR-059) — Fachpfad-Schnitt, Notfall-Stelle, Karte/QR raus aus „Ganzes Depot".
const CACHE = 'vivodepot-shell-v8';

// Die App-Schale. Einzeln & tolerant gecacht (fehlende Einträge brechen den
// Install NICHT; einzige Pflicht: eine Startseite, s. install). Pages liefert vivodepot.html aus (U2-ADR-020, Weg 1); './' wird
// zusätzlich vorgehalten, damit ein Verzeichnis-Aufruf die Schale aus dem Cache bekommt.
const SCHALE = [
  './',
  './vivodepot.html',
  './manifest.webmanifest',
];

// Die Schalen-Adressen, gegen den Scope aufgelöst: nur diese Adressen legt der fetch-Handler ab (logik-gleich zur Wurzel-sw.js,
// Befund SW-SCHALE-GRENZE-OFFEN, 23.11.2026; Probe: tests/sw-schale-grenze.test.js).
// Aufgelöst beim ersten Abruf, nicht beim Laden: der Scope steht fest, sobald der Worker Abrufe bekommt.
let _schalenAdressen = null;
function schalenAdressen() {
  if (!_schalenAdressen) {
    const basis = (self.registration && self.registration.scope) || self.location.href;
    _schalenAdressen = new Set(SCHALE.map((s) => new URL(s, basis).href));
  }
  return _schalenAdressen;
}

/* Ohne Startseite kein Install (30.10.2026, Befund SW-INSTALL-OHNE-ZUGANG-LEERT-CACHE), logik-gleich zur Wurzel-sw.js: lehnt der
   Install ab, bleiben der alte Worker und seine Schale. Eine der beiden Startseiten genügt. Probe:
   tests/sw-install-ohne-startseite-behaelt-schale.test.js. */
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SCHALE.map((url) => cache.add(url).catch(() => undefined)));
    const startseite = (await cache.match('./')) || (await cache.match('./vivodepot.html'));
    if (!startseite) throw new Error('Schale ohne Startseite: Install abgelehnt, die bisherige Schale bleibt.');
  })());
  // KEIN automatisches skipWaiting — der Schalen-Wechsel ist ein bewusster Schnitt
  // (kein Datenbruch; IndexedDB bleibt ohnehin unberührt). Aktivierung über activate.
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const namen = await caches.keys();
    await Promise.all(
      namen
        .filter((n) => n !== CACHE && n.indexOf('vivodepot-shell-') === 0)
        .map((n) => caches.delete(n))   // alte Schalen-Versionen sauber entfernen
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // nur GET (Schale)
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;        // NIE fremde Origins

  // Schale ist nur, was in SCHALE steht: eine Navigation mit ihrem Pfad, jede andere Anfrage mit der vollen Adresse.
  const istSchale = schalenAdressen().has(req.mode === 'navigate' ? url.origin + url.pathname : url.href);
  let ablage = Promise.resolve();

  const antwort = (async () => {
    // Cache-first für die Schale.
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const net = await fetch(req);
      // KEIN Daten-Caching — IndexedDB ist strikt getrennt und wird nie berührt.
      if (net && net.ok && istSchale) {
        const kopie = net.clone();
        ablage = caches.open(CACHE).then((cache) => cache.put(req, kopie));
      }
      return net;
    } catch (err) {
      /* Offline + nicht im Cache: die Schale nur für eine Navigation auf die Schale selbst (14.12.2026, Launch-Liste
         „sw.js /lesen/ offline“). Bis dahin bekam JEDE Navigation im Scope ohne Netz die Produktschale, auch /lesen/
         (die Lese-App) und jede andere Seite: die Person sah die Anwendung statt der verlangten Seite. Jetzt bleibt es bei
         der Fehlermeldung des Browsers. Probe: tests/sw-schale-grenze.test.js [SW·Offline nur Schale]. */
      if (req.mode === 'navigate' && istSchale) {
        const schale = (await caches.match('./vivodepot.html'))
                    || (await caches.match('./'));
        if (schale) return schale;
      }
      throw err;
    }
  })();
  e.respondWith(antwort);
  e.waitUntil(antwort.then(() => ablage, () => undefined));
});
