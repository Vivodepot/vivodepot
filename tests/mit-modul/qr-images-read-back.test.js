'use strict';
/* Every QR image whose cell size comes from the appearance module (measures `qrCell…`) is read back with jsQR (devDependency, tests only):
   each function of the three pages that makes such an image, with a short text and with the fullest one it accepts. The largest code of
   error correction M holds 2331 bytes (version 40, 177 modules, ISO/IEC 18004). Checked are the text, the quiet zone and
   the cell size, which is the one from before the measures (4 px, in the Studio 8 for links and 6 for the checking data).
   Under tests/mit-modul/ because jsQR is an external module.
   Rot-Beweis: the checks named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('../load-kern.js');
const { ladeLesen } = require('../load-lesen.js');
const { ladeGenerator, GEN_PATH } = require('../load-generator.js');
const { gifZuRgba } = require('../helfer/gif-rgba.js');

const REPO = path.join(__dirname, '..', '..');
const FULL = 2331, LARGEST = 177;
const fill = (start, bytes) => start + 'aZ0-_9'.repeat(Math.ceil(bytes / 6)).slice(0, bytes - start.length);
function withQrLibrary(file, context) {
  const html = mitBibliothekenLesen(file), a = html.indexOf('<script id="qrcode_VivodepotInline">');
  assert.ok(a > 0, 'the QR library is part of ' + path.basename(file));
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, html.indexOf('</script>', a)), context);
  return context;
}
const library = () => withQrLibrary(path.join(REPO, 'vivodepot.html'), vm.createContext({})).qrcode;
const modulesOf = (text) => { const q = library()(0, 'M'); q.addData(text); q.make(); return q.getModuleCount(); };

function read({ rgba, breite, hoehe }) { const r = require('jsqr')(rgba, breite, hoehe); return r && r.data; }
// The image carries `text`, drawn with `cell` px per module and four modules of quiet zone.
function readsBack(address, text, where, cell = 4) {
  const image = gifZuRgba(address);
  assert.equal(read(image), text, where);
  assert.equal(image.breite, (modulesOf(text) + 8) * cell, where + ': cell size and quiet zone');
}

test('[QR read back · app] the link and the answer, short and with the fullest code', () => {
  const k = ladeKern({ qrcode: library(), zusatzBindungen: ['_linkCopyAndQr', '_antwortQrBild'] });
  const z = k.V.__zusatz;
  assert.equal(modulesOf(fill('x', FULL)), LARGEST, 'precondition: this is the largest code');
  for (const text of ['https://share.vivodepot.de/a/AbCdEfGh2345', fill('https://viewer.example/#shlink:/', 512), fill('https://viewer.example/#shlink:/', FULL)]) {
    const images = [];
    k.document.createElement = (tag) => { const el = { tag, appendChild(x) { return x; } }; if (tag === 'img') images.push(el); return el; };
    z._linkCopyAndQr({ appendChild(x) { return x; } }, text);
    assert.equal(images.length, 1);
    readsBack(images[0].src, text, 'link, ' + text.length + ' bytes');
    readsBack(z._antwortQrBild(text).bild, text, 'answer, ' + text.length + ' bytes');
  }
});

// A document of jsPDF that only keeps the images it is given.
function imageCollector(images) {
  const doc = new Proxy(function () {}, {
    get: (_, k) => (k === 'internal' ? { getNumberOfPages: () => 1, pageSize: { getWidth: () => 210, getHeight: () => 297 } }
      : k === 'output' ? () => new Uint8Array(1) : k === 'getTextWidth' || k === 'getStringUnitWidth' ? () => 10
        : k === 'splitTextToSize' ? (t) => [String(t)] : k === 'addImage' ? (...a) => { images.push(a); return doc; } : () => doc),
    apply: () => doc,
  });
  return doc;
}
test('[QR read back · PDF] the emergency card with one and with many contacts', async () => {
  for (const contacts of [1, 12]) {
    const images = [], { V } = ladeKern({ qrcode: library(), jspdf: { jsPDF: function () { return imageCollector(images); } } });
    await V.depotAnlegen('pw-qr-read-back-2026');
    V.akteurSelbstErklaeren('Ilse');
    V.sektorFeldSetzen('health', 'bloodType', 'A+');
    const refs = [];
    for (let i = 0; i < contacts; i++) refs.push({ ref: V.personHinzufuegen({ name: 'Nora Kontakt mit einem langen Namen ' + i, tel: '+49 30 1234567' + i, beziehung: 'Tochter' }) });
    V.sektorFeldSetzen('health', 'emergencyContacts', refs);
    const card = V.cardContactsQrText();
    assert.match(card, /^BEGIN:VCARD/);
    try { V.flowCardPdf(); } catch (_) { /* the way out is not part of this probe */ }
    assert.equal(images.length, 1, contacts + ' contacts, ' + card.length + ' characters');
    readsBack(images[0][0], card, 'emergency card, ' + contacts + ' contacts');
  }
});
test('[QR read back · PDF] the withdrawal, short and with the fullest code', () => {
  const entry = { kennung: 'k-1', empfaenger: 'Praxis Beispiel', zweck: 'Behandlung', umfang: 'Name', zeitpunkt: '2026-12-23T10:00:00.000Z' };
  for (const pad of [10, FULL - JSON.stringify({ pad: '' }).length]) {
    const images = [], { V } = ladeKern({ qrcode: library(), jspdf: { jsPDF: function () { return imageCollector(images); } } });
    const data = { pad: fill('', pad) };
    try { V.uebergabeWiderrufPdfErzeugen(entry, undefined, data); } catch (_) { /* the way out is not part of this probe */ }
    assert.equal(images.length, 1);
    readsBack(images[0][0], JSON.stringify(data), 'withdrawal, ' + pad + ' bytes');
  }
});

