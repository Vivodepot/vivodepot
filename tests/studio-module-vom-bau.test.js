'use strict';
/* Studio: Gestaltung, Marke und Texte setzt der Bau ein (23.12.2026, tools/lib/studio-fertigen.js, STUDIO_INHALT.module).
   Geprüft: das ungefertigte Studio trägt nichts davon; das gefertigte trägt alle drei und Titel und Hinweis der gesicherten Kopie;
   fehlt eines, bricht der Bau ab; eine weitere Sprache kommt allein durch ihr Modul; Farben für Bild und PDF kommen aus dem Modul;
   eine Prüf-Meldung wird an ihrem Text im Modul erkannt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const F = require('../tools/lib/studio-fertigen.js');
const { QUELLE_IM_ORDNER } = require('../tools/studio-pdf-schrift-bauen.js');
const { APP_ANGABEN_DATEIEN } = require('../tools/lib/app-angaben.js');
const { produktOrdner, DATEIEN } = require('./helfer/studio-produkt-module.js');
const { ladeGenerator, abWerkVorgabe } = require('./load-generator.js');

const REPO = path.join(__dirname, '..');
const TOOLS = path.join(REPO, 'tools');
/* Ein Modulordner für die Auslieferung: die Oberfläche aus tools/, die Inhalte, wie sie der Baum trägt (im Kanon die Produktmodule,
   im öffentlichen Zuschnitt die erfundenen Gegenstücke). */
const BAU_ORDNER = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-auslieferung-'));
process.once('exit', () => fs.rmSync(BAU_ORDNER, { recursive: true, force: true }));
for (const n of [F.GRUNDSTIL_DATEI, QUELLE_IM_ORDNER, 'erscheinung/erscheinungsbild-studio-modul.json', 'textsatz-de-studio-modul.json', 'textsatz-en-studio-modul.json',
  'studio-branding-modul.json', 'ab-werk-listen-modul.json', F.LIMITS_FILE, F.FORMAT_FILE, ...APP_ANGABEN_DATEIEN]) {
  fs.mkdirSync(path.dirname(path.join(BAU_ORDNER, n)), { recursive: true }); fs.copyFileSync(path.join(TOOLS, n), path.join(BAU_ORDNER, n));
}
for (const n of DATEIEN) fs.copyFileSync(path.join(produktOrdner(), n), path.join(BAU_ORDNER, n));
fs.writeFileSync(path.join(BAU_ORDNER, F.FELDKATALOG_DATEI), JSON.stringify({ modulTyp: 'studioFeldkatalog', zeilen: [], bereiche: [] }));   // erfunden
const BAU = Object.freeze({ pflicht: true, modulOrdner: BAU_ORDNER, registerOrdner: TOOLS });
const ROH = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const DE = JSON.parse(fs.readFileSync(path.join(TOOLS, 'textsatz-de-studio-modul.json'), 'utf8'));
const EN = JSON.parse(fs.readFileSync(path.join(TOOLS, 'textsatz-en-studio-modul.json'), 'utf8'));
const MARKE = JSON.parse(fs.readFileSync(path.join(TOOLS, 'studio-branding-modul.json'), 'utf8'));

