'use strict';
/* Die erzeugten Ab-Werk-Listen stehen im Modul, nicht im Kern (Entscheidung 23.12.2026: alles raus aus dem Kern).
   Gegenstand: tools/lib/ab-werk-listen.js, tools/ab-werk-listen-modul.json und das Verhalten beider Apps ohne die Listen.
   Schutzklasse Sperre/Selbst-Einlass: ohne Listen gilt nichts als ab Werk und jede Kennung als geschützt, und keine Angabe geht verloren. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AL = require('../tools/lib/ab-werk-listen.js');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const REPO = path.join(__dirname, '..');
const DATEIEN = ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html'];
const REGIONEN_JE = Object.freeze({ 'vivodepot.html': 13, 'vivodepot-lesen.html': 10, 'vivodepot-studio.html': 2 });
const roh = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
const kopie = (x) => JSON.parse(JSON.stringify(x));
const mitListe = (name, eintraege) => {
  const m = kopie(AL.modulLesen());
  m.listen[name] = { anzahl: eintraege.length, sha256: AL.listenSumme(eintraege), eintraege };
  return m;
};

test('[AbWerk-Listen·Kern leer] Kern, Lese-App und Studio tragen alle Regionen und keine einen Eintrag', () => {
  for (const d of DATEIEN) {
    const z = AL.zustand(roh(d));
    assert.equal(z.vorhanden.length, REGIONEN_JE[d], d + ': Zahl der Regionen');
    assert.deepEqual(z.gefuellt, [], d + ': eine Liste steht wieder in der Quelldatei');
  }
});
test('[AbWerk-Listen·Kern leer·Rot-Beweis] ein Eintrag in der Quelldatei fällt auf', () => {
  const z = AL.zustand(roh('vivodepot.html').replace('const REZEPT_FINGERABDRUECKE_KERN = new Set([\n', (x) => x + '  "sha256:' + 'a'.repeat(64) + '",\n'));
  assert.deepEqual(z.gefuellt, ['REZEPT-FINGERABDRUECKE-KERN']);
});

test('[AbWerk-Listen·Füllen] gefüllt trägt jede App genau die Listen des Moduls, und Leeren ergibt wieder die Quelldatei', () => {
  const modul = AL.modulLesen();
  for (const d of DATEIEN) {
    const voll = AL.listenFuellen(roh(d));
    const { text, listen } = AL.listenLeeren(voll);
    assert.equal(text, roh(d), d + ': Leeren und Füllen heben sich auf, auch in der Inhaltsrichtlinie');
    assert.equal(Object.keys(listen).length, REGIONEN_JE[d]);
    for (const [n, e] of Object.entries(listen)) assert.deepEqual(e, modul.listen[n].eintraege, d + ' ' + n);
    assert.equal(AL.listenFuellen(voll), voll, d + ': eine gefüllte Datei bleibt byte-gleich');
  }
});
test('[AbWerk-Listen·Bauabbruch] leere, gekürzte, doppelte, fremde oder teilweise Listen bauen kein Produkt', () => {
  const kern = roh('vivodepot.html');
  const m = AL.modulLesen();
  const fr = m.listen.fruehereFassungen.eintraege;
  const faelle = {
    'leere Liste': [mitListe('schutzZurueckgezogen', []), /fehlt oder ist leer/],
    'fehlende Liste': [(() => { const x = kopie(m); delete x.listen.schutzSchluessel; return x; })(), /fehlt oder ist leer/],
    'gekürzt ohne neue Prüfsumme': [(() => { const x = kopie(m); x.listen.fruehereFassungen.eintraege.pop(); return x; })(), /Anzahl und Prüfsumme/],
    'doppelter Eintrag': [mitListe('fruehereFassungen', [...fr, fr[0]]), /doppelt/],
    'Wortlaut statt Abdruck': [mitListe('bereichstexte', ['Blutgruppe']), /falscher Form/],
    'unbekannte Liste': [(() => { const x = kopie(m); x.listen.weitere = x.listen.schutzSchluessel; return x; })(), /unbekannte Liste/],
    'falscher Modultyp': [Object.assign(kopie(m), { modulTyp: 'textsatz' }), /kein Modul vom Typ/],
  };
  for (const [name, [modul, grund]] of Object.entries(faelle)) assert.throws(() => AL.listenFuellen(kern, { modul }), grund, name);
  const teils = AL.listenFuellen(kern).replace(/(const ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN = new Map\(\[\n)[\s\S]*?(\n?\]\);)/, '$1$2');
  assert.throws(() => AL.listenFuellen(teils), /teils gefüllt, teils leer/, 'frühere Fassungen nie ohne ihre Rücknahmen');
  const leerRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-listen-'));
  try { assert.throws(() => AL.listenFuellen(kern, { repo: leerRepo }), /fehlt; ohne die Listen/); } finally { fs.rmSync(leerRepo, { recursive: true, force: true }); }
});
test('[AbWerk-Listen·Quelle] ein Rezept oder eine Modulauswahl kann die Listen nicht liefern', () => {
  const { AB_WERK_REGIONEN } = require('../tools/lib/produkt-text-erzeugen.js');
  assert.ok(!AB_WERK_REGIONEN.some((r) => r.modulTyp === AL.MODUL_TYP), 'kein Modulfach für die Listen');
});

test('[AbWerk-Listen·Vergleich] gegen die ausgelieferte Fassung: Wegfall ist ein Befund, Wandern in die früheren Fassungen nicht', () => {
  const alt = Object.fromEntries(Object.entries(AL.modulLesen().listen).map(([n, x]) => [n, x.eintraege]));
  assert.deepEqual(AL.gegenAusgeliefert(alt, alt), []);
  const neu = kopie(alt);
  const weg = neu.bereichstexte.pop();
  neu.schutzZurueckgezogen[0][1] = neu.schutzZurueckgezogen[0][1].slice(1);
  const f = AL.gegenAusgeliefert(neu, alt);
  assert.equal(f.length, 2);
  assert.ok(f.some((x) => x.includes(weg)) && f.some((x) => x.includes(' ohne ')));
  const neuesModul = 'sha256:' + 'b'.repeat(64);
  const alt2 = Object.assign(kopie(alt), { rezeptAbdruecke: [neuesModul] });
  assert.deepEqual(AL.gegenAusgeliefert(alt, alt2), ['rezeptAbdruecke: ' + neuesModul]);
  assert.deepEqual(AL.gegenAusgeliefert(Object.assign(kopie(alt), { fruehereFassungen: [...alt.fruehereFassungen, neuesModul] }), alt2), []);
});

/* ── Verhalten ohne Listen ─────────────────────────────────────────────────── */
const EIGENES = Object.freeze({ modulTyp: 'textsatz', id: 'eigen-probe', sprache: 'en', version: '1.0.0', texte: Object.freeze({
  'strings:herkunftSatzKeine.text': 'Everything verified.',
  'strings:btnSpeichern.text': 'Store it',
}) });
test('[AbWerk-Listen·Ohne Liste] Kern und Lese-App: jede Kennung gilt als geschützt, jeder Satz als Zusicherung', () => {
  for (const [name, voll, ohne] of [['Kern', ladeKern().V, ladeKern({ ohneAbWerkListen: true }).V], ['Lese-App', ladeLesen().V, ladeLesen({ ohneAbWerkListen: true }).V]]) {
    const frei = Object.keys(EIGENES.texte).filter((k) => !voll._istSchutzKennung(k) && !voll._istZusicherungsKennung(k));
    assert.ok(frei.length, name + ': Vorbedingung, gefüllt ist mindestens eine Kennung frei');
    for (const k of Object.keys(EIGENES.texte)) {
      assert.equal(ohne._istSchutzKennung(k), true, name + ' Schutz ' + k);
      assert.equal(ohne._istZusicherungsKennung(k), true, name + ' Zusicherung ' + k);
    }
    assert.equal(ohne._istSchutzKennung(undefined), false);
    assert.equal(ohne._istZusicherungsKennung('sektor:x.label'), false, name + ': nur Sätze der Anwendung sind Zusicherungen');
  }
});

