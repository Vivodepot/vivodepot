/* Befund F4 (22.09.2026, HOCH, vor v1): der Eingangsweg fing jeden Fehler in booteEingang() dreifach
   ab und endete als weiße Seite ohne Meldung — die Bürgerin konnte nicht einmal berichten, was sie
   nicht sah. Zuschnitt ausdrücklich klein: NICHT die Fehlerbehandlung umbauen (der Retry bleibt), nur
   an die Stelle des letzten stillen catch() eine sichtbare Meldung setzen. Die Meldung behauptet
   nichts, was sie nicht weiß — kein erfundener Grund, kein "Ihr Depot ist beschädigt". Bewusst OHNE
   STRINGS/escapeHTML UND ohne einen neuen Zeichenketten-Satz im Skript: beides kann Teil der Ursache
   sein (34.6, offener Befund, wartet; W0-Gerüstwächter, eimer.satz, „nie eine Ausnahme" — ein
   Sprachmodul-Satz hier wäre dieselbe Klasse, die S8 aus dem Gerüst genommen hat). Der Text steht
   stattdessen als STATISCHES Markup außerhalb jedes <script>-Blocks (Anker `#eingang-fehler-hinweis`
   direkt neben `<noscript>`, gleiches Prinzip: da, bevor irgendein Modul gelesen werden könnte),
   verborgen per `hidden`; diese Funktion entfernt nur das Attribut. */
