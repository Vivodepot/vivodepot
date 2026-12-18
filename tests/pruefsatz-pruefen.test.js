'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════
   pruefsatz-pruefen.test.js — der öffentliche Prüfweg für eine ausgelieferte Datei (15.12.2026)
   ────────────────────────────────────────────────────────────────────────────────────────────────
   Prüfstoff: tests/fixtures/pruefsatz/ (erfundene Schlüssel, nur öffentliche Teile). Jeder Fall unter
   ungueltig/ scheitert aus dem Grund, den sein Name sagt; der Produkt-Anker aus vivodepot.html muss
   dem Fingerprint in SECURITY.md, Abschnitt 1, gleichen.
   ════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../tools/lib/pruefsatz.js');
const W = require('../tools/pruefsatz-pruefen.js');

const REPO = path.join(__dirname, '..');
const F = W.FIXTURE_ORDNER;
const ANKER = JSON.parse(fs.readFileSync(path.join(F, 'anker', 'pruefstoff-anker.public.jwk.json'), 'utf8'));
const lesen = (rel) => fs.readFileSync(path.join(F, rel));
const pruefen = (name, o = {}) => P.pruefsatzPruefen({
  jwsText: lesen(name + '.jws').toString('utf8'),
  dateiBytes: fs.existsSync(path.join(F, name + '.html')) ? lesen(name + '.html') : null,
  ankerJwk: ANKER, jetzt: W.SELBSTTEST_JETZT, ...o,
});

test('[Prüfsatz·Positivkontrolle] ES256- und EdDSA-Ausgabestelle, mit und ohne Datei: trägt', () => {
  for (const name of ['gueltig/es256', 'gueltig/eddsa', 'gueltig/nur-kette']) {
    const e = pruefen(name);
    assert.equal(e.gueltig, true, name + ': ' + e.grund);
    assert.equal(e.nutzlast.fassung, 'v1.0.9001');
    assert.equal(e.nutzlast.slug, 'beispiel-de');
  }
});

test('[Prüfsatz·Rot-Beweis] jeder ungültige Fall scheitert aus seinem eigenen Grund', () => {
  const erwartet = {
    'alg-none': /alg „none“/,
    'datei-veraendert': /anderen SHA-256/,
    'falsche-rolle': /rolle „modul“/,
    'fremde-stelle': /Prüfsatz-Signatur trägt nicht: Signatur ungültig/,
    'fremder-anker': /am Anker: Signatur ungültig/,
    'in-der-zukunft': /in der Zukunft/,
    'keine-ausgabestelle': /keine Ausgabestelle/,
    'nach-zertifikatsende': /nach Ende des Zertifikats/,
    'nutzlast-veraendert': /Prüfsatz-Signatur trägt nicht: Signatur ungültig/,
    'signatur-abgestreift': /die Signatur fehlt/,
    'typ-rezept': /kein Prüfsatz/,
    'vor-zertifikatsbeginn': /vor Beginn des Zertifikats/,
  };
  const vorhanden = fs.readdirSync(path.join(F, 'ungueltig')).filter((d) => d.endsWith('.jws')).map((d) => d.slice(0, -4)).sort();
  assert.deepEqual(vorhanden, Object.keys(erwartet).sort(), 'jeder Prüfstoff-Fall hat hier seinen Grund');
  for (const [name, muster] of Object.entries(erwartet)) {
    const e = pruefen('ungueltig/' + name);
    assert.equal(e.gueltig, false, name + ' trägt, müsste scheitern');
    assert.match(e.grund, muster, name);
  }
});

test('[Prüfsatz·Zeit] er läuft nicht ab: lange nach dem Zertifikatsende trägt er noch, wenn er davor ausgestellt war', () => {
  assert.equal(pruefen('gueltig/es256', { jetzt: new Date('2035-01-01T00:00:00Z') }).gueltig, true);
});

