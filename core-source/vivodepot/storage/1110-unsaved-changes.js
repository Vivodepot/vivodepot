
/* ── D40/D41 — Speicher-Lebenszyklus: RAM vs. DATEI ehrlich getrennt ───────────────
   `_ungespeicherteAenderungen` zählt inhaltliche RAM-Mutationen (Feld-Edits, Struktur)
   seit dem letzten ECHTEN Datei-Schreiben (`dateiAusgeben` via `kernAPI.speichern`).
   Reiner ANZEIGE-Zähler — löst NICHTS automatisch aus. 0 = „Gespeichert ✓". */
let _ungespeicherteAenderungen = 0;
/* Counts every change and never goes back (EINGABE-WAEHREND-DATEISCHREIBEN-GILT-ALS-GESICHERT, 2026-12-27). Whoever writes the depot remembers
   it before the first wait: what comes after that is not in what is written and stays unsaved. The number of unsaved changes alone cannot tell,
   a save on the device may have set it to 0 in between. */
let _changeCount = 0;
let _writtenChangeCount = 0;   // the count that belongs to the last file written or handed to the browser
function _changesSince(mark) { return Math.max(0, _changeCount - mark); }
// Persistenz Stück 1 (U2-ADR-031): Signal „eine AKTUELLE .vivodepot-Sicherungsdatei liegt vor".
// Ein Datei-Save setzt es (depotHerunterladen), JEDE Änderung setzt es zurück. Der interne IDB-Save
// setzt es NICHT — IDB ist Komfort-Cache, kein Verlass. So lügt das „Als Sicherungsdatei gespeichert"-
// Häkchen nie: es steht nur, solange die Datei wirklich zum aktuellen Stand passt.
let _aktuelleDateiSicherung = false;
// Persistenz Stück 2 (U2-ADR-031, Verlust laut machen): hat die Nutzerin das Schließen OHNE aktuelle
// Sicherungsdatei schon bewusst quittiert („Trotzdem schließen")? Dann nicht erneut nerven — bis eine
// neue Änderung kommt (markiereUngespeichert setzt es zurück) oder eine Datei gesichert wird.
let _dateiVerlustQuittiert = false;
// Persistenz Stück 5 (U2-ADR-031-Nachtrag, 08.08.2026): der letzte Schreibversuch ist
// FEHLGESCHLAGEN — gesetzt von markiereSpeichernFehlgeschlagen(), gelöscht nur von einem
// tatsächlich ERFOLGREICHEN markiereGespeichert()/markiereAlsDateiGesichert(). Eine neue Änderung
// (markiereUngespeichert) löscht ihn NICHT — sonst verdeckte bloßes Weitertippen einen Fehlschlag,
// den die Nutzerin noch nicht behoben hat. Vorrang vor den drei bestehenden Zuständen: ein
// Fehlschlag ist die einzige Information, die in diesem Moment zählt (Auftrag, Zug 1).
let _letzterSpeicherFehlgeschlagen = false;
// Nachtrag (Auftrag „Erfolg ohne Wirkung", 08.08.2026, Zug 1): DRITTER Zustand neben Erfolg/
// Fehlschlag. Ein Anker-Download (`<a download>`, dateiAusgeben-Rückgabewert 'download') gibt dem
// Skript NIE eine Rückmeldung, ob die Datei wirklich auf der Platte ankam — anders als der FSA-Weg
// (`showSaveFilePicker` + `createWritable().close()`) oder Web Share (`navigator.share` löst nur bei
// echtem Erfolg auf). Weder markiereAlsDateiGesichert() (behauptet ein Wissen, das nicht existiert)
// noch markiereSpeichernFehlgeschlagen() (unterstellt einen Fehler, der nicht belegt ist) sind hier
// ehrlich. Wie dieser Zustand aufgelöst wird — Rückfrage, Wiedereinlesen der Datei, oder der Zähler
// bleibt einfach stehen — ist eine Produktentscheidung und liegt als Vorschlag (s. Bericht);
// gebaut ist hier nur die Unterscheidung selbst, kein Wortlaut, keine sichtbare UI.
let _letzteDateiSicherungUnbestaetigt = false;
/* Zeitpunkt des letzten Downloads, den der Browser nicht bestätigt hat (Durchgang als fremde Nutzerin, 24.11.2026, P1). Nur im
   Arbeitsspeicher und nur für den Satz am Stand: der Download zählt NICHT als Sicherungskopie (sicherungsStand bleibt unberührt,
   die Erinnerung bleibt fällig). Er bleibt auch nach neuer Arbeit stehen, denn heruntergeladen wurde trotzdem. */
