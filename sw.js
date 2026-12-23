/* ════════════════════════════════════════════════════════════════════════
   Vivodepot — Service Worker (D43 / U2-ADR-015, Etappe 8)
   ────────────────────────────────────────────────────────────────────────
   Auslieferungs-MECHANIK, KEIN Daten-Pfad. Echte Offline-Fähigkeit der
   gehosteten Mobil-Auslieferung (GitHub Pages).

   HARTE GRENZE:
   • Gecacht wird AUSSCHLIESSLICH die App-Schale: die eine HTML-Datei, das
     Manifest, die Icons (Icons sind inline/data: → reisen mit HTML/Manifest),
     und bei einer Modul-App die Begleitdatei `vorabkonfiguration.js`.
   • NIE gecacht: Depot-Daten, IndexedDB-Inhalte, Templates, Bürger-Inhalte.
     Daten leben getrennt in IndexedDB; der SW berührt IndexedDB NICHT.
   • Kein erfundener Netz-Pfad für Inhalte (ADR-066). Der SW lädt keine Inhalte
     aus dem Netz nach — nur die Schale.
   • Die eine Ausnahme (U2-ADR-097 §1, 09.12.2026): der Versions-Check holt auf
     Knopfdruck die Startseite des eigenen Ursprungs (für die Quelle aus der Marke)
     und genau die eine signierte Fassungsdatei. Siehe fassungHolen unten.

   VERSIONS-BUMP: Cache-Name trägt ein Versions-Suffix. `activate` löscht alle
   alten `vivodepot-shell-*`-Caches → sauberer Schnitt. Ein neuer SW erneuert NUR
   die Schale; IndexedDB bleibt unberührt (Daten liegen außerhalb jedes Caches).
   Schema-Migrationen der Daten laufen separat über IndexedDB-onupgradeneeded.
   ════════════════════════════════════════════════════════════════════════ */
'use strict';

// Cache-Name mit Versions-Suffix. Bei jedem Schalen-Update HOCHZÄHLEN: ohne neuen Namen erreicht eine schon
// installierte App die neue Schale nie (cache-first). Der Suffix läuft mit SCHALEN_STAND in vivodepot.html
// gleich (tests/schalen-stand-sw-lockstep.test.js); was eine Fassung geändert hat, steht dort am SCHALEN_STAND
// und in der Versionsgeschichte des Repositorys.
// v804 (26.09.2026): Demos mit Handsteuerung — die Vorführung schaltet auf Wunsch Schritt für Schritt, auch über die Lese-App.
// v805 (26.09.2026): Listen-Unterfelder folgen beim Herausgeben der Entscheidung der Person — abgewählt bleibt zurück, freigegeben geht mit.
// v894 (03.10.2026): das Gerüst trägt keinen Gestaltungswert — Stylesheet und Werte kommen als Erscheinungsbild-Modul.
const CACHE = 'vivodepot-shell-v1110';

// Die App-Schale. Einzeln & tolerant gecacht (fehlende Einträge brechen den
// Install NICHT — z. B. wenn die Manifest-Entscheidung „inline" lautet und es
// keine separate manifest.webmanifest gibt). Einzige Pflicht: eine Startseite,
// `./` oder `./vivodepot.html` (s. install).
const SCHALE = [
  './',
  './vivodepot.html',
  './manifest.webmanifest',
  /* Modul-App (Weg B, U2-ADR-182): die Begleitdatei mit Sprache, Branding und signierten Modulen gehört zur Schale.
     Der Kern lädt sie beim Booten, bevor ein Service Worker die Seite bedient (Anmeldung erst bei `load`); ohne diesen
     Eintrag fehlte sie nach dem ersten Besuch ohne Netz. Produkte backen die Konfiguration ein und tragen die Datei
     nicht: der Eintrag fällt dort bei der Installation still weg (cache.add(…).catch). Klassenwächter:
     tests/schale-traegt-nachgeladene-dateien.test.js; Probe: tests/e2e/modul-app-vorabkonfiguration-offline.spec.js. */
  './vorabkonfiguration.js',
];

// Die Schalen-Adressen, gegen den Scope aufgelöst: nur diese Adressen legt der fetch-Handler ab.
// Aufgelöst beim ersten Abruf, nicht beim Laden: der Scope steht fest, sobald der Worker Abrufe bekommt.
let _schalenAdressen = null;
function schalenAdressen() {
  if (!_schalenAdressen) {
    const basis = (self.registration && self.registration.scope) || self.location.href;
    _schalenAdressen = new Set(SCHALE.map((s) => new URL(s, basis).href));
  }
  return _schalenAdressen;
}

