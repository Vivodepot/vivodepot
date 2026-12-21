'use strict';
/* ═════════════════════════════════════════════════════════════════
   Ein SMART Health Link mit zwei Dateien: das Original und sein PDF (18.12.2026, Krypto-RbB SHL zweiter Manifest-Eintrag)
   ─────────────────────────────────────────────────────────────────
   Der Kern verschlüsselt das Original eines Mappe-Eintrags und das PDF DESSELBEN Eintrags zu je einer JWE mit DEMSELBEN
   Link-Schlüssel. Bedingungen Krypto 18.12.:
     S1  ein Schlüssel je Link (32 Byte, frisch), je JWE ein frischer 96-Bit-IV und ein eigener Kopf; zwei Dateien haben zwei
         IVs, derselbe Schlüssel öffnet beide, ein zweiter Link hat einen anderen Schlüssel
     S5  das PDF entsteht aus genau derselben Auswahl wie das FHIR-Original: ein Merkmal außerhalb der Mappe steht in keinem
         der beiden Einträge
   Dazu: mit zwei Dateien nur der Manifest-Weg; das Flag U wirft, statt still eine Datei zu verlieren; ein Link mit einer Datei
   bleibt, wie er war.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const LABOR = path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', 'laborbefund-hba1c.json');
const MERKMAL = 'MerkmalAusserhalbDerMappe7Q';

const b64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
function oeffnen(jwe, key) {
  const [kopf, , iv, ct, tag] = String(jwe).split('.');
  const d = nodeCrypto.createDecipheriv('aes-256-gcm', b64u(key), b64u(iv));
  d.setAAD(Buffer.from(kopf, 'ascii'));
  d.setAuthTag(b64u(tag));
  return { kopf: JSON.parse(b64u(kopf).toString('utf8')), iv, klar: Buffer.concat([d.update(b64u(ct)), d.final()]) };
}

async function mitBefund() {
  const k = ladeMitAusgabe();
  const V = k.V;
  await V.depotAnlegen('shl-zwei-dateien-pw-2026');
  V.akteurSelbstErklaeren('T');
  V.sektorFeldSetzen('education', 'school', MERKMAL);
  const text = fs.readFileSync(LABOR, 'utf8');
  const id = V.importAutoritativDokument(text);
  assert.ok(id, 'der Befund liegt in der Mappe');
  return { V, id, text };
}

test('[SHL·zwei·Kern·S1] zwei Dateien: zwei JWE, ein Schlüssel öffnet beide, zwei IVs, je ein eigener Kopf', async () => {
  const { V, id, text } = await mitBefund();
  const pdf = await V.mappeMedDokumentPdfBlob(id);
  assert.ok(pdf, 'der Befundtyp hat ein PDF');
  const teile = await V.shlProviderPayload(id, { pdf });
  assert.ok(Array.isArray(teile.jwes) && teile.jwes.length === 2, 'zwei JWE');
  assert.equal(teile.jwe, teile.jwes[0], '`jwe` bleibt die erste');
  assert.equal(b64u(teile.key).length, 32, '256-Bit-Schlüssel');
  const [a, b] = teile.jwes.map((j) => oeffnen(j, teile.key));
  assert.notEqual(a.iv, b.iv, 'je JWE ein frischer IV');
  assert.equal(b64u(a.iv).length, 12, '96-Bit-IV');
  for (const x of [a, b]) assert.deepEqual(x.kopf, { alg: 'dir', enc: 'A256GCM', cty: 'application/fhir+json' });
  assert.equal(a.klar.toString('utf8'), text, 'die erste ist das Original, byte-gleich');
  const binary = JSON.parse(b.klar.toString('utf8'));
  assert.equal(binary.resourceType, 'Binary');
  assert.equal(binary.contentType, 'application/pdf');
  const pdfBytes = Buffer.from(binary.data, 'base64');
  assert.equal(pdfBytes.slice(0, 5).toString('latin1'), '%PDF-');
  assert.deepEqual(pdfBytes, Buffer.from(await pdf.arrayBuffer()), 'die zweite ist genau dieses PDF');
  assert.equal(teile.weg, 'manifest', 'mit zwei Dateien gilt der Manifest-Weg');
  assert.equal(teile.flag, '');

  const zweiter = await V.shlProviderPayload(id, { pdf });
  assert.notEqual(zweiter.key, teile.key, 'ein zweiter Link hat einen anderen Schlüssel');
  assert.throws(() => oeffnen(zweiter.jwes[1], teile.key), 'der Schlüssel des ersten Links öffnet den zweiten nicht');
});

test('[SHL·zwei·Kern·S5] das PDF kommt aus derselben Auswahl: ein Merkmal außerhalb der Mappe steht in keiner der beiden Dateien', async () => {
  const { V, id } = await mitBefund();
  const teile = await V.shlProviderPayload(id, { pdf: await V.mappeMedDokumentPdfBlob(id) });
  const [a, b] = teile.jwes.map((j) => oeffnen(j, teile.key));
  const pdfText = Buffer.from(JSON.parse(b.klar.toString('utf8')).data, 'base64').toString('latin1');
  assert.ok(!a.klar.toString('utf8').includes(MERKMAL), 'nicht im Original');
  assert.ok(!pdfText.includes(MERKMAL), 'nicht im PDF');
  // Gegenprobe: das Merkmal steht wirklich im Depot, die Probe sucht nicht ins Leere.
  assert.ok(JSON.stringify(V.getData()).includes(MERKMAL), 'das Merkmal liegt im Depot');
});

test('[SHL·zwei·Kern] das Flag U mit zwei Dateien wirft — bei der Wahl und beim Bau des Links, nie still eine Datei weniger', async () => {
  const { V, id } = await mitBefund();
  const pdf = await V.mappeMedDokumentPdfBlob(id);
  await assert.rejects(V.shlProviderPayload(id, { pdf, weg: 'direkt' }), /SHL:nur-manifest/);
  const teile = await V.shlProviderPayload(id, { pdf });
  assert.throws(() => V.shlUriBauen(Object.assign({}, teile, { weg: 'direkt' }), 'https://share.vivodepot.de/manifest.php?m=' + 'a'.repeat(64)), /SHL:nur-manifest/);
  const uri = V.shlUriBauen(teile, 'https://share.vivodepot.de/manifest.php?m=' + 'a'.repeat(64));
  const nutzlast = JSON.parse(b64u(uri.slice(V.SHL_URI_PRAEFIX.length)).toString('utf8'));
  assert.equal(nutzlast.flag, undefined, 'kein Flag: der Manifest-Weg');
  assert.equal(nutzlast.key, teile.key);
});

test('[SHL·zwei·Kern·Rückwärts] ohne PDF bleibt der Link, wie er war: eine Datei, kein `jwes`, Weg frei wählbar', async () => {
  const { V, id, text } = await mitBefund();
  const teile = await V.shlProviderPayload(id);
  assert.equal(teile.jwes, undefined);
  assert.equal(oeffnen(teile.jwe, teile.key).klar.toString('utf8'), text);
  assert.equal(teile.weg, 'direkt', 'Voreinstellung wie bisher');
});

test('[SHL·zwei·Kern·A2] der Vermerk nennt das PDF, wenn es mitging, sonst bleibt er wie bisher', async () => {
  const { V, id } = await mitBefund();
  // Der Text kommt aus dem Sprachmodul (shlVermerkMitPdf); der Kern hängt ihn an, sobald das Modul ihn trägt.
  const mitPdf = String(V.STRINGS.shlVermerkMitPdf || '');
  const zwei = await V.shlProviderPayload(id, { pdf: await V.mappeMedDokumentPdfBlob(id) });
  assert.equal(V._shlMappeUmfang('Laborbefund', zwei), mitPdf ? 'Laborbefund · ' + mitPdf : 'Laborbefund');
  const eine = await V.shlProviderPayload(id);
  assert.equal(V._shlMappeUmfang('Laborbefund', eine), 'Laborbefund', 'eine Datei: der Umfang bleibt');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const a = kern.indexOf('async function flowShlVorbereiten(');
  const rumpf = kern.slice(a, kern.indexOf('\n}\n', a));
  assert.equal((rumpf.match(/_shlMappeUmfang\(e\.beschriftung, teile\)/g) || []).length, 2, 'Lösch-Vermerk und Weitergabe-Vermerk nehmen beide den Umfang mit PDF');
});

test('[SHL·zwei·Kern·A1] scheitert das PDF, sagt der Dialog es; null heißt nur „der Typ hat kein PDF“', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const a = kern.indexOf('async function flowShlVorbereiten(');
  const rumpf = kern.slice(a, kern.indexOf('\n}\n', a));
  assert.match(rumpf, /catch \(_\) \{ pdf = null; pdfFehlt = true; \}/, 'der Fehler wird gemerkt, nicht verschluckt');
  assert.match(rumpf, /pdfFehlt \? '<p class="vd-hinweis" id="shl-pdf-fehlt">' \+ escapeHTML\(STRINGS\.exportGesamtPdfFehlt\)/, 'der Dialog zeigt ihn');
  const b = kern.indexOf('async function mappeMedDokumentPdfBlob(');
  const blob = kern.slice(b, kern.indexOf('\n}\n', b));
  assert.match(blob, /throw new Error\('PDF:fehlt'\)/, 'ein gescheiterter Bau wirft');
  assert.equal((blob.match(/return null/g) || []).length, 1, 'null nur für den Typ ohne PDF');
  const { V } = await mitBefund();
  assert.ok(String(V.STRINGS.exportGesamtPdfFehlt || ''), 'der Hinweistext steht im Textsatz');
});

test('[SHL·zwei·Kern·A1·Ablauf] ohne Schrift scheitert das PDF: der Dialog sagt es, statt es still wegzulassen; mit PDF kein Hinweis', async () => {
  for (const [ohneSchriften, soll] of [[true, true], [false, false]]) {
    const k = ladeMitAusgabe({ ohneSchriften });
    await k.V.depotAnlegen('shl-zwei-dateien-pw-2026');
    const id = k.V.importAutoritativDokument(fs.readFileSync(LABOR, 'utf8'));
    await k.V.flowShlVorbereiten(id);
    const html = k.document.getElementById('modal-inhalt').innerHTML;
    assert.equal(/id="shl-pdf-fehlt"/.test(html), soll, (ohneSchriften ? 'ohne' : 'mit') + ' Schrift');
    if (soll) assert.ok(html.includes(k.V.escapeHTML ? k.V.escapeHTML(k.V.STRINGS.exportGesamtPdfFehlt) : k.V.STRINGS.exportGesamtPdfFehlt), 'der Hinweistext steht da');
  }
});