let _letzterDownloadIso = null;
// Nachtrag (Gesamtumbau 08.08.2026, Zug 1) — zählt aufeinanderfolgende Fehlschläge OHNE
// dazwischenliegenden Erfolg. Ab SCHWELLE zeigt die Pille den Ausweg (Datei-Sicherung) statt der
// bloßen Aufforderung, denselben Weg noch einmal zu versuchen — ein einzelner Fehlschlag kann ein
// selbstheilender Aussetzer sein (Speicherdruck, ein kurzer Hänger), erst Wiederholung rechtfertigt
// die stärkere Ansage. Schwelle = 2 (der ZWEITE Fehlschlag in Folge): eigener Vorschlag, s. Bericht.
const SPEICHER_FEHLSCHLAG_SCHWELLE_WIEDERHOLT = 2;
let _speicherFehlschlagAnzahlInFolge = 0;
// Zug 4a (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — WAS ist fehlgeschlagen, nicht nur DASS.
// Gesetzt von markiereSpeichernFehlgeschlagen() aus `fehler.vdGrund` (heute: nur 'quota',
// getaggt in _idbIndexedDbBackend); alles andere bleibt null → generische Meldung wie bisher.
let _letzterSpeicherFehlschlagGrund = null;
function istUngespeichert() { return _ungespeicherteAenderungen > 0; }
function ungespeichertAnzahl() { return _ungespeicherteAenderungen; }
// U2-ADR-237 (03.09.2026, Entscheidung, nimmt U2-ADR-015 "vier bewusste Save-Punkte,
// kein stilles Auto-Save" zurück): JEDE Änderung stößt jetzt still einen internen Schreibversuch
// an — serialisiert über diese Kette, damit zwei schnell aufeinanderfolgende Änderungen nicht
// zwei überlappende depotSerialisieren()-Läufe gegeneinander laufen lassen. `still: true` sagt
// depotInternSichern(), bei einem Multi-Tab-Konflikt NICHT den interaktiven Dialog zu zeigen
// (der würde bei jedem Feld aufpoppen) — ein Konflikt im Hintergrund wird stattdessen wie ein
// Fehlschlag behandelt (vierter Zustand, s. u.), sichtbar, aber nicht unterbrechend.
let _internAutoSaveKette = Promise.resolve();
function _internAutoSpeichernAbschluss() { return _internAutoSaveKette; }   // die Kette abwarten
function _internAutoSpeichern() {
  _internAutoSaveKette = _internAutoSaveKette.then(async () => {
    if (imVorschau() || !VdCrypto.sitzungOffen() || !internerSpeicherModus()) return;   // Vorschau-Invariante; kein IDB → nichts Stilles moeglich
    try {
      const weg = await depotInternSichern({ still: true });
      if (weg === 'konflikt') markiereSpeichernFehlgeschlagen();   // sichtbar, nicht interaktiv-unterbrechend
    } catch (fehler) { try { markiereSpeichernFehlgeschlagen(fehler); } catch (_) {} }
  }).catch(() => {});
}
/* Versionstor (23.09.2026, Befund VERSIONSSCHRAEGE): eine Datei aus einer NEUEREN Fassung (schemaVersion über
   SCHEMA_VERSION_AKTUELL) wird nur gelesen. Dieser Kern kennt ihre Struktur nicht; schriebe er hinein, stünden seine
   älteren Schlüssel neben den neueren, und die neuere Fassung läse danach den alten Wert. Darum: keine Normalisierung,
   kein Stempel, kein Register-Schreiben, kein Speichern, kein Autosave, kein Neuversiegeln — für den Anker wie für
   ein Sub. Die Merker leben nicht in `data`, sonst reisten sie mit der Datei. Mit Probe zum Versionstor. */
let _ankerNeuereFassung = null;                 // Schemanummer der geöffneten Anker-Datei, wenn sie neuer ist
const _subNeuereFassung = new Map();            // depotUUID → Schemanummer eines neueren Sub-Inhalts
function _istNeuereFassung(d) {
  return !!(d && typeof d.schemaVersion === 'number' && d.schemaVersion > SCHEMA_VERSION_AKTUELL);
}
/* IMPORT A6 (07.11.2026, Befund IMPORT-VERWIRFT-OHNE-ANZEIGE). Wirft eine Stufe von depotNormalisieren, ist der Stand halb
   gehoben: frühere Stufen haben schon geschrieben, spätere nicht mehr. Bis hierher endete der Wurf an drei Stellen
   (Datei öffnen, Sub betreten, Ganzes Depot einlesen) in console.error, und die Anwendung lief mit dem halb gehobenen Stand
   weiter; das nächste Speichern schrieb ihn in die Datei. Jetzt stellt _migrationVersuchen den Stand vor der Migration wieder
   her und gibt ein Ergebnis mit Grund zurück. Ein Depot oder Sub, dessen Migration warf, ist nur lesend — über dasselbe Tor
   wie eine neuere Fassung, mit eigenem Hinweis. Die Merker leben nicht in `data`. Probe: tests/import-a6-migrationswurf.test.js. */
