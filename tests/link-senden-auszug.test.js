'use strict';
/* ════════════════════════════════════════════════════════════════════════
   „Link senden“ für jeden Auszug, Kern-Teil (W1, 16.10.2026; RbB vom 14.10.2026, U2-ADR-047/183 verallgemeinert)
   ────────────────────────────────────────────────────────────────────────
   auszugLinkTeile verschlüsselt genau die Bytes einer ausgegebenen Datei, mit einem frischen Schlüssel je Link. Ein
   SMART Health Link trägt FHIR: der lesbare Kopf nennt immer application/fhir+json. Ein FHIR-Auszug geht mit seinen
   Bytes hinein, jeder andere als FHIR-Ressource Binary (contentType aus einer geschlossenen Liste, data in base64).
   Geprüft wird mit einer unabhängigen Entschlüsselung (Node, RFC 7516): heraus kommen dieselben Bytes, auch bei einer
   Datei, die kein Text ist (PDF).

   Der Schalter LINK_SENDEN_FUER_AUSZUEGE steht seit L1b (19.10.2026) an: die Oberfläche ist nach der Vorschau gebaut, der
   Validator-Beleg liegt im Repo. Die Probe hält fest, wer auszugLinkTeile ruft, damit kein Weg still dazukommt.
   Rot-Beweis: ein Weg, der die Datei als Text liest und wieder kodiert, veränderte eine PDF — die Gleichheitsprobe fiele.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { sourceText } = require('./helfer/source-functions.js');

const b64uToBuf = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** JWE compact (alg:dir, enc:A256GCM) unabhängig entschlüsseln → { kopf, bytes }. Wirft bei falschem Schlüssel. */
function jweEntschluesseln(jwe, keyB64u) {
  const [protHdr, , ivB, ctB, tagB] = String(jwe).split('.');
  const d = nodeCrypto.createDecipheriv('aes-256-gcm', b64uToBuf(keyB64u), b64uToBuf(ivB));
  d.setAAD(Buffer.from(protHdr, 'ascii'));
  d.setAuthTag(b64uToBuf(tagB));
  const bytes = Buffer.concat([d.update(b64uToBuf(ctB)), d.final()]);
  return { kopf: JSON.parse(b64uToBuf(protHdr).toString('utf8')), bytes };
}

// Bytes, die als UTF-8 nicht gültig sind (wie in einer PDF): ein Text-Umweg veränderte sie.
const PDF_AEHNLICH = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, 0xff, 0xfe, 0x00, 0x80]);

const binaryAus = (bytes) => JSON.parse(bytes.toString('utf8'));
const FHIR_KOPF = { alg: 'dir', enc: 'A256GCM', cty: 'application/fhir+json' };

test('[Link senden·Auszug] eine JSON-Datei: als Binary mit contentType, nach dem Entschlüsseln dieselben Bytes', async () => {
  const { V } = ladeKern();
  const inhalt = JSON.stringify({ dateiTyp: 'vivodepot-anlass', felder: { name: 'Klara Probe' } }, null, 2);
  const teile = await V.auszugLinkTeile(new Blob([inhalt], { type: 'application/json' }));
  const { kopf, bytes } = jweEntschluesseln(teile.jwe, teile.key);
  assert.deepEqual(kopf, FHIR_KOPF);
  const b = binaryAus(bytes);
  assert.equal(b.resourceType, 'Binary');
  assert.equal(b.contentType, 'application/json');
  assert.equal(Buffer.from(b.data, 'base64').toString('utf8'), inhalt);
});

test('[Link senden·Auszug] eine Datei, die kein Text ist (PDF): byteweise gleich im Binary', async () => {
  const { V } = ladeKern();
  const teile = await V.auszugLinkTeile(new Blob([PDF_AEHNLICH], { type: 'application/pdf' }), { label: 'Auszug' });
  const b = binaryAus(jweEntschluesseln(teile.jwe, teile.key).bytes);
  assert.equal(b.contentType, 'application/pdf');
  assert.deepEqual([...Buffer.from(b.data, 'base64')], [...PDF_AEHNLICH]);
  assert.equal(teile.label, 'Auszug');
});

