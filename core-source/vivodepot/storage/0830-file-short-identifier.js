
// Lädt die Blackbox-Datei herunter (Browser-Transport). Reiner Download, keine Krypto.
/* Der Name der Person steht NIE im Dateinamen (28.09.2026, Befund DATEINAME-PERSON): ein Dateiname liegt außerhalb jeder
   Verschlüsselung — im Download-Ordner, in der Cloud, am Mail-Anhang. Bis dahin hieß die Übergabe-Datei „…-Sub_<Name>_<Datum>“
   (D36, zum Auseinanderhalten). Jetzt: Datum und die ersten vier Zeichen der Depot-Kennung; die Sub-Depot-Liste nennt
   dieselben vier Zeichen, und die Meldung nach dem Speichern sagt, für wen die Datei ist. Gehalten von
   der Probe gegen Personennamen in erzeugten Dateinamen. */
function _dateiKurzkennung(uuid) { return String(uuid || '').replace(/[^0-9a-fA-F]/g, '').slice(0, 4).toUpperCase(); }
function blackboxDateiname(depotUUID, jetzt) {
  const d = (jetzt && typeof jetzt.getDate === 'function' && !isNaN(jetzt)) ? jetzt : new Date();
  const datum = String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return _dateiNamePraefix() + '-' + _dateinameWort('dateinameSub') + '_' + datum + '_' + _dateiKurzkennung(depotUUID) + '.vivodepot';
}
function blackboxHerunterladen(datei) {
  const blob = new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' });
  return dateiAusgeben(blob, blackboxDateiname(datei.depotUUID), 'application/octet-stream');
}

/* ══ KIND-DATEI — das Kind übernimmt sein Sub-Depot ohne Mitwirkung der Eltern (U2-ADR-454) ══════════
   Die Website verspricht: „Ihr Kind kann es später übernehmen, ohne dass Sie mitwirken müssen.“ Bis hierher
   ging das nicht: das Sub-Depot liegt als eigener Umschlag INNERHALB der Anker-Datei, und die ist mit dem
   Anker-Passwort verschlossen. Dem Kind fehlte nicht das Passwort, sondern die DATEI.

   DIE KIND-DATEI ist die Übergabe-Datei (`depotDateiAusUmschlag`, verbatim, keine Krypto), aber an einem
   Ort, den die haltende Person EINMAL einrichtet, und danach mit jedem Sichern nachgezogen. Das Kind öffnet
   sie allein mit seinem Passwort über die Startseite (U2-ADR-124 Zug 2) und hat ein eigenes Depot.
   „Mitwirken“ heisst einmal beim Einrichten, nicht beim Übernehmen (Produktentscheidung 29.09.2026).

   DER ORT IST EINE SCHNITTSTELLE, keine Fallunterscheidung am Aufrufer (`KIND_DATEI_ORTE`). Jeder Ort sagt,
   ob er verfügbar ist, richtet sich mit einer Nutzergeste ein und schreibt. Was die Sitzung überdauern darf,
   steht in `eintrag.kindDatei.ziel` (heute immer null); was nur die Sitzung hält (das Datei-Handle), steht
   in `_kindDateiSitzungsZiele`. Ein Solid Pod dockt als dritter Ort an, mit einer Pod-Adresse als `ziel` —
   ohne Umbau hier (U2-ADR-454; gebaut mit dem Posteingang, dieselbe Solid-OIDC-Anmeldung).

   DIE EHRLICHE GRENZE: Datei-Handles leben nur in der Sitzung (U2-ADR-031, Entscheidung 1=A). Ohne Handle
   — jede neue Sitzung, Safari, iOS — zeigt das Prüfblatt, dass die Kind-Datei älter ist als der Stand, mit
   einem Knopf. Die Kind-Datei ist so frisch wie ihr letztes Schreiben; das sagt auch das Übergabeblatt. */
const _kindDateiSitzungsZiele = new Map();   // depotUUID → FileSystemFileHandle, NUR RAM (U2-ADR-031)

