'use strict';
/* Lese-App · eine geöffnete Antwort als QR-Serie zeigen (28.11.2026). Abnahme:
   (1) Die Serie trägt den Datensatz zeichengleich zu „Als Datensatz sichern“: zerlegt mit dem Zerleger des Kerns (Bereich QR-TEILE),
       in vertauschter Reihenfolge mit qrTeilAufnehmen der Lese-App wieder zusammengesetzt, ergibt sie genau den Text der Datei.
   (2) Das Blatt zeigt je Teil ein Bild mit „Teil i von n“; über der Grenze des Kerns oder ohne QR-Bibliothek steht der Hinweis auf
       die Datei, kein halbes Bild.
   (3) Die QR-Serie ist kein zweiter Download-Pfad: die Lese-App behält genau ein `.download =` (T-A-03, tests/lese-app.test.js).
   Jede Prüfung hat einen Rot-Beweis. Gleichlauf der QR-Bibliothek mit dem Kern: tests/qrcode-kopie-gleichlauf.test.js. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const HTML = mitBibliothekenLesen(LESEN_PATH);
const KERN = mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));
/* Gezählt wird ohne den Block jsPDF, und nur solange er dem Kern-Block gleicht (dieselbe Ausnahme wie T-A-03 in tests/lese-app.test.js). */
function ohneKernJspdf(text) {
  const blk = (q) => { const m = q.indexOf('@vd-lib name="jspdf"'); if (m < 0) return null; const a = q.lastIndexOf('<!--', m); return { a, t: q.slice(a, q.indexOf('</script>', m) + 9) }; };
  const b = blk(text), k = blk(KERN);
  return b && k && b.t === k.t ? text.slice(0, b.a) + text.slice(b.a + b.t.length) : text;
}

/* Die Lese-App mit ihrer QR-Bibliothek (der Lader führt nur die beiden Hauptblöcke aus). */
function lesenMitQr() {
  const g = ladeLesen();
  const m = HTML.indexOf('@vd-lib name="qrcode-generator"');
  assert.ok(m > 0, 'Vorbedingung: die Lese-App trägt die QR-Bibliothek');
  const auf = HTML.indexOf('>', HTML.indexOf('<script', m)) + 1;
  vm.runInContext(HTML.slice(auf, HTML.indexOf('</script>', auf)), g.sandbox);
  const f = (name) => vm.runInContext(name, g.sandbox);
  return { g, f };
}
const BEISPIEL = { anfrage: { vorgang: 'A-7', von: 'Muster-Stelle' }, absender: { name: 'Lena Muster' },
  felder: [{ kennung: 'identity.givenName', wert: 'Lena' }, { kennung: 'contact.email', wert: 'lena@example.org' }] };
const langerDatensatz = (zeichen) => Object.assign({}, BEISPIEL, { notiz: 'x'.repeat(zeichen) });

test('[Lese·QR] die Serie setzt sich in vertauschter Reihenfolge zum Text der Datei zusammen', () => {
  const { f } = lesenMitQr();
  const ds = langerDatensatz(1500);
  const teile = f('antwortQrSerie')(ds);
  assert.ok(teile.length >= 3, 'mehrteilig: ' + teile.length);
  let fertig = null;
  for (const t of teile.slice().reverse()) { const r = f('qrTeilAufnehmen')(t.rahmen); if (r && r.fertig) fertig = r.text; }
  assert.equal(fertig, f('antwortDatensatzText')(ds));
  assert.deepEqual(JSON.parse(fertig), ds);
  // Die Datei nimmt denselben Text: „Als Datensatz sichern“ serialisiert über antwortDatensatzText.
  assert.match(HTML, /new Blob\(\[antwortDatensatzText\(antwortDatensatz\)\], \{ type: 'application\/json' \}\)/);
});
test('[Lese·QR·Rot-Beweis] eine andere Schreibweise in der Serie fiele auf', () => {
  const { f } = lesenMitQr();
  const ds = langerDatensatz(900);
  const anders = f('KERN_QR_TEILE').qrTeilePacken(JSON.stringify(ds));
  let fertig = null;
  for (const t of anders) { const r = f('qrTeilAufnehmen')(t.rahmen); if (r && r.fertig) fertig = r.text; }
  assert.notEqual(fertig, f('antwortDatensatzText')(ds));
});