function _eingangsFehlerAnzeigen(e) {
  try { console.error('[Eingang]', e); } catch (_) {}
  try {
    var el = typeof document !== 'undefined' && document.getElementById && document.getElementById('eingang-fehler-hinweis');
    if (el) { el.hidden = false; if (!el.textContent && e) el.textContent = String(e.message || e); }   // ohne Sprachmodul ist der Platz leer: dann steht der Fehler selbst da
  } catch (_) {}
}
function booteEingang() {
  try { _startGeruestMerken(); } catch (_) {}   // vor jedem Depot: der Stand, auf den die Sperre zurückstellt
  /* U2-ADR-182 Task 3: die Vor-Depot-Konfiguration (Sprache/Branding) läuft NEBENHER — das Nachladen von
     vorabkonfiguration.js über ein <script>-Element (_vorDepotSkriptLaden, kein fetch()) ist asynchron und darf den ersten Render nicht blockieren (fire-and-forget, wie
     internSpeicherProbeStarten). Trifft die Antwort erst NACH dem ersten Frame ein, wird der
     Willkommensschirm einmal erneut gerendert, damit Sprache/Branding sichtbar werden — NUR
     wenn noch kein Depot offen ist (`!data`), sonst überschriebe ein spätes Vor-Depot-Ergebnis
     einen inzwischen echt geöffneten Bildschirm. */
  try {
    vorDepotKonfigurationAnwenden().then(() => {
      try {
        if (!data) {
          // U2-ADR-224 — kein renderWelcome() mehr, wenn der interne Boot-Weg
          // (booteInternenStandVielleicht) bereits den Passwort-Eintritt zeigt: `#co-pw`
          // existiert dann schon, obwohl `data` noch leer ist (erst nach Passwort-Eingabe
          // wird entschlüsselt). Ohne diese Bedingung überschrieb dieser Zweig den gerade
          // gezeigten Eintritt mit dem leeren Welcome-Screen, sobald er selbst schneller
          // auflöste (z. B. schneller 404 auf `vorabkonfiguration.js` — Befund 02.09.2026,
          // s. ADR: Zeitachse, keine erzwungene Reihenfolge, kein zusätzliches `await`).
          // KOPPLUNG: hängt an der ID `co-pw` — wird sie umbenannt, muss diese Zeile UND
          // der Rot-Beweis (Browser-Probe zur Boot-Absicherung, dieselbe
          // ID) zusammen nachgezogen werden, sonst greift die Absicherung lautlos nicht mehr.
          if (!document.getElementById('co-pw') && typeof renderWelcome === 'function') renderWelcome();
          return;
        }
        // U2-ADR-182 Nachtrag (28.08.2026, xShare): ein spät eingetroffenes
        // Vor-Depot-Ergebnis darf die bereits sichtbaren DATEN nicht überschreiben (s. o.,
        // darum kein renderContent() hier — ein Re-Render mitten in einer Eingabe risse sie weg).
        // Sidebar/Kopfzeile tragen aber keine Eingabe, nur Sprache/Branding-Chrome — ohne diesen
        // Nachtrag blieben sie für den Rest der Sitzung im Ausgangszustand (meist Deutsch)
        // hängen, obwohl STRINGS/SEKTOREN längst aktualisiert sind (Bürgerin war schneller im
        // Depot als das Vor-Depot-Skript im Laden).
        if (typeof renderSidebar === 'function') renderSidebar();
        if (typeof renderTopbar === 'function') renderTopbar();
      } catch (_) {}
    }).catch(() => {});
  } catch (_) {}
  // Vorführung: kein Datei-Pfad, kein interner Stand, keine Anfrage aus der Adresse.
  if (vorfuehrungGebacken()) { try { vorfuehrungStarten(); } catch (e) { console.error('vorfuehrung-start', e); } return; }
  let dateiPfad = false;
  try {
    const suche = (window.location && window.location.search) || '';
    if (/[?&]datei\b/.test(suche)) { renderCryptoOverlay(); dateiPfad = true; }   // URL-Marker → Lage B (Datei-Auswahl)
    else renderWelcome();                                   // Kalt-Start → immer Lage A
  } catch (e) { try { renderWelcome(); } catch (e2) { _eingangsFehlerAnzeigen(e2); } }
  // Kein ausdrücklicher Datei-Pfad → prüfen, ob ein interner Stand zum Laden bereitliegt (gehostet).
  if (!dateiPfad) { try { booteInternenStandVielleicht(); } catch (_) {} }
  /* Kette, Auftrag 7, Züge 6 und 7: trägt die Adresse eine Anfrage (`#anfrage=…`), führt sie
     an denselben Ort wie Datei und QR — und bei einem Menschen ohne Depot IN eins hinein. */
  try { anfrageAusAdresseVielleicht().catch(() => {}); } catch (_) {}
  // Nachtrag (Gesamtumbau 08.08.2026, Zug 2): echte Funktionsprobe nebenher, blockiert nichts oben.
  try { internSpeicherProbeStarten(); } catch (_) {}
  // File-Handling-API: nur in der installierten PWA (Chromium) vorhanden. Bequemer Auto-Pfad
  // nach Lage B, wenn der Nutzer eine .vivodepot-Datei „mit Vivodepot öffnen" lässt.
  try {
    if (typeof window !== 'undefined' && 'launchQueue' in window && window.launchQueue && window.launchQueue.setConsumer) {
      window.launchQueue.setConsumer(async (params) => {
        if (!(params && params.files && params.files.length)) return;
        const handle = params.files[0];
        let file = null;
        // A8: eine Datei, die sich nicht lesen lässt, endet mit einer Meldung statt in einem leeren catch.
        try { file = await handle.getFile(); } catch (e) {
          try { dateiOeffnenMitUebergeben(dateiOeffnenMitPruefen(handle, e || true), () => {}); } catch (_) {}
          return;
        }
        try {
          dateiOeffnenMitUebergeben(dateiOeffnenMitPruefen(file), () => {
            const zeigen = () => {
              renderCryptoOverlay(file);                     // Lage B mit vorbelegter Datei
              _cryptoHandle = handle;                        // U2-ADR-463: gesichert wird in dieselbe Datei
            };
            // Befund (01.10.2026): bei offenem Depot lag der Öffnen-Schirm HINTER der App — launch_handler holte die
            // Sitzung nach vorn, zu sehen war nichts. Erst der gewöhnliche Rückweg (mit Schließen-Warnung), dann der Schirm.
            if (_appBereitsBetreten || data) geheZuZuhause(zeigen); else zeigen();
          });
        } catch (_) { /* defensiv — kein Eintritts-Bruch */ }
      });
    }
  } catch (_) { /* launchQueue nicht verfügbar — Fallbacks greifen */ }
  // Drag-&-Drop einer Depot-Datei aufs Overlay → Lage B mit vorbelegter Datei. A8: eine andere Datei wird nicht still
  // übergangen; die Person liest, dass das keine Depot-Datei ist.
  try {
    const ov = document.getElementById('overlay');
    if (ov && ov.addEventListener) {
      ov.addEventListener('dragover', (e) => { try { e.preventDefault(); } catch (_) {} });
      ov.addEventListener('drop', (e) => {
        try {
          e.preventDefault();
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (!f) return;
          const zeigen = () => renderCryptoOverlay(f);
          // A8: eine Datei mit anderer Endung wird genannt, nicht still übergangen.
          dateiOeffnenMitUebergeben(dateiOeffnenMitPruefen(f), zeigen);
        } catch (_) { /* defensiv */ }
      });
    }
  } catch (_) { /* kein DOM-DnD — Fallbacks greifen */ }
}
booteEingang();
// 1E Basistemplate-Signatur (U2-ADR-040): die statischen Basistemplates einmal gegen den TA-Anker
// prüfen, Ergebnis cachen (_gepruefteBasisVorlagen). Fire-and-forget — der Dokument-Panel rendert erst
// Sektoren später; in Schritt 1 ohnehin tolerant (zeigt alle). Kein Depot-Bezug. Verhalten UNVERÄNDERT
// (weiterhin nicht abgewartet, ein Fehler bleibt weiterhin verschluckt) — `_basisVorlagenBootPromise`
// hält nur die REFERENZ fest, damit eine Probe deterministisch auf den echten Abschluss warten kann,
// statt eine Zeitgrenze zu raten (A352-Stolperdraht, tests/anker-und-certs-echte-kette.test.js: eine
// feste Wartezeit hielt unter Last nicht, `await V._basisVorlagenBootPromise` schon).
let _basisVorlagenBootPromise = null;
try { _basisVorlagenBootPromise = basisVorlagenVerifizieren().then((r) => { try { _basisAblaufBannerVielleicht(); } catch (_) {} return r; }).catch(() => {}); } catch (_) {}
try { _rechtsraumGeruestModulBooten().catch(() => {}); } catch (_) {}

