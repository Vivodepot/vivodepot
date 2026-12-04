'use strict';
/* WHC-SCHLIESSEN-OHNE-HINWEIS (HOCH, 01.12.2026, Klasse Sperre/Selbst-Einlass; U2-ADR-430, Nachtrag 01.12.2026).
   Schritt 2 des Anlegens zeigt den Wiederherstellungs-Code; eingerichtet wird er erst nach dem Abtippen und „Fertig“. Verlässt die
   Person Schritt 2 über das Kreuz, Escape oder den Hintergrund, ist kein Code eingerichtet. Bis heute sagte ihr das nichts: sie hatte
   den Code gesehen und konnte ihn für gültig halten. Jetzt erscheint danach einmal der Satz STRINGS.whcStatusFehlt als Hinweis
   (ui.toast, Art „warn“), erst wenn kein Dialog mehr offen ist; der Weg geht weiter wie entschieden (Datei-Schritt, Freigabe).
   „Später einrichten“ bleibt still (die Tragweite steht daneben), „Fertig“ ohne Abtippen schließt weiter nicht.
   Gemessen in allen vier Produkten: der Hinweis kommt aus derselben Kern-Stelle (anlegenCodeSchritt). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const SLUGS = Object.freeze(require('../tools/lib/vier-produkte.js').PRODUKTE.map((p) => p.slug));

const PW = 'whc-verlassen-probe-pw';
const _wegwerf = [];
after(() => { for (const d of _wegwerf) fs.rmSync(d, { recursive: true, force: true }); });

/* Schritt 2 öffnen; jede Meldung wird mit dem Zustand des Dialogs festgehalten, in dem sie kam. */
async function schritt2(opt) {
  const k = ladeKern(opt);
  const { V, document } = k;
  await V.depotAnlegen(PW);
  const meldungen = [];
  V.ui.toast = (text, art) => { meldungen.push({ text, art, dialogOffen: document.getElementById('modal-inhalt').innerHTML !== '' }); };
  /* Escape: der Dialog hört über document auf keydown und nur, solange der Hintergrund „an“ trägt; der Stub merkt sich beides nicht. */
  const hoerer = [];
  if (opt && opt.escape) {
    const echtAdd = document.addEventListener;
    document.addEventListener = function (art, fn) { if (art === 'keydown') hoerer.push(fn); if (typeof echtAdd === 'function') return echtAdd.apply(this, arguments); };
    const klassen = new Set();
    document.getElementById('modal-rueck').classList = { add: (c) => klassen.add(c), remove: (c) => klassen.delete(c), contains: (c) => klassen.has(c),
      toggle: (c) => (klassen.has(c) ? klassen.delete(c) : klassen.add(c)) };
  }
  let danach = 0;
  V.anlegenCodeSchritt(PW, () => { danach++; });
  assert.ok(document.getElementById('modal-inhalt').innerHTML.includes('data-schritt="2"'), 'Vorbedingung: Schritt 2 steht');
  return { V, document, meldungen, hoerer, danach: () => danach };
}
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const offen = (document) => document.getElementById('modal-inhalt').innerHTML !== '';
const eingerichtet = (V) => !!(V.getData() && V.getData()[V.WHC_FELD]);

const AUSGAENGE = {
  kreuz: (s) => s.document.getElementById('m-x').onclick(),
  hintergrund: (s) => { const host = s.document.getElementById('modal-rueck'); host.onclick({ target: host }); },
  escape: (s) => {
    assert.ok(s.hoerer.length > 0, 'Vorbedingung: Schritt 2 hört auf Escape');
    s.hoerer[s.hoerer.length - 1]({ key: 'Escape', defaultPrevented: false, preventDefault() {} });
  },
};

