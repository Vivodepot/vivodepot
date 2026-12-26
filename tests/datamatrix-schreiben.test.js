'use strict';
/* Probe — Data-Matrix-Schreibteil des eingebetteten Auszugs (@zxing/library 0.23.0, vdDataMatrix.schreiben) und
   Kern-Hilfe planTraegerBild (Plan-Ausgabe, 18.12.2026). Der Kern gibt einen Träger ohne Netz als Code aus; der Leser im Kern
   (dataMatrixRead, ein reiner Data-Matrix-Leser) muss dieselbe Zeichenkette zurückgeben. Text und Maße sind erfunden. Belegt:
     • [DM·Schreiben·Rundweg] ein XML mit Umlauten → Symbol → Bild (4 Pixel je Modul, Ruhezone 4 Module) → Leser → gleiche
       Zeichenkette; Zeichen 0x80–0xFF gehen als ISO-8859-1 hinein, nicht als UTF-8;
     • [DM·Schreiben·Fax] dasselbe, das Bild auf 200 dpi gerastert (40 mm Kante = 315 Pixel, 3 mm Ruhezone), geschwellt, gelesen;
     • [DM·Schreiben·Bild] planTraegerBild liefert die Matrix mit der Kante und der Ruhezone aus dem Maß; feste Grenzen; ohne Auszug null;
     • [DM·Schreiben·Grenzen] ein Zeichen außerhalb ISO-8859-1, ein Steuerzeichen 0x80–0x9F und ein leerer Text werden abgewiesen;
     • [DM·Schreiben·Bindung] vdDataMatrix bleibt nicht beschreibbar und nicht umkonfigurierbar, schreiben ist da;
     • [DM·Schreiben·Rot-Beweis] kodierte der Schreiber UTF-8 statt ISO-8859-1, wäre der Rundweg mit Umlauten rot;
     • [DM·Schreiben·Ersatz-Rot] je Zeilenersatz des Auszugs (ZEILEN_ERSATZ im Bauwerkzeug): mit der Zeile des Pakets statt des
       Ersatzes ist der Rundweg rot — ErrorCorrection an einem Symbol ab 52×52 (mehrere verschränkte Blöcke), Upper Shift im
       C40-Modus (Großbuchstaben mit Umlauten) und im Text-Modus (Kleinbuchstaben mit Umlauten). */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');
const { blockAusKern, ZEILEN_ERSATZ } = require('../tools/datamatrix-auszug-bauen.js');

const MASS = { kanteMm: 40, ruheMm: 3, ruheModule: 3 };

// Erfunden, mit Umlauten und ß; ein Probe-Format, kein Standard.
const XML = '<PL v="7"><K n="Erika Müßlerfrau" g="1960-01-01"/><E a="Beispielol 5 mg" t="1-0-1" h="nüchtern einnehmen"/>'
  + '<E a="Musterprofen" x="bei Bedarf, höchstens dreimal täglich" h="Schmerzen"/><E a="Mustersalbe" t="1/2" h="dünn auftragen"/></PL>';

function blockLaden(block) {
  const kontext = vm.createContext({ Uint8ClampedArray, Int32Array, Uint8Array, TextDecoder, Map, Error, Math, Object, Array });
  vm.runInContext(block + '\nthis.__dm = vdDataMatrix;', kontext);
  return kontext.__dm;
}
const kernBlock = () => blockAusKern(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));

function xmlAusDepot() { return { k: ladeKern(), xml: XML }; }

// Matrix → RGBA: `px` Pixel je Modul, `rand` Module Ruhezone (weiß) rundum.
function bildAusMatrix(m, px, rand) {
  const b = (m.breite + 2 * rand) * px;
  const rgba = new Uint8ClampedArray(b * b * 4).fill(255);
  for (let y = 0; y < m.hoehe * px; y++) for (let x = 0; x < m.breite * px; x++) {
    if (m.bits[Math.floor(y / px) * m.breite + Math.floor(x / px)] !== 1) continue;
    const o = 4 * ((y + rand * px) * b + x + rand * px);
    rgba[o] = rgba[o + 1] = rgba[o + 2] = 0;
  }
  return { rgba, b };
}

// Matrix → 200-dpi-Raster: Kante `kanteMm` = 315 Pixel bei 40 mm, Ruhezone `ruheMm`, Schwelle auf schwarz/weiß.
function faxBild(m, kanteMm, ruheMm) {
  const dpi = 200, mmPx = (mm) => Math.round(mm / 25.4 * dpi);
  const kante = mmPx(kanteMm), rand = mmPx(ruheMm), b = kante + 2 * rand;
  const rgba = new Uint8ClampedArray(b * b * 4).fill(255);
  for (let y = 0; y < kante; y++) for (let x = 0; x < kante; x++) {
    const dunkel = m.bits[Math.floor(y * m.hoehe / kante) * m.breite + Math.floor(x * m.breite / kante)] === 1;
    const o = 4 * ((y + rand) * b + x + rand);
    const v = dunkel ? 0 : 255;
    rgba[o] = rgba[o + 1] = rgba[o + 2] = v >= 128 ? 255 : 0;
  }
  return { rgba, b, kante, rand };
}

