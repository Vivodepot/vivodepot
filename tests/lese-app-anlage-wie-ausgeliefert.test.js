'use strict';
/* Die Release-Anlage der Lese-App ist die ausgelieferte Datei (23.12.2026). In der Quelldatei sind die Ab-Werk-Listen und die Plätze der
   Module leer; die Anlage entsteht darum mit demselben Bauschritt wie lesen/index.html im Register (tools/lib/lese-fertigen.js).
   Der zweite Stand hier ist der öffentliche: ohne internes Rezept, die zurückgehaltenen Module nur als Gegenstück. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const R = require('../tools/opencode-release-vorbereiten.js');
const L = require('../tools/lib/lese-fertigen.js');
const LISTEN = require('../tools/lib/ab-werk-listen.js');
const { AB_WERK_REGIONEN } = require('../tools/lib/produkt-text-erzeugen.js');
const { APP_ANGABEN_DATEIEN } = require('../tools/lib/app-angaben.js');
const { vorlageAufloesen, ersatzPfad } = require('../tools/lib/vorlage-aufloesen.js');
const { imOeffentlichenZuschnitt, wurzelKopfzeileSetzen } = require('../tools/lib/wurzel-kopfzeile.js');
const { ladeLesen } = require('./load-lesen.js');

const REPO = path.join(__dirname, '..');
const LESEN = 'vivodepot-lesen.html';
const QUELLE = fs.readFileSync(path.join(REPO, LESEN), 'utf8');
const REZEPT = path.join('tools', 'lib', 'lese-rezept-oeffentlich.json');
const rezept = JSON.parse(fs.readFileSync(path.join(REPO, REZEPT), 'utf8'));
// The source files that the build puts into the reader (U2-ADR-146, addendum 2026-12-23); they are public like the reader.
const SOURCE_LIST = 'tools/source-files.json';
const SOURCE_FILES = [...QUELLE.matchAll(/SOURCE-FILE:BEGIN (\S+\.js)/g)].map((m) => m[1]);
const OEFFENTLICH = imOeffentlichenZuschnitt(REPO);

/* Ein Stand wie der öffentliche: nur, was hinausgeht. Die zurückgehaltenen Module liegen allein als Gegenstück darin. */
const ZURUECKGEHALTEN = ['hilfe-themen-modul.json', 'feld-umzuege-modul.json'];
function mitOeffentlichemStand(fn) {
  const stand = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-anlage-'));
  try {
    const legen = (rel, von) => { const z = path.join(stand, rel); fs.mkdirSync(path.dirname(z), { recursive: true }); fs.copyFileSync(von || path.join(REPO, rel), z); };
    for (const rel of [LESEN, REZEPT, LISTEN.MODUL_REL, 'tools/originale-summen-stand.json', 'tools/vorlagen-hinweis.json', 'tools/herkunftsort-angaben.json', SOURCE_LIST, ...SOURCE_FILES, ...APP_ANGABEN_DATEIEN.map((d) => 'tools/' + d),
      ...rezept.module.filter((m) => !ZURUECKGEHALTEN.includes(m)).map((m) => 'tools/' + m)]) legen(rel);
    for (const m of ZURUECKGEHALTEN) legen(path.relative(stand, ersatzPfad(stand, path.join(stand, 'tools', m))), ersatzPfad(REPO, path.join(REPO, 'tools', m)));
    fs.cpSync(path.join(REPO, 'bibliotheken'), path.join(stand, 'bibliotheken'), { recursive: true });
    const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
    fs.writeFileSync(path.join(stand, 'vivodepot.html'), OEFFENTLICH ? kern : wurzelKopfzeileSetzen(kern));
    return fn(stand);
  } finally { fs.rmSync(stand, { recursive: true, force: true }); }
}
const anlage = (quelle) => R.anhangInhalt(quelle, LESEN).toString('utf8');

