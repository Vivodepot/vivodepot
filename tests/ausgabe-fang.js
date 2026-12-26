'use strict';
/* Hilfe für tests/ausgabewege-*.test.js (AUS1): lädt den Kern mit dem ECHTEN jsPDF des Produkts (die
   eingebettete Bibliothek aus vivodepot.html, kein Stub) und fängt jede herausgegebene Datei ab. */
const fs = require('node:fs');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');

let _jspdf = null;
let _jspdfOhne = null;
let _qr = null;
/* `ohneSchriften`: dasselbe jsPDF ohne den Schriftblock — das nackte Gerüst, dem keine PDF-Schrift gebacken ist (v908). */
function echtesJsPdf(ohneSchriften) {
  if (ohneSchriften && _jspdfOhne) return _jspdfOhne;
  if (!ohneSchriften && _jspdf) return _jspdf;
  const html = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
  const bloecke = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const lib = bloecke.find((b) => /jsPDF - PDF Document creation from JavaScript/.test(b.slice(0, 400)));
  if (!lib) throw new Error('eingebettetes jsPDF nicht gefunden — Form der Skriptblöcke geändert?');
  const fenster = { atob, btoa, TextEncoder, TextDecoder, Blob, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
  vm.runInNewContext(lib, fenster, { filename: 'jspdf(eingebettet)' });
  if (!fenster.jspdf || !fenster.jspdf.jsPDF) throw new Error('jsPDF hat sich nicht angemeldet');
  // Die PDF-Schriften (v896): sie kommen aus dem Erscheinungsbild des GEBACKENEN Produkts und hängen sich im Block
  // „pdf-schriften-registrieren“ per Ereignis an dieselbe jsPDF-Instanz. Darum hier, im selben Kontext: erst das Kopf-Skript
  // des gebackenen Kerns (ERSCHEINUNGSBILD; ohne document wendet es nichts an), dann der Registrier-Block. Bis v895 lag die
  // Inter als eigener vendorter Block im Gerüst.
  const { testProduktText } = require('./produkt-test-backen.js');
  const produkt = testProduktText(html, { slug: 'privat-de' });
  const kopf = /<script id="erscheinungsbild">([\s\S]*?)<\/script>/.exec(produkt);
  const registrieren = /<script id="pdf-schriften-registrieren">([\s\S]*?)<\/script>/.exec(produkt);
  if (kopf && registrieren && !ohneSchriften) {
    vm.runInContext(kopf[1], fenster, { filename: 'erscheinungsbild(gebacken)' });
    vm.runInContext(registrieren[1], fenster, { filename: 'pdf-schriften-registrieren' });
  }
  // Der QR-Generator (eigener Skriptblock) — der Widerrufs-Beleg und die Notfallkarte zeichnen ihn ein.
  const qrBlock = bloecke.find((b) => /QR Code Generator/.test(b.slice(0, 300)));
  if (qrBlock) { vm.runInContext(qrBlock, fenster, { filename: 'qrcode(eingebettet)' }); _qr = fenster.qrcode || null; }
  if (ohneSchriften) { _jspdfOhne = fenster.jspdf; return _jspdfOhne; }
  _jspdf = fenster.jspdf;
  return _jspdf;
}

/* Ein frisches jsPDF des Produkts, dessen PDF-Schriften aus `schriften` (Form von ERSCHEINUNGSBILD.schriften) kommen — über den
   Registrier-Block „pdf-schriften-registrieren“ des Kerns, nicht über eine eigene Registrierung. Für Proben eines Erscheinungsbilds
   mit Schrift-Modul (F10, 17.12.2026); das gecachte echtesJsPdf() bleibt unberührt. */
function jsPdfMitSchriften(schriften) {
  const html = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
  const bloecke = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const lib = bloecke.find((b) => /jsPDF - PDF Document creation from JavaScript/.test(b.slice(0, 400)));
  const registrieren = /<script id="pdf-schriften-registrieren">([\s\S]*?)<\/script>/.exec(html);
  if (!lib || !registrieren) throw new Error('jsPDF oder Registrier-Block im Kern nicht gefunden');
  const { erscheinungsbildRegelnLesen } = require('../tools/lib/produkt-text-erzeugen.js');
  const fenster = { atob, btoa, TextEncoder, TextDecoder, Blob, URL, setTimeout, clearTimeout, console, navigator: { userAgent: 'node' }, document: undefined };
  fenster.window = fenster; fenster.self = fenster; fenster.globalThis = fenster;
  vm.runInNewContext(lib, fenster, { filename: 'jspdf(eingebettet)' });
  fenster.ERSCHEINUNGSBILD = { gueltig: true, schriften };
  fenster.ERSCHEINUNGSBILD_REGELN = erscheinungsbildRegelnLesen(html);
  vm.runInContext(registrieren[1], fenster, { filename: 'pdf-schriften-registrieren' });
  return fenster.jspdf;
}

/* Die Frage nach dem Einbetten (U2-ADR-476) steht vor jeder PDF-Ausgabe, die etwas eingebettet trägt. Hier beantwortet sie die
   Person, wie `opts.pdfZweck` es sagt: 'aufbewahren' („Ja“, die Vorgabe: die Datenfassung bleibt), 'hochladen' („Nein“) oder null
   (Abbrechen); 'fragen' lässt die Frage stehen, für Proben, die den Dialog selbst prüfen. Jede gestellte Frage steht in `k.pdfFragen`. Jeder andere Dialog geht an den Kern wie bisher, oder an den Fänger, den
   eine Probe selbst auf ui.modal setzt (die Zuweisung ersetzt nur diesen, die Antwort auf die Frage bleibt). */
function _einbettenFrageBeantworten(k, zweck) {
  const ui = k.V && k.V.ui;
  if (!ui || typeof ui.modal !== 'function' || zweck === 'fragen') return;
  let weiter = ui.modal;
  const frage = function (o) {
    if (!o || !/data-pdf-zweck/.test(String(o.koerperHTML || ''))) return weiter.apply(this, arguments);
    k.pdfFragen.push(zweck);
    const zu = () => {};
    if (zweck === 'aufbewahren') o.onPrimaer(zu);
    else if (zweck === 'hochladen') o.zweitAktion.handler(zu);
    else o.onAbbrechen();
    return undefined;
  };
  Object.defineProperty(ui, 'modal', { configurable: true, enumerable: true, get: () => frage, set: (f) => { weiter = f; } });
}

/* → { V, gefangen: [{ blob, name }], bytes(i), pdfFragen } */
function ladeMitAusgabe(opts) {
  const gefangen = [];
  const jspdf = echtesJsPdf(!!(opts && opts.ohneSchriften));
  const k = ladeKern(Object.assign({ jspdf, qrcode: _qr || undefined, Blob, ausgabeErfassen: (x) => gefangen.push(x) }, opts || {}));
  Object.assign(k, { gefangen, pdfFragen: [], bytes: async (i) => Buffer.from(await gefangen[i].blob.arrayBuffer()) });
  _einbettenFrageBeantworten(k, opts && 'pdfZweck' in opts ? opts.pdfZweck : 'aufbewahren');
  return k;
}

/* Warten, bis die asynchronen Ausgabewege ihre Datei abgegeben haben (n Dateien oder Zeitgrenze). */
async function warteAufDateien(k, n, ms) {
  const ende = Date.now() + (ms || 4000);
  while (k.gefangen.length < n && Date.now() < ende) await new Promise((r) => setTimeout(r, 25));
  return k.gefangen.length;
}

module.exports = { echtesJsPdf, jsPdfMitSchriften, ladeMitAusgabe, warteAufDateien };
