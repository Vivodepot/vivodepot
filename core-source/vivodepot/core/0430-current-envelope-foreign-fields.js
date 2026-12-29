/* { uuid, felder } — die unbekannten Umschlag-Felder des GEÖFFNETEN Depots. DATENTRENNUNG: die Bindung an die `uuid` ist der EINE
   Riegel dagegen, dass ein Feld aus Depot A im Umschlag von Depot B auftaucht (auch ein künftiger Weg, der `aktuelleDepotUUID` setzt,
   ohne hier etwas zurückzusetzen, kann es nicht durchreichen); `depotAnlegen` setzt deshalb NICHT zurück — ein zweiter Riegel wäre
   ungeprüft, weil er den ersten deckte. Zurückgesetzt wird beim Öffnen (dieselbe uuid, ältere Kopie ohne das Feld) und beim Wischen der
   Sitzung (RAM-Hygiene, geprüft über `_umschlagFremdfelder` in tests/load-kern.js). */
let aktuelleUmschlagFremdfelder = null;
// Neutraler Default: erster Eintrag aus dem Sektor-Katalog, null wenn leer. Kein
// Sektor-Name hartcodiert; ein `renderSektor(null)` rendert eine Leer-Sicht (s. u.).
let aktiverSektorId = (bereicheAlle()[0] && bereicheAlle()[0].id) || null;
let aktiveAnsicht = 'sektor';     // 'sektor' | 'verwaltung' | 'situation' — welche Hauptansicht der Content zeigt
let aktiveSituationId = null;     // U2-ADR-012: aktive Situation, wenn aktiveAnsicht === 'situation'
let aktiveLageId = null;          // U2-ADR-117: aktive Lebenslage, wenn aktiveAnsicht === 'lebenslage'
// War die App bereits betreten (Nachtrag Suchfunktion, 02.08.2026)? Reines JS-Flag statt einer
// DOM-Klassen-Prüfung (#app.an) — die Klasse ist ein Rendering-Detail und in der Testumgebung
// (load-kern.js-Stub) nicht zuverlässig abfragbar. Gesetzt in betreteApp(), zurückgesetzt in
// renderWelcome() (jeder Aufruf davon bedeutet: die App wird gerade verlassen/neu betreten).
let _appBereitsBetreten = false;
// (Umbau „Lesemodus abschaffen, immer editierbar", 06.06.2026): das frühere Bearbeiten-Modus-
// Flag ist ersatzlos entfallen. Es gibt nur noch EINE Sicht; das Schreibrecht-Gate ist allein
// Modus.darfBearbeiten(). Notfall: allein das Gate (bearbeitung 'gesperrt' → feldWertHTML im Sektor-
// Render). (Der frühere Angehörigen-Modus ist entfernt, 19.09.2026, ANG1: die Blätter sind ein Template,
// ihre Ansicht `angehoerigen-blatt` ist eine gewöhnliche, lesende Ansicht.) Auto-Save
// pro Feld via delegiertem blur/change-Listener auf #content.
// Wizard-Maschine (Teil 2): welcher Wizard läuft, an welchem Schritt, und ggf. ein
// Validierungs-Fehlergrund des aktuellen Schritts (für die Inline-Anzeige).
let aktiverWizardId = null;       // null = kein Wizard aktiv; sonst id aus WIZARD_BY_ID
let wizardSchrittIndex = 0;       // 0-basiert; Anzeige „Schritt X von Y" addiert 1
let wizardFehlerGrund = null;     // null | 'datum' | 'zahl' | 'auswahl' | … (feldValidieren-Grund)
let wizardZeilenFehler = {};     // U-AS: Fehlergrund je Zeile der Assistenten-Seite (Index in def.schritte → Grund)
let wizardZeilenEingabe = {};    // U-AS: die abgelehnte Eingabe je Zeile — sie bleibt nach dem Neuaufbau sichtbar im Feld, gespeichert wird sie nie
let wizardRueckkehr = null;       // Bug 1: Rückkehr-Kontext, beim START festgehalten ({ansicht,sektorId,situationId})
// U2-ADR-078: der passwortlose Stufe-1-Sanitäter-Cache ist entfernt. Die Notfall-Sicht
// (renderQuickView) baut ausschließlich LIVE aus dem offenen Depot (`cardModel`),
// hinter dem Passwort. Kein `scannedCard`-Datei-Cache mehr.