// Stand einer Kind-Datei: ein Fingerabdruck des Umschlags, keine Sicherheitseigenschaft — er beantwortet nur
// „ist das geschriebene dasselbe wie das jetzige?“. Jedes Neuversiegeln erzeugt frische IVs, also einen neuen Stand.
function _standAusText(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return s.length.toString(36) + '-' + h.toString(36);
}
// Ein Stand, festgehalten bis v969 über die Hülle: er bleibt gültig, damit die erste Schreibung nach dem Wechsel kein Konflikt ist.
function _kindDateiStandHuelle(umschlag) {
  return _standAusText(JSON.stringify({ dateiTyp: UMSCHLAG_HUELLE_ALT, formatVersion: 1, umschlag: depotDateiAusUmschlag(umschlag) }));
}
function kindDateiStand(umschlag) { return _standAusText(JSON.stringify(depotDateiAusUmschlag(umschlag))); }

// Der Datei-Ort, in zwei benannten Schritten (so ordnet der Ausgabewege-Wächter sie ein): den Ort wählen, dann schreiben.
async function _kindDateiOrtWaehlen(depotUUID) {
  const handle = await window.showSaveFilePicker({
    suggestedName: blackboxDateiname(depotUUID),
    types: [{ description: STRINGS.childFileKind, accept: { 'application/octet-stream': ['.vivodepot'] } }],
  });
  _kindDateiSitzungsZiele.set(depotUUID, handle);
  return null;                                              // nichts, was die Sitzung überdauert
}
// Vor dem Schreiben die Platte lesen (Befund KINDDATEI-UEBERSCHREIBT-EIGENE-KOPIE): liegt dort ein anderer Stand als der
// zuletzt geschriebene — etwa die eigene Kopie der Person, mit ihrem Passwort gesichert —, wird nicht geschrieben.
// Verglichen wird am Umschlag, nicht am Dateitext, damit eine andere Schreibform derselben Datei kein Konflikt ist.
// Ohne festgehaltenen Stand (gleich nach dem Einrichten) bestätigt die Geste des Pickers das Überschreiben.
async function _kindDateiPlatteFremd(handle, stand) {
  if (stand == null) return false;
  let text;
  try {
    const f = await handle.getFile();
    if (!f || !f.size) return false;                        // leere Datei: nichts zu verlieren
    text = await f.text();
  } catch (_) { return true; }                              // nicht lesbar: nicht blind schreiben
  try { const u = umschlagAusDatei(JSON.parse(magicStrippen(text).json)); return kindDateiStand(u) !== stand && _kindDateiStandHuelle(u) !== stand; }
  catch (_) { return true; }                                // keine Übergabe-Datei: fremde Datei
}
async function _kindDateiInHandleSchreiben(depotUUID, datei, _ziel, stand) {
  const handle = _kindDateiSitzungsZiele.get(depotUUID);
  if (!handle) return 'kein-ziel';
  try {
    if (await _dateiHandleBerechtigungPruefen(handle) !== 'granted') { _kindDateiSitzungsZiele.delete(depotUUID); return 'kein-ziel'; }
    if (await _kindDateiPlatteFremd(handle, stand)) return 'konflikt';
    const w = await handle.createWritable();
    await w.write(new Blob([dateiMitMagic(JSON.stringify(datei, null, 2))], { type: 'application/octet-stream' }));
    await w.close();
    return 'geschrieben';
  } catch (e) {
    _kindDateiSitzungsZiele.delete(depotUUID);
    return (e && e.name === 'AbortError') ? 'abgebrochen' : 'kein-ziel';
  }
}
async function _kindDateiAusgebenAlsOrt(depotUUID, datei) {
  const weg = await kindDateiAusgeben(datei);
  return (weg === 'abgebrochen' || weg === 'vorschau') ? 'abgebrochen' : 'geschrieben';
}