/* Ohne Startseite kein Install (26.10.2026, Befund SW-INSTALL-OHNE-ZUGANG-LEERT-CACHE): ein Pro-Host liefert `./` und
   `./vivodepot.html` nur mit dem Zugangs-Cookie der Sitzung. Gelang der Install ohne beide, löschte activate die alte
   Schale, und die App startete offline nicht mehr. Jetzt lehnt der Install ab; der alte Worker und seine Schale bleiben,
   und der Browser versucht es bei der nächsten Navigation erneut. Eine der beiden genügt: die Demos tragen
   `vivodepot.html` ohne Datei für `./`. Probe: tests/sw-install-ohne-startseite-behaelt-schale.test.js. */
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SCHALE.map((url) => cache.add(url).catch(() => undefined)));
    const startseite = (await cache.match('./')) || (await cache.match('./vivodepot.html'));
    if (!startseite) throw new Error('Schale ohne Startseite: Install abgelehnt, die bisherige Schale bleibt.');
  })());
  // KEIN automatisches skipWaiting — der Schalen-Wechsel ist ein bewusster Schnitt
  // (kein Datenbruch; IndexedDB bleibt ohnehin unberührt). Aktivierung über activate.
  // U2-ADR-190: die einzige Ausnahme läuft über den `message`-Handler unten, NIE von hier aus.
});

// U2-ADR-190 (2026-09-01) — bedingte Aktivierung: der Worker selbst kennt weder offene Tabs noch
// ungesicherte Änderungen — er gehorcht nur. Die Seite (kennt `_ungespeicherteAenderungen`,
// vivodepot.html) entscheidet, WANN diese Nachricht überhaupt gesendet wird; hier wird sie nur
// noch ausgeführt. Kein anderer Aufrufer als die Seite selbst — nichts im Netz/Cache-Pfad sendet
// diese Nachricht. Berührt weder Cache- noch IndexedDB-Logik.
/* Nur eine Seite der Schale darf das (14.12.2026, Befund SW-SKIP-WAITING-JEDER-CLIENT): die Absenderin muss ein Fenster
   sein, dessen Adresse ohne Anhang eine Schalen-Adresse im Scope ist. Andere Apps im selben Origin, Worker und fremde
   Pfade aktivieren keine wartende Schale. Probe: tests/sw-skip-waiting-nur-von-der-schale.test.js. Dieselbe Bindung trägt
   FASSUNG_PRUEFEN (U2-ADR-097 §1): den Abruf am CSP der Seite vorbei löst nur eine Seite der Schale aus (tests/fassungspruefung.test.js). */
function istSchalenSeite(quelle) {
  if (!quelle || quelle.type !== 'window' || typeof quelle.url !== 'string') return false;
  let u;
  try { u = new URL(quelle.url); } catch (_) { return false; }
  return u.origin === self.location.origin && schalenAdressen().has(u.origin + u.pathname);
}
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING' && istSchalenSeite(e.source)) self.skipWaiting();
  if (e.data && e.data.type === 'FASSUNG_PRUEFEN' && e.ports && e.ports[0] && istSchalenSeite(e.source)) e.waitUntil(fassungHolen(e.ports[0]));
});

/* Versions-Check (U2-ADR-097 §1, die eine Ausnahme der gehosteten Fassung; 09.12.2026). Die Nachricht der Seite trägt KEINE
   Adresse (Einwand Krypto 09.12.: der Worker unterliegt nicht der CSP der Seite; holte er jede genannte Adresse, könnte jedes
   Skript im Ursprung Daten hinausschicken). Der Worker bestimmt die Quelle selbst: aus der Bau-Region AB_WERK_BRANDING_PRODUKT
   der Startseite, frisch vom eigenen Server geholt (nie aus dem Cache, den die Seite beschreiben kann), also aus derselben Marke,
   aus der die Seite ihr Branding hat. Feste Form: https, ohne
   Anmeldedaten, ohne Abfrage, ohne Fragment. Er holt genau diese eine Datei und gibt ihren Text zurück; er urteilt nicht (die
   Signatur prüft allein die Seite, fassungJwsPruefen in vivodepot.html). Nur GET, ohne Anmeldedaten, Referrer, Ablage und
   Weiterleitung. Über FASSUNG_MAX_BYTES wird verworfen, nicht abgeschnitten; gelesen wird stückweise und bei Überlauf
   abgebrochen. Probe: tests/fassungspruefung.test.js. */