/* ── D43 / U2-ADR-015 — Etappe 8: Service-Worker-Registrierung ──────────────
   Capability-detektiert (nie UA-Sniffing, Auflage 5): nur wenn Service Worker
   verfügbar UND nicht file:// (Desktop-Datei-Modus bleibt voll arbeitsfähig OHNE
   SW). Der SW (sw.js) cached NUR die App-Schale, NIE Daten (Daten leben in
   IndexedDB, getrennt). Best-effort, nie blockierend; registriert nach `load`,
   damit der erste Render nicht wartet. */
// Reine Gating-Entscheidung (testbar): SW nur gehostet, nie file://, nur wenn
// navigator.serviceWorker.register tatsächlich existiert, und nur wenn DIESER Dateisatz
// überhaupt ein sw.js mitbringt (Auftrag 12.09.2026 — s. Kommentar an der
// AB_WERK_SERVICE_WORKER_VORHANDEN-Region oben: `false` heißt „kein sw.js im Dateisatz",
// `null`/`true`/fehlende Region heißt „alter Weg gilt", unverändert für jede gehostete Fassung).
function _swRegistrierenErlaubt() {
  try {
    if (typeof window !== 'undefined' && window.__abWerkServiceWorkerVorhanden === false) return false;
    if (!hatServiceWorker() || _istDateiHerkunft()) return false;       // nur gehostet, nie file://
    return !!(navigator.serviceWorker && typeof navigator.serviceWorker.register === 'function');
  } catch (_) { return false; }
}
// Service-Worker-Update (16.07.2026): Stufe 1 (aktiv auf sw.js-Änderung prüfen,
// wenn die Seite wieder Fokus bekommt — sonst kann der Browser lange am HTTP-Cache der sw.js-
// Datei selbst hängen bleiben). Stufe 2 (Hinweis-Banner bei controllerchange) ist mit U2-ADR-190
// (01.09.2026) ZURÜCKGEBAUT — Produktentscheidung: automatische Aktualisierung, KEIN
// ungefragter Hinweis über Versionen/Neuladen an jemanden, der nur ihr Depot öffnen wollte, auch
// nicht nachträglich. Stufe 3 (skipWaiting) ist damit nicht mehr pauschal AUS, sondern PRÄZISE an
// `_ungespeicherteAenderungen === 0` gebunden (Begründung an `_swAktivierenWennMoeglich` unten).
// U2-ADR-190 (01.09.2026) — genaue statt pauschale Anwendung von U2-ADR-015 Etappe 8: ein
// wartender Worker (`reg.waiting`) wird NUR aktiviert, wenn `_ungespeicherteAenderungen === 0` —
// derselbe Zähler, der Politik A/U2-ADR-103 trägt, empirisch belegt (der Feld-Autosave faltet nur
// ins RAM; er bleibt bei blosser Eingabe verlässlich über null). Steht er darüber, wird NICHT
// umgeschaltet — sondern still gewartet: markiereGespeichert() stößt denselben Check beim
// nächsten Sichern erneut an (s. dort), kein Fokus-/Sichtbarkeits-Tick nötig. In BEIDEN Fällen
// bleibt es OHNE jedes Anzeichen für die Bürgerin — kein Toast, kein Banner, kein „Neu laden",
// weder sofort noch später (Produktentscheidung, 01.09.2026): sie soll ihr Depot in der
// richtigen Umgebung sehen und die aktuelle Version bekommen, nicht erfahren, dass es dafür einen
// Service Worker gibt. Die Seite entscheidet (sie kennt den Zähler), der Worker gehorcht nur
// (message-Handler in sw.js) — kein automatisches skipWaiting im Worker selbst, nirgends.
/* Neue Fassung beim ersten Aufruf (11.11.2026, Nachtrag zu U2-ADR-190): Übernimmt ein neuer Worker eine Seite, die schon
   von einem Worker bedient wurde, zeigt die Seite noch die alte Fassung aus der abgelegten Schale. Ist kein Depot offen,
   kein Fenster offen und nichts eingetippt, lädt die Seite sich einmal selbst neu und zeigt die neue Fassung, ohne Hinweis
   und ohne Zutun. Mit offenem Depot geschieht nichts: Der nächste Aufruf kommt ohnehin aus der neuen Schale.
   Probe: tests/e2e/sw-neue-fassung-beim-ersten-aufruf.spec.js; tests/sw-neue-fassung-selbst-neuladen.test.js. */