/* Der Pod-Ort (U2-ADR-454, dritter Ort; Nachtrag zu U2-ADR-512). Die Kind-Datei liegt unter einem festen Pfad im eigenen Pod
   und ist für die WebID des Kindes lesbar; das Kind holt sie dort, ohne dass die Eltern mitwirken. Für die Brücke ist das Kind
   eine Stelle (Art `stelle`, U2-ADR-520): derselbe Schreibweg, dieselbe Regel, nur Lesen. Bedingungen (Krypto 05.11. und
   06.11.2026), je eine Probe in tests/kind-datei-pod-ort.test.js:
   - Hinaus geht nur die Hülle (`_huelleFuerAussenablage`); die Brücke prüft sie vor dem Netz wie jede Ablage.
   - Das erste Schreiben legt eine Ablage für die WebID des Kindes an (Zufallspfad der Brücke, Regel, Grant, Verzeichnis,
     Ablauf). Die Antwort trägt Adresse und ETag; beide hält `ziel`. Jedes weitere Schreiben ersetzt den Stand an dieser
     Adresse, nur auf das ETag des zuletzt geschriebenen Stands. Liegt dort ein anderer Stand, schreibt die Brücke nichts und
     meldet den Konflikt.
   - Die WebID des Kindes trägt die Person einmal ein und bestätigt sie mit dem Klick; sie steht in `ziel.webid`.
   - Die Ablage läuft nach der Frist des Rechtsraums ab der Volljährigkeit ab: dann nimmt die Brücke sie zurück. Das Geburtsjahr holt
     der Pod-Ort aus der verknüpften Person; ohne Geburtsjahr gibt es keine Ablage im Pod (Befund KIND-POD-OHNE-ABLAUF).
     Zurücknehmen kann die Person sie jederzeit.
   Jedes Schreiben öffnet die Brücke, braucht also eine Geste: der Ort schreibt nie still mit (`sitzungsbereit` ist false). */
/* Wie lange die Ablage bleibt, sagt das Rechtsraum-Modul (`regeln.volljaehrigAb`, `regeln.kindAblage`), mit der Rechtsgrundlage. Beide Angaben
   gelten nur zusammen und nur aus dem Modul ab Werk. Fehlt eine, entsteht keine neue Ablage; eine vorhandene bleibt, wie sie ist. */
function _kindPodFristJahre() {
  try {
    const m = _rechtsraumModulDerZusammenstellung(), k = m && m.regeln && m.regeln.kindAblage;
    return k && Number.isInteger(k.fristJahre) ? k.fristJahre : null;
  } catch (_) { return null; }
}
function _kindPodFristFehlt() { return _volljaehrigAb() == null || _kindPodFristJahre() == null; }
function _kindPodWebidPruefen(s) {
  const u = podAdressePruefen(typeof s === 'string' ? s.trim() : s, 'stelle');
  return u && !Array.from('<>"{}|\\^`').some((z) => u.href.includes(z)) ? u.href : null;
}
/* Der Ablauf steht im Klartext beim Pod-Anbieter (Ablaufliste, Grant). Darum ist er der Jahreswechsel nach dem Jahr, in dem
   die Frist endet (in Deutschland wird das Kind dann 24): daraus folgt höchstens das Geburtsjahr, nie Tag und Monat (Befund KIND-ABLAUF-VERRAET-GEBURTSDATUM,
   07.11.2026, Datenminimierung Art. 5 Abs. 1 lit. c DSGVO). Der Tag liegt nie vor dem 24. Geburtstag, und der 31.12. gehört
   noch ganz dem Kind. Ein früher gespeicherter Ablauf geht nur auf den nächsten Jahreswechsel gehoben hinaus, und podAblegen
   nimmt für die Kind-Datei keinen anderen an, auch keinen fehlenden (Befund KIND-POD-OHNE-ABLAUF, 07.11.2026). */