test('[DM·Schreiben·Rundweg] ein XML mit Umlauten kommt als Code zurück: gleiche Zeichenkette', async () => {
  const { k, xml } = xmlAusDepot();
  assert.ok(/[äöüß]/.test(xml), 'Vorbedingung: das XML trägt Zeichen oberhalb von 0x7F');
  global.vdDataMatrix = blockLaden(kernBlock());
  try {
    const m = global.vdDataMatrix.schreiben(xml);
    assert.equal(m.breite, m.hoehe, 'quadratisches Symbol');
    assert.equal(m.bits.length, m.breite * m.hoehe);
    const { rgba, b } = bildAusMatrix(m, 4, 4);
    assert.equal(k.V.dataMatrixRead(rgba, b, b), xml, 'die Zeichenkette kommt bytegenau zurück');
  } finally { delete global.vdDataMatrix; }
});

test('[DM·Schreiben·Fax] auf 200 dpi gerastert und geschwellt: 40 mm Kante, 3 mm Ruhezone, gelesen', async () => {
  const { k, xml } = xmlAusDepot();
  global.vdDataMatrix = blockLaden(kernBlock());
  try {
    const bild = k.V.planTraegerBild(xml, MASS);
    const f = faxBild(bild, bild.kanteMm, bild.ruhezoneMm);
    assert.equal(f.kante, 315, '40 mm bei 200 dpi sind 315 Pixel');
    assert.equal(k.V.dataMatrixRead(f.rgba, f.b, f.b), xml, 'gelesen: gleiche Zeichenkette');
    console.log('Fax: ' + bild.breite + ' x ' + bild.hoehe + ' Module, ' + bild.modulMm.toFixed(3) + ' mm je Modul, '
      + (bild.kante || f.kante / bild.breite).toString().slice(0, 6) + ' Pixel je Modul');
  } finally { delete global.vdDataMatrix; }
});

test('[DM·Schreiben·Bild] planTraegerBild: Kante 40 mm, Ruhezone mindestens 3 mm und 3 Module; ohne Auszug null', async () => {
  const { k, xml } = xmlAusDepot();
  assert.equal(k.V.planTraegerBild(xml, MASS), null, 'ohne eingebetteten Auszug null, wie beim Leser');
  global.vdDataMatrix = blockLaden(kernBlock());
  try {
    const b = k.V.planTraegerBild(xml, MASS);
    assert.equal(b.kanteMm, 40);
    assert.ok(Math.abs(b.modulMm * b.breite - 40) < 1e-9, 'die Module füllen die Kante');
    assert.ok(b.ruhezoneMm >= 3 && b.ruhezoneMm >= 3 * b.modulMm - 1e-9, 'Ruhezone mindestens 3 mm und 3 Module');
    assert.ok(b.ruheModule >= 3 && b.ruheModule * b.modulMm >= 3 - 1e-9);
    assert.ok(Math.abs(b.gesamtMm - (40 + 2 * b.ruhezoneMm)) < 1e-9);
    const c = k.V.planTraegerBild(xml, Object.assign({}, MASS, { kanteMm: 30 }));
    assert.equal(c.kanteMm, 30);
    assert.ok(Math.abs(c.modulMm * c.breite - 30) < 1e-9);
    for (const falsch of [{ kanteMm: 0 }, { kanteMm: 201 }, { ruheMm: 21 }, { ruheModule: 11 }, { ruheModule: 1.5 }, { kanteMm: NaN }]) {
      assert.throws(() => k.V.planTraegerBild(xml, Object.assign({}, MASS, falsch)), /traeger-mass/, JSON.stringify(falsch));
    }
    assert.throws(() => k.V.planTraegerBild('x'.repeat(1557), MASS), /traeger-text/, 'mehr als ein Symbol fasst');
  } finally { delete global.vdDataMatrix; }
});

test('[DM·Schreiben·Grenzen] ein Zeichen außerhalb ISO-8859-1, ein Steuerzeichen und ein leerer Text werden abgewiesen', () => {
  const dm = blockLaden(kernBlock());
  assert.throws(() => dm.schreiben('Preis in €'), /dm:zeichen-ausserhalb-latin1/);
  assert.throws(() => dm.schreiben('   '));
  assert.throws(() => dm.schreiben('a\u0085b'), /dm:steuerzeichen/, 'Steuerzeichen 0x80–0x9F gehören nicht in einen Träger');
  assert.equal(dm.schreiben('Ä').breite >= 10, true, 'ein einzelnes Latin-1-Zeichen wird geschrieben');
});