function _swNeuLadenRuhig() {
  try {
    if (_appBereitsBetreten) return false;                                    // Depot oder Umschau offen
    const app = document.getElementById('app');
    if (app && app.classList && app.classList.contains('an')) return false;
    if (_modalBelegt()) return false;
    if (_ungespeicherteAenderungen !== 0) return false;
    const felder = document.querySelectorAll ? document.querySelectorAll('input,textarea') : [];
    for (const f of felder) {
      const art = String(f.type || '').toLowerCase();
      if (art === 'hidden' || art === 'checkbox' || art === 'radio' || art === 'file' || art === 'button' || art === 'submit') continue;
      if (String(f.value || '') !== '') return false;                           // mitten in einer Eingabe
    }
    return true;
  } catch (_) { return false; }
}
function _swNeueFassungUebernommen(neuLaden) {
  if (!_swNeuLadenRuhig()) return false;
  neuLaden();
  return true;
}
function _swAktivierenWennMoeglich(reg) {
  try {
    if (!reg || !reg.waiting) return;
    if (_ungespeicherteAenderungen === 0) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  } catch (_) {}
}
function serviceWorkerRegistrieren() {
  try {
    if (!_swRegistrierenErlaubt()) return;
    var reg = function () {
      try {
        // Neue Fassung beim ersten Aufruf: nur wenn die Seite schon bedient wurde (nicht beim Erst-Erwerb), einmal je Seite.
        var schonBedient = !!navigator.serviceWorker.controller, neuGeladen = false;
        if (navigator.serviceWorker.addEventListener) {
          navigator.serviceWorker.addEventListener('controllerchange', function () {
            if (!schonBedient) { schonBedient = true; return; }
            if (neuGeladen) return;
            neuGeladen = _swNeueFassungUebernommen(function () { window.location.reload(); });
          });
        }
        navigator.serviceWorker.register('sw.js').then(function (registrierung) {
          if (!registrierung) return;
          // U2-ADR-190: sofort prüfen, falls beim Registrieren schon ein Worker wartet (z. B. nach
          // einem vorherigen Besuch, der die Aktivierung nicht erreichte) — nicht erst beim
          // nächsten Fokus-Wechsel.
          _swAktivierenWennMoeglich(registrierung);
          // U2-ADR-190: EIGENER, sofortiger Auslöser statt nur auf den nächsten Fokus-/Sichtbarkeits-
          // Tick zu warten — sobald ein neuer Worker den Zustand „installed" erreicht (während
          // schon ein Controller aktiv ist, also wirklich „waiting", nicht der Erst-Erwerb),
          // entscheidet die Seite sofort statt erst irgendwann später zufällig nachzuschauen.
          var installBeobachten = function (neuerWorker) {
            if (!neuerWorker || !neuerWorker.addEventListener) return;
            neuerWorker.addEventListener('statechange', function () {
              if (neuerWorker.state === 'installed') _swAktivierenWennMoeglich(registrierung);
            });
          };
          if (registrierung.addEventListener) {
            registrierung.addEventListener('updatefound', function () { installBeobachten(registrierung.installing); });
          }
          // Eine Installation, die schon auf der vorigen Seite begann, meldet hier kein updatefound mehr: ohne diesen Hörer
          // bliebe die Seite bis zum nächsten Fokus-Wechsel auf der alten Schale (Probelauf v1086, 15.12.2026; U2-ADR-190).
          installBeobachten(registrierung.installing);
          var pruefen = function () {
            try { registrierung.update(); } catch (_) {}
            _swAktivierenWennMoeglich(registrierung);   // U2-ADR-190: derselbe Check bei jedem Tick
          };
          if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', function () {
              if (document.visibilityState === 'visible') pruefen();
            });
          }
          if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('focus', pruefen);
        }).catch(function () {});
      } catch (_) {}
    };
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('load', reg);
    else reg();
  } catch (_) { /* SW ist Auslieferungs-Komfort, nie kritisch für die App */ }
}
// Service-Worker-Update-Sackgasse (31.08.2026) — der Sofort-Check-Knopf in den
// Einstellungen (id="einst-sw-pruefen", s. verdrahteEinstellungen). Geräte-Befund: eine sehr alte
// Installation ohne DIESEN Mechanismus (vor a3e3fd5/16.07.2026) bleibt für immer auf ihrem Stand —
// dafür kann kein künftiger Code mehr etwas tun. Dieser Knopf hilft JEDER Installation AB dieser
// Version: ein sofortiger, bewusster Check statt nur auf den nächsten Fokus-Wechsel zu warten
// (serviceWorkerRegistrieren deckt visibilitychange/focus bereits automatisch ab). Kein Zwangs-
// Reload: registration.update() lädt höchstens im Hintergrund nach; die Aktivierung bleibt an
// geschlossene Clients gebunden (skipWaiting bleibt aus, U2-ADR-015 Etappe 8). Berührt IndexedDB/
// Depot-Daten nie. Eigene, benannte Funktion (nicht inline in verdrahteEinstellungen) — jeder
// navigator.serviceWorker-Zugriff bleibt so innerhalb der bekannten SW-Funktionen (U2-ADR-097 §10).
async function _swSofortPruefen() {
  try {
    if (!(typeof navigator !== 'undefined' && navigator && navigator.serviceWorker
        && typeof navigator.serviceWorker.getRegistration === 'function')) {
      if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.einstSwPruefenNichtVerfuegbar, 'info');
      return;
    }
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.einstSwPruefenLaeuft, 'info');
    var reg = await navigator.serviceWorker.getRegistration();
    if (!reg || typeof reg.update !== 'function') {
      if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.einstSwPruefenNichtVerfuegbar, 'info');
      return;
    }
    await reg.update();
    var gefunden = !!(reg.installing || reg.waiting);
    _swAktivierenWennMoeglich(reg);   // U2-ADR-190: derselbe Check, jetzt auch beim Sofort-Knopf
    if (typeof ui !== 'undefined' && ui.toast) {
      ui.toast(gefunden ? STRINGS.einstSwPruefenGefunden : STRINGS.einstSwPruefenAktuell, 'success');
    }
  } catch (_) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.einstSwPruefenFehler, 'error');
  }
}
/* Versions-Check (U2-ADR-097 §1, 09.12.2026): der Abruf der Fassungsdatei läuft im Service Worker, nicht in der Seite. Die
   Kern-CSP bleibt bei connect-src 'none'; die Datei-Fassung hat keinen Service Worker und damit keinen Abruf. Diese Funktion
   schickt nur die Art der Nachricht, keine Adresse (die liest der Worker aus seiner Schale) und bekommt Text zurück — kein
   Urteil (das fällt in fassungJwsPruefen), kein Parameter, keine Daten der Person. Eigene, benannte Funktion: jeder navigator.serviceWorker-Zugriff bleibt in den
   bekannten SW-Funktionen (U2-ADR-097 §10). Liefert den Text oder null. */