function _kindPodJahreswechsel(ms) {
  if (!Number.isFinite(ms)) return null;
  const jahr = new Date(ms).getUTCFullYear();
  return Date.UTC(jahr, 0, 1) === ms ? ms : Date.UTC(jahr + 1, 0, 1);
}
function _kindPodIstJahreswechsel(ms) { return Number.isFinite(ms) && _kindPodJahreswechsel(ms) === ms; }
function _kindPodAblauf(geburtsjahr) {
  const t = String(geburtsjahr == null ? '' : geburtsjahr).trim();
  if (!/^\d{4}$/.test(t) || _kindPodFristFehlt()) return null;
  return Date.UTC(Number(t) + _volljaehrigAb() + _kindPodFristJahre() + 1, 0, 1);
}
// Das Geburtsjahr des Kindes aus der verknüpften Person (vertreteneRegisterId): aus dem Geburtsdatum, sonst aus dem Jahr allein.
function _kindPodGeburtsjahr(e) {
  const menschen = (ankerDaten() && Array.isArray(ankerDaten().menschen)) ? ankerDaten().menschen : [];
  const p = (e && e.vertreteneRegisterId) ? menschen.find((m) => m && m.id === e.vertreteneRegisterId) : null;
  if (!p) return null;
  const d = /^(\d{4})-\d{2}-\d{2}$/.exec(String(entryValue(p, 'born') || '').trim());
  if (d) return Number(d[1]);
  const j = String(entryValue(p, 'bornYear') || '').trim();
  return /^\d{4}$/.test(j) ? Number(j) : null;
}
function _kindPodOhneGeburtsjahrText(e) {
  return STRINGS.kindDateiPodOhneGeburtsjahr.replaceAll('{name}', (e && (e.inhaberin || e.bezeichnung)) || '');
}
/* Frist vorbei (Befund KIND-DATEI-FRIST-VORBEI-OHNE-MELDUNG, 23.12.2026): Die Brücke nimmt keinen vergangenen Ablauf an. Die
   Anwendung prüft ihn vorher, öffnet kein Fenster und nennt den letzten Tag der Frist (den 31.12., nicht den Jahreswechsel). */