/* ── Vorschau-/Umsehen-Modus (passwortloser Erstbesuch) ───────────────────────
   Ein Erstbesucher betritt die App OHNE Passwort/ohne Depot und sieht die leere
   Struktur. Träger ist ein flüchtiges, NICHT verschlüsseltes In-Memory-Depot
   (leeresDepot() + Marker data._vorschau = true). KEINE Krypto, KEIN Passwort —
   die Krypto-Schicht wird nicht angefasst, die Session-Schlüssel/Salts bleiben
   null. Beim Übergang zum echten (verschlüsselten) Depot werden die in der Vorschau
   eingetragenen Inhalte übernommen (kein stiller Datenverlust). Dies ist NICHT der
   alte Entwickler-Demo-Modus (?dev=1) — der bleibt unangetastet und aus. */
// Einquelliger Marker: Sind wir gerade im passwortlosen Vorschau-Modus?
function imVorschau() { return !!(data && data._vorschau); }
/* Befund M10 (HOCH, Vorschau v998): „Sie können jederzeit aufhören: Was Sie eintragen, speichert sich … von selbst“ stand am Fuß jeder Bereichsseite
   auch in der Vorschau, die oben sagt „Sie sehen sich gerade um … ohne zu speichern“. Die Zeile gibt es nur im echten Depot. */
function pausenZeileHTML() {
  if (imVorschau()) return '';
  return '<p class="pause-erlaubnis">' + escapeHTML(speicherSatz('bereichsende')) + '</p>';
}
// Erzeugt das flüchtige Vorschau-Depot (kein Passwort, keine Session-Krypto).
function vorschauDepotErzeugen() {
  _bereichsKatalogPflicht();   // sonst ließen sich Angaben eintragen, aus denen kein Depot werden kann
  data = leeresDepot();
  // U2-ADR-252 Teil 3 — dieselbe Vererbung wie in depotAnlegen(): ohne diesen Aufruf zeigte die
  // Vorschau ein vor dem Depot angedocktes Modul nie, obwohl es geprüft und angenommen wurde.
  // VOR der Geister-Reparatur (Teil 1) unten, damit deren Registry-Aufbau schon den frisch
  // übernommenen Inhalt sieht, nicht den alten Stand.
  _vorDepotModulInsDepotUebernehmen();
  // U2-ADR-252 Teil 1 — dieselbe Geister-Reparatur wie in depotAnlegen(): ohne diesen Aufruf
  // zeigte auch die Vorschau den Inhalt eines zuvor offenen Depots weiter an.
  _alleModulRegisterAusDepotAnmelden(data);
  data._vorschau = true;                  // Marker — von leeresDepot() bewusst NICHT gesetzt
  _einstiegsmarke = 'vorschau';            // Nachtrag 08.08.2026 — s. Definition bei fehlermeldungFuer()
  // Keine Session: Master-/Depot-Schlüssel und Salts bleiben leer. Speichern/Export sind
  // gegated (führen zum „Jetzt Depot anlegen"-Schritt), depotSerialisieren() wird nie erreicht.
  aktuelleSalt = null; aktuelleDepotSalt = null; aktuelleDepotUUID = null; aktuelleUmschlagFremdfelder = null; _whcHuelle = null; _sitzungSchluesselUngewiss = false; _ankerUeberFach = false;
  VdCrypto.sitzungBeenden();
  sitzungsAkteur = null;
}
/* Befund U1 (24.11.2026): „Erst umsehen“ führte auf leere Bereiche mit „Ihre Angaben fehlen noch“. Entschieden ist ein gefülltes,
   als erfunden gekennzeichnetes Beispiel über alle Bereiche, Speichern gesperrt, nichts davon übernehmbar (U2-ADR-035 „reine Schau“).
   Die Angaben sind die Beispielwerte der Felder selbst (`beispiel`, sonst der Platzhalter), also aus dem Template bzw. dem Sprachmodul
   des Produkts, je Sprache. Ein Bereich, ein Template oder ein Produkt bringt seine Beispiele mit; der Kern nennt keinen Bereich und
   kein Feld. Gesetzt werden Text- und Langtextfelder, bei Listen ein Eintrag aus den Unterfeldern mit Beispielwert. Ohne Beispielwerte
   bleibt die Vorschau leer wie vorher. Probe: tests/umsehen-beispiel-gefuellt.test.js. */
