'use strict';
/* Kontakte (vCard 4.0, RFC 6350) und Termine (iCalendar 2.0, RFC 5545) auch als PDF (Regel Maschine, PDF, QR; 28.11.2026).
   Das PDF entsteht mit dem eingebetteten jsPDF des Produkts (tests/ausgabe-fang.js); die Datei hängt byte-gleich als Quelle am PDF,
   gelesen mit dem Kern-Leser pdfAnhaengeLesen; der Text wird mit poppler (pdftotext) gelesen. Ein als „Privat“ markierter Kontakt
   fehlt in PDF und Anhang; ein leerer Kalender ergibt kein PDF. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcf-ics-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    try { return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch (e) {
      if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist ein roter Befund.');
      throw e;
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function kern() {
  const k = ladeMitAusgabe();
  await k.V.depotAnlegen('vcf-ics-pdf-probe-pw');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
async function pdfAusgeben(k, id) {
  const V = k.V;
  const def = V.EXPORT_FORMAT_BY_ID[id];
  assert.equal(typeof def.pdf, 'function', id + ': kein pdf an der Format-Definition');
  const aus = await V.formatAusgabeErzeugen(def, def.baue({}));
  const dateiname = V.exportDateiname(def, aus.endung);
  await def.pdf({}, aus, dateiname);
  return { aus, dateiname };
}

test('[vCard·PDF] Anhang byte-gleich mit der .vcf, Namen im Text, „Privat“ fehlt in PDF und Anhang', async () => {
  const k = await kern();
  const d = k.V.getData();
  d.menschen = [
    { id: 'p-a', name: 'Ottilie Brennnessel', beziehung: 'Schwester', tel: '030 123456', email: 'ottilie@beispielpost.example' },
    { id: 'p-b', name: 'Rasmus Quendelhof', tel: '089 7654321' },
    { id: 'p-c', name: 'Geheime Gerlinde', tel: '0000', nichtMitgeben: true },
  ];
  k.V.setData(d);
  const { aus, dateiname } = await pdfAusgeben(k, 'vcard-menschen');
  assert.equal(await warteAufDateien(k, 1, 4000), 1, 'kein PDF herausgegeben');
  assert.equal(k.gefangen[0].blob.type, 'application/pdf');
  assert.ok(k.gefangen[0].name.endsWith('.pdf'));
  const bytes = await k.bytes(0);
  const anhaenge = await k.V.pdfAnhaengeLesen(bytes);
  const a = anhaenge.find((x) => x.dateiname === dateiname);
  assert.ok(a, 'die .vcf hängt nicht am PDF: ' + JSON.stringify(anhaenge.map((x) => x.dateiname)));
  assert.equal(a.beziehung, 'Source');
  assert.ok(Buffer.from(a.bytes).equals(Buffer.from(aus.inhalt, 'utf8')), 'Anhang nicht byte-gleich mit der Datei');
  const text = pdfText(bytes);
  for (const w of ['Ottilie Brennnessel', 'Rasmus Quendelhof', '030 123456', 'Schwester']) assert.ok(text.includes(w), '„' + w + '“ fehlt im PDF');
  assert.ok(!text.includes('Geheime Gerlinde'), 'der „Privat“-Kontakt steht im PDF');
  assert.ok(!aus.inhalt.includes('Geheime Gerlinde'), 'der „Privat“-Kontakt steht in der Datei');
});

test('[ICS·PDF] Anhang byte-gleich mit der .ics, Termin im Text', async () => {
  const k = await kern();
  k.V.instrumentDokumentNachtragen({ instrument: 'living-will', dateOfLastChange: '2022-03-04' }, new Date());
  const { aus, dateiname } = await pdfAusgeben(k, 'ics-vorsorge');
  assert.ok(aus.inhalt.includes('BEGIN:VEVENT'), 'Vorbedingung: der Kalender trägt einen Termin');
  assert.equal(await warteAufDateien(k, 1, 4000), 1, 'kein PDF herausgegeben');
  const bytes = await k.bytes(0);
  const a = (await k.V.pdfAnhaengeLesen(bytes)).find((x) => x.dateiname === dateiname);
  assert.ok(a, 'die .ics hängt nicht am PDF');
  assert.ok(Buffer.from(a.bytes).equals(Buffer.from(aus.inhalt, 'utf8')), 'Anhang nicht byte-gleich mit der Datei');
  const summary = /SUMMARY:(.*)\r\n/.exec(aus.inhalt)[1].replace(/\\(.)/g, '$1');
  assert.ok(pdfText(bytes).replace(/\s+/g, ' ').includes(summary.replace(/\s+/g, ' ')), 'der Termin „' + summary + '“ fehlt im PDF');
});

test('[ICS·PDF] ein leerer Kalender ergibt kein PDF', async () => {
  const k = await kern();
  const { aus } = await pdfAusgeben(k, 'ics-vorsorge');
  assert.ok(!aus.inhalt.includes('BEGIN:VEVENT'));
  assert.equal(await warteAufDateien(k, 1, 600), 0, 'ein leerer Kalender gab ein PDF heraus');
});

/* Rot-Beweis: derselbe Prüfweg gegen einen abgewandelten Kern. (a) Der Anhang verliert das letzte Zeilenende, (b) die Auswahl
   des PDF übersieht die Markierung „Privat“. Beides muss die Probe finden. */
async function abgewandelt(alt, neu) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(html.split(alt).length, 2, 'Stelle für den Rot-Beweis nicht eindeutig: ' + alt);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcf-ics-rot-'));
  const p = path.join(dir, 'kern.html');
  fs.writeFileSync(p, html.replace(alt, neu));
  const k = ladeMitAusgabe({ htmlPfad: p, backen: true });
  await k.V.depotAnlegen('vcf-ics-pdf-rot-pw');
  k.V.akteurSelbstErklaeren('Tester');
  const d = k.V.getData();
  d.menschen = [{ id: 'p-a', name: 'Ottilie Brennnessel', tel: '030 123456' }, { id: 'p-c', name: 'Geheime Gerlinde', nichtMitgeben: true }];
  k.V.setData(d);
  const { aus, dateiname } = await pdfAusgeben(k, 'vcard-menschen');
  assert.equal(await warteAufDateien(k, 1, 4000), 1);
  const bytes = await k.bytes(0);
  const a = (await k.V.pdfAnhaengeLesen(bytes)).find((x) => x.dateiname === dateiname);
  fs.rmSync(dir, { recursive: true, force: true });
  return { gleich: !!a && Buffer.from(a.bytes).equals(Buffer.from(aus.inhalt, 'utf8')), privatImText: pdfText(bytes).includes('Geheime Gerlinde') };
}

test('[vCard·PDF·Rot-Beweis] ein veränderter Anhang und ein übersehenes „Privat“ fallen auf', async () => {
  const a = await abgewandelt("_pdfAnhangEinbetten(doc, aus.inhalt, dateiname, 'quelle'", "_pdfAnhangEinbetten(doc, String(aus.inhalt).trim(), dateiname, 'quelle'");
  assert.equal(a.gleich, false, 'die Byte-Prüfung erkennt einen veränderten Anhang nicht');
  const b = await abgewandelt('.filter((e) => e && e.id !== selbstId && !e.nichtMitgeben && e.name)   // dieselbe Auswahl wie vcardMenschen()',
    '.filter((e) => e && e.id !== selbstId && e.name)');
  assert.equal(b.privatImText, true, 'die Probe erkennt einen „Privat“-Kontakt im PDF nicht');
});