function _kindPodAblaufVorbei(ms) { return Number.isFinite(ms) && ms <= Date.now(); }
// Der Ablauf, der für das Ziel gilt: der gespeicherte, sonst der aus dem Geburtsjahr; immer auf den Jahreswechsel gehoben.
function _kindPodAblaufVon(e, ziel) {
  return _kindPodJahreswechsel(ziel && ziel.ablauf != null ? ziel.ablauf : _kindPodAblauf(_kindPodGeburtsjahr(e)));
}
// Der vergangene Ablauf des eingerichteten Pod-Orts, sonst null.
function _kindPodZielVorbei(e) {
  const k = e && e.kindDatei;
  const ablauf = k && k.ort === 'pod' && k.ziel ? _kindPodAblaufVon(e, k.ziel) : null;
  return _kindPodAblaufVorbei(ablauf) ? ablauf : null;
}
// Der Ablauf ist immer der Jahreswechsel in UTC; der letzte Tag ist der 31.12. des Jahres davor, in jeder Zeitzone.
function _kindPodAblaufVorbeiText(e, ablauf) {
  return STRINGS.kindDateiPodAblaufVorbei.replaceAll('{name}', (e && (e.inhaberin || e.bezeichnung)) || '')
    .replaceAll('{datum}', datumAnzeigen(heuteLokal(new Date(new Date(ablauf).getUTCFullYear() - 1, 11, 31))));
}
async function _kindDateiPodEinrichten(depotUUID, opt) {
  const o = opt || {};
  const webid = _kindPodWebidPruefen(o.webid);
  if (!webid) throw _kennungsFehler('kind-datei-webid-falsch', STRINGS.kindDateiPodWebidFalsch);
  const e = _kindDateiEintrag(depotUUID);
  if (_kindPodFristFehlt()) throw _kennungsFehler('kind-datei-ohne-frist', STRINGS.kindDateiPodOhneFrist);
  const ablauf = _kindPodAblauf(_kindPodGeburtsjahr(e));
  if (ablauf == null) throw _kennungsFehler('kind-datei-ohne-geburtsjahr', _kindPodOhneGeburtsjahrText(e));
  if (_kindPodAblaufVorbei(ablauf)) throw _kennungsFehler('ablauf-vorbei', _kindPodAblaufVorbeiText(e, ablauf));
  return { webid, ablauf, etag: null, adresse: null };
}
function _kindDateiPodText(datei) {
  return dateiMitMagic(JSON.stringify(_huelleFuerAussenablage(datei), null, 2));
}
async function _kindDateiInPodSchreiben(depotUUID, datei, ziel, _stand, opt) {
  if (!ziel || !_kindPodWebidPruefen(ziel.webid)) return 'kein-ziel';
  // Adresse und ETag nur gemeinsam: das erste Schreiben hat keins von beiden, jedes weitere beides.
  if ((ziel.adresse == null) !== (ziel.etag == null)) return 'kein-ziel';
  // Ein Ziel ohne Ablauf holt ihn aus dem Geburtsjahr; ohne Geburtsjahr schreibt der Ort nicht. Liegt die Datei schon im Pod
  // (Adresse ohne Ablauf, vor dem Befund KIND-POD-OHNE-ABLAUF eingerichtet), trägt der Auftrag den Ablauf nach: die Brücke legt
  // Ablaufliste und Grant mit Ablauf an. Erst wenn das gelungen ist, hält das Ziel den Ablauf. Ein Ziel, das mit dem Ablauf am
  // Geburtstag im Pod liegt (Befund KIND-ABLAGE-ALT-BEHAELT-GEBURTSTAG), stellt denselben Weg auf den Jahreswechsel danach um.
  const nachtrag = ziel.adresse != null && (ziel.ablauf == null || !_kindPodIstJahreswechsel(ziel.ablauf));
  let ablauf = ziel.ablauf;
  if (ablauf == null) {
    let e = null;
    try { e = _kindDateiEintrag(depotUUID); } catch (_) { /* ohne Eintrag kein Geburtsjahr */ }
    ablauf = _kindPodAblauf(_kindPodGeburtsjahr(e));
  }
  if (ablauf == null) return 'ohne-ablauf';
  ablauf = _kindPodJahreswechsel(ablauf);
  if (_kindPodAblaufVorbei(ablauf)) return 'ablauf-vorbei';
  if (!nachtrag) ziel.ablauf = ablauf;
  let r;
  try {
    r = await podAblegen('stelle', _kindDateiPodText(datei),
      Object.assign({}, opt || {}, { kind: { webid: ziel.webid, ablauf,
        adresse: ziel.adresse || null, etag: ziel.etag || null, nachtrag } }));
  } catch (_) { return nachtrag ? 'nachtrag-fehler' : 'abgebrochen'; }   // ein gescheiterter Nachtrag wird gemeldet
  if (r && r.konflikt) return 'konflikt';
  if (nachtrag) ziel.ablauf = ablauf;
  ziel.etag = r.etag;
  ziel.adresse = r.adresse;
  return 'geschrieben';
}

const KIND_DATEI_ORTE = Object.freeze({
  // Chromium: ein zweites Datei-Handle neben dem der Anker-Datei; danach schreibt jedes Sichern still mit.
  datei: Object.freeze({
    verfuegbar: () => hatDateiSpeichernPicker(),
    einrichten: _kindDateiOrtWaehlen,
    sitzungsbereit: (depotUUID) => _kindDateiSitzungsZiele.has(depotUUID),
    schreiben: _kindDateiInHandleSchreiben,
  }),
  // Überall sonst: die Datei wird ausgegeben (Download oder Teilen-Blatt), jedes Mal mit einer Geste.
  ausgabe: Object.freeze({
    verfuegbar: () => true,
    einrichten: async () => null,
    sitzungsbereit: () => false,                            // schreibt nie still
    schreiben: _kindDateiAusgebenAlsOrt,
  }),
  // Solid Pod: fester Zufallspfad, lesbar für die WebID des Kindes; jedes Schreiben über die Brücke, mit einer Geste.
  pod: Object.freeze({
    verfuegbar: () => !imVorschau(),
    einrichten: _kindDateiPodEinrichten,
    sitzungsbereit: () => false,
    schreiben: _kindDateiInPodSchreiben,
  }),
});
function kindDateiOrtVorschlag() { return KIND_DATEI_ORTE.datei.verfuegbar() ? 'datei' : 'ausgabe'; }