async function _fassungAusDienstHolen() {
  try {
    if (!(typeof navigator !== 'undefined' && navigator && navigator.serviceWorker && navigator.serviceWorker.controller
        && typeof MessageChannel === 'function')) return null;
    const kanal = new MessageChannel();
    const antwort = new Promise((fertig) => {
      const ende = (wert) => { try { kanal.port1.close(); } catch (_) { /* schon zu */ } fertig(wert); };
      const uhr = _ohneProzessHalt(setTimeout(() => ende(null), 12000));
      kanal.port1.onmessage = (e) => {
        clearTimeout(uhr);
        const d = e && e.data;
        ende(d && d.ok === true && typeof d.text === 'string' ? d.text : null);
      };
    });
    navigator.serviceWorker.controller.postMessage({ type: 'FASSUNG_PRUEFEN' }, [kanal.port2]);
    return await antwort;
  } catch (_) { return null; }
}
async function _fassungPruefen() {
  const zeige = (text, art) => { if (typeof ui !== 'undefined' && ui.toast) ui.toast(text, art); };
  try {
    const adresse = _markeFassungsquelle();
    if (!adresse) { zeige(STRINGS.einstFassungNichtPruefbar, 'info'); return; }
    zeige(STRINGS.einstSwPruefenLaeuft, 'info');
    const r = await fassungJwsPruefen(await _fassungAusDienstHolen());
    if (r.ergebnis === 'neuer') {
      zeige(STRINGS.einstFassungNeuer.replace('{fassung}', r.fassung).replace('{datum}', datumKurz(r.datum)), 'success');
    } else if (r.ergebnis === 'neueste') zeige(STRINGS.einstFassungNeueste, 'success');
    else zeige(STRINGS.einstFassungNichtPruefbar, 'info');
  } catch (_) { zeige(STRINGS.einstFassungNichtPruefbar, 'info'); }
}
serviceWorkerRegistrieren();
_installEreignisseBinden();   // PWA-Install-Knopf: beforeinstallprompt abfangen + appinstalled

