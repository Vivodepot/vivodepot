'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ═════════════════════════════════════════════════════════════════
   Der Hinweis LicenseRef-Vivodepot-Vorlagen steht in jeder ausgelieferten Anwendung, eingesetzt aus der einen Quelle (U2-ADR-514 Nr. 2 und 6)
   ─────────────────────────────────────────────────────────────────
   Ab der Umstellungsfassung stehen Vivodepots eigene Vorlagen unter einem kurzen Hinweis statt EUPL; das Programm bleibt EUPL-1.2.
   In den Quelldateien ist die Region VORLAGEN-HINWEIS leer (23.12.2026), der Bau setzt den Wortlaut ein (tools/lib/bibliotheken-einsetzen.js).
   Rot, wenn die Quelldatei Wortlaut trägt, wenn die gebaute Anwendung ihn nicht oder anders als tools/vorlagen-hinweis.json trägt, wenn ein
   Bauweg ohne Modul durchläuft, wenn ein Kopf die Kennung nicht trägt, oder wenn ein Kopf sich noch als Ganzes zur EUPL erklärt
   („Lizenziert unter der European Union Public Licence“), was den Hinweis aufhöbe.
   ═════════════════════════════════════════════════════════════════ */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const H = require('../tools/vorlagen-hinweis-schreiben.js');