let _ankerMigrationFehler = null;               // Ergebnis des geöffneten Ankers, wenn seine Migration warf
const _subMigrationFehler = new Map();          // depotUUID → Ergebnis eines Subs, dessen Migration warf
function _migrationVersuchen(ziel, weg) {
  const schemaDatei = ziel && ziel.schemaVersion;   // vor der Migration gelesen: die Nummer der Datei
  let vorher = null;
  try { vorher = JSON.parse(JSON.stringify(ziel)); } catch (_) { vorher = null; }
  try { depotNormalisieren(ziel); return { ok: true, grund: null, verworfene: [] }; }
  catch (e) {
    console.error('depotNormalisieren', e);
    if (weg) _migrationFehlerFesthalten(e, weg, schemaDatei);
    if (vorher && ziel && typeof ziel === 'object') { for (const k of Object.keys(ziel)) delete ziel[k]; Object.assign(ziel, vorher); }
    return { ok: false, grund: 'migration-fehler', verworfene: [], fehler: String((e && e.message) || e) };
  }
  finally { _chipDepotKennung = null; }   // die Kennung des Ladewegs gilt nur für diese eine Migration, auch wenn der Fehlerweg wirft
}
/* Die Fehlerbeschreibung nach einem Migrationswurf: Weg, Schemanummer, Fehlerklasse und Funktionsnamen aus dem Stapel.
   Die Fehlermeldung kommt nicht hinein, sie kann Namen und Feldwerte tragen. Eine geworfene Sache, die kein Fehler ist, kann im
   Feld name einen Personennamen tragen; darum zählt nur ein Klassenname. */