// Sprachausgabe stoppen, wenn die Seite verlassen/verborgen wird (Browser-eigenes Verhalten
// absichern; pagehide deckt iOS Safari mit ab). Graceful: tut nichts, wenn keine Engine da ist.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pagehide', () => vorleseStoppen());
  /* U2-ADR-103 Teil 2 — Politik A: Schlüsselmaterial verlässt den RAM, wenn die App im
     Hintergrund die Frist überschreitet (U2-ADR-103-Nachtrag, 31.08.2026 — s.
     HINTERGRUND_WIPE_FRIST_MS) UND nichts Ungespeichertes offen ist.

     WARUM `visibilitychange → hidden` der Träger bleibt (nicht `beforeunload`): letzteres feuert
     auf iOS unzuverlässig. `pagehide` löst weiterhin SOFORT aus, ohne Frist — anders als ein
     bloßes Verbergen ist das ein Signal für "die Seite geht wirklich weg" (Tab schließen,
     navigieren), und eine 30-Minuten-Gnadenfrist für einen Vorgang, der die Seite gerade beendet,
     wäre kein Schutz, nur eine verpasste Gelegenheit. `event.persisted` (bfcache-Fall) wird
     weiterhin nirgends geprüft — geprüft am 31.08.: der sofortige, unbedingte pagehide-Wipe deckt
     ihn bereits ab, ob die Seite danach endgültig verworfen oder eingefroren/zurückgeholt wird,
     ändert nichts an der schon getroffenen Entscheidung.

     WARUM DIE ZÄHLER-BEDINGUNG: `data` ist die EINZIGE Kopie ungespeicherter Bürgerdaten — der
     Autosave schreibt nur RAM, auf Platte liegt erst, was die Bürgerin ausdrücklich sichert. Ein
     Wipe bei offener Arbeit wäre schlimmer als das Leck, das er schließt. Der offene
     Bearbeiten-Zustand ist damit die BENANNTE Rest-Exposition, keine übersehene.
     Die Bedingung trägt erst seit A1 (sektorFeldSetzen/situationFeldSetzen markieren jetzt) —
     davor stand der Zähler während einer Wizard-Eingabe auf 0, und diese Prüfung hätte genau
     dann gewipt, wenn am meisten offen war. Sie wird bei JEDEM Auslöser der Frist neu geprüft
     (Fristablauf, sofortiges pagehide, Aufhol-Prüfung bei Rückkehr) — nicht nur beim Start der
     Frist, s. _hintergrundWipeVielleicht(). */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { _listeInlineOffeneUebernehmen(); _hintergrundBeginnen(); }
      else _hintergrundBeenden();
    });
  }
  window.addEventListener('pagehide', () => { _listeInlineOffeneUebernehmen(); _hintergrundWipeVielleicht(); });
  window.addEventListener('popstate', (e) => { try { ansichtAusVerlaufOeffnen(e && e.state); } catch (_) {} });   // Verlauf je Ansicht
  // A2-Lesbarkeit: Topbar-Pillen bei Größenänderung (Rotation, Tastatur, Resize) neu einpassen.
  let _topbarResizeTimer = null;
  window.addEventListener('resize', () => {
    if (_topbarResizeTimer) clearTimeout(_topbarResizeTimer);
    _topbarResizeTimer = setTimeout(() => { try { topbarPlatzAnpassen(); } catch (_) {} }, 120);
  });
  // D2 (Strang 2 / Commit C): Tab-/Fenster-Schließen — Browser-eigene „Seite verlassen?"-Rückfrage
  // NUR im passwortlosen Vorschau-Zustand mit Daten (sonst liegt alles verschlüsselt auf dem Stick).
  // Der eigene Wortlaut wird vom Browser nicht angezeigt (generischer Dialog) — auf Mobile (iOS) feuert
  // beforeunload oft gar nicht; dort ist das App-interne Schließen-Modal (flowAppSchliessen) der Schutz.
  window.addEventListener('beforeunload', (e) => {
    vorleseStoppen();
    _listeInlineOffeneUebernehmen();   // E3: offene Eingaben eines Eintrags zählen für die Rückfrage unten mit
    // Eine Vorführung fragt nicht „Seite verlassen?“ (01.10.2026, Befund aus der Live-Demo): ihre Schritte wechseln die Seite selbst,
    // und es gibt nichts zu verlieren — das Beispiel ist gebacken und kommt beim nächsten Aufruf frisch.
    if (vorfuehrungGebacken()) return;
    try {
      // Stück 2 (Variante B): generischer Backstop — warnt auch in der echten Sitzung, wenn Inhalt da ist,
      // aber keine aktuelle Sicherungsdatei vorliegt (schliessenWarnungNoetig). Das App-Modal trägt den Wortlaut.
      if (schliessenWarnungNoetig()) { e.preventDefault(); e.returnValue = ''; return ''; }
    } catch (_) { /* defensiv — kein Schließen-Bruch */ }
  });
}
// ── Kern-Verschluss (18.09.2026, U2-ADR-509) — nur diese Namen verlassen ihn ──────────────
// Vorher: 1581 Top-Level-Funktionen UND 549 weitere Top-Level-Bindungen (let/const/var) dieses
// Scripts lagen offen — auf ZWEI unabhängigen Kanälen. Kanal 1, `window.<Name>`: jede Top-Level-
// `function`-Deklaration eines klassischen <script> wird automatisch zur window-Eigenschaft
// ("use strict" ändert daran nichts). Kanal 2, BARE (`page.evaluate`/Devtools-Konsole): JEDE
// Top-Level-Bindung — auch `let`/`const` — ist Teil der globalen lexikalischen Umgebung des
// Realms, unabhängig von `window`. `data` (kompletter Live-Depot-Zustand, les- UND schreibbar)
// hatte darum NIE einen window.-Kanal und war trotzdem voll erreichbar — der ernstere der beiden
// Funde, gemessen erst NACH dem ersten Verschluss-Entwurf (s. Kommentar an
// ein Diff-Werkzeug im internen Bestand, Fund 18.09.2026).
// GEMESSEN (nicht geraten), wer wirklich zugreift: 32 Testdateien + 11 Werkzeuge laufen über
// tests/load-kern.js (new Function()-Lokalscope, NICHT window, NICHT bare erreichbar — unberührt
// von beiden Kanälen). Echte Aufrufer von außen sind Playwright-E2E-Specs, browsergesteuerte
// Werkzeuge; die @vd-codeliste-Anhänge riefen bis U2-ADR-494 ebenfalls von außen und stehen seither
// innerhalb des Verschlusses (Region CODE-LISTEN). Jede Zeile unten trägt ihren Grund, damit die Fläche schrumpfen
// kann statt nur zu wachsen. BEWUSST NICHT AUFGENOMMEN, obwohl bare gebraucht (Krypto-Primitive/
// Zustands-Innenschau, Entscheidung 18.09.2026 — Grund: „ein Prüfer, der deriveDepotKeyV2
// auf der öffentlichen Fläche findet, liest den Rest des Berichts nicht mehr wohlwollend"):
// _AAD_DEPOT_V2, _jwsImportSignKey, _signJWS, anfrageSignaturPruefen, data, decryptData,
// deriveDepotKeyV2, deriveKey, sessionHkdfKey, sessionSubKeys, vollExportJSON — betroffene Proben
// werden auf den Node-Weg (ladeKern()) oder eine Oberflächen-Prüfung umgebaut, nicht hierher verlegt.
// NAMENSRAUM statt einzelner Globaler (stehende Konvention: „keine Sonderlocken" — eine
// Bibliothek legt EIN Objekt ab, nicht 60 einzelne window-Eigenschaften). Aufrufstellen
// heißen darum `window.__vdOeffentlich.<Name>`, nicht `window.<Name>`.
// BEWUSST NICHT `Object.freeze`: ein E2E-Rot-Beweis, der die öffentliche Fläche SELBST misst
// (`window.__vdOeffentlich.X = () => {…}`, z. B. e4-buendel-wizard-interaktion-abnahme-u2-adr-313.spec.js),
// braucht ein beschreibbares Objekt — ein eingefrorenes ließe das im Browser (nicht-strict eval) still
// verpuffen. WAS EINE ZUWEISUNG NICHT KANN (Befund 19.09.2026): eine Funktion hier ist eine KOPIE der
// Referenz; der interne Aufruf bindet lexikalisch und sieht sie nicht. Ein Rot-Beweis, der einen
// INTERNEN Aufrufer treffen will, mutiert stattdessen den Quelltext einer Kopie des gebackenen Produkts
// (Vorbild: e4-autosave-ansage-feldname.spec.js). Wächter: tests/e2e-ueberschreiben-flaeche-wirkt.test.js.
// Wächter: eine Browser-Probe hält diese Liste gegen die echte Datei —
// kein Kern-Name direkt auf `window`, jeder Name hier (und sonst keiner) unter
// `window.__vdOeffentlich`. Reine Diff-Auflage: dieser Block plus die IIFE-Zeile am Kopf
// sind die einzige Änderung, kein bestehender Code wurde umformatiert.
// IM PRODUKT VERSCHLOSSEN (U2-ADR-494, 09.10.2026): die Zuweisung steht allein zwischen den KERN_TESTFLAECHE-Marken; der
// Auslieferungs-Backschritt schneidet sie aus jedem Erzeugnis, nur die Testfassung trägt sie (mitTestflaeche). In der Region
// stehen ausschließlich `Name,` und reine Weiterleitungen `get N() { return N; }` / `set N(v) { N = v; }` — keine Logik, nichts,
// was das Produkt sonst braucht (Probe tests/kern-testflaeche.test.js). Kein Kern-Code ruft über die Fläche.