// Dieselbe Ausgabe wie die Übergabe-Datei — es IST die Übergabe-Datei, nur an einem eingerichteten Ort.
function kindDateiAusgeben(datei) { return blackboxHerunterladen(datei); }

function _kindDateiEintrag(depotUUID) {
  const reg = (ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots)) ? ankerDaten().verwalteteDepots : [];
  const e = reg.find(x => x && x.depotUUID === depotUUID);
  if (!e) throw _kennungsFehler('kind-datei-depot-fehlt', STRINGS.kindDateiDepotFehlt);
  if (!verwaltungAktiv(e)) throw _kennungsFehler('kind-datei-nicht-verwaltet', STRINGS.kindDateiNichtVerwaltet);
  return e;
}

// Schreibt die Kind-Datei einmal an ihren Ort und hält fest, welcher Stand dort liegt.
// `still` (das Mitschreiben nach einem Sichern): der neue Stand kommt mit dem NÄCHSTEN Sichern in die Anker-Datei, statt
// sie gleich wieder als ungesichert zu melden — sonst stünde nach jedem Sichern „1 Änderung offen“. Geht die Sitzung vorher
// zu Ende, meldet das Prüfblatt die Kind-Datei einmal zu Unrecht als älter; ein Klick räumt das.
async function _kindDateiSchreiben(e, { still = false } = {}) {
  const ort = _eigenerWert(KIND_DATEI_ORTE, e.kindDatei.ort);
  if (!ort) return 'kein-ziel';
  const datei = depotDateiAusUmschlag(e.umschlag);       // verbatim, keine Krypto
  const written = kindDateiStand(e.umschlag);            // the envelope may be sealed anew while the file is written
  const r = await ort.schreiben(e.depotUUID, datei, e.kindDatei.ziel, e.kindDatei.stand);
  if (r === 'konflikt') {
    if (!e.kindDatei.konflikt_am) { e.kindDatei.konflikt_am = new Date().toISOString(); markiereUngespeichert(1); }
  }
  if (r === 'geschrieben') {
    delete e.kindDatei.konflikt_am;
    e.kindDatei.geschrieben_am = new Date().toISOString();
    e.kindDatei.stand = written;
    if (!still) markiereUngespeichert(1);                   // der neue Stand gehört in die Anker-Datei
  }
  return r;
}

// Einrichten: aus einer Nutzergeste. Ort wählen, einmal schreiben, im Verlauf des Sub-Depots festhalten.
async function kindDateiEinrichten(depotUUID, ortName, opt) {
  const e = _kindDateiEintrag(depotUUID);
  const name = _eigenerWert(KIND_DATEI_ORTE, ortName) ? ortName : kindDateiOrtVorschlag();
  const ort = _eigenerWert(KIND_DATEI_ORTE, name);
  if (!ort.verfuegbar()) throw _kennungsFehler('kind-datei-ort-fehlt', STRINGS.kindDateiOrtFehlt);
  let ziel;
  try { ziel = await ort.einrichten(depotUUID, opt); }
  catch (err) { if (err && err.name === 'AbortError') return 'abgebrochen'; throw err; }
  const vorher = e.kindDatei || null;
  e.kindDatei = { ort: name, ziel: ziel || null, eingerichtet_am: new Date().toISOString(), geschrieben_am: null, stand: null };
  const r = await _kindDateiSchreiben(e);
  if (r !== 'geschrieben') { e.kindDatei = vorher; return r; }
  if (!Array.isArray(e.delegationsGeschichte)) e.delegationsGeschichte = [];
  e.delegationsGeschichte.push({ art: 'kind-datei-eingerichtet', zeitpunkt: e.kindDatei.eingerichtet_am, ort: name, initiiert_von: 'verwaltend' });
  markiereUngespeichert(1);   // steht hinter einem await: die Marke aus _kindDateiSchreiben kann schon gesichert sein
  return r;
}

