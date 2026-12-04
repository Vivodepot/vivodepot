'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   tools/ehds-gegenstelle-pruefen.js und tools/lib/smart-backend-anmeldung.js — gegen die erfundene Fixture
   tests/fixtures/ehds-gegenstelle/, ohne Netz (19.11.2026).
   [EHDS·Ablauf]       anmelden, abholen (Import A5), einliefern gegen die Fixture; Rot-Beweis ohne Token → 401, Abbruch
   [EHDS·Kein Netz]    ohne --basis wird globalThis.fetch nie gerufen
   [EHDS·Testperson]   nur ein Bundle der erfundenen Testperson geht hinaus; Rot-Beweis: ohne Merkmal kein POST
   [EHDS·Schlüssel]    privater Schlüssel nicht exportierbar, öffentlicher JWK ohne d, nichts davon im Bericht
   [EHDS·Assertion]    ES256, kid der Gegenstelle, aud = token_endpoint, exp − iat ≤ 300, Signatur r‖s 64 Byte, prüfbar
   [EHDS·Drossel]      nie mehr als 60 Anfragen in 60 s
   [EHDS·Methoden]     nur GET und POST
   [EHDS·409]          doppelte Kennung: eine neue, beim zweiten 409 Abbruch
   [EHDS·Herkunft]     token_endpoint auf fremder Herkunft oder ohne https → Abbruch
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../tools/ehds-gegenstelle-pruefen.js');
const A = require('../tools/lib/smart-backend-anmeldung.js');

const DATUM = '2026-11-19';
const ohneWarten = async () => {};
const FIXTURE = path.join(__dirname, 'fixtures', 'ehds-gegenstelle');
const SMART = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'smart-configuration.json'), 'utf8'));

const b64urlDecode = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

test('[EHDS·Ablauf] anmelden, abholen, einliefern gegen die Fixture', async () => {
  const abruf = T.fixtureAbruf();
  const e = await T.laufen({ abruf, warten: ohneWarten, datum: DATUM });
  assert.deepEqual(e.schritte.map((s) => s.schritt + ':' + s.status), ['anmelden:ok', 'abholen:ok', 'einliefern:ok']);
  const st = e.protokoll.map((p) => p.methode + ' ' + p.pfad + ' ' + p.status);
  assert.ok(st.includes('POST /register-client 200') && st.includes('POST /token 200'));
  assert.ok(st.includes('GET /Patient/p1/$summary 200') && st.includes('GET /Bundle/b1 200'));
  assert.ok(st.includes('POST /DocumentReference 201'));
  const abh = e.schritte.find((s) => s.schritt === 'abholen');
  assert.ok(abh.summary.felder > 0, 'der Import A5 liest Felder aus dem abgeholten Bundle');
  assert.ok(abh.summary.verworfene.some((v) => v.name === 'Device' && typeof v.grund === 'string'), 'Unbekanntes steht mit Grund unter verworfene');
  const post = abruf.angefragt.find((a) => a.methode === 'POST' && a.pfad === '/DocumentReference');
  assert.match(post.kopf.authorization, /^Bearer fixture-token$/);
});

test('[EHDS·Ablauf·Rot-Beweis] ohne Token antwortet die Fixture 401 und der Lauf bricht ab', async () => {
  const roh = T.fixtureAbruf();
  const ohneToken = async (m, u, k, b) => { const kk = { ...k }; delete kk.authorization; return roh(m, u, kk, b); };
  await assert.rejects(T.laufen({ abruf: ohneToken, warten: ohneWarten, datum: DATUM, schritt: 'abholen' }), /HTTP 401/);
});

