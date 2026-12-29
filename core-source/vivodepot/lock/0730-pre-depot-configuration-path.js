
/* U2-ADR-182 (Produktentscheidung, 28.08.2026 — s. Nachtrag im ADR).
   ZWEI Kanal-Konflikte nacheinander gemessen, nicht angenommen:
   Weg C (localStorage) verletzt den Klasse-A-Wächter gegen Persistenz
   (keine Storage-API im Kern, ausnahmslos) — verworfen, Wächter unangetastet.
   Weg D (fetch von einem wohlbekannten Pfad) verletzt die CSP `connect-src 'none'`
   (KEIN Netz-Pfad für Inhalte, ausnahmslos) — jeder `fetch()`-Aufruf wird vom Browser selbst
   geblockt, verworfen, CSP unangetastet.
   WEG B, gebaut: ein dynamisch eingefügtes `<script src="./vorabkonfiguration.js">` — `script-src
   'self'` ist in der CSP bereits erlaubt (anders als jeder `connect-src`-Kanal). Die Datei darf
   NUR eine einzige, simple Zuweisung enthalten: `window.__vorDepotKonfiguration = [ <Bündel>, … ];`
   — kein Funktionsaufruf, kein dynamischer Code (Provisionierungs-Konvention; DIESER Lader kann
   das technisch nicht erzwingen, das ist ausdrücklich benannt, keine stille Zusage).
   SICHERHEITSKRITISCH: ein <script>-Tag kann technisch Code ausführen, aber das verschafft den
   DATEN, die es liefert, KEINEN Vertrauensvorschuss — genau wie bei einem fetch-Ergebnis bleiben
   sie vollständig ungeprüft, bis `modulEinlassenGeprueft` (Zertifikatskette, s. dort) sie EINZELN
   freigibt. Jedes Element im Array ist ein rohes Signatur-Bündel ({providerCredentialJws,
   modulSignaturJws, ausstellerZertifikatJws?}), keine bereits eingebettete Modul-Struktur — es
   läuft durch DENSELBEN Vertrauensweg wie jedes andere signierte Modul, kein Parallelmechanismus,
   keine Sonderregel fürs Vor-Depot (auch `nurGeprueft`-Register wie branding gelten unverändert).
   Schlüssel des Ziel-Objekts sind `reg.slot` (z. B. "brandingModule"), NICHT `reg.typ`
   ("branding") — dieselbe Slot-Struktur wie im Depot, damit `modulEinlassenGeprueft` sie ohne
   eigene Slot-Namens-Übersetzung als `ziel` annehmen kann. */
const VOR_DEPOT_KONFIGURATION_PFAD = './vorabkonfiguration.js';
const VOR_DEPOT_KONFIGURATION_GLOBAL = '__vorDepotKonfiguration';
// Zeit-Deckel des Nachladens: eine Provisionierungs-Datei, die nie antwortet, darf den Boot nie lähmen.
const VOR_DEPOT_NACHLADEN_DECKEL_MS = 3000;

function vorDepotKonfigurationLeer() {
  const raus = {};
  for (const reg of EINLASS_REGISTER) raus[reg.slot] = [];
  return raus;
}

/* Lädt die Provisionierungs-Datei über ein <script>-Tag (script-src 'self', CSP-konform) und
   liefert, was sie an `window.__vorDepotKonfiguration` zugewiesen hat — ein Array roher
   Signatur-Bündel, oder ein leeres Array (keine Datei/kein Array/Zeit-Deckel überschritten).
   `ladeFn` ist die Test-Nadelöhr: `ladeFn(pfad, globalName)` → Promise<any>, ersetzt die echte
   DOM-Manipulation vollständig — kein Mocken von document.createElement in Tests nötig.
   Fund beim E2E-Lauf (28.08.2026, gemessen — nicht vermutet): anders als ein per JS gefangener
   Fehler LOGGT der Browser einen fehlgeschlagenen Ressourcen-Laden ("Failed to load resource")
   selbst, unabhängig von `onerror` — das lässt sich nicht unterdrücken. Unter `file://` (die
   gesamte E2E-Suite UND jede direkt verteilte, nicht gehostete Datei) kann eine
   Institutions-Subdomain-Datei strukturell NIE existieren — der Versuch wäre für JEDEN
   file://-Nutzer ein garantierter, sichtbarer Konsolenfehler bei JEDEM Boot, ohne je einen
   Nutzen zu haben. Der Versuch entfällt darum ganz unter file://, nicht erst sein Fehlschlag. */