test('[Lese-App·Anlage] Byte für Byte die ausgelieferte Datei, auch aus dem öffentlichen Stand', () => {
  const aus = anlage(REPO);
  assert.deepEqual(LISTEN.zustand(aus).leer, [], 'keine Ab-Werk-Liste ist leer');
  assert.deepEqual(L.leerePlaetze(aus).map((r) => r.kennung), [], 'kein Platz ist leer');
  if (!OEFFENTLICH) assert.equal(aus, L.leseFertigen(QUELLE, { pflicht: true }), 'dieselbe Datei wie lesen/index.html im Register');
  mitOeffentlichemStand((stand) => assert.equal(anlage(stand), aus, 'der öffentliche Stand ergibt dieselben Bytes'));
});

test('[Lese-App·Anlage] sie trägt Texte, Hilfe und die früheren Kennungen: ein älteres Depot erscheint vollständig', () => {
  const alt = { schemaVersion: 80, sektoren: { identitaet: { vorname: 'Maria' } } };
  const lesen = (html) => { const V = ladeLesen({ html, ohneAbWerkListen: true, abWerkInhalt: [] }).V;   /* ohne Nachfüllen durch die Ladehilfe */ return { kennung: V._foldVollmachtenLesen(JSON.parse(JSON.stringify(alt))).sektoren, hilfe: V.hilfeEmpfaengerinModell().length, karte: V.CARD_FIELDS.length }; };
  assert.match(anlage(REPO), /<html [^>]* lang="de">/, 'das Dokument nennt seine Sprache schon vor dem Start');
  const gut = lesen(anlage(REPO));
  assert.equal(gut.kennung.identity.givenName, 'Maria');
  assert.equal(gut.hilfe, 4);
  assert.ok(gut.karte > 1, 'die Notfallkarte ist vollständig, nicht nur Name und Kontakte');
  const roh = lesen(QUELLE);   // Rot-Beweis: die Quelldatei selbst
  assert.equal(roh.kennung.identity, undefined);
  assert.equal(roh.hilfe, 0);
  assert.equal(roh.karte, 0);
});

test('[Lese-App·Anlage·Rot-Beweis] ohne Rezept, Listen, Beleg oder ein Modul hält die Anlage an', () => {
  const haelt = (rel, muster) => mitOeffentlichemStand((stand) => { fs.rmSync(path.join(stand, rel)); assert.throws(() => anlage(stand), muster, rel); });
  haelt(REZEPT, /kein Rezept der Lese-App/);
  haelt(LISTEN.MODUL_REL, /ab-werk-listen-modul\.json fehlt/);
  haelt('tools/originale-summen-stand.json', /originale-summen-stand\.json fehlt/);
  haelt('tools/vorlagen-hinweis.json', /vorlagen-hinweis\.json fehlt/);
  haelt('tools/herkunftsort-angaben.json', /herkunftsort-angaben\.json is missing/);
  haelt(SOURCE_LIST, /source-files\.json is missing/);
  assert.ok(SOURCE_FILES.length > 0);
  for (const f of SOURCE_FILES) haelt(f, /is missing, nothing is built/);
  for (const m of rezept.module.filter((n) => !ZURUECKGEHALTEN.includes(n))) haelt('tools/' + m, /die Datei fehlt im Modulordner/);
});

test('[Lese-App·Anlage] internes und öffentliches Rezept nennen dieselben Module', () => {
  const tools = path.join(REPO, 'tools');
  if (OEFFENTLICH) { assert.equal(L.leseRezeptVorhanden(tools), false, 'das interne Rezept geht nicht hinaus'); return; }
  const intern = JSON.parse(fs.readFileSync(path.join(tools, L.leseRezeptLesen(tools).name), 'utf8'));
  assert.deepEqual({ ...rezept, zweck: '' }, { ...intern, zweck: '' });
});