const B = require('../tools/lib/bibliotheken-einsetzen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { istOeffentlich } = require('./helfer/nur-privat.js');

const REPO = path.join(__dirname, '..');
const WERKZEUG = path.join(REPO, 'tools', 'vorlagen-hinweis-schreiben.js');
const lese = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
/** Der Träger, wie er hinausgeht: der Bauschritt hat den Wortlaut eingesetzt. */
const gebaut = (d) => B.mitBibliothekenLesen(path.join(REPO, d));
const fahre = (args) => spawnSync(process.execPath, [WERKZEUG, ...args], { encoding: 'utf8', timeout: 60000 });
const WEG = [];
after(() => { for (const d of WEG) fs.rmSync(d, { recursive: true, force: true }); });
const KENNUNG = 'SPDX-License-Identifier: EUPL-1.2 AND LicenseRef-Vivodepot-Vorlagen';
const kopf = (text) => text.slice(0, text.indexOf('-->'));
// Ein Lizenztext kann in einem Unterordner liegen (tools/textsatz-*): beim Kopieren ins Wegwerf-Depot den Ordner anlegen.
// Die Lizenztexte, die in diesem Stand liegen: die nur drinnen geführten fehlen im öffentlichen Stand und entfallen dort,
// wie im Werkzeug („fehlt in diesem Stand, entfällt“). Jeder andere fehlende Text bleibt ein lauter Fehler.
const TEXTE_IM_STAND = H.TEXTE.filter((d) => !H.NUR_DRINNEN.includes(d) || fs.existsSync(path.join(REPO, d)));
const kopiere = (tmp, d, text) => { fs.mkdirSync(path.dirname(path.join(tmp, d)), { recursive: true }); fs.writeFileSync(path.join(tmp, d), text); };

/** Mängel eines Trägers: Region, Kopfkennung, Verweis, keine Gesamterklärung zur EUPL. */
function maengel(text, soll) {
  const m = [];
  const b = H.blockFinden(text);
  if (!b) m.push('region-fehlt');
  else if (b.text !== soll) m.push('region-weicht-ab');
  const k = kopf(text);
  if (!k.includes(KENNUNG)) m.push('kopf-ohne-kennung');
  if (!k.includes('Region VORLAGEN-HINWEIS')) m.push('kopf-ohne-verweis');
  if (/Lizenziert unter der European Union Public Licence/.test(k)) m.push('kopf-erklaert-ganzes-eupl');
  return m;
}

test('[Vorlagen-Hinweis] die Quelldatei trägt die Region leer, die gebaute Anwendung Region, Kennung und Verweis, byte-gleich aus der Quelle', () => {
  const r = fahre(['--check']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal((r.stdout.match(/: gleich/g) || []).length, H.TRAEGER.length, 'Positivkontrolle: jeder Träger wurde verglichen');
  const soll = H.blockErzeugen(H.quelleLesen());
  for (const t of H.TRAEGER) {
    assert.deepEqual(maengel(lese(t.datei), H.blockErzeugen(null)), [], t.datei + ': Quelldatei');
    const text = gebaut(t.datei);
    assert.deepEqual(maengel(text, soll), [], t.datei + ': gebaut');
    assert.equal(B.kernMitBibliotheken(text), text, t.datei + ': zweimal bauen ändert nichts');
  }
});

test('[Vorlagen-Hinweis · Rot-Beweis] ohne Modul oder mit beschnittenem Modul bricht jeder Bauweg ab', () => {
  const roh = lese('tools/vorlagen-hinweis.json');
  const q = JSON.parse(roh);
  const ohne = (f) => { const m = JSON.parse(roh); f(m); return JSON.stringify(m); };
  const faelle = [[null, /fehlt — ohne Lizenz und Urheberangabe/], ['{', /kein JSON/], [ohne((m) => { delete m.modulTyp; }), /modulTyp/],
    [ohne((m) => { delete m.fassung; }), /fassung fehlt/], [ohne((m) => { m.kennung = 'EUPL-1.2'; }), /falsche Kennung/],
    [ohne((m) => { m.gesamt.de = ' '; }), /gesamt\.de fehlt/], [ohne((m) => { delete m.einzeln; }), /einzeln\.de fehlt/],
    [ohne((m) => { m.beitrag.en = 'Free for all.'; }), /beitrag\.en ohne Urheberangabe/], [ohne((m) => { m.gesamt.en += ' v1.0.1'; }), /nennt eine Fassung selbst/]];
  for (const t of H.TRAEGER) {
    for (const [inhalt, muster] of faelle) assert.throws(() => B.hinweisEinsetzen(lese(t.datei), () => inhalt), muster, t.datei);
  }
  assert.equal(B.hinweisLesen(roh).gesamt.de, q.gesamt.de.split('{fassung}').join(q.fassung), 'Gegenprobe: das vollständige Modul geht durch');
  // Weg Ordner: ein Stand mit Bibliotheken, aber ohne das Modul.
  const stand = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlagen-stand-'));
  WEG.push(stand);
  fs.cpSync(B.ORDNER, path.join(stand, 'bibliotheken'), { recursive: true });
  for (const t of H.TRAEGER) assert.throws(() => B.kernMitBibliotheken(lese(t.datei), { ordner: path.join(stand, 'bibliotheken') }), /vorlagen-hinweis\.json fehlt/, t.datei);
  // Weg Commit: Bibliotheken und Modul aus demselben Commit; fehlt das Modul dort, hilft kein anderer Stand aus.
  const git = (mitModul) => ([, ziel]) => {
    const pfad = ziel.slice(ziel.indexOf(':') + 1);
    if (!mitModul && pfad === B.HINWEIS_DATEI) throw new Error('gibt es dort nicht');
    return fs.readFileSync(path.join(REPO, pfad));
  };
  assert.throws(() => B.kernMitBibliotheken(lese('vivodepot.html'), { holen: B.ausCommit(git(false), 'x') }), /vorlagen-hinweis\.json fehlt/);
  assert.equal(B.kernMitBibliotheken(lese('vivodepot.html'), { holen: B.ausCommit(git(true), 'x') }), gebaut('vivodepot.html'));
  // Weg Produkt: wer den Schritt auslässt, bekommt kein Produkt.
  const leer = (d) => gebaut(d).replace(B.hinweisZeile(H.quelleLesen()), () => B.HINWEIS_LEER);
  assert.throws(() => P.produktTextErzeugen(leer('vivodepot.html'), { modulauswahl: [] }), /Lizenz und Urheberschaft der Vorlagen ist nicht eingesetzt/);
  assert.throws(() => P.leseTextErzeugen(leer('vivodepot-lesen.html'), { unsignierteModule: [] }), /Lizenz und Urheberschaft der Vorlagen ist nicht eingesetzt/);
});

test('[Vorlagen-Hinweis] die Quelle trägt alle drei Formen in beiden Sprachen, die Fassung und die Kennung', () => {
  const q = H.quelleLesen();
  assert.deepEqual([...H.FORMEN], ['gesamt', 'einzeln', 'beitrag']);
  assert.match(q.fassung, /^v1\.0\.\d+$/);
  for (const s of ['de', 'en']) {
    assert.ok(q.gesamt[s].includes('Vivodepot GmbH') && q.gesamt[s].includes(q.fassung), 'gesamt.' + s);
    assert.ok(q.einzeln[s].includes('{rechteinhaber}'), 'einzeln.' + s);
  }
  // Form beitrag (Entscheid 07.12.2026): Übersetzung oder Bearbeitung einer Vorlage von Vivodepot, © Vivodepot GmbH und Beitragende.
  assert.match(q.beitrag.de, /© Vivodepot GmbH und Beitragende/, 'beitrag.de');
  assert.match(q.beitrag.en, /© Vivodepot GmbH and contributors/, 'beitrag.en');
});

test('[Vorlagen-Hinweis · Rot-Beweis] eine Quelle ohne die Form beitrag bricht beim Lesen ab', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlagen-formen-'));
  WEG.push(tmp);
  const quelltext = JSON.parse(lese('tools/vorlagen-hinweis.json'));
  delete quelltext.beitrag;
  const datei = path.join(tmp, 'vorlagen-hinweis.json');
  fs.writeFileSync(datei, JSON.stringify(quelltext));
  assert.throws(() => H.quelleLesen(datei), /beitrag\.de fehlt/);
});

test('[Vorlagen-Hinweis · Rot-Beweis] fehlende Region, geänderter Satz, alter Kopf und Gesamterklärung zur EUPL sind rot', () => {
  const soll = H.blockErzeugen(H.quelleLesen());
  const kern = gebaut('vivodepot.html');
  const b = H.blockFinden(kern);
  assert.deepEqual(maengel(kern.slice(0, b.a) + kern.slice(b.e), soll), ['region-fehlt']);
  assert.deepEqual(maengel(kern.replace('ohne weitere Kosten', 'kostenlos'), soll), ['region-weicht-ab']);
  assert.deepEqual(maengel(kern.replace(KENNUNG, 'SPDX-License-Identifier: EUPL-1.2'), soll), ['kopf-ohne-kennung']);
  const ganz = kern.replace('Copyright (c) 2026 Vivodepot GmbH, Berlin.\n', 'Copyright (c) 2026 Vivodepot GmbH, Berlin.\n  Lizenziert unter der European Union Public Licence v1.2 (EUPL-1.2).\n');
  assert.deepEqual(maengel(ganz, soll), ['kopf-erklaert-ganzes-eupl']);
});

test('[Vorlagen-Hinweis · Rot-Beweis] das Werkzeug meldet eine abweichende Region mit Exit 1 und schreibt sie neu', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlagen-hinweis-'));
  WEG.push(tmp);
  for (const t of H.TRAEGER) fs.writeFileSync(path.join(tmp, t.datei), lese(t.datei).replace(B.HINWEIS_LEER, "const VORLAGEN_HINWEIS = Object.freeze({ kennung: 'von Hand' });"));
  for (const d of TEXTE_IM_STAND) kopiere(tmp, d, lese(d));
  const rot = fahre(['--check', '--depot', tmp]);
  assert.equal(rot.status, 1, rot.stdout);
  assert.equal(fahre(['--depot', tmp]).status, 0);
  assert.equal(fahre(['--check', '--depot', tmp]).status, 0, 'nach dem Schreiben gleich');
});