const FASSUNG_MAX_BYTES = 4096;
const FASSUNG_QUELLE_MAX_LAENGE = 300;
const MARKE_BEGINN = '/* AB_WERK_BRANDING_PRODUKT:BEGIN */';
const MARKE_ENDE = '/* AB_WERK_BRANDING_PRODUKT:END */';
// Die feste Form der Fassungsquelle: https, Host in Kleinschrift, ein Pfad, ohne Anmeldedaten, Abfrage und Fragment, und schon in
// der Form, die URL selbst schreibt. Gleichlautend in der Seite (_fassungsquelleForm in vivodepot.html).
const FASSUNGSQUELLE_MUSTER = /^https:\/\/[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+\/[^\s"'<>?#\\]*$/;
function fassungsquelleForm(a) {
  if (typeof a !== 'string' || a.length > FASSUNG_QUELLE_MAX_LAENGE || !FASSUNGSQUELLE_MUSTER.test(a)) return null;
  try { const normal = new URL(a).href; return normal === a ? a : null; } catch (_) { return null; }
}
// Die Quelle aus der Startseite des eigenen Ursprungs, frisch vom Server (Einwand Krypto 09.12., zweite Runde): NICHT aus dem
// Cache — Cache Storage gehört dem Ursprung, jedes Skript der Seite könnte dort eine Startseite mit fremder Quelle ablegen. Nie
// aus der Nachricht. Ohne Netz gibt es keinen Check; die Fassungsdatei braucht ohnehin das Netz. Gelesen wird stückweise bis zum
// Ende der Bau-Region, dann abgebrochen (die Startseite ist groß, die Region steht vorn).
const STARTSEITE_MAX_BYTES = 32 * 1024 * 1024;
async function fassungsquelleAusStartseite() {
  try {
    const basis = (self.registration && self.registration.scope) || self.location.href;
    const seiteUrl = new URL('./', basis);
    if (seiteUrl.origin !== self.location.origin) return null;
    const r = await fetch(seiteUrl.href, { method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error' });
    if (!r || !r.ok) return null;
    let html = '';
    if (r.body && typeof r.body.getReader === 'function') {
      const leser = r.body.getReader();
      const dekoder = new TextDecoder();
      let summe = 0;
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        summe += value.length;
        html += dekoder.decode(value, { stream: true });
        const b = html.indexOf(MARKE_BEGINN);
        if ((b >= 0 && html.indexOf(MARKE_ENDE, b) >= 0) || summe > STARTSEITE_MAX_BYTES) { try { await leser.cancel(); } catch (_) { /* egal */ } break; }
      }
    } else {
      html = await r.text();
    }
    const b = html.indexOf(MARKE_BEGINN);
    const z = b < 0 ? -1 : html.indexOf(MARKE_ENDE, b);
    if (b < 0 || z < 0) return null;
    const m = /^\s*const AB_WERK_BRANDING_PRODUKT = ([\s\S]*);\s*$/.exec(html.slice(b + MARKE_BEGINN.length, z));
    if (!m) return null;
    const marke = JSON.parse(m[1]);
    return (marke && typeof marke === 'object') ? fassungsquelleForm(marke.fassungsquelle) : null;
  } catch (_) { return null; }
}
async function fassungHolen(port) {
  const antwort = (ok, text) => { try { port.postMessage(ok ? { ok: true, text } : { ok: false }); } catch (_) { /* Seite weg */ } };
  try {
    const quelle = await fassungsquelleAusStartseite();
    if (!quelle) return antwort(false);
    const url = new URL(quelle);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return antwort(false);
    const abbruch = typeof AbortController === 'function' ? new AbortController() : null;
    const uhr = abbruch ? setTimeout(() => abbruch.abort(), 10000) : null;
    try {
      const r = await fetch(url.href, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        redirect: 'error', mode: 'cors', signal: abbruch ? abbruch.signal : undefined });
      if (!r || !r.ok) return antwort(false);
      const laenge = Number(r.headers && r.headers.get ? r.headers.get('content-length') : NaN);
      if (laenge > FASSUNG_MAX_BYTES) return antwort(false);
      let bytes;
      if (r.body && typeof r.body.getReader === 'function') {
        const leser = r.body.getReader();
        const teile = [];
        let summe = 0;
        for (;;) {
          const { done, value } = await leser.read();
          if (done) break;
          summe += value.length;
          if (summe > FASSUNG_MAX_BYTES) { try { await leser.cancel(); } catch (_) { /* egal */ } if (abbruch) abbruch.abort(); return antwort(false); }
          teile.push(value);
        }
        bytes = new Uint8Array(summe);
        let pos = 0;
        for (const t of teile) { bytes.set(t, pos); pos += t.length; }
      } else {
        bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > FASSUNG_MAX_BYTES) return antwort(false);
      }
      return antwort(true, new TextDecoder().decode(bytes));
    } finally { if (uhr) clearTimeout(uhr); }
  } catch (_) { return antwort(false); }
}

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

/* „Anwendung als Datei erhalten“ (12.10.2026): der Schalter `?datei=1` gehört dem Dienst. Er liefert
   die geltende Fassung als Anhang, mit der Fassung im Dateinamen. Der Service Worker antwortet darauf
   NICHT: er legt die Antwort nicht ab, gibt keine frühere zurück und setzt ohne Netz nicht die
   gespeicherte Schale an ihre Stelle. Sonst trüge eine abgelegte Fassung den Namen der geltenden.
   Probe: tests/e2e/anwendung-als-datei-immer-vom-dienst.spec.js. */
function istAnwendungAlsDatei(url) {
  return url.searchParams.get('datei') === '1';
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // nur GET (Schale)
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;        // NIE fremde Origins
  if (istAnwendungAlsDatei(url)) return;                  // „Anwendung als Datei“: immer der Dienst, s. u.

  /* Navigation ohne Abfrageteil (14.10.2026, Befund SW-NAVIGATION-MIT-ANHANG-VERFEHLT-SPEICHER): eine abgelegte App startet
     oft mit dem Anhang ihrer ersten Adresse (`?von=…`). Mit dem vollen Vergleich fand sie die Schale nach jedem Release
     nicht, ging als Seitenabruf an den Dienst und zählte dort erneut als Download. Für Navigationen zählt darum nur der
     Pfad, beim Nachschlagen wie beim Ablegen; alle anderen Anfragen vergleichen weiter die volle Adresse. Der erste Besuch
     geht ohnehin ans Netz (noch kein Service Worker) und behält seinen Anhang. Wächter:
     tests/sw-navigation-ohne-anhang.test.js; Probe: tests/e2e/sw-navigation-ohne-anhang.spec.js. */
  const istNavigation = req.mode === 'navigate';
  const ablageSchluessel = istNavigation ? url.origin + url.pathname : req;

  /* Schale ist nur, was in SCHALE steht, als volle Adresse im Scope (23.11.2026, Befund SW-SCHALE-GRENZE-OFFEN). Bis
     v1071 entschied ein Suffixvergleich: für './' blieb der leere Text, auf den jeder Pfad endet, und dazu galt jede
     Navigation als Schale. So wurde jede gleichursprüngliche Antwort abgelegt und danach aus dem Speicher bedient. Eine
     Navigation zählt nur mit ihrem Pfad (s. o.), jede andere Anfrage mit der vollen Adresse. Das Ablegen hängt über
     waitUntil am Ereignis, damit der Worker nicht vor dem Schreiben endet. Probe: tests/sw-schale-grenze.test.js. */
  const istSchale = schalenAdressen().has(istNavigation ? url.origin + url.pathname : url.href);
  let ablage = Promise.resolve();

  const antwort = (async () => {
    // Cache-first für die Schale.
    const cached = await caches.match(req, istNavigation ? { ignoreSearch: true } : undefined);
    if (cached) return cached;
    try {
      const net = await fetch(req);
      // KEIN Daten-Caching — IndexedDB ist strikt getrennt und wird nie berührt.
      if (net && net.ok && istSchale) {
        const kopie = net.clone();
        ablage = caches.open(CACHE).then((cache) => cache.put(ablageSchluessel, kopie));
      }
      return net;
    } catch (err) {
      /* Offline + nicht im Cache: die Schale nur für eine Navigation auf die Schale selbst (14.12.2026, Launch-Liste
         „sw.js /lesen/ offline“). Bis dahin bekam JEDE Navigation im Scope ohne Netz die Produktschale, auch /lesen/
         (die Lese-App) und jede andere Seite: die Person sah die Anwendung statt der verlangten Seite. Jetzt bleibt es bei
         der Fehlermeldung des Browsers. Probe: tests/sw-schale-grenze.test.js [SW·Offline nur Schale]. */
      if (istNavigation && istSchale) {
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