/* DER RIEGEL AM FERTIGEN TEXT: Der Bau vergleicht jeden Platz des Erzeugnisses mit dem Rezept. Rot-Beweis ist der Fehler, der es nötig machte:
   ein Platz, der in der Datei steht und den der Bau dort nicht füllt. */
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { testProduktText } = require('./produkt-test-backen.js');
const MODULE = L.mitEigenenModulen(modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) })));
const lesenBauen = () => P.leseTextErzeugen(mitBibliothekenLesen(path.join(REPO, LESEN)), { unsignierteModule: MODULE }).text;
const kernBauen = () => testProduktText(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')), { slug: 'privat-de' });
function uebergangen(kennung, dateien, bauen) {
  const region = AB_WERK_REGIONEN.find((r) => r.kennung === kennung);
  const vorher = region.dateien;
  region.dateien = dateien;
  try { return bauen(); } finally { if (vorher === undefined) delete region.dateien; else region.dateien = vorher; }
}

test('[Fertiger Text·Lese-App] die gebaute Lese-App eines Produkts hebt ein älteres Depot; ein übergangener Platz bricht den Bau ab', () => {
  const html = lesenBauen();
  const V = ladeLesen({ html, ohneAbWerkListen: true, abWerkInhalt: [] }).V;   // ohne Nachfüllen durch die Ladehilfe
  assert.equal(V._foldVollmachtenLesen({ schemaVersion: 80, sektoren: { identitaet: { vorname: 'Maria' } } }).sektoren.identity.givenName, 'Maria');
  assert.ok(V.CARD_FIELDS.length > 1);
  const plaetze = AB_WERK_REGIONEN.filter((r) => (r.dateien || []).includes(LESEN) && QUELLE.includes(r.begin) && MODULE.some((m) => m.roh.modulTyp === r.modulTyp));
  assert.ok(plaetze.length >= 4, 'Vorbedingung: das Rezept füllt mehrere Plätze');
  for (const r of plaetze) assert.throws(() => uebergangen(r.kennung, ['vivodepot.html'], lesenBauen), new RegExp('Platz ' + r.kennung + ' ist im fertigen Text leer'), r.kennung);
});

test('[Fertiger Text·Kern·Rot-Beweis] ein Platz, den der Bau im Kern übergeht, bricht den Bau ab', () => {
  for (const k of ['AB_WERK_INHALT_QUELLEN', 'AB_WERK_FELD_UMZUEGE']) {
    assert.throws(() => uebergangen(k, [LESEN], kernBauen), new RegExp('vivodepot\\.html: Platz ' + k + ' ist im fertigen Text leer'), k);
  }
});

test('[Fertiger Text·allgemeine Lese-App·Rot-Beweis] ein Platz ohne Modul im Rezept hält die Auslieferung an', () => mitOeffentlichemStand((stand) => {
  // Only the modules of the place are taken out. The words of the card (module "card") are asked for by name and stay in the recipe;
  // without them the build stops earlier, with another sentence (next assertion).
  const WORDS = 'inhalt-module/card-inhalt-modul.json';
  const ofPlace = rezept.module.filter((m) => /\/card-/.test(m) && m !== WORDS);
  assert.ok(rezept.module.includes(WORDS) && ofPlace.length > 0, 'precondition: the recipe names both');
  const without = (away) => fs.writeFileSync(path.join(stand, REZEPT), JSON.stringify({ ...rezept, module: rezept.module.filter((m) => !away.includes(m)) }));
  without([WORDS]);
  assert.throws(() => anlage(stand), /dem Rezept fehlen Inhalts-Module, nicht gebaut: card$/);
  without(ofPlace);
  assert.throws(() => anlage(stand), /im fertigen Text leer: AB_WERK_CARD/);
}));

test('[Lese-App·Plätze·Klasse] jeder Ab-Werk-Platz der Lese-App wird vom Bau auch dort gefüllt', () => {
  const ohne = AB_WERK_REGIONEN.filter((r) => QUELLE.includes(r.begin) && !(r.dateien || []).includes(LESEN)).map((r) => r.kennung);
  assert.deepEqual(ohne, [], 'der Platz steht in der Lese-App, der Bau setzt dort nichts ein');
});