const _BEISPIEL_FELDTYPEN = Object.freeze(['text', 'textarea']);
function _beispielWert(f) {
  return (f && _BEISPIEL_FELDTYPEN.indexOf(f.typ) >= 0 && typeof f.beispiel === 'string' && f.beispiel.trim()) ? f.beispiel : null;
}
// Je Feld mit Beispiel: [Bereich, Feld, Wert] oder [Bereich, Feld, null, {Unterfeld: Wert}] für einen Listeneintrag.
function beispielAngaben() {
  const raus = [];
  for (const b of bereicheAlle()) {
    for (const f of bereichFelder(b)) {
      if (f.nurAnzeige === true || feldNurMitWertUndLeer(f, undefined)) continue;   // was ein leeres Depot nicht zeigt, zeigt auch das Beispiel nicht
      const w = _beispielWert(f);
      // Ein Feld mit Codeliste trägt eine Chip-Liste; der Beispielwert wird ihr Chip, sonst lesen Karte, PDF und QR nichts.
      if (w !== null && f.codeListe) { raus.push([b.id, f.id, null, { text: w }]); continue; }
      if (w !== null) { raus.push([b.id, f.id, w]); continue; }
      const eintrag = {};
      for (const u of (Array.isArray(f.unterFelder) ? f.unterFelder : [])) { const uw = _beispielWert(u); if (uw !== null) eintrag[u.id] = uw; }
      if (Object.keys(eintrag).length) raus.push([b.id, f.id, null, eintrag]);
    }
  }
  return raus;
}
function imBeispiel() { return !!(data && data._beispiel && imVorschau()); }
// Der Streifen über der Ansicht (Variante A, P01): der Satz und der eine Hauptknopf „Eigenes Depot anlegen“. Das Beispiel ist
// schreibgeschützt; der Knopf ist der einzige Anlege-Weg darin (der obere Hinweis weicht) und führt nach dem Anlegen in den
// Bereich zurück, der gerade offen war — leer, denn vom Beispiel geht nichts mit. Stellt die Ansicht schon selbst einen Weg
// hin (der Knopf in „Sub-Depots“), bleibt es beim Satz: je Ansicht genau ein Weg.
// Was der Streifen trägt (rein, ohne DOM): der Satz und, wenn die Ansicht nicht schon selbst einen Weg hat, der Hauptknopf.
function beispielStreifenTeile(wegSchonDa) {
  const sektor = aktiveAnsicht === 'sektor' ? (aktiverSektorId || '') : '';
  return { text: STRINGS.beispielStreifen, knopf: wegSchonDa ? null : { text: STRINGS.beispielAnlegenKnopf, sektor } };
}
function beispielStreifenStellen(wegSchonDa) {
  if (!imBeispiel()) return null;
  const c = document.getElementById('content');
  if (!c) return null;
  const teile = beispielStreifenTeile(wegSchonDa);
  const el = document.createElement('div');
  el.className = 'hinweis-box';
  el.setAttribute('role', 'note');
  el.setAttribute('data-beispiel', '1');
  const satz = document.createElement('p');
  satz.textContent = teile.text;
  el.appendChild(satz);
  if (teile.knopf) {
    const zeile = document.createElement('p');
    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'btn';
    knopf.setAttribute('data-anlegen-weg', '');
    knopf.setAttribute('data-umschau-eintragen', '1');
    knopf.setAttribute('data-umschau-sektor', teile.knopf.sektor);
    knopf.textContent = teile.knopf.text;
    zeile.appendChild(knopf);
    el.appendChild(zeile);
  }
  c.insertBefore(el, c.firstChild);
  _anlegenKarteImInhalt = true;   // der Knopf im Streifen (oder der der Ansicht) ist der Weg: der obere Hinweis weicht
  try { _pwHinweisStellen(); } catch (_) {}
  return el;
}
// Setzt die Beispielangaben ins frische Vorschau-Depot; liefert die Zahl der gesetzten Angaben.
function beispielAngabenEinsetzen() {
  if (!imVorschau()) return 0;
  const sektoren = Object.assign({}, data.sektoren || {});
  let n = 0;
  for (const [sektor, feld, wert, eintrag] of beispielAngaben()) {
    const s = Object.assign({}, sektoren[sektor] || {});
    s[feld] = eintrag ? [Object.assign({ id: 'beispiel-' + sektor + '-' + feld }, eintrag)] : wert;   // feste Kennung: zwei Läufe zeigen dasselbe Beispiel
    sektoren[sektor] = s;
    n++;
  }
  if (n) { data.sektoren = sektoren; data._beispiel = true; }
  return n;
}
// Hat der Nutzer in der Vorschau bereits etwas Eigenes eingetragen? (für die Verlassen-Warnung
// und um zu entscheiden, ob eine Übernahme überhaupt nötig ist). Prüft die Inhalts-Sammlungen.
function vorschauHatDaten(d) {
  if (!d) return false;
  if (d._beispiel) return false;   // das erfundene Beispiel ist schreibgeschützt und kein Inhalt der Person (Befund U1, Variante A)
  if ((d.menschen && d.menschen.length) || (d.institutionen && d.institutionen.length) ||
      (d.mappe && d.mappe.length) || (d.schwangerschaften && d.schwangerschaften.length)) return true;
  const nichtLeer = (obj) => obj && Object.keys(obj).some(k => obj[k] && typeof obj[k] === 'object'
    ? Object.keys(obj[k]).length > 0 : obj[k] != null && obj[k] !== '');
  if (nichtLeer(d.sektoren)) return true;
  if (nichtLeer(d.situationen)) return true;
  // Ablaufdaten und „ausdrücklich keine“ sind Angaben der Person wie jedes Feld (Befund VORSCHAU-UEBERNAHME-VERLIERT-NEBENABLAGEN,
  // 13.11.2026). Probe: tests/vorschau-uebernahme-nebenablagen.test.js.
  for (const n of _RUHEND_WECKENDE_NEBENABLAGEN) if (nichtLeer(d[n])) return true;
  if (d.urheberschaft && Object.keys(d.urheberschaft).length) return true;
  return false;
}
// Übernimmt die in der Vorschau eingetragenen INHALTE in das frisch angelegte (echte) Depot.
// Kopiert nur Nutz-Inhalte; die frischen Krypto-/Verwaltungs-Metadaten des neuen Depots
// (schemaVersion, kryptoVersion, verwaltungsTyp, …) bleiben unberührt. Der _vorschau-Marker
// wird NICHT übernommen — das echte Depot ist keine Vorschau mehr.
function vorschauDatenUebernehmen(alt) {
  if (!alt || !data) return;
  if (alt._beispiel) return;   // Anlegen aus dem Beispiel verwirft die Vorschau ganz: das Depot beginnt leer (Befund U1, Variante A)
  const inhaltsFelder = ['menschen', 'institutionen', 'mappe', 'sektoren', 'situationen',
    'urheberschaft', 'codes', 'sensibelFelder', 'schwangerschaften', '_letzterAnlass', 'fragen', 'posteingang', 'messwerte',   // fragen: U2-ADR-523; posteingang: U2-ADR-529; messwerte: Schema 110
    // Die Nebenablagen eines Bereichs (Ablaufdaten, „ausdrücklich keine“) gehen mit; vorher blieben sie still zurück
    // (Befund VORSCHAU-UEBERNAHME-VERLIERT-NEBENABLAGEN, 13.11.2026, tests/vorschau-uebernahme-nebenablagen.test.js).
    ..._RUHEND_WECKENDE_NEBENABLAGEN];
  for (const f of inhaltsFelder) {
    if (alt[f] !== undefined && alt[f] !== null) data[f] = alt[f];
  }
}