// Aktualisieren: aus einer Nutzergeste (Prüfblatt, Sub-Depot-Menü). Ohne Sitzungsziel richtet der Datei-Ort
// sich neu ein — derselbe eine Klick je Sitzung wie bei der Anker-Datei.
async function kindDateiAktualisieren(depotUUID) {
  const e = _kindDateiEintrag(depotUUID);
  if (!e.kindDatei) return kindDateiEinrichten(depotUUID);
  const ort = _eigenerWert(KIND_DATEI_ORTE, e.kindDatei.ort);
  if (!ort || !ort.verfuegbar()) return kindDateiEinrichten(depotUUID);
  if (ort.sitzungsbereit(depotUUID) === false && e.kindDatei.ort === 'datei') {
    try { await ort.einrichten(depotUUID); }
    catch (err) { if (err && err.name === 'AbortError') return 'abgebrochen'; throw err; }
  }
  return _kindDateiSchreiben(e);
}

function kindDateiVeraltet(e) {
  if (!e || !e.kindDatei || !verwaltungAktiv(e) || !e.umschlag) return false;
  try { return e.kindDatei.stand !== kindDateiStand(e.umschlag); } catch (_) { return false; }
}

// Nach jedem gelungenen Sichern: still nachziehen, wo ein Ort das ohne Geste kann. Wirft nie, wartet auf nichts.
let _kindDateienMitschreibenLaeuft = null;
function kindDateienMitschreiben() {
  if (_kindDateienMitschreibenLaeuft) return _kindDateienMitschreibenLaeuft;
  const reg = (ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots)) ? ankerDaten().verwalteteDepots : [];
  const faellig = reg.filter((e) => {
    const ort = (kindDateiVeraltet(e) && !e.kindDatei.konflikt_am) ? _eigenerWert(KIND_DATEI_ORTE, e.kindDatei.ort) : undefined;
    return !!ort && ort.sitzungsbereit(e.depotUUID);
  });
  if (!faellig.length) return Promise.resolve(0);
  _kindDateienMitschreibenLaeuft = (async () => {
    let n = 0;
    for (const e of faellig) { try { if (await _kindDateiSchreiben(e, { still: true }) === 'geschrieben') n++; } catch (_) { /* nie den Speicherweg brechen */ } }
    return n;
  })().finally(() => { _kindDateienMitschreibenLaeuft = null; });
  return _kindDateienMitschreibenLaeuft;
}