let _migrationFehler = null;
const _FEHLERKLASSE_MUSTER = /^[A-Z][A-Za-z]{0,38}Error$|^Error$/;
function _fehlerKlassenName(e) { const n = e && e.name; return (typeof n === 'string' && _FEHLERKLASSE_MUSTER.test(n)) ? n : null; }
function _migrationFehlerFesthalten(e, weg, schemaDatei) {
  const nummer = (typeof schemaDatei === 'number') ? schemaDatei : null;
  try {
    let stapel = String((e && e.stack) || '');
    const meldung = (e && typeof e.message === 'string') ? e.message : '';
    // Die Meldung steht im Stapel und kann Zeilen tragen, die wie Stapelzeilen aussehen.
    if (meldung && stapel.indexOf(meldung) >= 0) stapel = stapel.slice(stapel.indexOf(meldung) + meldung.length);
    const stelle = stapel.split('\n').map((z) => {
      const m = z.match(/^\s*at\s+(?:async\s+)?([A-Za-z_$][\w$.]*)\s+\(/) || z.match(/^([A-Za-z_$][\w$]*)@/);
      return m ? m[1] : null;
    }).filter(Boolean).slice(0, 8);
    _migrationFehler = { weg: String(weg), fehlerart: _fehlerKlassenName(e), stelle, schemaDatei: nummer };
  } catch (_) {
    _migrationFehler = { weg: String(weg), fehlerart: null, stelle: [], schemaDatei: nummer };   // die Diagnose stört den Riegel nie
  }
}
function migrationFehlerBeschreibungText() {
  const f = _migrationFehler || { weg: null, fehlerart: null, stelle: [], schemaDatei: null };
  return JSON.stringify({
    hinweis: STRINGS.fehlerbeschreibungHinweis.replace('{kontakt}', () => _markeKontakt() || _markeName()), typ: 'vivodepot-fehlerbeschreibung', fassung: SCHALEN_STAND, build: BUILD_DATUM,
    schemaProgramm: SCHEMA_VERSION_AKTUELL, schemaDatei: f.schemaDatei, weg: f.weg, fehlerart: f.fehlerart, stelle: f.stelle,
  }, null, 2) + '\n';
}
function migrationFehlerBeschreibungDateiname(heute) {
  const d = heute || new Date();
  const zwei = (n) => String(n).padStart(2, '0');
  return _dateiNamePraefix() + '_' + _dateinameWort('dateinameFehlerbeschreibung') + '_' + d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()) + '.txt';
}
async function migrationFehlerBeschreibungSpeichern() {
  return dateiAusgeben(new Blob([migrationFehlerBeschreibungText()], { type: 'text/plain' }), migrationFehlerBeschreibungDateiname(), 'text/plain');
}
// Das Ergebnis des Migrationswurfs für das sichtbare Depot (aktives Sub, sonst Anker), sonst null.
function migrationFehlerErgebnis() {
  if (aktiverSubKontext && _subMigrationFehler.has(aktiverSubKontext)) return _subMigrationFehler.get(aktiverSubKontext);
  return _ankerMigrationFehler;
}
function _ankerNurLesen() { return _ankerNeuereFassung != null || _ankerMigrationFehler != null || _ankerUeberFach; }
// Liest der Kern nur, weil die Migration warf (und nicht, weil die Datei neuer ist)? Entscheidet den Wortlaut.
function _nurLesenWegenMigration() {
  if (_ankerNeuereFassung != null || (aktiverSubKontext && _subNeuereFassung.has(aktiverSubKontext))) return false;
  return migrationFehlerErgebnis() != null;
}
function neuereFassungNurLesen() {
  if (aktiverSubKontext && (_subNeuereFassung.has(aktiverSubKontext) || _subMigrationFehler.has(aktiverSubKontext))) return true;
  return _ankerNurLesen();
}
function _schreibenErlaubtPruefen() {
  if (_nurLesenWegenFach()) _fachNurLesenVerweigern();
  if (neuereFassungNurLesen()) _neuereFassungVerweigern(_nurLesenWegenMigration());
}
// Liest der Kern nur, weil der Anker über ein Fach geöffnet ist (und nicht wegen Fassung oder Migration)? Entscheidet Kennung und Satz.
function _nurLesenWegenFach() {
  if (!_ankerUeberFach || _ankerNeuereFassung != null || _ankerMigrationFehler != null) return false;
  return !(aktiverSubKontext && (_subNeuereFassung.has(aktiverSubKontext) || _subMigrationFehler.has(aktiverSubKontext)));
}
function _fachNurLesenVerweigern() {
  const fehler = new Error(STRINGS.fachAnkerNurLesenSchreiben || 'fach-nur-lesen');
  fehler.code = 'fach-nur-lesen';
  try { if (typeof ui !== 'undefined' && ui.toast) ui.toast(fehler.message, 'info'); } catch (_) { /* der Hinweis darf das Werfen nicht verhindern */ }
  throw fehler;
}
/* Bearbeitungstor (28.09.2026, Befund S7-SCHREIBWEG-OHNE-RIEGEL). Der Umfang einer Vertretung ist das Fach, über das sie
   das Depot geöffnet hat (Entscheidung vom 23.09.2026): kryptographisch nur dessen Bereiche, und nur lesend
   (`_subNurLesendAktiv`, gesetzt in subKontextBetreten aus dem Platz des Schlüssels). Bis hierher hielt das nur die
   Oberfläche (Modus.darfBearbeiten() an den Affordanzen); die Schreibwege selbst fragten es nicht, und über das Nachtragen
   in der Anfrage-Ansicht landete ein selbst geschriebener Wert — auch aus einem Bereich außerhalb des Fachs — in der
   Antwort an die anfragende Stelle. Jetzt fragt jeder Bearbeitungs-Schreiber dieses Tor, VOR jeder Mutation.
   Getrennt vom Versionstor, weil jenes auch die Speicherwege schützt: wer im Fach liest, sichert sein eigenes Depot weiter.
   Die Meldung ist eine technische Kennung, kein Bürgertext — die Oberfläche bietet im nur lesenden Kontext nichts an.
   Klassenwächter: tests/vollmacht-fach-schreibt-nicht.test.js (jeder Bearbeitungs-Schreiber ruft dieses Tor). */
function _bearbeitenErlaubtPruefen() {
  _schreibenErlaubtPruefen();
  if (_subNurLesendAktiv) {
    const fehler = new Error('fach-nur-lesen');
    fehler.code = 'fach-nur-lesen';
    throw fehler;
  }
}
// Verweigert immer, mit Hinweis — auch für Wege ausserhalb des aktiven Kontexts (Sub-Passwortwechsel).
function _neuereFassungVerweigern(wegenMigration) {
  const kennung = wegenMigration ? 'migration-fehler-nur-lesen' : 'neuere-fassung-nur-lesen';
  const fehler = new Error((wegenMigration ? STRINGS.migrationFehlerNurLesenSchreiben : STRINGS.neuereFassungNurLesenSchreiben) || kennung);
  fehler.code = kennung;
  try { if (typeof ui !== 'undefined' && ui.toast) ui.toast(fehler.message, 'info'); } catch (_) { /* der Hinweis darf das Werfen nicht verhindern */ }
  throw fehler;
}
/* Der Satz des Nur-lesend-Hinweises nach einem Migrationswurf: im Sub über das Anzeige-Modell (IMPORT-VERWIRFT-OHNE-ANZEIGE,
   18.11.2026, Art sub-depot-selbst), am Anker wie bisher. Der Wortlaut ist in beiden Fällen derselbe. */
