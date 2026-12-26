'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   Eine Vorlage in einer anderen Schrift verliert kein Feld (24.12.2026, Befund FELDKENNUNG-ANDERE-SCHRIFT, zu U2-ADR-409)

   Die Kennung eines Felds besteht aus a bis z und Ziffern. Ein griechischer, georgischer oder arabischer Name ergibt keine, dann
   gilt für jedes Feld das Ersatzwort `feld`; zwei tschechische Namen ergeben dieselbe. Von zwei Feldern kommt eines an.
   Die Proben unter „Bestand“ halten fest, was sich dabei nicht ändern darf.
   ═════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeGenerator } = require('./load-generator.js');

const ANBIETER = 'kammer/test';
const NAMEN = Object.freeze({ el: ['Όνομα τράπεζας', 'Αριθμός λογαριασμού'], ka: ['სახელი', 'მისამართი'], ar: ['الاسم', 'العنوان'], cs: ['Číslo', 'Šíslo'] });

/* Die Felder, wie das Studio sie nacheinander anlegt. */
function felderVomStudio(G, namen) {
  return namen.map((feldname) => {
    const k = G.feldKennungVergeben(null, feldname);
    return Object.assign({ feldname, bereich: 'health', feldtyp: 'text' }, k ? { feldKennung: k } : {});
  });
}
async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('feldkennung-schrift-2026!');
  V.akteurSelbstErklaeren('B');
  return V;
}
/* Eine Vorlage einlesen; liefert die Verwerfungen. */
function einlesen(V, felder, { vorlageId = 'v', version = 1 } = {}) {
  const defs = felder.map((f) => V._templateFeldZuModell(Object.assign({ _vorlageVersion: version }, f), 67, null, ANBIETER).def);
  return V.importAnwenden({ signiert: true, zeilen: [], listen: [], register: [], verworfeneFelder: [], feldDefinitionen: defs,
    vorlageId, vorlageVersion: version, anbieterId: ANBIETER }, {});
}
const da = (V) => V.getData().feldDefinitionen.map((d) => d.label);

for (const [sprache, namen] of Object.entries(NAMEN)) {
  test('[Feldkennung·Schrift] ' + sprache + ': zwei Felder aus dem Studio kommen beide an, jedes mit eigener Kennung', async () => {
    const V = await depot(), { V: G } = ladeGenerator();
    einlesen(V, felderVomStudio(G, namen));
    assert.deepEqual(da(V), namen);
  });
}

test('[Feldkennung·Ausgegeben] eine schon ausgegebene Vorlage ohne Kennungen: beide Felder kommen an, keines gilt als ältere Fassung', async () => {
  const V = await depot();
  const erg = einlesen(V, NAMEN.el.map((feldname) => ({ feldname, bereich: 'health', feldtyp: 'text' })));
  assert.deepEqual(da(V), NAMEN.el);
  assert.doesNotMatch(JSON.stringify(erg), /aeltere-fassung/);
});

test('[Feldkennung·Zwei Vorlagen] die zweite Vorlage derselben Stelle übernimmt nicht das Feld der ersten samt seinem Inhalt', async () => {
  const V = await depot(), feld = (feldname) => [{ feldname, bereich: 'health', feldtyp: 'text' }];
  einlesen(V, feld(NAMEN.el[0]), { vorlageId: 'a', version: 1 });
  const erste = V.getData().feldDefinitionen[0].feldId;
  V.sektorFeldSetzen('health', erste, 'Εθνική');
  einlesen(V, feld(NAMEN.el[1]), { vorlageId: 'b', version: 2 });
  assert.equal(V.getData().feldDefinitionen.find((d) => d.feldId === erste).label, NAMEN.el[0], 'der Inhalt steht weiter unter seinem Namen');
  assert.deepEqual(da(V).sort(), NAMEN.el.slice().sort());
});

test('[Feldkennung·Spalten] die Spalten einer Liste bekommen verschiedene Kennungen', () => {
  const { V } = ladeKern();
  const def = V._templateFeldZuModell({ feldname: 'Konten', bereich: 'health', feldtyp: 'liste', unterFelder: NAMEN.el.map((feldname) => ({ feldname, feldtyp: 'text' })) }, 67, null, ANBIETER).def;
  assert.equal(new Set(def.unterFelder.map((u) => u.id)).size, 2, def.unterFelder.map((u) => u.id).join(', '));
});

test('[Feldkennung·Stelle] zwei Stellen mit griechischem Namen haben verschiedene Kennungen', () => {
  const { V: G } = ladeGenerator();
  const id = (anbieterName) => G.baueAnbieter({ anbieterName, land: 'GR', kontaktEmail: 'a@b.example' }).anbieterId;
  assert.notEqual(id('Δήμος Αθηναίων'), id('Εθνική Τράπεζα'));
});

test('[Feldkennung·Bestand] die Kennungen vorhandener Felder bleiben Zeichen für Zeichen', () => {
  const { V } = ladeKern(), { V: G } = ladeGenerator();
  for (const [name, kennung] of [['Mitgliedsnummer', 'mitgliedsnummer'], ['Größe der Wohnung (m²)', 'groesse_der_wohnung_m'], ['Ärztin — Name', 'aerztin_name'], ['Číslo', 'slo'], ['Prénom', 'pr_nom']]) {
    assert.equal(V._tplFeldId(name, ANBIETER), 'tpl_' + kennung, name);
    assert.equal(G.feldKennungVergeben({ feldname: name }, name), kennung, name + ': ein Feld aus einem Entwurf ohne Kennung');
  }
  assert.equal(V._tplFeldId(NAMEN.el[0], ANBIETER), 'tpl_feld', 'ein einzelnes Feld in einem Depot liegt heute hier');
});

test('[Feldkennung·Schrift·Rot-Beweis] a kernel without checks/name-id.js loses one of two Greek fields', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const ort = /\/\* SOURCE-FILE:BEGIN checks\/name-id\.js[^\n]*\*\/\n(const NAME_ID = null;)\n\/\* SOURCE-FILE:END \*\//;
  assert.match(quelle, ort, 'precondition: the place of the file');
  const tmp = path.join(os.tmpdir(), 'field-id-script-red-' + process.pid + '.html');
  fs.writeFileSync(tmp, quelle.replace(ort, '$1'));
  try {
    const V = await depot({ htmlPfad: tmp, backen: true });
    einlesen(V, NAMEN.el.map((feldname) => ({ feldname, bereich: 'health', feldtyp: 'text' })));
    assert.equal(da(V).length, 1);
  } finally { fs.rmSync(tmp, { force: true }); }
});