test('[Vorlagen-Hinweis · Fassung] die Umstellungsfassung steht nur in der Quelle; Wortlaut und Lizenztexte tragen sie aus ihr', () => {
  const quelltext = JSON.parse(lese('tools/vorlagen-hinweis.json'));
  for (const teil of H.FORMEN) for (const s of ['de', 'en']) assert.doesNotMatch(quelltext[teil][s], /v1\.0\.\d/, teil + '.' + s + ' nennt keine Fassung selbst');
  const q = H.quelleLesen();
  for (const d of TEXTE_IM_STAND) {
    const text = lese(d);
    const nennungen = text.match(/\b(?:Fassung|version) v1\.0\.\d+\b/g) || [];
    assert.ok(nennungen.length > 0, d + ': Positivkontrolle, nennt die Fassung');
    assert.deepEqual([...new Set(nennungen.map((n) => n.split(' ')[1]))], [q.fassung], d);
  }
});

test('[Vorlagen-Hinweis · Fassung · Rot-Beweis] ein Lizenztext mit anderer Fassung ist rot und wird aus der Quelle geschrieben', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlagen-fassung-'));
  WEG.push(tmp);
  for (const t of H.TRAEGER) fs.writeFileSync(path.join(tmp, t.datei), lese(t.datei));
  for (const d of TEXTE_IM_STAND) kopiere(tmp, d, lese(d));
  const q = H.quelleLesen();
  const anders = q.fassung === 'v1.0.1' ? 'v1.0.2' : 'v1.0.1';
  fs.writeFileSync(path.join(tmp, 'NOTICE.md'), H.fassungEinsetzen(lese('NOTICE.md'), anders));
  const rot = fahre(['--check', '--depot', tmp]);
  assert.equal(rot.status, 1, rot.stdout);
  assert.match(rot.stdout, /NOTICE\.md: FASSUNG WEICHT AB/);
  assert.equal(fahre(['--depot', tmp]).status, 0);
  assert.equal(fs.readFileSync(path.join(tmp, 'NOTICE.md'), 'utf8'), lese('NOTICE.md'), 'aus der Quelle zurückgeschrieben');
});