/* ── Vorführung (Beispiel-Depot, das nichts verlässt) — 15.09.2026 ─────────────────────────────
   Ein gebackenes Produkt: `tools/vorfuehrung-showcase-erzeugen.js` schreibt die Nutzlast in den
   Block AB_WERK_SHOWCASE (erfundene Beispielperson, Szenen-Texte, Zeiten). Im Ab-Werk-Kern ist der
   Block `null` — dann ist keine Zeile dieses Abschnitts erreichbar und der Kern verhält sich wie
   vorher (Probe: tests/vorfuehrung-showcase.test.js).

   WARUM GEBACKEN: CSP `connect-src 'none'` und `frame-ancestors 'none'` — keine Datei zum
   Nachladen, keine Kiosk-Hülle. Die Beispieldaten müssen in der ausgelieferten Datei stehen.

   ZUSTAND: Die Vorführung SETZT AUF DIE VORSCHAU AUF. `data._vorschau` bleibt gesetzt, also gelten
   alle ihre Sperren (kein IDB-Schreiben, kein Datei-Autosave, ohne Sitzungs-Akteur read-only über
   Modus.darfBearbeiten). Zusätzlich markiert `data._vorfuehrung`; gesperrt sind darüber hinaus
   jeder Übergang in ein echtes Depot (Passwort setzen, Anlegen, Öffnen, Sub-Depot), Modul-Einlass,
   Import und jeder Datei-Download. Ein Download zeigt stattdessen, was hinausginge (ansehen ja,
   herunterladen nein).

   Name: „Vorführung"/„showcase", NICHT „Demo" — der Entwickler-Umschalter `?dev=1` heißt so. */