/* OHNE PROZESS-HALT (20.10.2026, Befund SUITE-DAUER-WAECHST): ein Anzeige- oder Rückfall-Zeitgeber soll unter Node (ladeKern) den
   Prozess nicht offen halten — er hielt jeden Testprozess am Ende 3 s und länger. Im Browser gibt setTimeout eine Zahl zurück, dort tut
   der Helfer nichts. Wächter: jeder setTimeout im Kern über 1 s läuft hierdurch oder steht mit Grund auf der Liste der Probe. */
function _ohneProzessHalt(t) { if (t && typeof t.unref === 'function') t.unref(); return t; }
function _vorDepotSkriptLaden(ladeFn) {
  if (typeof ladeFn === 'function') return Promise.resolve(ladeFn(VOR_DEPOT_KONFIGURATION_PFAD, VOR_DEPOT_KONFIGURATION_GLOBAL));
  /* EINGEBACKEN STATT NACHGELADEN („Produkt ist eine Datei", 10.09.2026): ein
     Produkt, das die Vor-Depot-Konfiguration als eigenes, frühes <script> MITBRINGT (statt sie
     als externe Begleitdatei nachzuladen — s. Backschritt,
     AB_WERK_VOR_DEPOT_KONFIGURATION), hat `window.__vorDepotKonfiguration` bereits gesetzt,
     BEVOR dieser Code hier läuft. Genau DANN entfällt der Versuch, `./vorabkonfiguration.js`
     nachzuladen, ganz — nicht nur unter `file://`, auch gehostet, denn ein gebackenes Array
     ist die ganze Antwort, ein zweiter Ladeversuch würde sie nur überschreiben. Ist die
     Konfiguration NICHT gebacken (kein Array), bleibt der bestehende Ladeweg unverändert
     darunter stehen — für Produkte, die weiterhin eine externe Begleitdatei tragen (gehostete
     Modul-Apps, http(s), kein file://-Fall). */
  if (typeof window !== 'undefined' && Array.isArray(window[VOR_DEPOT_KONFIGURATION_GLOBAL])) {
    return Promise.resolve(window[VOR_DEPOT_KONFIGURATION_GLOBAL]);
  }
  /* Nicht gebacken (kein Array): nur Weg B (gehostete Modul-Apps, U2-ADR-182) trägt die Konfiguration als Begleitdatei.
     Die vier Produkte backen sie immer ein; ihr Backschritt schneidet den Nachlade-Zweig darum heraus (U2-ADR-494, Region
     VOR_DEPOT_NACHLADEN). Dort ist _vorDepotSkriptNachladen nicht deklariert, und es bleibt bei „keine Konfiguration“ — nach demselben
     Zeit-Deckel, den das Nachladen hätte (VOR_DEPOT_NACHLADEN_DECKEL_MS), nicht sofort: im Produkt ist dieser Rückfall nicht erreichbar
     (das Array ist eingebacken); erreichbar ist er nur, wo das eingebackene Skript nicht läuft, und dort bleibt die Zeitachse wie zuvor. */
  if (typeof _vorDepotSkriptNachladen === 'function') return _vorDepotSkriptNachladen();
  /* unref (20.10.2026, Befund SUITE-DAUER-WAECHST): unter Node (ladeKern) hielt dieser Zeitgeber jeden Testprozess am Ende
     3 s offen, obwohl niemand mehr auf ihn wartete. Im Browser gibt setTimeout eine Zahl zurück, dort ändert sich nichts. */
  return new Promise((resolve) => { _ohneProzessHalt(setTimeout(() => resolve(undefined), VOR_DEPOT_NACHLADEN_DECKEL_MS)); });
}
