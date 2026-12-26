'use strict';
const { studioLesefassung } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Studio auf dem Weg einer Vorführung: was am iPad hakte, ohne Umweg (Prüfung 14.10.2026; Nachtrag U2-ADR-493)
   ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   (1) „Ihr Zeichen“ in der Anfrage: der Vorschlag „Anfrage-<Datum>“ ist Platzhalter, nicht Text. Getipptes ersetzt ihn,
       statt an ihn angehängt zu werden; ein leeres Feld nimmt den Vorschlag.
   (2) Eine Liste mit Unterfeldern bekommt unter „Vorschau“ einen Knopf mit Wirkung. Hier der DOM-freie Teil und die
       Bindung; das Antippen im Browser prüft tests/e2e-cross/T-CROSS-41-studio-vorfuehrpfad.spec.js.
   (3) Die Kennungen der Feldliste sind ab Werk eingeklappt und über einen Schalter erreichbar; was die Vorlage trägt, hängt
       am Schalter nicht (die Einreichung ist byte-gleich).
   (4) Beispiele der Fachebene: Gesundheit höchstens ein Drittel aller Beispiele, abgerundet; jedes Beispiel hat seine
       Kachel und besteht die Vorprüfung ohne Liste ohne Zeilen.
   (5) Erscheinungsbild ohne Signatur: ein Hinweis mit der Folge statt einer roten Fehlermeldung; die Regel (nur signiert)
       bleibt unberührt.
   Jede Prüfung mit Rot-Beweis an einer veränderten Fassung (ladeGenerator({ ...FX, html })).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { FX } = require('./helfer/studio-fixture-module.js');   // erfundene Studio-Module, über den Modulweg der Anwendung