test('[EHDS·Kein Netz] ohne --basis wird globalThis.fetch nie gerufen', async () => {
  const alt = globalThis.fetch;
  let aufrufe = 0;
  globalThis.fetch = async () => { aufrufe++; throw new Error('Netz in der Probe'); };
  try {
    await T.laufen({ abruf: T.fixtureAbruf(), warten: ohneWarten, datum: DATUM });
  } finally { globalThis.fetch = alt; }
  assert.equal(aufrufe, 0);
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ehds-gegenstelle-pruefen.js'), 'utf8');
  assert.match(quelle, /abruf: basis \? netzAbruf\(\) : fixtureAbruf\(\)/, 'nur mit --basis geht der Transport ins Netz');
});

test('[EHDS·Testperson] nur die erfundene Testperson; Rot-Beweis: ohne Merkmal kein POST', async () => {
  const { bundle } = await T.testpersonBundle();
  assert.equal(T.nurTestperson(bundle), true);
  const ohne = JSON.parse(JSON.stringify(bundle));
  ohne.entry.find((e) => e.resource.resourceType === 'Patient').resource.identifier = [];
  assert.equal(T.nurTestperson(ohne), false);
  const fremd = JSON.parse(JSON.stringify(bundle));
  fremd.entry.find((e) => e.resource.resourceType === 'Patient').resource.name = [{ family: 'Echt', given: ['Jemand'] }];
  assert.equal(T.nurTestperson(fremd), false);
  // Rot-Beweis am Ablauf: liefert der Export ein Bundle ohne Merkmal, bricht der Lauf ab und die Fixture sieht keinen POST
  const abruf = T.fixtureAbruf();
  await assert.rejects(T.laufen({ abruf, warten: ohneWarten, datum: DATUM, schritt: 'einliefern', bundleBauen: async () => ({ V: null, bundle: ohne }) }),
    (e) => e.exitCode === 2);
  assert.ok(!abruf.angefragt.some((a) => a.methode === 'POST' && a.pfad === '/DocumentReference'), 'kein POST eines Dokuments');
});

test('[EHDS·Schlüssel] privater Schlüssel nicht exportierbar, JWK ohne d, nichts davon im Bericht', async () => {
  const s = await A.schluesselpaarErzeugen();
  assert.equal(s.privateKey.extractable, false);
  await assert.rejects(globalThis.crypto.subtle.exportKey('jwk', s.privateKey));
  assert.equal(s.publicJwk.d, undefined);
  assert.deepEqual(Object.keys(s.publicJwk).sort(), ['alg', 'crv', 'kty', 'use', 'x', 'y']);
  const e = await T.laufen({ abruf: T.fixtureAbruf(), warten: ohneWarten, datum: DATUM });
  const text = T.berichtText(e, { basis: T.FIXTURE_BASIS, schritt: 'alle' });
  assert.ok(!/"d"\s*:/.test(text) && !/eyJ/.test(text) && !/fixture-token/.test(text), 'weder Schlüssel noch Assertion noch Token im Bericht');
});

test('[EHDS·Schlüssel·Rot-Beweis] ein exportierbarer privater Schlüssel fiele auf', async () => {
  const paar = await globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  assert.equal(paar.privateKey.extractable, true, 'Gegenprobe: so sähe es aus');
  const jwk = await globalThis.crypto.subtle.exportKey('jwk', paar.privateKey);
  assert.ok(jwk.d, 'exportierbar heißt: d käme heraus');
});