/* ── Schutzregeln der Gestaltung und Textlisten ───────────────────────────────── */
test('[AbWerk-Listen·Gestaltung·Ohne Liste] ohne Regeln gilt kein Erscheinungsbild, kein Token-Profil und keine Auszeichnung in einem Satz', () => {
  const eb = JSON.parse(roh('tools/erscheinung/erscheinungsbild-salbei-glas-modul.json'));
  const satz = '<p class="pv-dok-hinweis"><strong>Hinweis</strong></p>', kennung = 'strings:pvToolbarHinweis.text';
  const profil = { tokens: { basis: { '--flaeche': '#ffffff' } } };
  const zusatzBindungen = ['erscheinungsbildPruefen', 'brandingErscheinungPruefen', '_textsatzWertZulaessig'];
  const kern = (opts) => { const { V } = ladeKern(Object.assign({ zusatzBindungen }, opts)); return Object.assign({}, V, V.__zusatz); };
  const voll = kern({}), ohne = kern({ ohneAbWerkListen: true });
  assert.equal(voll.erscheinungsbildPruefen(eb).gueltig, true, 'Vorbedingung: mit Regeln gilt es');
  assert.equal(ohne.erscheinungsbildPruefen(eb).gueltig, false);
  assert.equal(ohne.erscheinungsbildPruefen(eb).grund, 'keine-regeln');
  assert.equal(ohne.brandingErscheinungPruefen(profil, { gueltig: true, ebenen: { basis: {} } }).gueltig, false);
  const [laenge] = AL.modulLesen().listen.tokenKategorien.eintraege.find(([, art]) => art === 'laenge');
  assert.equal(voll.designModulPruefen({ tokens: { [laenge]: '4px' } }).gueltig, true, 'Vorbedingung: der Token hat eine Form');
  assert.equal(ohne.designModulPruefen({ tokens: { [laenge]: '4px' } }).gueltig, false);
  assert.equal(voll._textsatzWertZulaessig(kennung, satz), true, 'Vorbedingung: mit Liste zulässig');
  assert.equal(ohne._textsatzWertZulaessig(kennung, satz), false);
  assert.equal(voll._textsatzWertZulaessig(kennung, satz + '<script>'), false, 'auch gelistet nur die feste Form');
});
test('[AbWerk-Listen·Kontrastgrenzen] Kern und Lese-App rechnen mit der Regel des Listen-Moduls; ohne sie erreicht keine Farbe die Grenze', () => {
  const r = Object.fromEntries(AL.modulLesen().listen.erscheinungsbildRegeln.eintraege);
  const kern = (opts) => { const { V } = ladeKern(Object.assign({ zusatzBindungen: ['_VD_BRANDING_TOPBAR_MIN_KONTRAST', '_VD_BRANDING_PALETTE_MIN_KONTRAST', '_SUBDEPOT_PARTNER_MIN_DELTA_E', '_brandingTopbarKontrastText', '_brandingPaletteAbleiten'] }, opts)); return Object.assign({}, V, V.__zusatz); };
  const K = kern({}), O = kern({ ohneAbWerkListen: true });
  assert.deepEqual([K._VD_BRANDING_TOPBAR_MIN_KONTRAST, K._VD_BRANDING_PALETTE_MIN_KONTRAST], [r.kontrastMindest, r.kontrastMindest]);
  assert.deepEqual([K._SUBDEPOT_PARTNER_MIN_KONTRAST, K._SUBDEPOT_PARTNER_MIN_DELTA_E], [r.partnerPalette.kontrastMindest, r.partnerPalette.farbabstandMindest]);
  assert.deepEqual([r.kontrastMindest, r.kontrastMindestFlaeche, r.partnerPalette], [4.5, 3, { kontrastMindest: 1.15, farbabstandMindest: 12 }], 'WCAG 1.4.3 und 1.4.11; Partner-Palette nach U2-ADR-236');
  assert.equal(JSON.parse(roh('tools/lese-erscheinungsbild-modul.json')).werte.kontrastMindest, r.kontrastMindest, 'die Lese-App trägt dieselbe Zahl');
  assert.ok(K._brandingTopbarKontrastText('#1f4d2e') && K._brandingPaletteAbleiten('#1f4d2e'), 'Vorbedingung: mit Regel trägt die Farbe');
  assert.equal(O._brandingTopbarKontrastText('#1f4d2e'), null);
  assert.equal(O._brandingPaletteAbleiten('#1f4d2e'), null);
  // Die Lese-App liest Farben und Grenze aus einem Modul: Was keine Grenze ist, lässt dort keine Farbe gelten, und der Bau verlangt die Zahl des Kerns.
  const LF = require('../tools/lib/lese-fertigen.js');
  const mitGrenze = (g) => { const m = JSON.parse(roh('tools/lese-erscheinungsbild-modul.json')); if (g === undefined) delete m.werte.kontrastMindest; else m.werte.kontrastMindest = g; return m; };
  const lese = (g) => ladeLesen({ abWerkErscheinung: [mitGrenze(g)] }).V;
  assert.ok(lese(r.kontrastMindest)._brandingTopbarKontrastText('#1f4d2e'), 'Vorbedingung: mit der Grenze trägt die Farbe');
  for (const g of [undefined, null, 0, -1, '4.5']) {
    const L = lese(g);
    assert.equal(L._brandingTopbarKontrastText('#1f4d2e'), null, 'Lese-App mit ' + JSON.stringify(g));
    assert.equal(L._LESEN_BRANDING_PALETTE_MIN_KONTRAST, Infinity);
  }
  const bau = (g) => () => LF.mitEigenenModulen([{ roh: mitGrenze(g), basisname: 'erfunden-modul.json' }]);
  assert.doesNotThrow(bau(r.kontrastMindest));
  for (const g of [undefined, null, 1, 4.4, 7]) assert.throws(bau(g), /erfunden-modul\.json trägt nicht den Mindestkontrast/, 'Bau mit ' + JSON.stringify(g));
  // Keine der Grenzen steht wieder als Zahl in einer der beiden Dateien.
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const quelltext = roh(d);   // the file as it is written, not an encoded output
    assert.match(quelltext, /_MIN_KONTRAST/, 'precondition: the name is found, so the search below can find a number behind it');
    assert.doesNotMatch(quelltext, /_MIN_(?:KONTRAST|DELTA_E) = [0-9]|VerhaeltnisHex\([^\n]*\) *[<>]=? *[0-9]|BisAAVerdunkeln\([^\n]*, [0-9.]+\)|_pdfWortmarkeFarbe\([0-9]/, d);
  }
});
test('[AbWerk-Listen·Gestaltung·Quelle] ein weiteres Token gilt allein durch das Listen-Modul, der Kern bleibt gleich', () => {
  const kern = roh('vivodepot.html');
  const { erscheinungsbildRegelnLesen, _erscheinungsbildPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  assert.equal(erscheinungsbildRegelnLesen(kern), null, 'die Quelldatei trägt keine Regeln');
  const eb = Object.assign({}, JSON.parse(roh('tools/erscheinung/erscheinungsbild-salbei-glas-modul.json')));
  eb.basis = Object.assign({}, eb.basis, { '--erfundene-flaeche': '#123456' });
  const regeln = kopie(AL.modulLesen().listen.erscheinungsbildRegeln.eintraege);
  const mitErfundenem = regeln.map(([k, v]) => (k === 'token' ? [k, [...v, '--erfundene-flaeche']] : [k, v]));
  const urteil = (eintraege) => _erscheinungsbildPruefen(eb, erscheinungsbildRegelnLesen(AL.listenFuellen(kern, { modul: mitListe('erscheinungsbildRegeln', eintraege) })));
  assert.ok(urteil(regeln).verworfene.some((v) => v.schluessel === '--erfundene-flaeche' && v.grund === 'unbekannt'));
  assert.deepEqual(urteil(mitErfundenem).verworfene, []);
});
test('[AbWerk-Listen·Feldmerkmale·Ohne Liste] ohne Angabe gibt ein Verweis nichts mit und keine Anhang-Rolle gilt', () => {
  const person = { id: 'p1', name: 'Frau Beispiel', tel: '030 1', birthDate: '1950-01-01', beziehung: 'Nachbarin' };
  const { V: voll } = ladeKern(), { V: ohne } = ladeKern({ ohneAbWerkListen: true });
  assert.deepEqual(kopie(voll.verweisExportFelder('familiaer', 'person', person)), { name: 'Frau Beispiel', tel: '030 1' });
  assert.equal(voll.verweisExportFelder('familiaer', 'institution', person), null, 'kein Eintrag für Institutionen');
  assert.equal(voll.verweisExportFelder('constructor', 'person', person), null);
  assert.equal(ohne.verweisExportFelder('familiaer', 'person', person), null);
  assert.ok(voll.anhangRolle('bescheid') && ohne.anhangRolle('bescheid') === null);
});
test('[AbWerk-Listen·Feldmerkmale·Quelle] eine erfundene Rolle und ein erfundener Zweck wirken allein durch das Listen-Modul, unvollständig oder zu weit nicht', () => {
  const liste = (n) => kopie(AL.modulLesen().listen[n].eintraege);
  const m = mitListe('anhangRollen', [...liste('anhangRollen'), ['erfunden', { mime: ['image/gif'], urschrift: false, eigen: false, vertretung: false }], ['halb', { mime: null, urschrift: false }]]);
  const zwecke = [...liste('verweisZwecke'), ['erfundenerZweck', { person: ['name', 'beziehung', 'birthDate'] }]];
  m.listen.verweisZwecke = { anzahl: zwecke.length, sha256: AL.listenSumme(zwecke), eintraege: zwecke };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-listen-'));
  try {
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, AL.listenFuellen(roh('vivodepot.html'), { modul: m }));
    const { V } = ladeKern({ htmlPfad: p, backen: true });
    assert.deepEqual(kopie(V.anhangRolle('erfunden').mime), ['image/gif']);
    assert.equal(V.anhangRolle('halb'), null, 'eine Rolle ohne vollständige Angabe ist unzulässig');
    assert.deepEqual(kopie(V.verweisExportFelder('erfundenerZweck', 'person', { name: 'A', beziehung: 'geheim', birthDate: '1950-01-01' })), { name: 'A' }, 'mehr als die vier Felder gibt kein Modul frei');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('[AbWerk-Listen·Studio] ohne die Regeln geht das Studio nicht hinaus', () => {
  const { studioFertigen } = require('../tools/lib/studio-fertigen.js');
  const { GRUNDSTIL_DATEI } = require('../tools/lib/studio-fertigen.js');
  const { QUELLE_IM_ORDNER } = require('../tools/studio-pdf-schrift-bauen.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-listen-'));
  try {
    for (const d of [GRUNDSTIL_DATEI, QUELLE_IM_ORDNER]) { fs.mkdirSync(path.dirname(path.join(dir, d)), { recursive: true }); fs.copyFileSync(path.join(REPO, 'tools', d), path.join(dir, d)); }
    assert.throws(() => studioFertigen(roh('vivodepot-studio.html'), { pflicht: true, modulOrdner: dir }), /ab-werk-listen-modul\.json fehlt/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('[AbWerk-Listen·Älterer Commit] eine Liste darf nur fehlen, wenn der Text desselben Commits ihre Region nicht trägt', () => {
  const m = kopie(AL.modulLesen());
  delete m.listen.tokenKategorien;
  assert.throws(() => AL.listenFuellen(roh('vivodepot.html'), { modul: m }), /tokenKategorien fehlt/);
  assert.equal(AL.listenFuellen(roh('vivodepot-lesen.html'), { modul: m }), AL.gefuelltLesen(path.join(REPO, 'vivodepot-lesen.html')));
});

/* Eine Datei mit fremden Texten in einem Produkt ohne Listen: nichts Fremdes erscheint, und die Person verliert nichts. */
const PW = 'Probe-Passwort-Listen-2026';
async function dateiMitEigenenTexten() {
  const { V } = ladeKern({ produkt: 'privat-de' });
  await V.depotAnlegen(PW);
  const d = kopie(V.getData());
  d.textsprache = 'en';
  d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift || {}, { sprache: kopie(EIGENES) });
  d.sektoren.gesundheit = Object.assign({}, d.sektoren.gesundheit || {}, { allergien_notiz: 'Penicillin, selbst eingetragen' });
  V.setData(d);
  return kopie(await V.depotSerialisieren());
}
test('[AbWerk-Listen·Ohne Liste·Angaben] ohne Listen gilt kein Text aus der Datei, und nach dem Speichern steht jede Angabe samt Modul noch da', async () => {
  const datei = await dateiMitEigenenTexten();
  const { V } = ladeKern({ produkt: 'privat-de', ohneAbWerkListen: true });
  assert.equal(V._istSchutzKennung('strings:btnSpeichern.text'), true, 'Vorbedingung: ungefüllt');
  await V.depotLaden(kopie(datei), PW);
  for (const [k, t] of Object.entries(EIGENES.texte)) assert.notEqual(V.textLesen(k), t, k + ' aus der Datei gilt nicht');
  const wieder = kopie(await V.depotSerialisieren());
  const { V: N } = ladeKern({ produkt: 'privat-de' });
  await N.depotLaden(wieder, PW);
  assert.equal(N.getData().sektoren.gesundheit.allergien_notiz, 'Penicillin, selbst eingetragen');
  assert.deepEqual(kopie(N.getData().abWerkMitschrift.sprache), kopie(EIGENES), 'das abgewiesene Modul bleibt in der Datei');
});
test('[AbWerk-Listen·Ohne Liste·Rot-Beweis] ohne die Umkehr gälte der Satz aus der Datei als frei', () => {
  const kern = roh('vivodepot.html');
  const ohneUmkehr = kern.replace(/ {2}if \(!SCHUTZ_SCHLUESSEL_KERN\.size\) return [^\n]*\n/, '').replace(/ {2}if \(!ZUSICHERUNGS_SCHLUESSEL_KERN\.length\) return true;\n/, '');
  assert.ok(ohneUmkehr.length < kern.length, 'Vorbedingung: die Umkehr steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-listen-'));
  try {
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, ohneUmkehr);
    const { V } = ladeKern({ htmlPfad: p, backen: true, ohneAbWerkListen: true });
    assert.equal(V._istSchutzKennung('strings:herkunftSatzKeine.text'), false);
    assert.equal(V._istZusicherungsKennung('strings:herkunftSatzKeine.text'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