function mitOrdner(weg, dazu, tun) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-bau-'));
  try {
    fs.mkdirSync(path.join(dir, 'erscheinung'));
    for (const n of ['textsatz-de-studio-modul.json', 'textsatz-en-studio-modul.json', 'studio-branding-modul.json', 'erscheinung/erscheinungsbild-studio-modul.json']) {
      if (n !== weg) fs.copyFileSync(path.join(TOOLS, n), path.join(dir, n));
    }
    for (const [n, m] of Object.entries(dazu || {})) fs.writeFileSync(path.join(dir, n), JSON.stringify(m));
    return tun(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Studio·Bau] das ungefertigte Studio trägt weder Titel noch Hinweis noch Text im Markup', () => {
  assert.match(ROH, /<style id="gesicherte-kopie-stil" data-bau="kopieStil"><\/style>/);
  assert.match(ROH, /<title data-bau="titel"><\/title>/);
  assert.match(ROH, /<div id="vd-gesicherte-kopie" hidden data-bau="gesicherteKopie"><\/div>/);
  assert.deepEqual([...ROH.matchAll(/<([a-z0-9]+)[^>]*\sdata-t(?:-html)?="[^"]+"[^>]*>([^<]+)<\/\1>/g)].map((m) => m[2]), []);
});

test('[Studio·Bau] das gefertigte Studio trägt Module, Titel und den Hinweis der gesicherten Kopie in jeder Sprache', () => {
  const fertig = F.studioFertigen(ROH, { ...BAU });
  assert.match(fertig, /<title data-bau="titel">Vivodepot Studio<\/title>/);
  assert.match(fertig, /data-bau="kopieStil">#vd-gesicherte-kopie \{ max-width: 36rem;/);
  assert.ok(fertig.includes('<strong>' + DE.texte['studio:kopie.titel'] + ' · ' + EN.texte['studio:kopie.titel'] + '</strong><p lang="de">' + DE.texte['studio:kopie.text'] + '</p><p lang="en">' + EN.texte['studio:kopie.text'] + '</p>'));
  const { sandbox } = ladeGenerator();
  assert.deepEqual(['erscheinungsbild-studio', 'branding', 'textsatz'].map((t) => sandbox.studioModule(t).length), [1, 1, 2]);
});

test('[Studio·Bau·Rot-Beweis] fehlt Gestaltung, Marke oder jeder Text, bricht der Bau ab', () => {
  for (const [weg, typ] of [['erscheinung/erscheinungsbild-studio-modul.json', 'erscheinungsbild-studio'], ['studio-branding-modul.json', 'branding']]) {
    mitOrdner(weg, null, (dir) => assert.throws(() => F.studioFertigen(ROH, { ...BAU, oberflaecheOrdner: dir }), new RegExp('kein Modul ' + typ)));
  }
  mitOrdner('textsatz-de-studio-modul.json', null, (dir) => {
    fs.rmSync(path.join(dir, 'textsatz-en-studio-modul.json'));
    assert.throws(() => F.studioFertigen(ROH, { ...BAU, oberflaecheOrdner: dir }), /kein Modul textsatz/);
  });
});

test('[Studio·Bau·Rot-Beweis] fehlt das Modul mit der Gültigkeit eines Links, bricht der Bau ab', () => {
  const ohne = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-ohne-frist-'));
  try {
    fs.cpSync(BAU_ORDNER, ohne, { recursive: true });
    assert.doesNotThrow(() => F.studioFertigen(ROH, { ...BAU, modulOrdner: ohne }), 'Positivkontrolle');
    fs.rmSync(path.join(ohne, F.LIMITS_FILE));
    assert.throws(() => F.studioFertigen(ROH, { ...BAU, modulOrdner: ohne }), /linkValidDays is missing/);
  } finally { fs.rmSync(ohne, { recursive: true, force: true }); }
});
test('[Studio·Bau] eine weitere Sprache und eine andere Marke kommen allein durch ihre Module', () => {
  const es = { modulTyp: 'textsatz', sprache: 'es', moduleVersion: 1, anbieterId: 'probe', texte: { 'studio:kopie.titel': 'Copia guardada', 'studio:kopie.text': 'Texto de prueba.' } };
  mitOrdner(null, { 'textsatz-es-studio-modul.json': es, 'studio-branding-modul.json': { ...MARKE, name: 'Beispielhaus' } }, (dir) => {
    const fertig = F.studioFertigen(ROH, { ...BAU, oberflaecheOrdner: dir });
    assert.match(fertig, /<title data-bau="titel">Beispielhaus Studio<\/title>/);
    assert.ok(fertig.includes('<p lang="es">Texto de prueba.</p>'));
  });
});

test('[Studio·Bau] das Format eines Links kommt aus der Zeile called-formats; ohne sie bricht der Bau ab', () => {
  assert.match(F.studioFertigen(ROH, BAU), /"linkFormat":"health-link"/);
  const pfad = path.join(BAU_ORDNER, F.FORMAT_FILE), vorher = fs.readFileSync(pfad, 'utf8');
  try {
    for (const format of [undefined, 'anderes-format']) {
      const f = JSON.parse(vorher); f.zeilen['called-formats'].keyedLink = format;
      fs.writeFileSync(pfad, JSON.stringify(f));
      assert.throws(() => F.studioFertigen(ROH, BAU), /keyedLink/, 'Rot-Beweis: ' + format);
    }
  } finally { fs.writeFileSync(pfad, vorher); }
});

test('[Studio·Bau] die Farben für QR-Bild und PDF kommen aus dem Modul; ohne Modul keine, bei zu wenig Kontrast kein Code', () => {
  const { sandbox } = ladeGenerator();
  assert.deepEqual([sandbox.studioFarbe('--st-qr-hell').hex, sandbox.studioFarbe('--st-qr-dunkel').hex], ['#ffffff', '#000000']);
  assert.deepEqual(['titel', 'kopf', 'abschnitt', 'zeile', 'text'].map((n) => sandbox.studioSchriftgrad('--st-pdf-grad-' + n)), [18, 10, 12.5, 11, 10]);
  assert.equal(ladeGenerator({ abWerk: null }).sandbox.studioFarbe('--st-qr-hell'), null);
  const v = abWerkVorgabe(), eb = JSON.parse(JSON.stringify(v['erscheinungsbild-studio'][0]));
  eb.stil['studio-stil'] = eb.stil['studio-stil'].replace('--st-qr-dunkel: #000000', '--st-qr-dunkel: #cccccc');
  const g = ladeGenerator({ abWerk: { ...v, 'erscheinungsbild-studio': [eb] } });
  assert.equal(g.sandbox.studioFarbe('--st-qr-dunkel').hex, '#cccccc');
  assert.equal(g.sandbox.kurzlinkAushangBild('https://share.vivodepot.de/s/abcdefgh'), null);
});

test('[Studio·Bau] Schrift unter dem Code zum Aushängen, PDF-Schrift und die Namen in Prüfmeldungen kommen aus den Modulen', () => {
  const { V, sandbox } = ladeGenerator();
  const JS = ROH.replace(/\/\*[\s\S]*?\*\//g, '');
  const feste = (js) => ['Consolas', "'Inter'", "'Assistent '", "'Datenschema'", "'Dokument-Ausgabe'", "'ORCID '", '>FHIR<'].filter((w) => js.includes(w));
  assert.deepEqual(feste(JS), []);
  assert.deepEqual(feste(JS + "const s = 'Consolas';"), ['Consolas'], 'Rot-Beweis');
  const stil = JSON.parse(fs.readFileSync(path.join(TOOLS, 'erscheinung/erscheinungsbild-studio-modul.json'), 'utf8'));
  assert.equal(sandbox.studioStilAngabe('--st-aushang-schrift', '[^;}]+'), 'ui-monospace, Menlo, Consolas, monospace');
  assert.ok(stil.schriften.some((s) => s.familie === sandbox.studioStilAngabe('--st-pdf-schrift', '[^;}]+')), 'die PDF-Schrift ist eine Familie des Moduls');
  const w = V.pruefeWizard({ wizard: { wizards: [{ schritteJson: '{}' }, { id: 'w', schritteJson: '{}' }] } }).blocker;
  assert.deepEqual([w[0], w[1]], ['Schritte bei „Assistent 1“: muss ein JSON-Array sein.', 'Schritte bei „w“: muss ein JSON-Array sein.']);
  const l = V.pruefeLogikmodul({ logikmodul: { datenSchemaJson: '{', abschnitteJson: '{', dokAusgabeJson: '{' } }).blocker.slice(0, 3);
  assert.deepEqual(Array.from(l, (b) => b.split(':')[0]), ['Datenschema', 'Abschnitte', 'Dokument-Ausgabe']);
});

test('[Studio·Bau·Rot-Beweis] fehlt ein genannter Text oder eine Schriftangabe im Modul, bricht der Bau ab und nennt sie', () => {
  const ohneText = JSON.parse(JSON.stringify(DE)); delete ohneText.texte['studio:pruef.assistentNr'];
  mitOrdner(null, { 'textsatz-de-studio-modul.json': ohneText }, (dir) => assert.throws(() => F.studioFertigen(ROH, { ...BAU, oberflaecheOrdner: dir }), /in keinem Modul stehen: studio:pruef\.assistentNr$/));
  for (const name of ['--st-aushang-schrift', '--st-pdf-schrift']) {
    const eb = JSON.parse(fs.readFileSync(path.join(TOOLS, 'erscheinung/erscheinungsbild-studio-modul.json'), 'utf8'));
    eb.stil['studio-stil'] = eb.stil['studio-stil'].replace(new RegExp(name + ':[^;]*;'), '');
    mitOrdner(null, { 'erscheinung/erscheinungsbild-studio-modul.json': eb }, (dir) => assert.throws(() => F.studioFertigen(ROH, { ...BAU, oberflaecheOrdner: dir }), new RegExp('in keinem Modul stehen: ' + name + '$')));
  }
});

test('[Studio·Bau] eine Prüf-Meldung findet ihr Ziel über den Text im Modul, auch mit anderem Wortlaut', () => {
  const de = JSON.parse(JSON.stringify(DE));
  de.texte['studio:pruef.feldnameFehlt'] = '{p1}: Name bitte ergänzen.';
  for (const module of [[DE, EN], [de, EN]]) {
    const { V, sandbox } = ladeGenerator({ textsatzModule: module });
    const felder = [{ feldname: 'A', feldtyp: 'text', pflicht: true, bereich: 'identity' }, { feldname: '', feldtyp: 'text', pflicht: true, bereich: 'identity' }];
    const meldung = V.pruefeKonformitaet({ felder, anbieter: null, publicKeyJwk: null }).blocker.find((b) => sandbox.meldungErkennen('studio:pruef.feldnameFehlt', b));
    assert.ok(meldung);
    const ziel = sandbox.meldungZiel(meldung, felder);
    assert.equal(ziel.index, 1);
    assert.equal(ziel.fokus, 'ed-name');
  }
});

/* Der Grundstil (23.12.2026): was kein Erscheinungsbild-Modul tragen darf, und das Schutz-CSS. */
const GRUND = JSON.parse(fs.readFileSync(path.join(TOOLS, F.GRUNDSTIL_DATEI), 'utf8'));
const stil = (html, id) => html.split('\n<style id="' + id + '">\n')[1].split('</style>')[0];

test('[Studio·Grundstil] die Quelle trägt beide Stilelemente leer, das gefertigte Studio die Texte des Moduls, das Modul ist der Bau aus den Quellen', () => {
  const G = require('../tools/grundstil-modul.js');
  assert.equal(fs.readFileSync(G.ZIEL_STUDIO, 'utf8'), G.studioGrundstilBauen());
  assert.equal(stil(ROH, 'studio-stil') + stil(ROH, 'schutz-stil'), '');
  const fertig = F.studioFertigen(ROH, { ...BAU });
  assert.equal(stil(fertig, 'studio-stil'), GRUND.geruest);
  assert.equal(stil(fertig, 'schutz-stil'), GRUND.schutz);
  assert.equal(F.mitStudioGrundstil(fertig), fertig, 'gefüllte Elemente bleiben unverändert');
});

test('[Studio·Grundstil·Rot-Beweis] ohne Modul, mit beschnittenem Schutz-CSS, mit HTML oder fremdem Schlüssel geht kein Studio hinaus', () => {
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-grund-'));
  try {
    assert.throws(() => F.grundstilEinsetzen(ROH, { ordner: leer, pflicht: true }), /ohne Schutz-CSS nicht hinaus/);
    assert.equal(F.grundstilEinsetzen(ROH, { ordner: leer }), ROH);
  } finally { fs.rmSync(leer, { recursive: true, force: true }); }
  const mit = (m) => () => F.grundstilEinsetzen(ROH, { modul: { ...GRUND, ...m } });
  assert.doesNotThrow(mit({}));
  assert.throws(mit({ schutz: '' }), /schutz fehlt oder ist leer/);
  assert.throws(mit({ schutz: '/* ' + GRUND.schutz.replace(/\/\*[\s\S]*?\*\//g, '') + ' */\n' }), /schutz ohne Pflichtregel/);
  assert.throws(mit({ geruest: GRUND.geruest.replace('.meldung.warn, #pr-warnungen {', '.weg {') }), /geruest ohne Pflichtregel/);
  assert.throws(mit({ geruest: GRUND.geruest + '</style>\n' }), /geruest trägt HTML/);
  assert.throws(mit({ stil: {} }), /unbekannter Schlüssel stil/);
  assert.throws(() => F.grundstilEinsetzen(ROH.replace('\n<style id="schutz-stil">\n', '\n<style id="schutz-stil">\n.x { color: red; }\n'), {}), /nur eines der Stilelemente/);
});

test('[Studio·Bau] Seitensprache und Adresse des Lizenztexts kommen aus den Modulen, eine Adresse ohne https wird nicht verlinkt', () => {
  assert.match(ROH, /<html lang="und" data-t-lang>/);
  assert.match(F.studioFertigen(ROH, { ...BAU }), /<html lang="de" dir="ltr" data-t-lang>/);
  // Erfundene Adressen statt des Inhaltsmoduls: die Probe trägt so auch im öffentlichen Zuschnitt.
  const ausdruck = 'Object.freeze(STUDIO_INHALT.beitragLizenztext || {})';
  assert.ok(ROH.includes(ausdruck), 'die Adressen kommen aus dem Inhaltsmodul');
  const lizenz = { de: 'https://lizenz.example/de', en: 'https://lizenz.example/en' };
  const { sandbox } = ladeGenerator({ html: ROH.replace(ausdruck, () => 'Object.freeze(' + JSON.stringify(lizenz) + ')') });
  assert.equal(sandbox.beitragLizenztextAdresse('en'), lizenz.en);
  assert.equal(sandbox.beitragLizenztextAdresse('es'), lizenz.de, 'ohne eigene Adresse gilt die erste');
  assert.equal(sandbox.beitragLizenztextAdresse('constructor'), lizenz.de);
  const boese = ROH.replace(ausdruck, "Object.freeze({ de: 'javascript:x' })");
  assert.notEqual(boese, ROH);
  assert.equal(ladeGenerator({ html: boese }).sandbox.beitragLizenztextAdresse('de'), '', 'Rot-Beweis');
});

test('[Studio·Bau·Rot-Beweis] eine leer gebliebene Region hält das Studio an', () => {
  assert.ok(F.studioFertigen(ROH, { ...BAU }).length > ROH.length, 'Vorbedingung: ohne die erfundene Region baut es');
  const neu = ROH.replace(F.BEGIN, () => '/* STUDIO-ERFUNDEN:BEGIN */\nconst STUDIO_ERFUNDEN = Object.freeze({});\n/* STUDIO-ERFUNDEN:END */\n' + F.BEGIN);
  assert.throws(() => F.studioFertigen(neu, { ...BAU }), /im fertigen Text leer: STUDIO-ERFUNDEN/);
});