test('[Prüfsatz·Selbsttest] das Werkzeug ohne Argument: Exit 0, und gegen einen fremden Anker Exit 1', () => {
  const aus = []; const err = [];
  assert.equal(W.hauptprogramm([], { schreiben: (t) => aus.push(t), fehler: (t) => err.push(t) }), 0, err.join('\n'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pruefsatz-anker-'));
  try {
    const fremd = path.join(tmp, 'anker.json');
    fs.writeFileSync(fremd, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: 'YTLr-GfRPpyM8d_Ldal1_ankpgFyOwT9ly_G-QyJCZc' }));
    const mit = (datei) => W.hauptprogramm(['--pruefsatz', path.join(F, 'gueltig/es256.jws'), '--datei', path.join(F, datei), '--anker', fremd],
      { schreiben: () => {}, fehler: () => {}, jetzt: W.SELBSTTEST_JETZT });
    assert.equal(mit('gueltig/es256.html'), 1, 'Produkt-Anker statt Prüfstoff-Anker: scheitert');
    const richtig = path.join(tmp, 'richtig.json');
    fs.copyFileSync(path.join(F, 'anker', 'pruefstoff-anker.public.jwk.json'), richtig);
    const mitRichtig = (datei, pdf) => W.hauptprogramm(['--pruefsatz', path.join(F, 'gueltig/es256.jws'), '--datei', path.join(F, datei), '--anker', richtig,
      ...(pdf ? ['--pdf', pdf] : [])], { schreiben: () => {}, fehler: () => {}, jetzt: W.SELBSTTEST_JETZT });
    const pdf = path.join(tmp, 'protokoll.pdf');
    assert.equal(mitRichtig('gueltig/es256.html', pdf), 0);
    assert.equal(mitRichtig('ungueltig/datei-veraendert.html'), 1, 'veränderte Datei: Exit 1');
    const b = fs.readFileSync(pdf).toString('latin1');
    assert.ok(b.startsWith('%PDF-1.4\n') && b.endsWith('%%EOF\n') && b.includes('GUELTIG') && b.includes('v1.0.9001'), 'Prüfprotokoll als PDF');
    const xref = Number(/startxref\n(\d+)\n/.exec(b)[1]);
    assert.equal(b.slice(xref, xref + 4), 'xref', 'startxref zeigt auf die Tabelle');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[Prüfsatz·Produkt-Anker] der Anker aus vivodepot.html hat den Fingerprint aus SECURITY.md, Abschnitt 1', () => {
  const { anker, thumbprint } = W.produktAnker({ repo: REPO });
  assert.equal(anker.kty, 'OKP');
  assert.equal(thumbprint, P.ankerThumbprintAusSecurity(fs.readFileSync(path.join(REPO, 'SECURITY.md'), 'utf8')));
});

test('[Prüfsatz·Produkt-Anker·Rot-Beweis] nennt SECURITY.md einen anderen Fingerprint, bricht das Werkzeug ab', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pruefsatz-repo-'));
  try {
    fs.copyFileSync(path.join(REPO, 'vivodepot.html'), path.join(tmp, 'vivodepot.html'));
    const sec = fs.readFileSync(path.join(REPO, 'SECURITY.md'), 'utf8');
    const soll = P.ankerThumbprintAusSecurity(sec);
    fs.writeFileSync(path.join(tmp, 'SECURITY.md'), sec.replace(soll, 'A'.repeat(43)));
    assert.throws(() => W.produktAnker({ repo: tmp }), /ist nicht der aus SECURITY\.md/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('[Prüfsatz·Nutzlast] aus einem vorgebauten Rezept: nur Fassung, Produkt, Prüfsummen, Frist — keine Modulnamen, Pfade oder Shop-Kennung', () => {
  const rezept = {
    slug: 'beispiel-de', zugangsart: 'frei', odooProduktVorlageId: 42, kernStand: 'kern/v9001.html', kernPruefsumme: 'a'.repeat(64),
    sprachmodul: 'module/v9001/sprache-beispiel.json', bereichsmodule: [{ pfad: 'module/v9001/bereich-beispiel.json', pruefsumme: 'b'.repeat(64) }],
    lieferart: 'vorgebaut', produktPfad: 'produkte/v9001/beispiel-de.html', produktPruefsumme: 'c'.repeat(64), sicherheitBis: '2031-12-31',
  };
  const n = P.pruefsatzNutzlast(Buffer.from(JSON.stringify(rezept)), { jetzt: W.SELBSTTEST_JETZT, ausstellerZertifikatJws: 'x.y.z' });
  assert.deepEqual(Object.keys(n).sort(), ['ausstellerZertifikatJws', 'fassung', 'kernPruefsumme', 'produktPruefsumme', 'sicherheitBis', 'slug', 'typ', 'validFrom']);
  assert.equal(n.fassung, 'v1.0.9001');
  const text = JSON.stringify(n);
  for (const intern of ['module/', 'produkte/', 'bereich-beispiel', 'odoo', '42']) assert.ok(!text.includes(intern), 'nennt nicht: ' + intern);
  assert.equal(P.pruefsatzNutzlast(Buffer.from(JSON.stringify({ ...rezept, lieferart: undefined })), { jetzt: W.SELBSTTEST_JETZT, ausstellerZertifikatJws: 'x' }), null,
    'ohne vorgebautes Produkt kein Prüfsatz');
});