/* FASSUNGSNUMMER AN DER EINEN QUELLE (Befund „Fassungsnummer von Hand an sechs Stellen“, 30.11.2026): Die Umstellungsfassung stand
   außer in den Lizenztexten auch im Dateikopf von Kern, Lese-App und Studio und im Textsatz (strings:herkunftLizenzhinweis, DE-Modul,
   EN-Vollabdeckung und die daraus erzeugten Module) — dort von Hand. Abnahme: eine andere Fassung allein in der Quelle ändert jede
   dieser Stellen, danach ist --check gleich und keine Stelle nennt die alte Fassung. */
test('[Vorlagen-Hinweis · Fassung · eine Quelle] eine andere Fassung in der Quelle ändert Kopf, eingesetzte Region, Lizenztexte und Textsatz', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vorlagen-quelle-'));
  WEG.push(tmp);
  const q = H.quelleLesen();
  const neu = 'v1.0.9999';
  const quelle = path.join(tmp, 'quelle.json');
  fs.writeFileSync(quelle, lese('tools/vorlagen-hinweis.json').replace('"fassung": "' + q.fassung + '"', '"fassung": "' + neu + '"'));
  const dateien = [...H.TRAEGER.map((t) => t.datei), ...TEXTE_IM_STAND];
  for (const d of dateien) kopiere(tmp, d, lese(d));
  assert.equal(fahre(['--check', '--depot', tmp, '--quelle', quelle]).status, 1, 'die alte Fassung weicht von der Quelle ab');
  assert.equal(fahre(['--depot', tmp, '--quelle', quelle]).status, 0);
  assert.equal(fahre(['--check', '--depot', tmp, '--quelle', quelle]).status, 0, 'nach dem Schreiben gleich');
  for (const d of dateien) {
    const text = fs.readFileSync(path.join(tmp, d), 'utf8');
    // Nur Nennungen der Umstellungsfassung zählen („Fassung/version v1.0.N“, das Feld fassung der Region); die Lese-App führt
    // daneben ihre eigene Auslieferungsfassung (LESE_FASSUNG), die zufällig dieselbe Nummer tragen kann.
    const alt = new RegExp('\\b(?:Fassung|version) ' + q.fassung.replace(/\./g, '\\.') + '\\b|fassung: "' + q.fassung + '"');
    assert.doesNotMatch(text, alt, d + ': nennt die alte Fassung nicht mehr');
    assert.ok(text.includes(neu), d + ': nennt die Fassung der Quelle');
  }
  for (const t of H.TRAEGER) {
    const text = B.hinweisEinsetzen(fs.readFileSync(path.join(tmp, t.datei), 'utf8'), (pfad) => (pfad === B.HINWEIS_DATEI ? fs.readFileSync(quelle, 'utf8') : lese(pfad)));
    assert.ok(H.blockFinden(text).text.includes('fassung: "' + neu + '"'), t.datei + ': die eingesetzte Region nennt die Fassung der Quelle');
  }
  for (const t of H.TRAEGER) assert.ok(H.kopfNennungen(fs.readFileSync(path.join(tmp, t.datei), 'utf8')) > 0, t.datei + ': Kopf nennt die Fassung');
});

