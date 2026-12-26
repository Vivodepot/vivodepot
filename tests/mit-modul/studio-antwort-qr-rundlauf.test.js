'use strict';
/* Studio · eine geöffnete Antwort als QR-Serie (27.11.2026). Rundweg: Antwort-Datei (JWE) → Serie „VDQR|gid|i/n|…“ mit dem
   Zerleger des Kerns (Bereich QR-TEILE, KERN_QR_TEILE) → GIF-Bilder → jsQR (devDependency, nur Tests) → Zusammensetzen in der
   Lese-App, in vertauschter Reihenfolge → genau dieselben Zeichen. Rot-Beweise: ein fehlender Teil wird benannt, ein gekipptes
   Zeichen ergibt nicht dieselbe Datei, über der Grenze des Kerns entsteht keine Serie. Dass der Zerleger der des Kerns ist,
   prüft tools/build-qr-teile.js --check. Unter tests/mit-modul/, weil jsQR ein externes Modul ist. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeGenerator, GEN_PATH } = require('../load-generator.js');
const { ladeLesen } = require('../load-lesen.js');

function mitQr(geladen) {
  const html = mitBibliothekenLesen(GEN_PATH);
  const a = html.indexOf('<script id="qrcode_VivodepotInline">');
  const b = html.indexOf('</script>', a);
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, b), geladen.sandbox);
  return geladen;
}
// GIF der QR-Bibliothek in RGBA: ein Bild, globale Farbtafel, LZW (wie in der Probe zum Anfrage-QR).
function gifZuRgba(daten) {
  const b = Buffer.from(daten.replace(/^data:image\/gif;base64,/, ''), 'base64');
  const breite = b.readUInt16LE(6), hoehe = b.readUInt16LE(8), packed = b[10];
  const farben = 2 << (packed & 7);
  const tafel = b.subarray(13, 13 + 3 * farben);
  let i = 13 + 3 * farben;
  while (b[i] === 0x21) { i += 2; while (b[i]) i += b[i] + 1; i++; }
  i += 10;
  const minBits = b[i++];
  const teile = [];
  while (b[i]) { teile.push(b.subarray(i + 1, i + 1 + b[i])); i += b[i] + 1; }
  const lzw = Buffer.concat(teile);
  const clear = 1 << minBits, ende = clear + 1;
  let bits = minBits + 1, tab = [], vorher = null, pos = 0;
  const reset = () => { tab = []; for (let k = 0; k < clear; k++) tab[k] = [k]; tab[clear] = []; tab[ende] = []; bits = minBits + 1; vorher = null; };
  reset();
  const index = [];
  while (pos + bits <= lzw.length * 8) {
    let code = 0;
    for (let k = 0; k < bits; k++, pos++) code |= ((lzw[pos >> 3] >> (pos & 7)) & 1) << k;
    if (code === clear) { reset(); continue; }
    if (code === ende) break;
    let eintrag;
    if (code < tab.length) eintrag = tab[code];
    else if (code === tab.length && vorher) eintrag = vorher.concat(vorher[0]);
    else throw new Error('LZW-Code außerhalb der Tafel');
    index.push(...eintrag);
    if (vorher && tab.length < 4096) tab.push(vorher.concat(eintrag[0]));
    vorher = eintrag;
    if (tab.length === 1 << bits && bits < 12) bits++;
  }
  const rgba = new Uint8ClampedArray(breite * hoehe * 4);
  index.forEach((f, k) => { rgba.set([tafel[3 * f], tafel[3 * f + 1], tafel[3 * f + 2], 255], 4 * k); });
  return { rgba, breite, hoehe };
}
// Eine Antwort-Datei in kompakter JWE-Form, mehr als ein Teil lang (Zeichen wie base64url).
function jweBeispiel(laenge) {
  const z = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let s = 'eyJhbGciOiJQQkVTMi1IUzUxMitBMjU2S1ciLCJlbmMiOiJBMjU2R0NNIn0.';
  for (let i = 0; s.length < laenge; i++) s += (i % 97 === 96) ? '.' : z[(i * 7 + 3) % z.length];
  return s;
}

function gescannt(G, jwe) {
  const jsQR = require('jsqr');
  const teile = G.antwortQrSerie(jwe);
  assert.ok(teile && teile.length >= 2, 'mehrere Teile');
  return teile.map((t) => {
    const bild = G.anfrageQrTeilBild(t);
    assert.ok(bild, 'Bild zu Teil ' + t.index);
    const { rgba, breite, hoehe } = gifZuRgba(bild.dataUrl);
    const r = jsQR(rgba, breite, hoehe);
    assert.ok(r, 'jsQR liest Teil ' + t.index);
    return r.data;
  });
}

test('[Antwort·QR] Rundweg Studio → QR-Serie → Lese-App: dieselben Zeichen, auch in vertauschter Reihenfolge', () => {
  const { V: G } = mitQr(ladeGenerator());
  const { V: L } = ladeLesen();
  const jwe = jweBeispiel(1500);
  const rahmen = gescannt(G, jwe);
  const z = L.qrTeileZusammensetzen(rahmen.slice().reverse());
  assert.equal(z.fertig, true);
  assert.equal(z.text, jwe);
  // Die Serie ist die des Kerns: dasselbe Packen ergibt dieselben Rahmen.
  assert.deepEqual(rahmen, G.KERN_QR_TEILE.qrTeilePacken(jwe).map((t) => t.rahmen));
});
test('[Antwort·QR·Rot-Beweis] fehlender Teil, gekipptes Zeichen, über der Grenze', () => {
  const { V: G } = mitQr(ladeGenerator());
  const { V: L } = ladeLesen();
  const jwe = jweBeispiel(1500);
  const rahmen = gescannt(G, jwe);
  const ohne = L.qrTeileZusammensetzen(rahmen.slice(1));
  assert.equal(ohne.fertig, false);
  assert.deepEqual(Array.from(ohne.fehlend), [1]);
  const gekippt = rahmen.slice(); gekippt[1] = gekippt[1].slice(0, -1) + (gekippt[1].endsWith('A') ? 'B' : 'A');
  assert.notEqual(L.qrTeileZusammensetzen(gekippt).text, jwe);
  const grenze = G.KERN_QR_TEILE.TEIL_MAX * G.KERN_QR_TEILE.TEILE_MAX;
  assert.equal(G.antwortQrSerie(jweBeispiel(grenze + 1)), null);
  assert.ok(G.antwortQrSerie(jweBeispiel(grenze)), 'genau an der Grenze entsteht die Serie');
});