test('[EHDS·Assertion] ES256, kid, aud, Lebensdauer, Signatur r‖s 64 Byte und prüfbar', async () => {
  const s = await A.schluesselpaarErzeugen();
  const jetzt = Date.UTC(2026, 10, 19, 1, 0, 0);
  const jws = await A.clientAssertionBauen({ privateKey: s.privateKey, kid: 'vd-test-x-key-1', clientId: 'vd-test-x', tokenEndpoint: SMART.token_endpoint, jetztMs: jetzt });
  const [k, i, sig] = jws.split('.');
  const kopf = JSON.parse(b64urlDecode(k));
  const inhalt = JSON.parse(b64urlDecode(i));
  assert.deepEqual(kopf, { alg: 'ES256', typ: 'JWT', kid: 'vd-test-x-key-1' });
  assert.equal(inhalt.iss, 'vd-test-x');
  assert.equal(inhalt.sub, 'vd-test-x');
  assert.equal(inhalt.aud, SMART.token_endpoint);
  assert.ok(inhalt.exp - inhalt.iat <= 300 && inhalt.exp > inhalt.iat);
  assert.match(inhalt.jti, /^[0-9a-f]{32}$/, 'jti 128 Bit aus getRandomValues');
  const sigBytes = b64urlDecode(sig);
  assert.equal(sigBytes.length, 64, 'r‖s, nicht DER');
  const ok = await globalThis.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, s.publicKey, sigBytes, Buffer.from(k + '.' + i, 'utf8'));
  assert.equal(ok, true);
});

test('[EHDS·Assertion·Rot-Beweis] eine DER-Signatur hätte nicht 64 Byte und prüfte nicht als r‖s', async () => {
  const crypto = require('node:crypto');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const der = crypto.sign('sha256', Buffer.from('a.b'), privateKey);
  assert.notEqual(der.length, 64, 'DER ist länger');
  const pub = await globalThis.crypto.subtle.importKey('jwk', publicKey.export({ format: 'jwk' }), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await globalThis.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, der, Buffer.from('a.b'));
  assert.equal(ok, false);
});

test('[EHDS·Drossel] nie mehr als 60 Anfragen in 60 s', async () => {
  let t = 0;
  const zeiten = [];
  const w = T.drossel({ max: 60, uhr: () => t, schlafen: async (ms) => { t += ms; } });
  for (let n = 0; n < 70; n++) zeiten.push(await w());
  for (let a = 0; a < zeiten.length; a++) {
    const imFenster = zeiten.filter((z) => z >= zeiten[a] && z < zeiten[a] + 60000).length;
    assert.ok(imFenster <= 60, 'Fenster ab ' + zeiten[a] + ': ' + imFenster);
  }
  assert.ok(t >= 60000, 'die 61. Anfrage hat gewartet');
});

test('[EHDS·Drossel·Rot-Beweis] mit Grenze 1000 fielen 70 Anfragen in ein Fenster', async () => {
  const t = 0;
  const zeiten = [];
  const w = T.drossel({ max: 1000, uhr: () => t, schlafen: async () => {} });
  for (let n = 0; n < 70; n++) zeiten.push(await w());
  assert.equal(zeiten.filter((z) => z < 60000).length, 70);
});