test('[Vorlagen-Hinweis · Fassung · eine Quelle · Rot-Beweis] ohne den Kopf und ohne die Textsätze bliebe die alte Fassung stehen', () => {
  const q = H.quelleLesen();
  const kern = lese('vivodepot.html');
  // Ohne Kopf-Schritt: nur die Region wird ersetzt, der Kopf behält die alte Fassung.
  const nurRegion = H.einsetzen(kern, H.blockErzeugen(Object.assign({}, q, { fassung: 'v1.0.9999' })), H.TRAEGER[0].anker);
  assert.ok(nurRegion.slice(0, nurRegion.indexOf('-->')).includes(q.fassung), 'Rot-Beweis: der Kopf nennt noch die alte Fassung');
  assert.ok(!H.kopfFassungEinsetzen(nurRegion, 'v1.0.9999').slice(0, kern.indexOf('-->')).includes(q.fassung), 'mit Kopf-Schritt nicht mehr');
  // Ohne Textsatz in TEXTE: der Lizenzhinweis der Herkunft bliebe von Hand.
  for (const d of ['tools/textsatz-de-modul.json', path.posix.join('tools', 'textsatz-en-vollabdeckung-daten.js')]) {   // zuschnitt-privat: die englische Vollabdeckung bleibt drinnen
    assert.ok(H.TEXTE.includes(d), d + ' steht unter den Lizenztexten des Werkzeugs');
    // Nur im öffentlichen Zuschnitt entfällt die Positivkontrolle an einer Quelle, die dort fehlt.
    if (istOeffentlich() && H.NUR_DRINNEN.includes(d) && !fs.existsSync(path.join(REPO, d))) continue;
    assert.ok(lese(d).includes(q.fassung), d + ': Positivkontrolle, nennt die Fassung');
  }
});

/* Die öffentliche Kopfzeile der Wurzeldatei (tools/lib/wurzel-kopfzeile.js) nennt die Fassung des veröffentlichten Stands. Das
   Werkzeug nahm sie für die Umstellungsfassung und meldete den öffentlichen Kern als abweichend (öffentlicher Probelauf, 02.12.2026). */
test('[Vorlagen-Hinweis · Wurzel-Kopfzeile] die öffentliche Kopfzeile bleibt stehen, der Kern ist gleich; Rot-Beweis: ohne die Ausnahme weicht er ab', () => {
  const { wurzelKopfzeileSetzen, wurzelKopfzeileZuruecksetzen } = require('../tools/lib/wurzel-kopfzeile.js');
  const q = H.quelleLesen();
  // Im öffentlichen Zuschnitt trägt die Datei die öffentliche Zeile schon (öffentlicher Probelauf, 03.12.2026: die Quellzeile stand
  // 0-mal da, und Setzen warf). Erst zurück, dann setzen: drinnen wie im Zuschnitt dieselben Bytes.
  const oeffentlich = wurzelKopfzeileSetzen(wurzelKopfzeileZuruecksetzen(lese('vivodepot.html')));
  const zeile = oeffentlich.split('\n').find((z) => /^ {2}Vivodepot — Fassung v/.test(z));
  assert.ok(zeile && !zeile.includes(q.fassung + '.'), 'Vorbedingung: die Kopfzeile nennt eine andere Fassung als die Umstellungsfassung');
  assert.equal(H.kopfFassungEinsetzen(oeffentlich, q.fassung), oeffentlich, 'die Kopfzeile bleibt');
  assert.equal(H.kopfNennungen(oeffentlich), H.kopfNennungen(lese('vivodepot.html')), 'gezählt wird nur die Umstellungsfassung');
  const e = oeffentlich.indexOf('-->');
  assert.notEqual(H.fassungEinsetzen(oeffentlich.slice(0, e), q.fassung) + oeffentlich.slice(e), oeffentlich, 'Rot-Beweis: ohne die Ausnahme ändert das Einsetzen die Kopfzeile');
});