// Prüfblatt: eine Zeile je Kind-Datei, die älter ist als der Stand. Kein Datum, das fällig würde — sie steht,
// bis die Kind-Datei nachgezogen ist, und verschwindet mit dem Abgeben.
function prueftermineKindDateien(jetzt) {
  const liste = [];
  try {
    const heute = heuteLokal(jetzt instanceof Date ? jetzt : new Date());
    for (const e of (ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots)) ? ankerDaten().verwalteteDepots : []) {
      if (!kindDateiVeraltet(e)) continue;
      const name = e.inhaberin || e.bezeichnung || '';
      const k = !!e.kindDatei.konflikt_am;                 // Konflikt: neuen Ort wählen statt nachziehen
      const seit = e.kindDatei.geschrieben_am ? String(e.kindDatei.geschrieben_am).slice(0, 10) : heute;
      liste.push({
        id: 'kind-datei-' + e.depotUUID, name: (k ? STRINGS.kindDateiKonfliktName : STRINGS.kindDateiVeraltetName).replaceAll('{name}', name),
        hinweis: (k ? STRINGS.kindDateiKonfliktHinweis : STRINGS.kindDateiVeraltetHinweis).replaceAll('{name}', name).replaceAll('{datum}', datumKurzAnzeige(seit)),
        sektorId: '', istUebergabe: true, istKindDatei: true, depotUUID: e.depotUUID, ereignisAnlaesse: [],
        stufe: 'gelb', text: k ? STRINGS.kindDateiKonfliktText : STRINGS.kindDateiVeraltetText, faelligAm: heute, ablaufDatum: heute, tageBis: 0, aktualisiertAm: null,
      });
    }
  } catch (err) { /* defensiv — eine Kind-Datei-Zeile darf das Prüfblatt nie brechen */ }
  return liste;
}

/* ── Aushäng-Akt (U2-ADR-003 Schritt 2b) — getrennter, bestätigter Akt ──────
   „Dritter Weg" (29.05.2026): Export und Aushängen sind GETRENNTE Akte
   (ADR-068 v2 Klärung 7 — bewusste Einzelakte, keine Kaskade). Nach dem
   Blackbox-Export bleibt das Sub-Depot aktiv verwaltet; erst dieser bestätigte
   Akt setzt es auf 'uebergeben-archiviert'. Das Fenster dazwischen ist die
   Sicherheit: solange nicht ausgehängt ist, hält die absendende Person das Depot
   weiter — die Obhut reißt nie ab. Der verschlüsselte Umschlag bleibt erhalten
   (Rettungs-Pfad); aus dem Archiv ist kein Re-Export möglich, bis ausdrücklich
   reaktiviert wurde. Der Audit-Eintrag benennt die KONKRETE handelnde Person
   (Sitzungs-Akteur, konsistent mit U2-ADR-005), nicht nur die Rolle. */

// Ist dieser verwaltete Eintrag aktiv (nicht übergeben-archiviert)?
// Fehlendes status-Feld (Alt-Einträge) gilt als aktiv.
/* BEIDE Ruhezustände, nicht nur einer (27.07.2026, Posten 41).
   Die Prüfung nannte bis dahin genau einen Status. Mit dem zweiten Aushäng-Weg
   („abgeben") wäre ein abgegebenes Depot weiter als AKTIV VERWALTET gezählt
   worden — in der Seitenleiste, im Export, in jeder Bedienung. Aufgefallen ist
   es nur, weil der neue Test die Sperre gegen die falsche Fehlermeldung laufen
   liess: nicht „abgegeben", sondern „bereits aktiv verwaltet" kam zurück.
   Eine Auslassungsliste wird bei jedem neuen Zustand still falsch; darum stehen
   beide ausdrücklich hier, und ein Test hält es fest. */
function verwaltungAktiv(eintrag) {
  /* ERLAUBNISLISTE, nicht Auslassungsliste (27.07.2026, Fixliste Nr. 3).
     Bis hierher hiess es „alles ausser diesen zwei Zustaenden ist aktiv". Damit
     wurde JEDER neue Status still als aktiv gefuehrt — auch einer, den es noch
     gar nicht gibt. Die Reparatur vom selben Tag hat das nicht behoben, sondern
     nur die Ausnahmeliste verlaengert; Kampagne Ebene 13a hat es aufgedeckt,
     indem sie die Gegenrichtung fragte: was sagt der Kern zu `xyz-unbekannt`?

     Jetzt umgekehrt: AKTIV ist, was ausdruecklich aktiv heisst. Alles andere
     ruht — die archivierten Zustaende ebenso wie jeder kuenftige. Ein neuer
     Zustand faellt damit auf die sichere Seite, statt still mitzulaufen. */
  return !!eintrag && eintrag.status === 'aktiv';
}