for (const produkt of SLUGS) {
  for (const [name, verlassen] of Object.entries(AUSGAENGE)) {
    test('[WHC·Schritt 2·Verlassen·' + produkt + '] über ' + name + ': kein Code, der Weg geht weiter, danach einmal der Satz, dass kein Code eingerichtet ist', async () => {
      const s = await schritt2({ produkt, escape: name === 'escape' });
      verlassen(s);
      await warte(20);
      assert.equal(offen(s.document), false, 'Schritt 2 ist zu');
      assert.equal(s.danach(), 1, 'der Weg geht genau einmal weiter');
      assert.equal(eingerichtet(s.V), false, 'kein Code eingerichtet');
      assert.deepEqual(s.meldungen, [{ text: s.V.STRINGS.whcStatusFehlt, art: 'warn', dialogOffen: false }],
        'genau ein Hinweis, der bestehende Satz aus dem Sprachmodul, erst wenn kein Dialog mehr offen ist');
    });
  }

  test('[WHC·Schritt 2·Später·' + produkt + '] „Später einrichten“ bleibt still: kein Hinweis, die Tragweite steht daneben', async () => {
    const s = await schritt2({ produkt });
    s.document.getElementById('m-zweit').onclick();
    await warte(20);
    assert.equal(s.danach(), 1);
    assert.equal(eingerichtet(s.V), false);
    assert.deepEqual(s.meldungen, []);
  });

  test('[WHC·Schritt 2·Fertig leer·' + produkt + '] „Fertig“ ohne Abtippen schließt nicht, kein Hinweis, nichts eingerichtet', async () => {
    const s = await schritt2({ produkt });
    await s.document.getElementById('m-ok').onclick();
    await warte(20);
    assert.equal(offen(s.document), true, 'Schritt 2 bleibt offen');
    assert.equal(s.document.getElementById('whc-fehler').hidden, false, 'der Satz unter dem Feld steht');
    assert.equal(s.danach(), 0);
    assert.equal(eingerichtet(s.V), false);
    assert.deepEqual(s.meldungen, []);
  });
}

test('[WHC·Schritt 2·Verlassen] der Hinweis wartet auf einen folgenden Dialog (Datei-Schritt im WebKit-Tab) und kommt danach', async () => {
  const k = ladeKern();
  const { V, document } = k;
  await V.depotAnlegen(PW);
  const meldungen = [];
  V.ui.toast = (text, art) => { meldungen.push({ text, art, dialogOffen: offen(document) }); };
  let folgeSchliessen = null;
  V.anlegenCodeSchritt(PW, () => { folgeSchliessen = V.ui.modal({ titel: 'Folge', koerperHTML: '<p>Folge</p>', primaerLabel: 'OK', onPrimaer: (z) => z() }); });
  const host = document.getElementById('modal-rueck');
  const klassen = new Set(['an']);
  host.classList = { add: (c) => klassen.add(c), remove: (c) => klassen.delete(c), contains: (c) => klassen.has(c), toggle: () => {} };
  document.getElementById('m-x').onclick();
  await warte(20);
  assert.equal(typeof folgeSchliessen, 'function', 'Vorbedingung: der folgende Dialog steht');
  assert.deepEqual(meldungen, [], 'solange der folgende Dialog offen ist, kein Hinweis');
  folgeSchliessen();
  await warte(400);
  assert.deepEqual(meldungen.map((m) => [m.text, m.art, m.dialogOffen]), [[V.STRINGS.whcStatusFehlt, 'warn', false]], 'danach genau einmal');
});

/* Rot-Beweis: ohne den eigenen Schließweg der zweitAktion (das ✕ geht wieder genau den Weg von „Später einrichten“) bleibt das Verlassen still. */
test('[WHC·Schritt 2·Verlassen·Rot-Beweis] ohne den eigenen Schließweg von Schritt 2 kommt kein Hinweis', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const alt = "\n          beimSchliessen: _whcSchritt2Verlassen(weiter) },";
  assert.equal(kern.split(alt).length, 2, 'Vorbedingung: die Stelle steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whc-verlassen-'));
  _wegwerf.push(dir);
  const p = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(p, kern.replace(alt, ' },'));
  const s = await schritt2({ htmlPfad: p });
  AUSGAENGE.kreuz(s);
  await warte(20);
  assert.equal(s.danach(), 1);
  assert.deepEqual(s.meldungen, [], 'ohne den Schließweg: still, genau der Befund');
});