/* ── Auslieferungsform: was für ein Stück Ware ist diese Datei? ──────────────────────
   Der Konfektionierer backt hier `{ art: 'stick' }` ein, wenn die Datei auf einen Stick
   ausgeliefert wird. Leer (null) heißt: heruntergeladene Datei auf dem eigenen Rechner oder
   gehostete App — dort ändert sich nichts.
   WARUM EIN MERKMAL UND KEINE ERKENNUNG: `file://` sieht auf dem Stick genauso aus wie im
   Download-Ordner der eigenen Nutzerin. Den Pfad zu deuten (/Volumes, Laufwerksbuchstabe)
   wäre Raten und dieselbe Sorte Sniffing, die U2-ADR-097 §12 ausschließt. */
/* AB_WERK_AUSGABE:BEGIN */
const AB_WERK_AUSGABE = null;
/* AB_WERK_AUSGABE:END */
// Stick-Ausgabe UND wirklich von der Datei gestartet — beides, sonst gilt der Stick-Weg nicht.
function stickAusgabe() {
  return !!(typeof AB_WERK_AUSGABE === 'object' && AB_WERK_AUSGABE && AB_WERK_AUSGABE.art === 'stick');
}
function stickWegGilt() { return stickAusgabe() && _istDateiHerkunft(); }

/* AB_WERK_SHOWCASE:BEGIN */
const AB_WERK_SHOWCASE = null;
/* AB_WERK_SHOWCASE:END */

// Die Ansichten, die eine Station ansteuern kann. Das Werkzeug prüft die Szenen-Datei gegen diese
// Liste — eine Station mit unbekannter Ansicht wird nicht still übersprungen, sondern nicht gebaut.
// Seit 26.09.2026 (Demos mit Handsteuerung): 'anfrage' (eine gebackene Anfrage kommt an), 'freigabe' (Herausgeben mit
// Auswahl), 'kreise' (die Empfängerkreise in den Einstellungen: wer welchen Teil bekommt) und 'blatt' (ein Angehörigen-Blatt,
// z. B. „Behörden und Nachlass“: was die Familie jetzt braucht). Seit 28.09.2026 (Demo „Patientin“): 'mappe' — „Meine Dokumente“,
// die Produktansicht selbst, in der eine Bürgerin ihre eingelesenen Originalbefunde findet. Seit 06.10.2026 (VERTAMA, „das herausgeben
// ist mir noch nicht klar genug gezeigt“): 'ausgabe' — die Station fährt einen Ausgabeweg des Produkts und zeigt die geschriebene Datei;
// `ziel` ist die Kennung des Ausgabewegs (wie die Demo-Matrix sie führt), fahrbar sind die in vorfuehrungAusgaben().
/* What a demo shows of a format stands in the module (`format-angaben`, entry `showcase`): `views` are stations that show the file of a format
   (`format`, `name` for the title, `excerpt` for the entries to show), `links` are outputs that turn that file into a link, `readable` are the types of a file
   that the window shows as text. The build checks the entry (tools/lib/produkt-text-erzeugen.js, _showcaseCheck). Read when asked, the tables of the modules
   are built further down. */