const OHNE_TABELLE = (h) => h.replace(/\/\* STUDIO-TEXTSATZ:BEGIN[\s\S]*?\/\* STUDIO-TEXTSATZ:END \*\//, '');   // die eingebettete Texttabelle trägt jeden Text ein zweites Mal; die Proben lesen nur die Stellen im Markup und Code
const HTML = OHNE_TABELLE(studioLesefassung(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8')));
const nativ = (x) => JSON.parse(JSON.stringify(x));
const ECHT = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8');   // die echte Datei (mit Kennungen): nur die geladenen Rot-Beweis-Fassungen gehen von ihr aus; die Lesefassung ist nicht ladbar
const ersetztEcht = (alt, neu) => { assert.ok(ECHT.includes(alt), 'Vorbedingung: die Stelle steht noch so da: ' + alt.slice(0, 60)); return ECHT.replace(alt, neu); };
const ersetzt = (alt, neu) => { assert.ok(HTML.includes(alt), 'Vorbedingung: die Stelle steht noch so da: ' + alt.slice(0, 60)); return HTML.replace(alt, neu); };

/* ── (1) „Ihr Zeichen“ ─────────────────────────────────────────────────────────────────────────────────────── */
/* Das Feld zeigt ANF_AS.vorgang (anfrageAssistentZeigen); wer hineintippt, hängt an das an, was dort steht. */
function tippeZeichen(V, text) { V.ANF_AS.vorgang = V.ANF_AS.vorgang + text; }
test('[Vorführpfad · Zeichen] der Vorschlag ist Platzhalter: Getipptes ersetzt ihn, ein leeres Feld nimmt ihn', () => {
  const { V } = ladeGenerator(FX);
  V.anfrageAssistentNeu();
  assert.equal(V.ANF_AS.vorgang, '', 'das Feld ist leer');
  assert.match(V.ANF_AS.vorgangVorschlag, /^Anfrage-\d{4}-\d{2}-\d{2}$/);
  assert.equal(V.anfrageAssistentState().anfrage.vorgang, V.ANF_AS.vorgangVorschlag, 'leer gilt der Vorschlag');
  assert.deepEqual(nativ(V.anfrageAssistentLuecken(1)).filter((l) => l[0] === 'aa-vorgang'), [], 'leer ist keine Lücke');
  tippeZeichen(V, 'MA-117');
  assert.equal(V.anfrageAssistentState().anfrage.vorgang, 'MA-117');
});
test('[Vorführpfad · Zeichen] der Vorschlag kommt aus dem Sprachmodul; ein Vorgang, der schon steht, bleibt', () => {
  const { V, sandbox } = ladeGenerator(FX);
  const sprache = (s) => require('node:vm').runInContext('LANG = ' + JSON.stringify(s), sandbox);
  sprache('en');
  V.anfrageAssistentNeu();
  assert.match(V.ANF_AS.vorgangVorschlag, /^Request-\d{4}-\d{2}-\d{2}$/);
  V.ANF_AS.vorgang = 'Anfrage-2026-11-02';
  sprache('de');
  assert.equal(V.anfrageAssistentState().anfrage.vorgang, 'Anfrage-2026-11-02');
});
test('[Vorführpfad · Zeichen · Rot-Beweis] mit dem Vorschlag als Text hängt Getipptes an', () => {
  const { V } = ladeGenerator({ ...FX, html: ersetztEcht("vorgang: '', vorgangVorschlag: T('studio:datei.vorgangVorschlag.text', { p1: _aaHeute() }),", "vorgang: T('studio:datei.vorgangVorschlag.text', { p1: _aaHeute() }), vorgangVorschlag: '',") });
  V.anfrageAssistentNeu();
  tippeZeichen(V, 'MA-117');
  assert.match(V.anfrageAssistentState().anfrage.vorgang, /^Anfrage-\d{4}-\d{2}-\d{2}MA-117$/);
});

/* ── (2) Liste unter „Vorschau“ ─────────────────────────────────────────────────────────────────────────── */
const LISTE = { feldname: 'Weitere Personen', feldtyp: 'liste', unterFelder: [{ feldname: 'Vorname', feldtyp: 'text' }, { feldname: 'Geburtsdatum', feldtyp: 'datum' }] };
function listenZweig(html) {
  const a = html.indexOf('function vorschauSteuer(f) {');
  return html.slice(a, html.indexOf('\n}\n', a));
}
function listeSteuerKoerper(html) {
  const a = html.indexOf('function listeSteuer(box, f) {');
  return a < 0 ? '' : html.slice(a, html.indexOf('\n}\n', a));
}
test('[Vorführpfad · Liste] eine Liste mit Unterfeldern bekommt unter „Vorschau“ einen Knopf mit Wirkung, ohne Unterfelder einen Satz', () => {
  const { V } = ladeGenerator(FX);
  assert.deepEqual(nativ(V.listeUnterfelder(LISTE)).map((u) => u.feldname), ['Vorname', 'Geburtsdatum']);
  assert.deepEqual(nativ(V.listeUnterfelder({ feldtyp: 'liste' })), []);
  assert.match(listenZweig(HTML), /t === 'liste'\) listeSteuer\(box, f\)/, 'der Listenzweig geht über listeSteuer');
  const k = listeSteuerKoerper(HTML);
  assert.match(k, /if \(probierenAn\) knopf\.addEventListener\('click'/, 'der Knopf wirkt unter „Vorschau“');
  assert.match(k, /listeEintragAnhaengen\(/);
  assert.match(k, /keine Unterfelder/, 'ohne Unterfelder ein Satz statt eines Knopfs');
});
test('[Vorführpfad · Liste · Rot-Beweis] der frühere Knopf ohne Wirkung fällt auf', () => {
  const alt = ersetzt("  } else if (t === 'liste') listeSteuer(box, f);\n",
    "  } else if (t === 'liste') box.appendChild(el('button', { type: 'button', class: 'sekundaer mini', text: L('+ Eintrag hinzufügen', '+ Add entry') }));\n");
  assert.doesNotMatch(listenZweig(alt), /listeSteuer\(box, f\)/);
});

/* ── (3) Kennungen eingeklappt, Einreichung byte-gleich ─────────────────────────────────────────────────────── */
function templatesMit(V, zeigen) {
  V.paletteKennungenSetzen(zeigen);
  const idx = ['identity.givenName', 'identity.familyName', 'identity.birthDate'].map((k) => V.FELDKATALOG.findIndex((x) => x.kennung === k));
  assert.ok(idx.every((i) => i >= 0), 'die Katalogfelder gibt es');
  const felder = [];
  for (const i of idx) felder.push(V.feldAusBasisBauen(V.feldAusKatalog(i), felder, felder.length).feld);
  const state = { felder, anbieter: V.baueAnbieter({ anbieterName: 'Stadtbibliothek Beispielstadt', strasse: 'Am Markt 2', plz: '99999', ort: 'Beispielstadt',
    land: 'Deutschland', kontaktName: 'Ausleihe', kontaktEmail: 'ausleihe@beispielstadt.example' }), publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'a' } };
  return JSON.stringify(V.baueSubmission(state).templates);
}
test('[Vorführpfad · Kennungen] ab Werk eingeklappt, über den Schalter erreichbar; die Einreichung ist mit und ohne Schalter byte-gleich', () => {
  const { V } = ladeGenerator(FX);
  assert.equal(V.paletteKennungenAbWerk(), false, 'ab Werk eingeklappt');
  assert.equal(V.paletteKennungKlein('identity.givenName'), null, 'eingeklappt: keine Zeile mit der Kennung');
  V.paletteKennungenSetzen(true);
  assert.notEqual(V.paletteKennungKlein('identity.givenName'), null, 'mit Schalter: die Kennung steht da');
  assert.match(HTML, /<label class="pal-kennungen"><input type="checkbox" id="pal-kennungen">/, 'der Schalter steht in der Feldliste');
  assert.match(HTML, /an\('pal-kennungen', 'change'/, 'der Schalter ist gebunden');
  assert.match(HTML, /el\('span', \{ title: e\.kennung, 'data-kennung': e\.kennung \}/, 'jede Zeile trägt die Kennung weiter');
  const aus = templatesMit(V, false), an = templatesMit(V, true);
  assert.equal(aus, an, 'byte-gleich');
  assert.doesNotMatch(aus, /identity\.|_kennung/, 'die Vorlage trägt keine Kennung, wie bisher');
});
test('[Vorführpfad · Kennungen · Rot-Beweis] eine ab Werk sichtbare Kennung fällt auf, und eine Vorlage, die vom Schalter abhängt, ist nicht byte-gleich', () => {
  const sichtbar = ladeGenerator({ ...FX, html: ersetztEcht('let paletteKennungenZeigen = false;', 'let paletteKennungenZeigen = true;') }).V;
  assert.notEqual(sichtbar.paletteKennungKlein('identity.givenName'), null);
  const alt = '  return { feldname: katalogLabel(k), bereich:';
  const abhaengig = ladeGenerator({ ...FX, html: ersetztEcht(alt, "  return { hilfetext: paletteKennungenZeigen ? k.kennung : '', feldname: katalogLabel(k), bereich:") }).V;
  assert.notEqual(templatesMit(abhaengig, false), templatesMit(abhaengig, true));
});

/* ── (4) Beispiele: Gesundheit höchstens ein Drittel ─────────────────────────────────────────────────────────── */
const GESUNDHEIT = /Gesundheit|Pflege|Patient|Anamnese|Arzt|Ärzt|Klinik|Kranken|Praxis|health|care home|patient|medical|clinic/i;
function istGesundheit(V, b) {
  return b.felder.some((f) => V.normBereich(f.bereich) === 'health') || GESUNDHEIT.test(b.titel + ' ' + (b.beschreibung || ''));
}
/* Die Kacheln baut das Studio aus dem Beispielmodul (beispielKachelnBauen): jedes Beispiel braucht seinen Ort (Wahl oder „Weitere Wege“)
   und einen Kacheltitel; eine Kachel ohne Beispiel kann es nicht mehr geben. */
function beispielBefunde(V) {
  const ids = Object.keys(V.BEISPIEL_TEMPLATES);
  const raus = [];
  const gesund = ids.filter((id) => istGesundheit(V, V.BEISPIEL_TEMPLATES[id]));
  if (gesund.length > Math.floor(ids.length / 3)) raus.push('Gesundheit ' + gesund.length + ' von ' + ids.length);
  for (const id of ids) {
    const b = V.BEISPIEL_TEMPLATES[id];
    if (['start', 'weitere'].indexOf(b.ort) < 0 || !String(b.kachelTitel || '').trim()) raus.push('ohne Kachel: ' + id);
  }
  return raus;
}
test('[Vorführpfad · Beispiele] Gesundheit höchstens ein Drittel aller Beispiele (abgerundet); jedes Beispiel hat seine Kachel; Verein, Kommune, Bibliothek, Arbeitgeber sind da', () => {
  const { V } = ladeGenerator(FX);
  assert.deepEqual(beispielBefunde(V), []);
  for (const id of ['verein', 'kommune', 'bibliothek', 'arbeitgeber']) assert.ok(V.BEISPIEL_TEMPLATES[id], id);
  // Positivkontrolle: die Zählung erkennt Gesundheit überhaupt.
  assert.ok(Object.keys(V.BEISPIEL_TEMPLATES).filter((id) => istGesundheit(V, V.BEISPIEL_TEMPLATES[id])).length >= 1);
});
test('[Vorführpfad · Beispiele] jedes Beispiel besteht die Vorprüfung, und keine Liste steht ohne Unterfelder da', () => {
  const { V } = ladeGenerator(FX);
  for (const [id, b] of Object.entries(V.BEISPIEL_TEMPLATES)) {
    const felder = nativ(V.felderAngleichungen(b.felder.map((f) => Object.assign({}, f, { bereich: V.normBereich(f.bereich) }))).felder);
    const state = { felder, anbieter: V.baueAnbieter({ anbieterName: 'Beispielstelle', strasse: 'Am Markt 2', plz: '99999', ort: 'Beispielstadt', land: 'Deutschland',
      kontaktName: 'Ansprechperson', kontaktEmail: 'kontakt@beispielstadt.example' }), publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'a' } };
    const u = V.vorabUrteilVorlage(state);
    assert.notEqual(u.urteil, 'abgewiesen', id + ': ' + JSON.stringify(u.zeilen));
    assert.deepEqual(nativ(V.fehlstellenAuskunft(state).ohneZeilen), [], id + ': Liste ohne Unterfelder');
    assert.deepEqual(nativ(V.validiereSubmission(V.baueSubmission(state))), [], id + ': Einreich-Schema');
  }
});
test('[Vorführpfad · Beispiele · Rot-Beweis] ohne die vier neuen Beispiele ist Gesundheit mehr als ein Drittel, und ein Beispiel ohne Ort fällt auf', () => {
  const F = require('../tools/lib/studio-fertigen.js');
  const module = require('./helfer/studio-fixture-module.js').fixtureModule();
  const de = module.beispiele.de; assert.ok(de, 'Vorbedingung: das deutsche Beispielmodul ist da');
  const vorlagen = Object.assign({}, de.vorlagen);
  for (const id of ['verein', 'kommune', 'bibliothek', 'arbeitgeber']) delete vorlagen[id];
  vorlagen.notariat = Object.assign({}, vorlagen.notariat, { ort: undefined });
  const html = F.studioFertigen(ECHT, { module: Object.assign({}, module, { beispiele: { de: Object.assign({}, de, { vorlagen }) } }) });
  const b = beispielBefunde(ladeGenerator({ ...FX, html }).V);
  assert.ok(b.some((x) => /^Gesundheit 2 von 3$/.test(x)), b.join(' | '));
  assert.ok(b.some((x) => x === 'ohne Kachel: notariat'), b.join(' | '));
});

/* ── (5) Modul-Knopf ohne Schlüssel: Hinweis mit dem Weg, keine rote Fehlermeldung ────────────────────────────────────────
   Seit 29.11.2026 entsteht an keinem Modul-Knopf eine Datei ohne Schlüssel (Einlass nur signiert); der eine Ausgang
   modulAntragAusgeben sagt das und führt zu Angaben und Schlüssel. Das galt vorher nur für das Erscheinungsbild (iPad, 14.10.2026). */
function ausgangKoerper(html) {
  const a = html.indexOf('async function modulAntragAusgeben(');
  return html.slice(a, html.indexOf('\n}\n', a));
}
const OHNE_SCHLUESSEL = "    ergBox.className = 'meldung warn';\n    ergBox.appendChild(el('strong', { text: modulOhneSchluesselSatz(state) }));";
test('[Vorführpfad · Modul ohne Schlüssel] ein Hinweis und der Knopf zu Angaben und Schlüssel, keine rote Fehlermeldung', () => {
  const { V } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  assert.equal(V.modulOhneSchluesselSatz({}), 'Bitte füllen Sie zuerst die Angaben zur Einrichtung aus.');
  assert.equal(V.modulOhneSchluesselSatz({ anbieter: {} }), 'Kein Schlüssel im Speicher: laden Sie die Schlüsseldatei.');
  V.spracheFuerProbeSetzen('en');
  assert.equal(V.modulOhneSchluesselSatz({ anbieter: {} }), 'No key in memory: load the key file.');
  V.spracheFuerProbeSetzen('de');
  const k = ausgangKoerper(HTML);
  assert.ok(k.includes(OHNE_SCHLUESSEL), 'der Hinweis steht im Ausgang');
  assert.match(k, /'-angaben'/, 'der Knopf zu Angaben und Schlüssel');
  assert.doesNotMatch(k.slice(0, k.indexOf(OHNE_SCHLUESSEL)), /return fehler\(/, 'vor dem Hinweis keine rote Meldung');
  for (const h of ['institutionsArtErzeugen', 'bereichErzeugen', 'wizardErzeugen', 'logikmodulErzeugen', 'sprachmodulErzeugen', 'rechtsraumErzeugen', 'formatErzeugen', 'brandingErzeugen']) {
    const a = HTML.indexOf('async function ' + h + '(');
    assert.match(HTML.slice(a, HTML.indexOf('\n}\n', a)), /await modulAntragAusgeben\(ev, ergBox, state, /, h + ' geht über den einen Ausgang');
  }
});
test('[Vorführpfad · Modul ohne Schlüssel · Rot-Beweis] eine rote Meldung ohne Weg fällt auf', () => {
  const alt = ersetzt(OHNE_SCHLUESSEL, "    ergBox.className = 'meldung fehler';\n    ergBox.appendChild(el('strong', { text: 'Kein Schlüssel.' }));");
  assert.ok(!ausgangKoerper(alt).includes(OHNE_SCHLUESSEL));
});

/* ── (6) Bearbeiten im Editor erhält die Unterfelder einer Liste ─────────────────────────────────────────────── */
/* Gefunden beim Bau dieser Probe: feldUebernehmen baute das Feld nur aus den Eingaben des Editors und ersetzte damit das alte;
   eine Liste verlor bei jeder Eingabe ihre Unterfelder (die der Editor nicht kennt). */
function listeBearbeiten(V, document) {
  V.STATE.felder = [{ feldname: 'Weitere Personen', feldtyp: 'liste', pflicht: false, bereich: 'administration', provenienzPflichtig: true,
    unterFelder: [{ feldname: 'Vorname', feldtyp: 'text' }, { feldname: 'Nachname', feldtyp: 'text' }, { feldname: 'Geburtsdatum', feldtyp: 'datum' }] }];
  V.editorIndexSetzen(0);
  const setze = (id, w) => { const n = document.getElementById(id); assert.ok(n, 'Editor-Feld ' + id); n.value = w; };
  setze('ed-name', 'Weitere Personen im Ausweis'); setze('ed-typ', 'liste'); setze('ed-bereich', 'administration');
  setze('ed-gruppe', ''); setze('ed-hilfetext', ''); setze('ed-ziel', '');
  document.getElementById('ed-pflicht').checked = false; document.getElementById('ed-provenienz').checked = true;
  assert.equal(V.feldUebernehmen(true), true, 'der Editor übernimmt');
  return nativ(V.STATE.felder[0]);
}
test('[Vorführpfad · Editor] ein umbenanntes Listenfeld behält seine Unterfelder', () => {
  const { V, document } = ladeGenerator(FX);
  const f = listeBearbeiten(V, document);
  assert.equal(f.feldname, 'Weitere Personen im Ausweis');
  assert.deepEqual((f.unterFelder || []).map((u) => u.feldname), ['Vorname', 'Nachname', 'Geburtsdatum']);
});
test('[Vorführpfad · Editor · Rot-Beweis] ohne die Übernahme der Unterfelder verliert die Liste sie beim Umbenennen', () => {
  const zeile = "  if (roh.feldtyp === 'liste' && vorher && Array.isArray(vorher.unterFelder)) roh.unterFelder = vorher.unterFelder.map((u) => Object.assign({}, u));\n";
  const { V, document } = ladeGenerator({ ...FX, html: ersetztEcht(zeile, '') });
  const f = listeBearbeiten(V, document);
  assert.equal((f.unterFelder || []).length, 0);
});

test('[Vorführpfad · Raumwechsel] ein neuer Raum beginnt oben, sofort und ohne Animation', () => {
  const quelle = require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot-studio.html'), 'utf8'));
  const ab = quelle.indexOf('function raumZeigen(');
  const rumpf = quelle.slice(ab, quelle.indexOf('\n}\n', ab));
  assert.ok(/html \{ scroll-behavior: smooth; \}/.test(quelle), 'Vorbedingung: die Seite rollt sonst weich');
  assert.match(rumpf, /window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\)/, 'der Raumwechsel springt nach oben');
  assert.match(rumpf, /try \{ window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\); \} catch \(_\) \{ window\.scrollTo\(0, 0\); \}/, 'ein Browser ohne „instant“ fällt auf den alten Aufruf zurück, statt abzubrechen');
  // Am Verhalten: ein scrollTo, das das Wörterbuch ablehnt, lässt raumZeigen nicht scheitern.
  const aufrufe = [];
  const fenster = { scrollTo: (a) => { aufrufe.push(a); if (typeof a === 'object') throw new TypeError('behavior'); } };
  const raumZeigen = new Function('window', '$', rumpf + '\n}\nreturn raumZeigen;')(fenster, () => null);
  assert.doesNotThrow(() => raumZeigen('bau'));
  assert.deepEqual(aufrufe.map((a) => typeof a), ['object', 'number'], 'erst mit Wörterbuch, dann der Rückfall');
  // Rot-Beweis 1: der frühere Aufruf scrollTo(0, 0) allein folgt scroll-behavior: smooth und animiert — die Prüfung oben fiele.
  const frueher = rumpf.replace("try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); }", 'window.scrollTo(0, 0);');
  assert.doesNotMatch(frueher, /window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\)/, 'Rot-Beweis 1: ohne die Angabe animiert der Wechsel');
  // Rot-Beweis 2: ohne Rückfall bricht raumZeigen in einem Browser ab, der das Wörterbuch ablehnt.
  const ohneRueckfall = rumpf.replace("try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); }", "window.scrollTo({ top: 0, left: 0, behavior: 'instant' });");
  assert.notEqual(ohneRueckfall, rumpf, 'Kontrolle: die Zeile wurde ersetzt');
  const ohne = new Function('window', '$', ohneRueckfall + '\n}\nreturn raumZeigen;')(fenster, () => null);
  assert.throws(() => ohne('bau'), TypeError, 'Rot-Beweis 2: ohne Rückfall wirft der Raumwechsel');
});

/* ── (7) Anordnung nach Bereichen (15.10.2026) ──────────────────────────────────────────────────────────────────
   Ein Feld aus dem Register kommt in seinen Bereich, in Katalog-Reihenfolge; Identität & Person steht vorn. „Nach Bereichen
   ordnen“ sortiert vorhandene Felder einmal so. Die Einreichung bleibt gültig und trägt die neue Reihenfolge. */
const KAT = (V, kennung) => { const i = V.FELDKATALOG.findIndex((k) => k.kennung === kennung); assert.ok(i >= 0, kennung); return i; };
const ERSTES_FINANZFELD = (V) => { const i = V.FELDKATALOG.findIndex((k) => k.bereich === 'finance' && k.kennung.indexOf('/') < 0 && k.kennung.indexOf('[') < 0); assert.ok(i >= 0); return i; };
function vierPerPlus(V) {
  V.STATE.felder = [];
  for (const i of [KAT(V, 'identity.birthDate'), ERSTES_FINANZFELD(V), KAT(V, 'identity.givenName'), KAT(V, 'identity.familyName')]) V.feldEinfuegen(V.feldAusKatalog(i), null);
  return V.STATE.felder.map((f) => f.bereich + ':' + f.feldname);
}
test('[Vorführpfad · Feldordnung] ein Feld per + steht dort, wo es abgelegt wird: am Ende, in der Folge des Antippens (12.11.2026, ersetzt die Katalog-Ordnung beim Antippen)', () => {
  const { V } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  const reihe = vierPerPlus(V);
  const erwartet = [KAT(V, 'identity.birthDate'), ERSTES_FINANZFELD(V), KAT(V, 'identity.givenName'), KAT(V, 'identity.familyName')].map((i) => V.FELDKATALOG[i].label);
  assert.deepEqual(reihe.map((x) => x.split(':')[1]), erwartet);
});
test('[Vorführpfad · Feldordnung · Rot-Beweis] mit dem früheren Einordnen nach Katalog rückt das Finanzfeld ans Ende (Marke Rot-Beweis)', () => {
  const zeile = '  if (pos == null) pos = STATE.felder.length;\n';
  const { V } = ladeGenerator({ ...FX, html: ersetztEcht(zeile, '  if (pos == null && basis && basis._kennung) pos = einordnungsIndex(STATE.felder, basis);\n' + zeile) });
  V.spracheFuerProbeSetzen('de');
  assert.equal(vierPerPlus(V)[3].split(':')[0], 'finance');
  assert.notEqual(vierPerPlus(V)[1].split(':')[0], 'finance');
});
function gemischt(V) {
  const f = (i) => V.feldAusBasisBauen(V.feldAusKatalog(i), [], 0).feld;
  return [f(ERSTES_FINANZFELD(V)), { feldname: 'Eigene Frage', feldtyp: 'text', pflicht: false, bereich: 'identity', provenienzPflichtig: true },
    f(KAT(V, 'identity.birthDate')), f(KAT(V, 'identity.givenName'))];
}
test('[Vorführpfad · Feldordnung] „Nach Themen ordnen“: Bereiche in fester Folge, Katalog-Reihenfolge darin; die Einreichung ist gültig und trägt die Folge', () => {
  const { V } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  const sortiert = nativ(V.felderNachBereichen(gemischt(V)));
  assert.deepEqual(sortiert.map((x) => x.bereich), ['identity', 'identity', 'identity', 'finance']);
  assert.equal(sortiert[2].feldname, 'Eigene Frage', 'ein eigenes Feld steht hinter den Registerfeldern seines Bereichs');
  const state = { felder: sortiert, anbieter: V.baueAnbieter({ anbieterName: 'Beispielstelle', strasse: 'Am Markt 2', plz: '99999', ort: 'Beispielstadt', land: 'Deutschland',
    kontaktName: 'Ansprechperson', kontaktEmail: 'kontakt@beispielstadt.example' }), publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'a' } };
  const paket = V.baueSubmission(state);
  assert.deepEqual(nativ(V.validiereSubmission(paket)), [], 'Einreich-Schema');
  assert.notEqual(V.vorabUrteilVorlage(state).urteil, 'abgewiesen', 'Vorprüfung gegen den Torwächter des Kerns');
  assert.deepEqual(nativ(paket.templates[0].felder).map((x) => x.feldname), sortiert.map((x) => x.feldname), 'die Einreichung trägt die neue Folge');
  // Der Knopf ist da und gebunden.
  assert.match(HTML, /<button type="button" class="sekundaer mini" id="tpl-ordnen" data-en="Sort by topic">Nach Themen ordnen<\/button>/);
  assert.match(HTML, /an\('tpl-ordnen', 'click', felderOrdnen\);/);
  // Ziehen in die leere Fläche ordnet ein, Ziehen auf eine Karte setzt genau dorthin.
  assert.match(HTML, /feldEinfuegen\(feldAusKatalog\(d\.idx\), z\.karte \? z\.index : null\)/);
});
test('[Vorführpfad · Feldordnung · Rot-Beweis] ein Ordnen, das nichts ordnet, fällt auf', () => {
  const alt = ersetztEcht("  return felder.map((f, i) => ({ f, i, r: feldRang(f) })).sort((x, y) => feldRangVergleich(x.r, y.r) || x.i - y.i).map((x) => x.f);",
    '  return felder.slice();');
  const { V } = ladeGenerator({ ...FX, html: alt });
  assert.equal(nativ(V.felderNachBereichen(gemischt(V)))[0].bereich, 'finance');
});

/* ── (8) Kein Doppel aus dem Register (15.10.2026) ─────────────────────────────────────────────────────────────── */
test('[Vorführpfad · Feldordnung] ein Registerfeld, das schon da ist, wird nicht noch einmal angelegt; das Studio sagt es', () => {
  const { V, document } = ladeGenerator(FX);
  V.spracheFuerProbeSetzen('de');
  V.STATE.felder = [];
  const vor = KAT(V, 'identity.givenName');
  V.feldEinfuegen(V.feldAusKatalog(vor), null);
  V.feldEinfuegen(V.feldAusKatalog(vor), null);
  V.feldEinfuegen(V.feldAusKatalog(vor), 0);   // auch an eine bestimmte Stelle gezogen nicht
  assert.equal(V.STATE.felder.length, 1);
  assert.match(document.getElementById('tpl-csv-status').textContent, /ist schon in der Vorlage/);
  V.spracheFuerProbeSetzen('en');
  V.feldEinfuegen(V.feldAusKatalog(vor), null);
  assert.match(document.getElementById('tpl-csv-status').textContent, /is already in the template/);
});
test('[Vorführpfad · Feldordnung · Rot-Beweis] ohne die Prüfung entsteht ein zweiter „Vorname“', () => {
  const { V } = ladeGenerator({ ...FX, html: ersetztEcht('  const da = vorhandenesRegisterfeld(basis);\n', '  const da = -1;\n') });
  V.STATE.felder = [];
  const vor = KAT(V, 'identity.givenName');
  V.feldEinfuegen(V.feldAusKatalog(vor), null); V.feldEinfuegen(V.feldAusKatalog(vor), null);
  assert.equal(V.STATE.felder.length, 2);
});

/* ── (9) „Vorschau“ statt „Ausprobieren“ (15.10.2026) ─────────────────────────────────────────────────────────── */
const OHNE_KOMMENTARE = (h) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const PROBIER_WORT = /Ausprobier|Probieren Sie|Try it|Try out|Try things/i;
test('[Vorführpfad · Vorschau] der Schalter heißt „Vorlage“ / „Vorschau der Anfrage“ wie im Dummy (17.11.2026), und kein Studio-Text sagt mehr „Ausprobieren“ oder „Try out“', () => {
  assert.match(HTML, /<button type="button" id="ansicht-probieren" aria-pressed="false" data-en="Preview of the request">Vorschau der Anfrage<\/button>/);
  assert.match(HTML, /<button type="button" id="ansicht-bauen" aria-pressed="true" data-en="Template">Vorlage<\/button>/);
  assert.doesNotMatch(OHNE_KOMMENTARE(HTML), PROBIER_WORT);
});
test('[Vorführpfad · Vorschau · Rot-Beweis] der alte Knopftext fällt auf, deutsch und englisch', () => {
  const alt = ersetzt('data-en="Preview of the request">Vorschau der Anfrage</button>', 'data-en="Try it">Ausprobieren</button>');
  assert.match(OHNE_KOMMENTARE(alt), PROBIER_WORT);
  assert.match(OHNE_KOMMENTARE(HTML.replace('data-en="Preview of the request">Vorschau der Anfrage</button>', 'data-en="Try it out">Vorschau der Anfrage</button>')), PROBIER_WORT);
});

/* ── (10) Anfrage: Ergebnis in der Reihenfolge Brief, Passwort, Link; jeder Knopf sagt, für wen; Hinweis zur Signatur ─ */
function ergebnisKoerper(html) {
  const a = html.indexOf('async function anfrageAssistentErzeugen');
  return html.slice(a, html.indexOf('function anfrageErgebnisAbschluss', a));
}
test('[Vorführpfad · Anfrage] das Ergebnis zeigt zuerst den Brief, dann das Passwort, dann den Link; jede Karte sagt, für wen die Datei ist', () => {
  const k = ergebnisKoerper(HTML);
  const i = ["ergebnisKarte({ id: 'brief'", "ergebnisKarte({ id: 'passwort'", "ergebnisKarte({ id: 'link'"].map((t) => HTML.indexOf(t));
  assert.ok(i.every((x) => x > 0) && i[0] < i[1] && i[1] < i[2], JSON.stringify(i));
  for (const t of ["labelled(L('Speichern', 'Save'), k.titel)", "L('Brief für die Person', 'Letter for the person')", "L('Passwort', 'Password')", 'Anfrage als Datei (zum Anhängen)', 'Request as a file (to attach)']) assert.ok(HTML.includes(t), t);
  assert.ok(!/herunterladen'|'Download /.test(k), 'kein Knopf ohne Empfänger');
  assert.match(HTML, /Die Person sieht „Nicht geprüft“, weil Ihre Anfrage nicht signiert ist\. Fragen können Sie trotzdem\. .*den brauchen Sie jetzt nicht\./);
  assert.match(HTML, /data-en="The person sees “Not verified” because your request is not signed\. You can still ask\. .*you do not need one now\."/);
  assert.match(HTML, /data-en="Attach the submission file that was just saved \(not the key file\)\.">Hängen Sie die Einreichungs-Datei an, die gerade gespeichert wurde \(nicht die Schlüsseldatei\)\.<\/li>/);
});
test('[Vorführpfad · Anfrage · Rot-Beweis] die frühere Reihenfolge und ein Knopf ohne Empfänger fallen auf', () => {
  const alt = ersetzt("L('Anfrage als Datei (zum Anhängen)', 'Request as a file (to attach)')", "L('Brieftext herunterladen', 'Download letter')");
  assert.ok(/herunterladen'|'Download /.test(alt));
  const k = ergebnisKoerper(HTML.replace("L('Brief für die Person'", "L('9. Brief für die Person'"));
  assert.equal(k.indexOf("L('Brief für die Person'"), -1);
});

/* ── (11) Wörter für Laien, Runde 2 (15.10.2026) ──────────────────────────────────────────────────────────────── */
const RUNDE2 = [
  ['Ihr Aktenzeichen (freiwillig)', 'Your file reference (optional)'],
  ['In welchem Land gilt das Recht, nach dem Sie fragen? (freiwillig; leer lassen, wenn Sie es nicht wissen)', 'In which country does the law apply that you are asking under? (optional; leave empty if you do not know)'],
  ['An welche E-Mail-Adresse soll die Person ihre Antwort schicken?', 'To which e-mail address should the person send the reply?'],
  ['Expertensicht: mit eigenem Schlüsselpaar', 'Expert view: with your own key pair'],   // seit Studio-Umbau Wagen 1 (09.11.2026) Chip „Expertensicht ↗“
  ['Technische Begriffe anzeigen', 'Show technical terms'],   // seit S-2 nach dem Dummy (16.11.2026, N22)
  ['Gespeichertes liegt im Ordner „Downloads“.', 'Saved files are in the “Downloads” folder.'],
];
const RUNDE2_ALT = ['Für IT-Fachleute:', 'Kennung vorschlagen</button>', 'Nach Bereichen ordnen', 'Für Integratoren:', 'For integrators:', 'Ihr Zeichen für diesen Vorgang', 'Nach welchem Recht fragen Sie?', 'Wohin schickt die Person die Datei?',
  'Stattdessen mit eigenem Schlüsselpaar', 'Register ansehen', '>Kennungen zeigen<', 'Für Fortgeschrittene: mit eigenem Schlüsselpaar (Fachebene)',
  'Technische Namen (Kennungen) zeigen'];
const runde2Befunde = (h) => RUNDE2.flat().filter((t) => !h.includes(t)).concat(RUNDE2_ALT.filter((t) => h.includes(t)));
test('[Vorführpfad · Wörter] die Laien-Wörter stehen deutsch und englisch, die alten sind fort', () => {
  assert.deepEqual(runde2Befunde(HTML), []);
});
test('[Vorführpfad · Wörter · Rot-Beweis] ein altes Wort zurück fällt auf', () => {
  const alt = ersetzt('Ihr Aktenzeichen (freiwillig)', 'Ihr Zeichen für diesen Vorgang');
  assert.deepEqual(runde2Befunde(alt), ['Ihr Aktenzeichen (freiwillig)', 'Ihr Zeichen für diesen Vorgang']);
});