test('[Link senden·Auszug] ein FHIR-Auszug geht mit seinen Bytes hinein, nicht eingepackt', async () => {
  const { V } = ladeKern();
  const fhir = JSON.stringify({ resourceType: 'Bundle', type: 'document', entry: [] });
  const teile = await V.auszugLinkTeile(new Blob([fhir], { type: 'application/fhir+json' }));
  const { kopf, bytes } = jweEntschluesseln(teile.jwe, teile.key);
  assert.deepEqual(kopf, FHIR_KOPF);
  assert.equal(bytes.toString('utf8'), fhir);
});

test('[Link senden·Auszug·Rot-Probe] ein beliebiger Typ der Datei erreicht weder den Kopf noch das Binary', async () => {
  const { V } = ladeKern();
  const erlaubt = [...sourceText('crypto/health-link.js').match(/CONTENT_TYPES = Object\.freeze\(\[([^\]]*)\]\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(erlaubt.includes('application/pdf') && !erlaubt.includes('text/html'), 'Vorbedingung: die Liste ist gelesen');
  for (const fremd of ['evil/x', 'application/json; charset=utf-8\r\nX: y', '', 'text/html']) {
    const teile = await V.auszugLinkTeile(new Blob(['x'], { type: 'text/plain' }), { mime: fremd });
    const { kopf, bytes } = jweEntschluesseln(teile.jwe, teile.key);
    assert.deepEqual(kopf, FHIR_KOPF, fremd);
    const typ = binaryAus(bytes).contentType;
    assert.ok(erlaubt.includes(typ) || typ === 'application/octet-stream', fremd + ' → ' + typ);
  }
  const typVon = (mime) => JSON.parse(V.FORMAT_CALLS['health-link.wrap'](new Uint8Array([120]), mime)).contentType;
  assert.equal(typVon('evil/x'), 'application/octet-stream');
  assert.equal(typVon('Application/JSON; charset=utf-8'), 'application/json');
});

test('[Link senden·Auszug] jeder Link hat einen eigenen Schlüssel', async () => {
  const { V } = ladeKern();
  const a = await V.auszugLinkTeile(new Blob(['x'], { type: 'text/plain' }));
  const b = await V.auszugLinkTeile(new Blob(['x'], { type: 'text/plain' }));
  assert.notEqual(a.key, b.key);
  assert.throws(() => jweEntschluesseln(a.jwe, b.key));
});

test('[Link senden·Auszug] der Weg des importierten Originals bleibt: die Datei eines Links trägt application/fhir+json', async () => {
  const { V } = ladeKern();
  const schluessel = new Uint8Array(32).fill(7);
  const jwe = await V._jweCompactDir('{"resourceType":"Bundle"}', schluessel, 'application/fhir+json');
  const { kopf, bytes } = jweEntschluesseln(jwe, Buffer.from(schluessel).toString('base64url'));
  assert.deepEqual(kopf, FHIR_KOPF);
  assert.equal(bytes.toString('utf8'), '{"resourceType":"Bundle"}');
});

/* Der Inhaltstyp ist seit dem 24.12.2026 ein Parameter der Hülle. Byte für Byte dieselbe Datei: Kopf, zusätzliche Daten und Chiffrat werden hier ohne
   den Kern nachgerechnet, mit dem Kopf, wie er vorher fest dastand, und mit dem Zufallswert, den die Datei selbst nennt. */
function nachgerechnet(kopfText, klartext, schluessel, jwe) {
  const kopf = Buffer.from(kopfText, 'utf8').toString('base64url'), iv = jwe.split('.')[2];
  const c = require('node:crypto').createCipheriv('aes-256-gcm', schluessel, Buffer.from(iv, 'base64url'));
  c.setAAD(Buffer.from(kopf, 'ascii'));
  const chiffrat = Buffer.concat([c.update(klartext), c.final()]);
  return [kopf, '', iv, chiffrat.toString('base64url'), c.getAuthTag().toString('base64url')].join('.');
}
test('[Link senden·Kopf] derselbe Umschlag Byte für Byte, für Text und Bytes, für das Verzeichnis und für den Link aus crypto/health-link.js', async () => {
  const { V } = ladeKern();
  const schluessel = new Uint8Array(32).fill(7), text = '{"resourceType":"Bundle","x":"ä€"}', bytes = new TextEncoder().encode(text);
  const FEST = '{"alg":"dir","enc":"A256GCM","cty":"application/fhir+json"}', VERZEICHNIS = '{"alg":"dir","enc":"A256GCM","typ":"vivodepot-verzeichnis+jwe"}';
  for (const inhalt of [text, bytes]) {
    const link = await V._jweCompactDir(inhalt, schluessel, 'application/fhir+json');
    assert.equal(link, nachgerechnet(FEST, bytes, schluessel, link));
    const ablagen = await V._jweCompactDir(inhalt, schluessel, 'verzeichnis');
    assert.equal(ablagen, nachgerechnet(VERZEICHNIS, bytes, schluessel, ablagen));
    assert.notEqual(link, nachgerechnet(VERZEICHNIS, bytes, schluessel, link), 'Rot-Beweis: ein anderer Kopf gibt andere Bytes');
  }
  // Ein Auszug, der selbst ein PDF ist: der Typ der Datei steht innen, nie im Kopf.
  const teile = await V.auszugLinkTeile(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
  assert.equal(Buffer.from(teile.jwe.split('.')[0], 'base64url').toString('utf8'), FEST);
});
test('[Link senden·Kopf·Rot-Beweis] ohne Kopfart, leer, kein Text oder keine der zwei Arten: Abbruch, bevor verschlüsselt wird', async () => {
  const { V } = ladeKern();
  const schluessel = new Uint8Array(32).fill(7);
  for (const art of [undefined, null, '', ' ', 'Verzeichnis', 'verzeichnis ', 'json', 'application/', 'application/fhir+json; x=1', 5, true, {}, ['application/fhir+json'], { alg: 'none' }]) {
    await assert.rejects(() => V._jweCompactDir('geheim', schluessel, art), /jwe-head-missing/, JSON.stringify(art));
  }
});

test('[Link senden·Auszug] der Schalter steht seit L1b an; auszugLinkTeile rufen nur die Antwort, der Anlass-Auszug, die Patient Summary und die Demo-Station', () => {
  const { V } = ladeKern();
  assert.equal(V.LINK_SENDEN_FUER_AUSZUEGE, true);   // L1b, 19.10.2026: Oberfläche gebaut, Vorschau freigegeben, Beleg im Repo
  const kern = require('../tools/lib/format-code.js').resolveFormatCalls(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));
  // antwortLinkTeile, der Anlass-Auszug (tests/link-senden-antwort.test.js) und die Patient Summary
  // (flowSummaryExport, L2 02.11.2026, tests/link-senden-patient-summary.test.js; freigegeben für genau diesen Aufrufer).
  // Seit 28.11.2026 (Regel Maschine, PDF, QR; Wort der Abstimmung je Aufrufer) dazu: ISiK (flowFormatBundleExport), die Registry-Formate
  // (_formatExportDownload, tests/format-export-drei-wege.test.js), das Gesprächsblatt (questionSheetHandOut,
  // tests/gespraechsblatt-drei-wege.test.js) und der Widerruf (uebergabeWiderrufHerausgeben, tests/widerruf-drei-wege.test.js).
  // Dazu die Demo-Station „Link senden“ (_vorfuehrungLinkSenden, 05.11.2026: nur in der Vorführung, Beispiel-Adresse, kein Upload).
  // Seit 02.12.2026 gehen die Registry-Formate, ISiK und KBV-PKA über einen Helfer an der Quelle (_herausgabeDreiWege,
  // tests/export-drei-wege-alle-formate.test.js); er ersetzt die zwei Aufrufer _formatExportDownload und flowFormatBundleExport.
  // Seit dem Nachtrag 02.12.2026 (K3, Wort der Abstimmung 02.12.2026 „PDF/QR ohne XML“): _formatOhneStandardDatei. Fehlt ein Wert für
  // die Datei im Standard, bekommt die Person ihre Angaben als PDF und als Link mit QR-Code; der Link trägt die Angaben als JSON
  // (tests/mit-modul/format-uebergabe.test.js).
  assert.equal((kern.match(/_calledFormat\('keyedLink', 'from-file'\)\(/g) || []).length, 8, 'health-link.from-file hat einen Aufrufer mehr als geprüft');
  const ruft = [...kern.matchAll(/_calledFormat\('keyedLink', 'from-file'\)\(/g)].map((m) => ([...kern.slice(0, m.index).matchAll(/^(?:async )?function\s+([A-Za-z0-9_]+)\s*\(/gm)].pop() || [])[1]);
  assert.deepEqual(ruft.sort(), ['_formatOhneStandardDatei', '_herausgabeDreiWege', '_vorfuehrungLinkSenden', 'antwortLinkTeile', 'flowAnlassExport', 'flowSummaryExport',
    'questionSheetHandOut', 'uebergabeWiderrufHerausgeben'], 'wer health-link.from-file ruft');
});

test('[Link senden·Auszug·Rot-Beweis] ein Text-Umweg veränderte eine PDF: die Gleichheitsprobe fiele', () => {
  const alsText = new TextDecoder().decode(PDF_AEHNLICH);   // was ein Weg täte, der die Datei als Text liest
  assert.notDeepEqual([...new TextEncoder().encode(alsText)], [...PDF_AEHNLICH], 'ohne den Byte-Weg kämen andere Bytes an');
});

/* SCHALTER NUR MIT VALIDATOR-BELEG (17.10.2026): LINK_SENDEN_FUER_AUSZUEGE darf erst auf true, wenn
   die Link-Inhalte gegen die offiziellen bzw. maßgeblichen Validatoren geprüft sind (SMART Health Links:
   smart-on-fhir/health-cards-dev-tools; FHIR Binary: HL7-Validator). Der Beleg liegt unter dem Pfad BELEG unten:
   je Validator Name, Fassung und Prüfsumme des geprüften Werkzeugs, dazu das Ergebnis. Ohne ihn ist der Schalter auf true rot. */
const BELEG = path.join(__dirname, '..', 'tools', 'link-senden-validator-beleg.json');
function schalterBefund(kernText, belegText) {
  const m = /const LINK_SENDEN_FUER_AUSZUEGE = (true|false);/.exec(kernText);
  if (!m) return ['der Schalter LINK_SENDEN_FUER_AUSZUEGE fehlt im Kern'];
  if (m[1] === 'false') return [];
  if (belegText === null) return ['Schalter auf true ohne Validator-Beleg (tools/link-senden-validator-beleg.json)'];
  let b;
  try { b = JSON.parse(belegText); } catch (_) { return ['Validator-Beleg ist kein JSON']; }
  const f = [];
  for (const art of ['shl', 'fhir-binary']) {
    const e = (b.validatoren || []).find((v) => v.art === art);
    if (!e) { f.push('Validator-Beleg ohne Eintrag ' + art); continue; }
    for (const k of ['name', 'fassung', 'pruefsumme', 'ergebnis']) if (!e[k]) f.push('Validator-Beleg ' + art + ' ohne ' + k);
    if (e.ergebnis && e.ergebnis !== 'gruen') f.push('Validator-Beleg ' + art + ' nicht grün: ' + e.ergebnis);
  }
  return f;
}
test('[Link senden·Schalter] auf true nur mit vollständigem, grünem Validator-Beleg', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.deepEqual(schalterBefund(kern, fs.existsSync(BELEG) ? fs.readFileSync(BELEG, 'utf8') : null), []);
});
test('[Link senden·Schalter·Rot-Beweis] true ohne Beleg, mit unvollständigem oder rotem Beleg fällt; false nie', () => {
  const an = 'const LINK_SENDEN_FUER_AUSZUEGE = true;';
  assert.deepEqual(schalterBefund(an, null), ['Schalter auf true ohne Validator-Beleg (tools/link-senden-validator-beleg.json)']);
  const voll = (ergebnis) => JSON.stringify({ validatoren: [
    { art: 'shl', name: 'health-cards-dev-tools', fassung: '1.0.0', pruefsumme: 'sha256:aa', ergebnis },
    { art: 'fhir-binary', name: 'validator_cli', fassung: '6.0.0', pruefsumme: 'sha256:bb', ergebnis: 'gruen' }] });
  assert.deepEqual(schalterBefund(an, voll('gruen')), []);
  assert.deepEqual(schalterBefund(an, voll('rot')), ['Validator-Beleg shl nicht grün: rot']);
  assert.deepEqual(schalterBefund(an, JSON.stringify({ validatoren: [] })), ['Validator-Beleg ohne Eintrag shl', 'Validator-Beleg ohne Eintrag fhir-binary']);
  assert.deepEqual(schalterBefund('const LINK_SENDEN_FUER_AUSZUEGE = false;', null), []);
});