function _vorfuehrungAngabe(table, name) { return _eigenerWert(formatAngaben('showcase')[table] || {}, name); }
function vorfuehrungAnsichten() { return Object.freeze(['uebersicht', 'bereich', 'mappe', 'anlass', ...Object.keys(formatAngaben('showcase').views || {}), ...(_QUICK_VIEW.station ? [_QUICK_VIEW.station] : []), 'schluss', 'anfrage', 'freigabe', 'kreise', 'blatt', 'ausgabe', 'frage', 'question-sheet']); }
// Die Ausgabewege, die eine Station 'ausgabe' fahren kann. Jeder ruft denselben Weg wie der Knopf im Produkt; dateiAusgeben zeigt in der
// Vorführung an, statt herunterzuladen. Das Versprechen gilt erst, wenn das Versprochene wirklich passiert — darum gibt jeder sein Promise zurück.
function vorfuehrungAusgaben() { return Object.freeze({
  // Die Antwort auf die gebackene Anfrage, verschlüsselt wie beim Klick auf „Antworten“ — mit dem Einmalpasswort aus der Geschichte.
  'ausgabe:anfrage-antwort': () => {
    const a = _vorfuehrungAnfrageEintrag();
    if (!a) return Promise.resolve();
    oeffneAnfrage(a.id);
    const art = (a.anfrage.antwort && a.anfrage.antwort.art) || 'einmalpasswort';
    return anfrageAntwortDatensatzGeprueft(_anfrageUmschlagAusEintrag(a)).then((ds) =>
      _anfrageAntwortSchreiben(a, ds, art === 'einmalpasswort' ? { passwort: _vorfuehrungText('einmalpasswortBeispiel') } : {}));
  },
  /* Die Datei eines Formats als Link (05.11.2026, Demo Vertretung): derselbe Bau wie „Link senden“ im Produkt (crypto/health-link.js über
     die Datei der Station), aber mit der Beispiel-Adresse aus dem Szenario statt einer echten Ablage.
     Nichts wird abgelegt oder hochgeladen: die Datei steht nur im Dialog, der Link zeigt auf die Beispiel-Adresse.
     _ausgabeWegWaehlen bleibt, wie es ist (in der Vorführung ohne Wahl). */
  ...Object.fromEntries(Object.entries(formatAngaben('showcase').links || {}).map(([target, format]) => [target, () => _vorfuehrungLinkSenden(format)])),
}); }
/* Das Blatt für ein Gespräch (Fragen am Eintrag, U2-ADR-523) in der Vorführung, Ansicht 'question-sheet'. Es ist keine Datei,
   darum kein Ausgabeweg (vorfuehrungAusgaben zeigt eine Datei mit Auszug). Ziel 'freigabe': die Übersicht vor der Ausgabe, wie
   openQuestionSheet sie öffnet; die Vorführung bedient sie wie die Person: sie hakt jede Angabe aus `station.freigabe` an
   (Häkchen in Gruppen, Entscheidung 17.11.2026: Häkchen heißt „geht mit“), herausgegeben wird nichts. Ohne Ziel: das Blatt im Fenster statt über allem,
   damit die Notiz zu sehen bleibt; eine besonders geschützte Angabe steht nur darauf, wenn die Station sie freigibt, und die
   Freigabe wirkt wie in der Übersicht nur für dieses Blatt (exportAuswahlEphemerAnwenden). */