test('[QR read back · reader] one part of the answer, the parts of a long one and the fullest code', () => {
  const s = withQrLibrary(path.join(REPO, 'vivodepot-lesen.html'), ladeLesen().sandbox);
  const parts = s.antwortQrSerie({ text: fill('', 4000) });
  assert.ok(parts.length > 1, 'precondition: a series');
  for (const p of [...parts.map((x) => x.rahmen), 'VDQR|short', fill('VDQR|', FULL)]) {
    readsBack(s._antwortQrBildAdresse(p), p, 'reader, ' + p.length + ' bytes');
  }
});

test('[QR read back · Studio] short link, link of a bundle, part of a request, checking data', async () => {
  const g = ladeGenerator(), s = withQrLibrary(GEN_PATH, g.sandbox);
  const links = ['https://share.vivodepot.de/a/AbCdEfGh2345', fill('https://share.vivodepot.de/a/', 300)];
  for (const l of links) readsBack(s.kurzlinkQrDataUrl(l).dataUrl, l, 'short link, ' + l.length + ' bytes', 8);
  for (const p of ['VDQR|short', ...g.V.KERN_QR_TEILE.qrTeilePacken(fill('z1.', 4000)).map((x) => x.rahmen), fill('VDQR|', FULL)]) {
    readsBack(g.V.anfrageQrTeilBild({ rahmen: p }).dataUrl, p, 'part of a request, ' + p.length + ' bytes');
  }
  // The checking data go to the download as a file; the file itself is read back.
  const files = [];
  s.uebernahmeBuendelDatei = () => ({ name: 'x.bundle.json', text: '{}' });
  s.blobDownload = (name, bytes) => files.push({ name, bytes });
  for (const n of [20, FULL - 3]) {
    s.uebernahmePruefdaten = async () => [['M', fill('', n)]];
    const r = await s.uebernahmeQr();
    assert.equal(files.length, 1);
    assert.equal(files[0].name, 'x-pruefdaten-qr.gif');
    readsBack('data:image/gif;base64,' + Buffer.from(files.pop().bytes).toString('base64'), r.text, 'checking data, ' + n + ' bytes', 6);
  }
});

test('[QR read back · Studio] the poster, drawn on a canvas, with a short and the longest address', () => {
  const g = ladeGenerator(), s = withQrLibrary(GEN_PATH, g.sandbox);
  s.studioFarbe = (name) => (name === '--st-qr-hell' ? { hex: '#ffffff', grau: 255 } : { hex: '#000000', grau: 0 });
  s.studioStilAngabe = () => 'Inter, sans-serif';
  for (const link of ['https://share.vivodepot.de/a/AbCdEfGh2345', fill('https://share.vivodepot.de/a/', 300)]) {
    const canvas = { width: 0, height: 0, rects: [], toDataURL: () => 'data:image/png;base64,' };
    const context = { fillStyle: '', measureText: (t) => ({ width: String(t).length * 10 }), fillText() {}, fillRect(...r) { canvas.rects.push([this.fillStyle, ...r]); } };
    canvas.getContext = () => context;
    s.document.createElement = () => canvas;
    assert.ok(s.kurzlinkAushangBild(link), 'the poster is drawn');
    const breite = canvas.width, hoehe = canvas.height, rgba = new Uint8ClampedArray(breite * hoehe * 4);
    for (const [color, x, y, w, h] of canvas.rects) {
      const v = color === '#ffffff' ? 255 : 0;
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) rgba.set([v, v, v, 255], 4 * (r * breite + c));
    }
    assert.equal(read({ rgba, breite, hoehe }), link, link.length + ' bytes');
  }
});

test('[QR read back · red proof] an image whose upper half is missing is not read as the text', () => {
  const { V } = ladeKern();
  const q = library()(0, 'M'); q.addData('https://vivodepot.example/a'); q.make();
  const image = gifZuRgba(V.qrImageAddress(q));
  assert.equal(read(image), 'https://vivodepot.example/a');
  image.rgba.fill(255, 0, image.breite * Math.floor(image.hoehe / 2) * 4);
  assert.notEqual(read(image), 'https://vivodepot.example/a');
});