test('[Lese·QR] je Teil ein Bild mit „Teil i von n“, über der Grenze und ohne Bibliothek der Hinweis auf die Datei', () => {
  const { f } = lesenMitQr();
  const ds = langerDatensatz(1500);
  const n = f('antwortQrSerie')(ds).length;
  const m = f('antwortQrModell')(ds);
  assert.equal(m.zuGross, false);
  assert.equal(m.teile.length, n);
  for (const t of m.teile) assert.match(t.bild, /^data:image\/gif;base64,/);
  assert.equal(m.teile[0].unterschrift, 'Teil 1 von ' + n);
  assert.equal(m.teile[n - 1].alt, 'QR-Code zum Datensatz, Teil ' + n + ' von ' + n);
  const grenze = f('KERN_QR_TEILE').TEIL_MAX * f('KERN_QR_TEILE').TEILE_MAX;
  assert.equal(f('antwortQrSerie')(langerDatensatz(grenze)), null);
  assert.equal(f('antwortQrModell')(langerDatensatz(grenze)).zuGross, true);
  const ohne = ladeLesen();
  assert.equal(vm.runInContext('antwortQrModell', ohne.sandbox)(ds).zuGross, true);
  // Die Anzeige schreibt über DOM-Knoten, nie über eine HTML-Senke.
  const zeigen = HTML.slice(HTML.indexOf('function antwortQrZeigen('), HTML.indexOf('/* ══ PDF-ANHANG-SCHREIBER'));
  assert.ok(zeigen.length > 200);
  assert.doesNotMatch(zeigen, /innerHTML|outerHTML|insertAdjacentHTML/);
  assert.match(zeigen, /textContent = t\.unterschrift/);
});
test('[Lese·QR·Rot-Beweis] ein Teil ohne Bild ergäbe zuGross, eine HTML-Senke in der Anzeige fiele auf', () => {
  const { g, f } = lesenMitQr();
  const echt = g.sandbox.qrcode;
  g.sandbox.qrcode = undefined;
  assert.equal(f('antwortQrModell')(langerDatensatz(1500)).zuGross, true);
  g.sandbox.qrcode = echt;
  const kopie = HTML.replace("cap.textContent = t.unterschrift;", "cap.innerHTML = t.unterschrift;");
  assert.notEqual(kopie, HTML);
  const zeigen = kopie.slice(kopie.indexOf('function antwortQrZeigen('), kopie.indexOf('/* ══ PDF-ANHANG-SCHREIBER'));
  assert.match(zeigen, /innerHTML/);
});

test('[Lese·QR] kein zweiter Download-Pfad, der Zerleger ist der des Kerns, die Bibliothek die des Kerns', () => {
  assert.equal((ohneKernJspdf(HTML).match(/\.download\s*=/g) || []).length, 1);
  const teil = HTML.slice(HTML.indexOf('function antwortQrSerie'), HTML.indexOf('/* ══ PDF-ANHANG-SCHREIBER'));
  assert.ok(teil.length > 200, 'Vorbedingung: der QR-Teil ist gefunden');
  assert.doesNotMatch(teil, /\.download\s*=|createObjectURL|new Blob/);
  const { qrTeileAusKern, studioRegion } = require('../tools/build-qr-teile.js');
  assert.ok(HTML.includes(studioRegion(qrTeileAusKern(KERN))), 'Bereich QR-TEILE ist der erzeugte des Kerns');
  const block = (q) => { const m = q.indexOf('@vd-lib name="qrcode-generator"'); return q.slice(q.lastIndexOf('<!--', m), q.indexOf('</script>', m)); };
  assert.equal(block(HTML), block(KERN));
});
test('[Lese·QR·Rot-Beweis] ein Download im QR-Teil fiele auf', () => {
  const kopie = HTML.replace('function antwortQrModell(ds) {', 'function antwortQrModell(ds) { const a = {}; a.download = "x";');
  assert.notEqual(kopie, HTML);
  assert.equal((ohneKernJspdf(kopie).match(/\.download\s*=/g) || []).length, 2);
});
