'use strict';
/* Studio: der QR zum SHL-Link eines Bündels, aus dem Bild zurückgelesen (Nachtrag U2-ADR-183, 30.11.2026). Der SHL-Link mit
   Abholseite ist länger als ein Kurzlink (gut 300 Zeichen); das Studio zeichnet ihn trotzdem, und jsQR (devDependency, nur Tests)
   muss genau diesen Link zurücklesen, samt Schlüssel im Teil hinter dem Gatter. Muster: der QR-Rundlauf der Studio-Anfrage. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeGenerator, GEN_PATH } = require('../load-generator.js');
const { gifZuRgba } = require('../helfer/gif-rgba.js');

function mitQr(geladen) {
  const html = mitBibliothekenLesen(GEN_PATH);
  const a = html.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, html.indexOf('</script>', a)), geladen.sandbox);
  return geladen;
}
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const shlLink = (label) => 'https://share.vivodepot.de/empfangen.html#shlink:/' + b64u({ url: 'https://share.vivodepot.de/holen.php?t=' + 'a1'.repeat(24),
  key: 'Qk9OVXNsdXNzZWwtZXJmdW5kZW4tbnVyLWZ1ZXItZGll', flag: 'U', label, exp: 1765000000 });

test('[SHL·Studio·QR·Rundlauf] der gezeichnete QR des SHL-Links liest jsQR als genau diesen Link', () => {
  const jsQR = require('jsqr');
  const { V: G } = mitQr(ladeGenerator());
  for (const label of ['', 'Modul Stadtwerke Musterstadt', 'x'.repeat(80)]) {
    const link = shlLink(label);
    assert.ok(link.length > 300, 'Vorbedingung: länger als ein Kurzlink (' + link.length + ')');
    const qr = G.kurzlinkQrDataUrl(link);
    assert.ok(qr, 'kein QR für ' + link.length + ' Zeichen');
    const { rgba, breite, hoehe } = gifZuRgba(qr.dataUrl);
    const gelesen = jsQR(rgba, breite, hoehe);
    assert.ok(gelesen, 'jsQR findet einen QR in ' + breite + '×' + hoehe);
    assert.equal(gelesen.data, link);
  }
});

test('[SHL·Studio·QR·Rundlauf·Rot-Beweis] ein Link einer fremden Abholseite bekommt keinen QR', () => {
  const { V: G } = mitQr(ladeGenerator());
  assert.ok(shlLink('x'.repeat(40)).length - 6 > 300, 'Vorbedingung: auch mit dem kürzeren Host über der Kurzlink-Grenze');
  assert.equal(G.kurzlinkQrDataUrl(shlLink('x'.repeat(40)).replace('https://share.vivodepot.de/', 'https://fremd.example/')), null);
});