function _demoQuestionSheetRelease(station) {
  if (!station || !station.adressat) return;
  openQuestionSheet({ ref: station.adressat });
  const box = () => document.getElementById('modal-inhalt');
  for (const z of (Array.isArray(station.freigabe) ? station.freigabe : [])) {
    const [sektor, feld] = z.split('.');
    const h = box() && box().querySelector('input.export-haken[data-sektor="' + sektor + '"][data-feld="' + feld + '"]');
    if (h && !h.checked) h.click();
  }
}
function _demoQuestionSheet(station) {
  if (!station || !station.adressat) return Promise.resolve();
  const adressat = { ref: station.adressat };
  const ausschnitt = questionSheetFields(station.adressat);
  const zeigen = (optionen) => ui.modal({ titel: _questionSheetText('hint'),
    koerperHTML: questionSheetHTML(questionSheetModel(adressat, ausschnitt, optionen)),
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (sch) => sch(), ohneAbbrechen: true });
  const freigabe = Array.isArray(station.freigabe) ? station.freigabe : [];
  if (!freigabe.length) { zeigen({}); return Promise.resolve(); }
  const m = exportUebersichtModell(null, null, ausschnitt);
  return exportAuswahlEphemerAnwenden(m.enthalten.concat(m.zurueckgehalten), new Set(freigabe.map((z) => z.replace('.', '/'))), zeigen);
}
async function _vorfuehrungLinkSenden(format) {
  const file = vorfuehrungDatei(format);
  if (!file) return null;
  const { mime, label } = exportFormatFuerId(format);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: mime });
  const teile = await _calledFormat('keyedLink', 'from-file')(blob, { mime, label: String(label || '').slice(0, 80) });
  // Ohne Beispiel-Adresse kein Link: dann zeigt die Station nur die verschlüsselte Datei (wie jeder andere Ausgabeweg).
  const adresse = _vorfuehrungText('linkAblageBeispiel');
  let uri = null;
  if (adresse) { try { uri = _calledFormat('keyedLink', 'build')(teile, adresse); } catch (_) { uri = null; } }
  await _vorfuehrungAusgabeZeigen(new Blob([teile.jwe], { type: 'application/jose' }), STRINGS.linkSendenKnopf, null, uri);
  return { uri, jwe: teile.jwe };
}
function vorfuehrungHand() { return !!(AB_WERK_SHOWCASE && AB_WERK_SHOWCASE.steuerung === 'hand'); }

function _vorfuehrungNutzlastGueltig(n) {
  return !!(n && typeof n === 'object' && n.depot && typeof n.depot === 'object'
    && Array.isArray(n.stationen) && n.texte && typeof n.texte === 'object');
}
function vorfuehrungGebacken() { return _vorfuehrungNutzlastGueltig(AB_WERK_SHOWCASE); }
function imVorfuehrung() { return !!(data && data._vorfuehrung && imVorschau()); }

function _vorfuehrungText(schluessel) {
  const t = (AB_WERK_SHOWCASE && AB_WERK_SHOWCASE.texte) || {};
  return typeof t[schluessel] === 'string' ? t[schluessel] : '';
}

// Frisches Beispiel-Depot aus dem Block — bei jedem Start und jedem Leerlauf-Rücksetzen neu, damit
// nichts aus einer vorigen Bedienung stehen bleibt.
function vorfuehrungDepotErzeugen() {
  vorschauDepotErzeugen();
  vorschauDatenUebernehmen(JSON.parse(JSON.stringify(AB_WERK_SHOWCASE.depot)));
  // Die Empfängerkreise gehören zum Inhalt einer Demo, die zeigt, wer welchen Teil bekommt (Station 'kreise').
  if (Array.isArray(AB_WERK_SHOWCASE.depot.empfaengerkreise)) data.empfaengerkreise = JSON.parse(JSON.stringify(AB_WERK_SHOWCASE.depot.empfaengerkreise));
  _alleModulRegisterAusDepotAnmelden(data);
  data._vorfuehrung = true;
  _einstiegsmarke = 'vorfuehrung';
}