function _migrationNurLesenSatz() {
  if (aktiverSubKontext && _subMigrationFehler.has(aktiverSubKontext)) {
    return importAnzeigeText(importAnzeigeModell('sub-depot-selbst', _subMigrationFehler.get(aktiverSubKontext))) || STRINGS.migrationFehlerNurLesenText;
  }
  return STRINGS.migrationFehlerNurLesenText;
}
function neuereFassungHinweisZeigen() {
  try {
    if (!neuereFassungNurLesen() || _nurLesenWegenFach()) return;   // über ein Fach: kein Satz über Fassung oder Migration
    if (typeof ui === 'undefined' || !ui.modal) return;
    // Beim Zeigen erneut gefragt: kommt der Hinweis erst nach einem anderen Dialog dran, kann der Zustand gewechselt haben.
    _wennDialogFrei('neuere-fassung', () => {
      if (!neuereFassungNurLesen()) return;
      const mig = _nurLesenWegenMigration();   // IMPORT A6: eigener Hinweis, wenn die Migration warf
      ui.modal({
        titel: mig ? STRINGS.migrationFehlerNurLesenTitel : STRINGS.neuereFassungNurLesenTitel,
        koerperHTML: (mig ? '<p class="modal-text" id="migration-fehler-hinweis">' : '<p class="modal-text" id="neuere-fassung-hinweis">')
          + escapeHTML(mig ? _migrationNurLesenSatz() : STRINGS.neuereFassungNurLesenText) + '</p>',
        primaerLabel: STRINGS.btnZurueck, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
        // Der Dialog bleibt offen: Der Hinweis erscheint nur einmal je Sitzung.
        zweitAktion: mig ? { label: STRINGS.fehlerbeschreibungSpeichern, handler: () => { migrationFehlerBeschreibungSpeichern(); } } : undefined,
      });
    });
  } catch (_) { /* ein Hinweis darf das Öffnen nie stören */ }
}
function markiereUngespeichert(n) {
  if (neuereFassungNurLesen()) return;          // Versionstor: nichts wird als zu speichern markiert
  const anzahl = (typeof n === 'number' && n > 0) ? n : 1;
  _ungespeicherteAenderungen += anzahl;
  _changeCount += anzahl;
  _aktuelleDateiSicherung = false;                         // jede Änderung entwertet die Sicherungsdatei
  _dateiVerlustQuittiert = false;                          // neue Arbeit → die Warnung ist wieder berechtigt
  _letzteDateiSicherungUnbestaetigt = false;               // neue Arbeit entwertet die offene Frage von vorhin
  // U2-ADR-211: "Änderungen seit der letzten Datei-Sicherung" zaehlt nur weiter, wenn es
  // ueberhaupt einen Sicherungsstand gibt — ein Depot ohne `sicherungsStand` (jedes heute
  // bestehende) hat nichts, wovon aus zu zaehlen waere. Kein Fehler, einfach nichts zu tun.
  // Im Sub-Kontext zählt der Stand des Anker-Depots mit: auch diese Änderung fehlt in seiner Datei.
  const stand = _sicherungsStandDesDepots();
  if (stand) stand.aenderungenDanach = (typeof stand.aenderungenDanach === 'number' ? stand.aenderungenDanach : 0) + anzahl;
  try { renderSaveStatus(); } catch (_) {}
  _internAutoSpeichern();   // U2-ADR-237: still, kein Klick, keine Pille, keine Aufforderung
}
// „Das Datei-Signal" (10.08.2026) — betreteApp() rief bisher markiereGespeichert()
// unbedingt als Basislinie, NACHDEM der Anlege-/Öffnen-Weg selbst schon eine genauere Aussage
// getroffen hatte: entweder eine bestätigte Datei-Sicherung (_aktuelleDateiSicherung, bleibt hier
// wie dort unberührt) ODER — neu entdeckt beim Messen dieses Auftrags — einen unbestätigten
// Download (_letzteDateiSicherungUnbestaetigt), den markiereGespeichert() bisher stillschweigend
// löschte. Ergebnis: „nicht aktuell" statt der ehrlichen dritten Frage. Diese schmalere Variante
// nullt nur den Änderungs-/Fehlschlags-Zustand einer VORHERIGEN Sitzung — sie rührt weder das
// Datei-Signal noch eine gerade erst (in diesem selben Anlege-/Öffnen-Zug) gesetzte Unbestätigt-
// Frage an. Nur für betreteApp() — jeder andere Aufrufer meint einen echten, bestätigten
// internen Speichererfolg und behält die bisherige, vollständige markiereGespeichert().
function markiereBasislinieOhneVorherigeSitzung() {
  _ungespeicherteAenderungen = 0;
  _letzterSpeicherFehlgeschlagen = false;
  _letzterSpeicherFehlschlagGrund = null;
  _speicherFehlschlagAnzahlInFolge = 0;
  try { renderSaveStatus(); } catch (_) {}
}
// U2-ADR-190: löst „sichern Sie, dann wird sie übernommen" tatsächlich EIN — ohne diesen Zusatz
// bliebe ein bereits erkannter, wartender Worker bis zum nächsten Fokus-/Sichtbarkeits-Tick
// liegen, obwohl der Zähler jetzt schon bei null steht. Best-effort, nie blockierend: Sichern
// darf nie an einer SW-Abfrage hängen. Eigene, benannte Funktion (statt Inline-Code in
// markiereGespeichert()) — derselbe Grund wie bei _swSofortPruefen: jeder
// navigator.serviceWorker-Zugriff bleibt so innerhalb der bekannten, benannten SW-Funktionen
// (U2-ADR-097 §10, mit Rotmachbarkeits-Probe).
function _swNeuPruefenNachSpeichern() {
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) { _swAktivierenWennMoeglich(reg); }).catch(function () {});
    }
  } catch (_) {}
}
function markiereGespeichert(mark = _changeCount) {
  _ungespeicherteAenderungen = Math.min(_ungespeicherteAenderungen, _changesSince(mark));   // interner Stand gesichert; Datei-Signal UNBERÜHRT
  _letzterSpeicherFehlgeschlagen = false;                  // ein Erfolg räumt einen vorherigen Fehlschlag ab
  _letzterSpeicherFehlschlagGrund = null;
  _letzteDateiSicherungUnbestaetigt = false;               // ein bestätigter Erfolg löst die offene Frage auf
  _speicherFehlschlagAnzahlInFolge = 0;                    // Erfolg unterbricht die Fehlschlags-Folge
  _swNeuPruefenNachSpeichern();
  try { kindDateienMitschreiben(); } catch (_) { /* U2-ADR-454: das Mitschreiben bricht nie den Speicherweg */ }
  try { renderSaveStatus(); } catch (_) {}
}
// Eine aktuelle Datei-Sicherung wurde erstellt: Zähler 0 UND Datei-Signal gesetzt. Aufgerufen vom
// erfolgreichen .vivodepot-Export (depotHerunterladen). Eigene Funktion, damit testbar ohne DOM/Datei-API.
function markiereAlsDateiGesichert(ziel, mark = _changeCount) {
  ziel = _schreibQuelle(ziel);   // das gesicherte Depot; im Sub-Kontext der Anker (SUB-SICHERN-FENSTER)
  const missing = _changesSince(mark);                     // entered while the file was written: not in it
  _writtenChangeCount = mark;
  _ungespeicherteAenderungen = Math.min(_ungespeicherteAenderungen, missing);
  _aktuelleDateiSicherung = missing === 0;
  _letzterSpeicherFehlgeschlagen = false;                  // ein Erfolg räumt einen vorherigen Fehlschlag ab
  _letzterSpeicherFehlschlagGrund = null;
  _letzteDateiSicherungUnbestaetigt = false;               // ein bestätigter Erfolg löst die offene Frage auf
  _speicherFehlschlagAnzahlInFolge = 0;                    // Erfolg unterbricht die Fehlschlags-Folge
  // U2-ADR-211: der Zeitpunkt reist im Depot selbst mit (data), nicht nur im Arbeitsspeicher —
  // sonst ist er nach einem Gerätewechsel weg, genau dort, wo man ihn braucht. Der Zähler
  // "Änderungen seither" beginnt hier neu bei 0 — die gerade gesicherte Datei trägt sie ja.
  // DATEI-OHNE-CODE (27.11.2026): die Datei trägt den Code, wenn er beim Schreiben eingerichtet war. Fehlt das Feld (jeder Stand vor
  // diesem Tag), ist es unbekannt — im WebKit-Tab gilt das als „noch nicht“ (dateiOhneCodeFaellig).
  if (ziel) ziel.sicherungsStand = { letzteDateiIso: new Date().toISOString(), aenderungenDanach: missing, whcInDatei: whcHuelleVorhanden(), dateiMarke: _eigeneDateiMarken[0] || null };
  try { kindDateienMitschreiben(); } catch (_) { /* U2-ADR-454: das Mitschreiben bricht nie den Speicherweg */ }
  try { renderSaveStatus(); } catch (_) {}
}
// Persistenz Nachtrag (Auftrag „Erfolg ohne Wirkung", 08.08.2026, Zug 1) — DRITTER Zustand: ein
// Anker-Download wurde angestoßen, sein Ergebnis ist dem Skript unbekannt (s. Deklaration von
// _letzteDateiSicherungUnbestaetigt oben). `_ungespeicherteAenderungen` bleibt bewusst UNVERÄNDERT —
// die sicherste Annahme ist, NICHT automatisch „gespeichert" zu behaupten.
function markiereDateiSicherungUnbestaetigt(mark = _changeCount) {
  _writtenChangeCount = mark;
  _letzteDateiSicherungUnbestaetigt = true;
  _letzterDownloadIso = new Date().toISOString();
  try { renderSaveStatus(); } catch (_) {}
}
// Zug 1 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026) — die Bürgerin löst den dritten/
// vierten Zustand selbst auf: sie sagt, die Datei ist angekommen. Wirkt wie ein erfolgreicher
// Datei-Save (Zähler 0, Datei-Signal gesetzt) — Vivodepot kann es nicht selbst wissen, sie schon.
// Die Antwort gilt der Datei, nicht dem Gerät: Kam der Stand dort nicht an, bleibt das im Kopf stehen, wie nach einer bestätigten Datei.
function bestaetigeDateiAngekommen() {
  const geraetOffen = internerSpeicherModus() && _letzterSpeicherFehlgeschlagen;
  const grund = _letzterSpeicherFehlschlagGrund;
  markiereAlsDateiGesichert(ankerDaten(), _writtenChangeCount);   // die Datei ist die des Haupt-Depots, auch wenn gerade ein weiteres Depot offen ist
  if (geraetOffen) markiereSpeichernFehlgeschlagen({ vdGrund: grund });
}
// Persistenz Stück 5: EIN Schreibversuch ist gescheitert (Exception aus depotInIdbSichern/
// depotHerunterladen/depotInDateiSichern/depotInternSichern). Rührt `_ungespeicherteAenderungen`
// NICHT an — die offenen Edits sind weiterhin genau das: offen, noch nirgends angekommen.
// Zug 4a (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — `fehler` optional: der aufgefangene Wurf
// (viele Aufrufer laufen bereits als `.catch(markiereSpeichernFehlgeschlagen)`, der die Promise-
// Rejection automatisch als erstes Argument reicht). `fehler.vdGrund` trägt WAS fehlschlug (heute
// nur 'quota'); ohne Fehlerobjekt (z. B. der stille `null`-Rückgabewert aus Zug 2) bleibt es null
// → generische Meldung wie bisher.
function markiereSpeichernFehlgeschlagen(fehler) {
  _letzterSpeicherFehlgeschlagen = true;
  _letzterSpeicherFehlschlagGrund = (fehler && fehler.vdGrund) || null;
  _letzteDateiSicherungUnbestaetigt = false;               // ein Fehlschlag ist die stärkere, definite Aussage
  _speicherFehlschlagAnzahlInFolge += 1;
  // Nachtrag 08.08.2026 (Zug 2): eine frühere Quittierung „trotzdem schließen" galt einem bekannten,
  // beurteilten Zustand — nicht diesem neuen Fehlschlag. Sie entwertet sich, sonst wäre eine ALTE
  // Zustimmung stillschweigend die Deckung für einen Verlust, den die Nutzerin nie gesehen hat.
  _dateiVerlustQuittiert = false;
  try { renderSaveStatus(); } catch (_) {}
}
// Persistenz Stück 5 (Nachtrag 08.08.2026, Zug 2) — EIN Prüfpunkt für JEDEN Aufrufer von
// kernAPI.speichern(): depotInternSichern() liefert bei Fehlschlag jetzt den String
// 'fehlgeschlagen' (kein Wurf), depotInDateiSichern() kann weiterhin werfen (Datei-/Picker-Fehler,
// Sub-Versiegelung). Beide Formen laufen hier zusammen — jede Aufrufstelle braucht nur EINE Zeile
// statt einer eigenen try/catch-Fallunterscheidung. REGEL: kein `catch (_) {}` mehr auf einem
// Schreibpfad — jeder Aufrufer von kernAPI.speichern() ruft stattdessen dies.
/* SPEICHERN-MELDET-ERFOLG-OHNE-SCHREIBEN (22.12.2026; U2-ADR-097 §13): Erfolg ist nur, was am Ziel dieses Modus angekommen ist — im
   internen Modus 'intern', sonst 'datei' oder 'geteilt'. Vorher galt alles außer 'fehlgeschlagen' als Erfolg, auch ein abgebrochener
   Speicherdialog, ein Konflikt und eine fehlende Sitzung. Bei einem Konflikt wartet der Prüfpunkt die Wahl der Person ab.
     'gespeichert'    geschrieben
     'unbestaetigt'   ein Download ging hinaus, die Ankunft ist unbekannt (der Kopf fragt nach der Datei)
     'nur-datei'      im internen Modus „Erst als Datei sichern“: die Datei trägt den Stand, auf dem Gerät steht der des anderen Fensters.
                      Die Person erfährt es mit `nurDateiText`, der Kopf zeigt den offenen Konflikt. Nach einem Download ist die Ankunft
                      der Datei unbekannt; dann sagt es `unbestaetigtText`
     'nicht'          nirgends geschrieben; die Person erfährt es hier, mit `nichtText` oder dem Satz zum Grund
   `ohneToast` schweigt (beim Schließen läse die Meldung niemand). */
