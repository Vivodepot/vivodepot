'use strict';
/* Die Antragsdatei eines Moduls geht in drei Wegen hinaus (29.11.2026, Ausgabe: Maschine, PDF, QR): als Datei im Schema der
   Einreichung, als PDF mit der Datei als Anhang und als QR-Code (der ganze Inhalt im Link, wenn er passt, sonst der Kopf für die
   Abholseite der Marke). Alles in der einen Hülle modulAntragAusgeben, über dieselben Bausteine wie die Vorlage (abholQr,
   studioStandardUndPdfAusgeben). Ohne Schlüssel geht nichts hinaus. Die Angaben sind erfunden. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const { createHash } = require('node:crypto');
const { pdfTextLesen } = require('./helfer/pdf-text.js');

const PW = 'probe-passwort-antrag-drei-wege';   // frei erfunden, nur hier
const klick = () => ({ isTrusted: true, currentTarget: { id: 'bm-erzeugen' }, timeStamp: performance.now() });
const MODUL = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', bereiche: { probe: { id: 'probe', label: 'Probe', sektionen: [] } } };

function studioGeladen() {
  const g = ladeGenerator();
  const html = mitBibliothekenLesen(GEN_PATH);
  const a = html.indexOf('<script id="qrcode_VivodepotInline">');
  vm.runInContext(html.slice(html.indexOf('>', a) + 1, html.indexOf('</script>', a)), g.sandbox);
  vm.runInContext('ABHOLSEITE_LIVE = true', g.sandbox);
  return g;
}
const box = () => ({ id: 'bm-erzeugen-ergebnis', className: '', kinder: [], appendChild(k) { this.kinder.push(k); return k; } });

async function ausgegeben({ mitSchluessel }) {
  const g = studioGeladen();
  const V = g.V;
  const state = { anbieter: V.baueAnbieter({ anbieterName: 'Stadtwerke Musterstadt', rechtsform: 'GmbH', strasse: 'Am Markt 1', plz: '12345',
    ort: 'Musterstadt', land: 'Deutschland', kontaktName: 'Erika Beispiel', kontaktEmail: 'register@beispiel-einrichtung.example' }) };
  if (mitSchluessel) state.publicKeyJwk = (await V.SCHLUESSEL_TRESOR.erzeugen({ passwort: PW })).publicJwk;
  const hinaus = [];
  g.sandbox.blobDownload = (name, inhalt, typ) => { hinaus.push({ name, inhalt, typ }); };
  const arbeit = async (k) => ({ format: 'probe', modul: MODUL, modulSignaturJws: await V._signJWS(MODUL, k, {}) });
  const qrs = [];
  const echtQr = g.sandbox.abholQr;
  g.sandbox.abholQr = async (...a) => { const r = await echtQr(...a); qrs.push(r); return r; };
  const ergBox = box();
  const ergebnis = await g.sandbox.modulAntragAusgeben(klick(), ergBox, state, arbeit, 'bereich-probe.json');
  return { hinaus, ergebnis, ergBox, qrs };
}

test('[Studio·Antragsdatei·Drei Wege] Datei, PDF mit der Datei als Anhang, QR-Code', async () => {
  const { hinaus, ergebnis, ergBox, qrs } = await ausgegeben({ mitSchluessel: true });
  const namen = hinaus.map((h) => h.name);
  assert.ok(ergebnis && ergebnis.modulSignaturJws, 'das Modul ist gezeichnet');
  const datei = hinaus.find((h) => h.name === 'Antrag-bereich-probe.json');
  assert.ok(datei, 'die Datei: ' + namen.join(', '));
  const antrag = JSON.parse(datei.inhalt);
  assert.equal(antrag.einreichungsArt, 'bereich');
  assert.equal(antrag.vorlageJws, ergebnis.modulSignaturJws);
  const pdf = hinaus.find((h) => h.name === 'Antrag-bereich-probe.pdf');
  assert.ok(pdf && pdf.typ === 'application/pdf', 'das PDF: ' + namen.join(', '));
  const pdfText = Buffer.from(pdf.inhalt).toString('latin1');
  const anhaenge = [...pdfText.matchAll(/\/UF (<FEFF[0-9A-F]+>)/g)].map((m) => pdfTextLesen(m[1]));
  assert.deepEqual(anhaenge, ['Antrag-bereich-probe.json'], 'die Datei hängt am PDF');
  assert.equal(hinaus.filter((h) => /^Antrag-bereich-probe-qr\.(png|gif)$/.test(h.name)).length, 1, 'der QR-Code: ' + namen.join(', '));
  // Der QR-Link trägt den Kopf für die Abholseite: antragId, einreichungsArt und den sha256 über die Bytes der Datei.
  assert.equal(qrs.length, 1);
  assert.equal(qrs[0].art, 'abholseite');
  const link = qrs[0].link;
  const kopf = JSON.parse(Buffer.from(link.slice(link.indexOf('#antrag=') + 8), 'base64url').toString('utf8'));
  assert.equal(kopf.sha256, createHash('sha256').update(Buffer.from(datei.inhalt, 'utf8')).digest('hex'), 'Abdruck über die Bytes der Datei');
  assert.equal(kopf.antragId, antrag.antragId);
  assert.equal(kopf.einreichungsArt, 'bereich');
  assert.ok(!('vorlageJws' in kopf), 'der Link trägt nur den Kopf');
  assert.equal(hinaus.length, 3, namen.join(', '));
  assert.equal(ergBox.className, 'meldung ok');
});

test('[Studio·Antragsdatei·Drei Wege·ohne Schlüssel] ohne Schlüssel geht nichts hinaus', async () => {
  const { hinaus, ergebnis, ergBox } = await ausgegeben({ mitSchluessel: false });
  assert.equal(ergebnis, null);
  assert.deepEqual(hinaus, []);
  assert.equal(ergBox.className, 'meldung warn');
});

test('[Studio·Antragsdatei·Drei Wege·Rot-Beweis] die Hülle ruft PDF- und QR-Baustein; ohne sie bliebe nur die Datei', () => {
  const W = require('../tools/studio-ausgabewege-pruefen.js');
  const GL = JSON.parse(fs.readFileSync(W.GRUNDLINIE, 'utf8'));
  const html = mitBibliothekenLesen(W.STUDIO);
  assert.deepEqual(GL.geschlossen.modulAntragAusgeben.ruft, ['abholQr', 'studioStandardUndPdfAusgeben']);
  assert.ok(!('modulAntragAusgeben' in GL.luecken), 'die Lücke ist gestrichen');
  const r = W.rumpf(html, 'modulAntragAusgeben');
  const ohne = html.replace(r, r.replace(/await abholQr\(/g, 'await nichts(').replace(/await studioStandardUndPdfAusgeben\(/g, 'await nichts('));
  assert.notEqual(ohne, html, 'Vorbedingung: die Mutation greift');
  const befunde = W.pruefen({ quelle: ohne, grundlinie: GL }).befunde;
  assert.ok(befunde.includes('modulAntragAusgeben ruft abholQr nicht (' + GL.geschlossen.modulAntragAusgeben.standard + ' und PDF)'), befunde.join(' | '));
  assert.ok(befunde.some((b) => b.startsWith('modulAntragAusgeben ruft studioStandardUndPdfAusgeben nicht')), befunde.join(' | '));
});