test('[EHDS·Methoden] nur GET und POST', async () => {
  const http = T.geschuetzt(async () => ({ status: 200, kopf: {}, koerper: '{}' }), { warten: ohneWarten, protokoll: [] });
  for (const m of ['DELETE', 'PUT', 'PATCH']) await assert.rejects(http(m, 'https://gegenstelle.example/x'), /nicht erlaubt/);
  await http('GET', 'https://gegenstelle.example/x');
  await http('POST', 'https://gegenstelle.example/x');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ehds-gegenstelle-pruefen.js'), 'utf8');
  assert.ok(!/['"](DELETE|PUT|PATCH)['"]/.test(quelle), 'keine weitere Methode im Werkzeug');
});

test('[EHDS·Methoden] bei 429 oder 5xx Abbruch ohne Wiederholung', async () => {
  let n = 0;
  const http = T.geschuetzt(async () => { n++; return { status: 503, kopf: {}, koerper: '' }; }, { warten: ohneWarten, protokoll: [] });
  await assert.rejects(http('GET', 'https://gegenstelle.example/x'), /HTTP 503/);
  assert.equal(n, 1);
});

test('[EHDS·409] doppelte Kennung: eine neue, beim zweiten 409 Abbruch', async () => {
  const mk = (folge) => { let i = 0; const kennungen = []; const ab = async (m, u, k, b) => {
    if (u.endsWith('/register-client')) { kennungen.push(JSON.parse(b).client_id); return { status: folge[i++], kopf: {}, koerper: '{}' }; }
    if (u.endsWith('/token')) return { status: 200, kopf: {}, koerper: '{"access_token":"t","expires_in":3600}' };
    return { status: 404, kopf: {}, koerper: '{}' };
  }; ab.kennungen = kennungen; return ab; };
  const eins = mk([409, 200]);
  const r = await A.anmelden({ abruf: eins, basis: T.FIXTURE_BASIS, smartKonfiguration: SMART, scope: 'system/*.rs', datum: DATUM });
  assert.equal(eins.kennungen.length, 2);
  assert.notEqual(eins.kennungen[0], eins.kennungen[1]);
  assert.equal(r.clientId, eins.kennungen[1]);
  assert.match(r.clientId, /^vd-test-20261119-[0-9a-f]{16}$/);
  await assert.rejects(A.anmelden({ abruf: mk([409, 409]), basis: T.FIXTURE_BASIS, smartKonfiguration: SMART, scope: 'system/*.rs', datum: DATUM }), /409/);
});

test('[EHDS·Herkunft] token_endpoint fremd oder ohne https → Abbruch vor jeder Anfrage', async () => {
  let n = 0;
  const ab = async () => { n++; return { status: 200, kopf: {}, koerper: '{}' }; };
  await assert.rejects(A.anmelden({ abruf: ab, basis: T.FIXTURE_BASIS, smartKonfiguration: { ...SMART, token_endpoint: 'https://andere.example/token' }, scope: 's', datum: DATUM }), /anderer Herkunft/);
  await assert.rejects(A.anmelden({ abruf: ab, basis: T.FIXTURE_BASIS, smartKonfiguration: { ...SMART, token_endpoint: 'http://gegenstelle.example/token' }, scope: 's', datum: DATUM }), /nicht https/);
  assert.equal(n, 0);
});

test('[EHDS·Scope] Lesen system/*.rs, Einliefern system/DocumentReference.c, so in der Token-Anfrage', async () => {
  assert.equal(T.SCOPE, 'system/*.rs system/DocumentReference.c');
  const abruf = T.fixtureAbruf();
  await T.laufen({ schritt: 'anmelden', abruf, warten: async () => {} });
  const token = abruf.angefragt.find((x) => x.methode === 'POST' && /\/token$/.test(x.pfad));
  assert.ok(token, 'Token-Anfrage gestellt');
  assert.equal(new URLSearchParams(token.koerper).get('scope'), 'system/*.rs system/DocumentReference.c');
});

test('[EHDS·Typ] abgeholt wird gezielt die Patientenkurzakte (type=LOINC 60591-5)', async () => {
  const abruf = T.fixtureAbruf();
  await T.laufen({ schritt: 'abholen', abruf, warten: async () => {} });
  const suche = abruf.angefragt.filter((x) => x.methode === 'GET' && x.pfad === '/DocumentReference');
  assert.equal(suche.length, 1);
  assert.equal(new URLSearchParams(suche[0].suche).get('type'), 'http://loinc.org|60591-5');
});

test('[EHDS·Typ·Rot-Beweis] eine Dokumentsuche ohne Typ findet in der Fixture nichts', async () => {
  const abruf = T.fixtureAbruf();
  const r = await abruf('GET', T.FIXTURE_BASIS + '/DocumentReference?patient=p1', { authorization: 'Bearer x' });
  assert.equal(r.status, 404);
});

/* Entlassbrief (29.11.2026): --typ wählt den Dokumenttyp nach LOINC für abholen und einliefern, --datei liefert genau die Bytes
   einer Datei ein (etwa das Original, das die App herausgibt). Die Testperson-Pflicht gilt auch für --datei. */
const ENTLASSBRIEF = fs.readFileSync(path.join(FIXTURE, 'entlassbrief-testperson.json'), 'utf8');

test('[EHDS·Entlassbrief] einliefern mit --datei: genau diese Bytes, Typ LOINC 18842-5', async () => {
  const abruf = T.fixtureAbruf();
  const e = await T.laufen({ schritt: 'einliefern', abruf, warten: ohneWarten, datum: DATUM, typ: '18842-5', dateiText: ENTLASSBRIEF });
  const post = abruf.angefragt.find((a) => a.methode === 'POST' && a.pfad === '/DocumentReference');
  const dr = JSON.parse(post.koerper);
  assert.deepEqual(dr.type.coding[0], { system: 'http://loinc.org', code: '18842-5', display: 'Discharge summary' });
  assert.equal(Buffer.from(dr.content[0].attachment.data, 'base64').toString('utf8'), ENTLASSBRIEF, 'byte-gleich');
  assert.equal(e.schritte.find((s) => s.schritt === 'einliefern').dokument, 'b9', 'Kennung des abgelegten Dokuments aus attachment.url');
  assert.equal(e.schritte.find((s) => s.schritt === 'einliefern').sha256, require('node:crypto').createHash('sha256').update(ENTLASSBRIEF).digest('hex'));
});

test('[EHDS·Entlassbrief] abholen mit --typ 18842-5: der Kern erkennt den Brief als autoritatives Dokument', async () => {
  const abruf = T.fixtureAbruf();
  const e = await T.laufen({ schritt: 'abholen', abruf, warten: ohneWarten, datum: DATUM, typ: '18842-5' });
  const suche = abruf.angefragt.filter((x) => x.methode === 'GET' && x.pfad === '/DocumentReference');
  assert.equal(new URLSearchParams(suche[0].suche).get('type'), 'http://loinc.org|18842-5');
  const abh = e.schritte.find((s) => s.schritt === 'abholen');
  assert.equal(abh.autoritativ, true);
  assert.equal(e.abgeholt, ENTLASSBRIEF);
});

test('[EHDS·Entlassbrief·Rot-Beweis] eine Datei ohne Testperson geht nicht hinaus; ein unbekannter Typ bricht ab', async () => {
  const fremd = ENTLASSBRIEF.replace('urn:vivodepot:testperson', 'urn:example:echt');
  const abruf = T.fixtureAbruf();
  await assert.rejects(T.laufen({ schritt: 'einliefern', abruf, warten: ohneWarten, datum: DATUM, typ: '18842-5', dateiText: fremd }), (err) => err.exitCode === 2);
  assert.ok(!abruf.angefragt.some((a) => a.methode === 'POST' && a.pfad === '/DocumentReference'));
  await assert.rejects(T.laufen({ schritt: 'einliefern', abruf: T.fixtureAbruf(), warten: ohneWarten, datum: DATUM, typ: '99999-9' }), /unbekannter Dokumenttyp/);
});

test('[EHDS·Abholen gezielt] mit bundleId genau dieses Bündel, keine Patienten- oder Dokumentsuche; Rot-Beweis: ungültige Kennung', async () => {
  const abruf = T.fixtureAbruf();
  const e = await T.laufen({ abruf, warten: ohneWarten, datum: DATUM, schritt: 'abholen', bundleId: 'b1' });
  const gets = abruf.angefragt.filter((a) => a.methode === 'GET').map((a) => a.pfad);
  assert.ok(gets.includes('/Bundle/b1'));
  assert.ok(!gets.some((p) => p === '/Patient' || p === '/DocumentReference' || /\$summary$/.test(p)), 'nie „das erste“ Dokument eines Patienten');
  assert.ok(e.abgeholt && e.schritte.some((s) => s.schritt === 'abholen' && s.status === 'ok'));
  await assert.rejects(T.laufen({ abruf: T.fixtureAbruf(), warten: ohneWarten, datum: DATUM, schritt: 'abholen', bundleId: '../Patient' }), /bundleId ungültig/);
});