async function speichernErgebnis(optionen) {
  let weg;
  try {
    weg = await kernAPI.speichern(optionen);
    while (weg === 'konflikt' && _konfliktAusgang) weg = await _konfliktAusgang;
    // depotInternSichern() markiert einen Fehlschlag SELBST, bevor es zurückkehrt; ein zweiter Aufruf hier zählte ihn doppelt.
  } catch (fehler) {
    markiereSpeichernFehlgeschlagen(fehler);
    weg = 'fehlgeschlagen';
  }
  const intern = internerSpeicherModus();
  if (intern ? weg === 'intern' : (weg === 'datei' || weg === 'geteilt')) return 'gespeichert';
  const o = optionen || {};
  const sagen = (text, art) => { if (!o.ohneToast && text) { try { ui.toast(text, art); } catch (_) {} } };
  if (intern && (weg === 'datei' || weg === 'geteilt')) { sagen(o.nurDateiText, 'warn'); return 'nur-datei'; }
  if (intern && (weg === 'download' || weg === 'zielverlust')) {   // ob die Datei ankam, ist unbekannt: nie „steht in der Datei“
    sagen(o.unbestaetigtText, 'warn');
    return 'nur-datei';
  }
  if (weg === 'download' || weg === 'zielverlust') {
    if (weg === 'download') sagen(STRINGS.saveStatusUnbestaetigt, 'info');   // 'zielverlust' hat seine eigene Ansage
    return 'unbestaetigt';
  }
  if (weg === 'fehlgeschlagen') sagen(o.nichtText || STRINGS.saveStatusFehlgeschlagen, 'fehler');
  else if (weg === 'abgebrochen') sagen(o.nichtText || STRINGS.d40SchliessenText, 'warn');
  else if (weg === 'kein-schluessel' || weg === 'nur-lesen' || weg === 'konflikt') sagen(o.nichtText || STRINGS.saveStatusFehlgeschlagenKurz, 'warn');
  return 'nicht';
}
async function speichernOderFehlschlagMarkieren(optionen) {
  return (await speichernErgebnis(optionen)) === 'gespeichert';
}
/* Eine Änderung am Zugang (Wiederherstellungs-Code, Fach): Kommt sie nirgends an, nimmt `zuruecknehmen` sie im Arbeitsspeicher zurück. Kam sie
   nur in der Datei an, bleibt sie: Nähme die Anwendung sie zurück, entfernte die nächste Sicherungskopie einen aufgeschriebenen Code aus der
   Datei oder brächte einen entfernten zurück (ZUGANG-RUECKNAHME-GEGEN-DATEI).
   Sonst gälte ein Code als entfernt, der die Datei weiter öffnet, oder als eingerichtet, der nichts öffnet. Das stille Sichern läuft
   daneben und kann die Änderung schon geschrieben haben; darum wird nach dem Zurücknehmen noch einmal gesichert. */
let _zugangErgebnis = null;   // Ergebnis der letzten Zugangsänderung, für Wege, deren Rückgabe etwas anderes trägt
async function zugangsAenderungSpeichern(zuruecknehmen) {
  const generation = _dialogGeneration;
  markiereUngespeichert(1);
  const ergebnis = await speichernErgebnis({ nichtText: STRINGS.zugangUnveraendert, nurDateiText: STRINGS.zugangNurInDatei,
    unbestaetigtText: STRINGS.zugangDateiUnbestaetigt });
  _zugangErgebnis = ergebnis;
  if (ergebnis === 'nicht' && generation === _dialogGeneration) {   // nach einer Sperre gibt es nichts mehr zurückzunehmen
    zuruecknehmen();
    if (internerSpeicherModus()) markiereUngespeichert(1);
  }
  return ergebnis;
}