test('[DM·Schreiben·Bindung] vdDataMatrix ist nicht überschreibbar, schreiben ist vorhanden', () => {
  const kontext = vm.createContext({ Uint8ClampedArray, Int32Array, Uint8Array, TextDecoder, Map, Error, Math, Object, Array });
  vm.runInContext(kernBlock(), kontext);
  const vorher = vm.runInContext('vdDataMatrix', kontext);
  vm.runInContext('vdDataMatrix = { fremd: true };', kontext);
  const d = vm.runInContext('Object.getOwnPropertyDescriptor(globalThis, "vdDataMatrix")', kontext);
  assert.equal(d.writable, false);
  assert.equal(d.configurable, false);
  assert.equal(vm.runInContext('vdDataMatrix', kontext), vorher, 'eine Zuweisung tauscht nichts aus');
  assert.equal(typeof vorher.schreiben, 'function');
  assert.equal(typeof vorher.DataMatrixReader, 'function', 'der Leser bleibt');
  assert.equal(Object.isFrozen(vorher), true);
});

test('[DM·Schreiben·Rot-Beweis] kodierte der Schreiber UTF-8 statt ISO-8859-1, wäre der Rundweg mit Umlauten rot', async () => {
  const { k, xml } = xmlAusDepot();
  const block = kernBlock();
  const zeile = '  var Z = __req("core/datamatrix/DataMatrixWriter.js").default, ';
  assert.equal(block.split(zeile).length, 2, 'Vorbedingung: die Zeile steht genau einmal im Block');
  const lesen = (dm) => {
    global.vdDataMatrix = dm;
    try {
      const { rgba, b } = bildAusMatrix(dm.schreiben(xml), 4, 4);
      return k.V.dataMatrixRead(rgba, b, b);
    } finally { delete global.vdDataMatrix; }
  };
  assert.equal(lesen(blockLaden(block)), xml, 'Vorbedingung: mit dem Schreiber des Kerns ist der Rundweg gleich');
  const utf8 = block.replace(zeile, '  text = unescape(encodeURIComponent(text));\n' + zeile);
  assert.notEqual(lesen(blockLaden(utf8)), xml, 'Rot-Beweis: als UTF-8 kodiert kommen die Umlaute verfälscht zurück');
});

// Setzt im Block eines Moduls (`__def["<rel>"]` bis zum nächsten `__def[`) den Ersatz auf die Zeile des Pakets zurück.
function ersatzZuruecksetzen(block, rel) {
  const kopf = '__def[' + JSON.stringify(rel) + '] = function';
  const von = block.indexOf(kopf);
  assert.ok(von >= 0, 'Vorbedingung: Modul im Block: ' + rel);
  const bis = block.indexOf('\n__def[', von + kopf.length);
  let teil = block.slice(von, bis < 0 ? undefined : bis);
  for (const e of ZEILEN_ERSATZ[rel]) {
    assert.equal(teil.split(e.neu).length, 2, 'Vorbedingung: der Ersatz steht genau einmal in ' + rel);
    teil = teil.replace(e.neu, () => e.alt);
  }
  return block.slice(0, von) + teil + (bis < 0 ? '' : block.slice(bis));
}
function rundweg(k, dm, text) {
  global.vdDataMatrix = dm;
  try {
    const m = dm.schreiben(text);
    const { rgba, b } = bildAusMatrix(m, 4, 4);
    let gelesen = null;
    try { gelesen = k.V.dataMatrixRead(rgba, b, b); } catch (_) { gelesen = null; }
    return { gelesen, kante: m.breite };
  } finally { delete global.vdDataMatrix; }
}
const ERSATZ_FAELLE = [
  { rel: 'core/datamatrix/encoder/ErrorCorrection.js', was: 'ab 52×52',
    text: Array.from({ length: 14 }, (_, i) => 'Beispielol ' + (i + 1) + ' mg 1-0-1-0 Blutdruck; ').join(''), mindestKante: 52 },
  { rel: 'core/datamatrix/encoder/C40Encoder.js', was: 'C40, Großbuchstaben mit Umlauten', text: 'MÜLLER SCHÄFER ÖZTÜRK BÄCKER' },
  { rel: 'core/datamatrix/encoder/TextEncoder.js', was: 'Text, Kleinbuchstaben mit Umlauten', text: 'müller schäfer öztürk bäcker nüchtern' },
];
for (const f of ERSATZ_FAELLE) {
  test('[DM·Schreiben·Ersatz-Rot] ' + f.rel.split('/').pop() + ' (' + f.was + '): mit der Zeile des Pakets ist der Rundweg rot', () => {
    const k = ladeKern();
    const block = kernBlock();
    const mit = rundweg(k, blockLaden(block), f.text);
    assert.equal(mit.gelesen, f.text, 'Vorbedingung: mit dem Ersatz kommt der Text gleich zurück');
    if (f.mindestKante) assert.ok(mit.kante >= f.mindestKante, 'Vorbedingung: Symbol ' + mit.kante + '×' + mit.kante + ', verlangt ab ' + f.mindestKante);
    const ohne = rundweg(k, blockLaden(ersatzZuruecksetzen(block, f.rel)), f.text);
    assert.notEqual(ohne.gelesen, f.text, 'Rot-Beweis: ohne den Ersatz in ' + f.rel + ' kommt der Text nicht gleich zurück');
  });
}
