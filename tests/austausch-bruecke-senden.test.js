'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Austausch-Brücke: Senden an eine FHIR-Gegenstelle (Nachtrag zu U2-ADR-512, 29.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Gegen eine Gegenstelle aus einer Tabelle (kein Netz). Je Bedingung der Gegenlesung Krypto (29.11.2026) eine Probe mit Rot-Beweis:
     (1) jeder Abruf mit redirect 'error', credentials 'omit', cache 'no-store', ohne Referrer;
     (2) token_endpoint und Registrierung nur auf der Herkunft der Basis;
     (3) die Brücke prüft die Gegenstelle aus der Nachricht neu;
     (5) die Registrierung trägt nur neutrale Angaben, die Assertion ein frisches jti und eine kurze Frist.
   (4) Einbetten und (6) die postMessage-Liste des Kerns hält tests/austausch-bruecke-quelltext.test.js.
   Dazu: Senden ergibt POST DocumentReference → 201 mit dem Dokument byte-gleich im Anhang; nur ein FHIR-Dokument der Art geht hinaus;
   der Auftrag aus der Anwendung wird Feld für Feld geprüft.
   ════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// Die Brücke, wie sie ausgeliefert wird: Marke, Texte und Herkünfte setzt der Fertigungsschritt ein.
const FERTIG = require('../tools/lib/seiten-fertigen.js').fertigerOrdner() + '/austausch/';
const G = require(FERTIG + 'gegenstelle.js');
const S = require(FERTIG + 'smart-backend.js');
const B = require(FERTIG + 'bruecke.js');

const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'austausch', 'gegenstelle-probe.json'), 'utf8'));
const BRIEF = fs.readFileSync(path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', 'entlassbrief.json'), 'utf8');
const BASIS = 'https://gegenstelle.example/';

function smartKonfig(ueber) {
  return Object.assign({ token_endpoint: BASIS + 'token', token_endpoint_auth_methods_supported: ['private_key_jwt'],
    token_endpoint_auth_signing_alg_values_supported: ['ES256'] }, ueber || {});
}
/* Gegenstelle als Tabelle: merkt sich jede Anfrage. */
function gegenstelle(o) {
  const z = o || {};
  const anfragen = [];
  const abruf = async (methode, url, kopf, koerper) => {
    anfragen.push({ methode, url, kopf: Object.assign({}, kopf), koerper });
    const p = new URL(url).pathname;
    if (methode === 'GET' && p === '/.well-known/smart-configuration') return { status: 200, kopf: {}, koerper: JSON.stringify(smartKonfig(z.sk)) };
    if (methode === 'POST' && p === '/register-client') {
      const id = JSON.parse(koerper).client_id;
      return { status: 200, kopf: {}, koerper: JSON.stringify({ next_steps: { client_assertion_kid: id + '-key-1' } }) };
    }
    if (methode === 'POST' && p === '/token') return { status: 200, kopf: {}, koerper: JSON.stringify({ access_token: 'T-probe', expires_in: 300 }) };
    if (methode === 'POST' && p === '/DocumentReference') return { status: z.status || 201, kopf: { location: z.location || BASIS + 'DocumentReference/abc-1' }, koerper: '{}' };
    return { status: 404, kopf: {}, koerper: '{}' };
  };
  abruf.anfragen = anfragen;
  return abruf;
}

test('[Austausch·Senden] die Brücke nennt keinen Pfad, Medientyp und Ressourcentyp der Standards; beide Bausteine nennen ihren Standard', () => {
  const lesen = (n) => fs.readFileSync(path.join(__dirname, '..', 'share', 'austausch', n), 'utf8');
  const ohneKommentar = lesen('bruecke.js').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const wort of ['smart-configuration', "'DocumentReference'", 'Bearer', 'fhir+json', 'content-type', 'private-key-jwt', '.location']) assert.ok(!ohneKommentar.includes(wort), wort);
  for (const n of ['gegenstelle.js', 'smart-backend.js']) assert.match(lesen(n), /\n {3}Standard: \S/, n);
});

test('[Austausch·Senden] die Köpfe der Sendung sind unverändert', async () => {
  const abruf = gegenstelle();
  await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf });
  const [erste, , , letzte] = abruf.anfragen;
  assert.deepEqual(erste.kopf, { accept: 'application/json' });
  assert.deepEqual(Object.keys(letzte.kopf), ['authorization', 'accept', 'content-type']);
  assert.match(letzte.kopf.authorization, /^Bearer \S+$/);
  assert.deepEqual([letzte.kopf.accept, letzte.kopf['content-type']], ['application/fhir+json', 'application/fhir+json']);
});

test('[Austausch·Senden] ein Entlassbrief geht als DocumentReference hinaus → 201, das Dokument byte-gleich im Anhang', async () => {
  const abruf = gegenstelle();
  const r = await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf });
  assert.equal(r.status, 201);
  assert.equal(r.ort, '/DocumentReference/abc-1');
  assert.deepEqual(abruf.anfragen.map((a) => a.methode + ' ' + new URL(a.url).pathname),
    ['GET /.well-known/smart-configuration', 'POST /register-client', 'POST /token', 'POST /DocumentReference']);
  const dr = JSON.parse(abruf.anfragen[3].koerper);
  assert.equal(dr.resourceType, 'DocumentReference');
  assert.deepEqual(dr.type, { coding: [{ system: 'http://loinc.org', code: '18842-5' }], text: 'Entlassbrief' }, 'Code und Anzeige aus dem Modul');
  assert.equal(Buffer.from(dr.content[0].attachment.data, 'base64').toString('utf8'), BRIEF);
  assert.equal(abruf.anfragen[3].kopf.authorization, 'Bearer T-probe');
  assert.ok(!JSON.stringify(r).includes('T-probe'), 'das Ergebnis trägt kein Token');
});

test('[Austausch·Senden·Rot-Beweis] kein FHIR-Dokument, falsches Profil oder eine Art, die die Gegenstelle nicht nimmt: keine Anfrage', async () => {
  const lab = JSON.stringify(Object.assign(JSON.parse(BRIEF), { meta: { profile: ['http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab'] } }));
  for (const [art, text, grund] of [['18842-5', '{"resourceType":"Patient"}', /dokument-kein-fhir-dokument/], ['18842-5', lab, /dokument-profil/],
    ['11502-2', lab, /art-nicht-angenommen/], ['18842-5', 'kein json', /dokument-kein-json/]]) {
    const abruf = gegenstelle();
    await assert.rejects(Promise.resolve().then(() => B.senden({ gegenstelle: MODUL, art, text, abruf })), grund);
    assert.equal(abruf.anfragen.length, 0, String(grund));
  }
});

test('[Austausch·Netz] (1) jeder Abruf mit redirect error, credentials omit, cache no-store, ohne Referrer', async () => {
  const gesehen = [];
  const holen = async (url, init) => { gesehen.push(init); return { status: 200, headers: new Map([['Location', 'x']]), text: async () => '{}' }; };
  await B.netzAbruf(holen)('POST', BASIS + 'DocumentReference', { a: '1' }, 'x');
  assert.equal(gesehen.length, 1);
  assert.equal(gesehen[0].redirect, 'error');
  assert.equal(gesehen[0].credentials, 'omit');
  assert.equal(gesehen[0].cache, 'no-store');
  assert.equal(gesehen[0].referrerPolicy, 'no-referrer');
  await assert.rejects(B.netzAbruf(holen)('DELETE', BASIS + 'x'), /methode/);
  assert.equal(gesehen.length, 1, 'Rot-Beweis: DELETE geht nicht hinaus');
  await assert.rejects(B.netzAbruf(async () => { throw new TypeError('Failed to fetch'); })('GET', BASIS + 'x'), { message: 'netz' }, 'die Meldung des Browsers wird zur Kennung');
});

test('[Austausch·Netz] bricht das Netz beim Senden des Dokuments ab, ist offen, ob es ankam; bricht es vorher ab, ging nichts hinaus', async () => {
  for (const [pfad, kennung, zahl] of [['/.well-known/smart-configuration', 'netz', 1], ['/register-client', 'netz', 2], ['/token', 'netz', 3], ['/DocumentReference', 'gesendet-unklar', 4]]) {
    const stelle = gegenstelle();
    let versuche = 0;
    const netz = B.netzAbruf(async (url, init) => {
      versuche++;
      if (new URL(url).pathname === pfad) throw new TypeError('Failed to fetch');
      const r = await stelle(init.method, url, init.headers, init.body);
      return { status: r.status, headers: new Map(Object.entries(r.kopf)), text: async () => r.koerper };
    });
    await assert.rejects(B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: netz }), { message: kennung }, pfad);
    assert.equal(versuche, zahl, pfad + ': kein zweiter Versuch');
  }
  // Die Stelle hat angenommen, nur ihre Antwort bricht beim Lesen ab.
  const stelle = gegenstelle();
  const halb = B.netzAbruf(async (url, init) => {
    const r = await stelle(init.method, url, init.headers, init.body);
    return { status: r.status, headers: new Map(), text: async () => { if (url.endsWith('/DocumentReference')) throw new TypeError('network error'); return r.koerper; } };
  });
  await assert.rejects(B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: halb }), { message: 'gesendet-unklar' });
  assert.equal(stelle.anfragen.length, 4);
});

test('[Austausch·Herkunft] (2) ein token_endpoint auf fremder Herkunft oder über http: Abbruch vor der Registrierung', async () => {
  for (const ep of ['https://anderswo.example/token', 'http://gegenstelle.example/token']) {
    const abruf = gegenstelle({ sk: { token_endpoint: ep } });
    await assert.rejects(B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf }), /adresse-(fremde-herkunft|nicht-https)/);
    assert.deepEqual(abruf.anfragen.map((a) => new URL(a.url).pathname), ['/.well-known/smart-configuration'], ep);
  }
  assert.throws(() => S.gleicheHerkunft('https://gegenstelle.example.boese.example/x', BASIS), /fremde-herkunft/);
  assert.equal(S.gleicheHerkunft(BASIS + 'token', BASIS), BASIS + 'token');
});

test('[Austausch·Ort] die Antwort nennt nur einen Pfad auf der Herkunft der Basis', async () => {
  const fremd = await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: gegenstelle({ location: 'https://anderswo.example/DocumentReference/1' }) });
  assert.equal(fremd.ort, null);
});

test('[Austausch·Modul] (3) die Gegenstelle wird neu geprüft: http, Zugangsdaten, Steuerzeichen, fremde Felder, Scope, Transport', () => {
  assert.equal(G.gegenstellePruefen(MODUL).basis, BASIS);
  const falsch = [
    [{ basis: 'http://gegenstelle.example/' }, /basis/], [{ basis: 'https://nutzer:pw@gegenstelle.example/' }, /basis/],
    [{ basis: 'https://gegenstelle.example/\n' }, /basis/], [{ basis: 'https://gegenstelle.example/?x=1' }, /basis/],
    [{ extra: 1 }, /feld/], [{ scope: 'system/*.rs' }, /scope/], [{ transport: 'kim' }, /transport/],
    [{ registrierung: 'https://anderswo.example/reg' }, /registrierung/], [{ registrierung: '../reg' }, /registrierung/],
    [{ dokumentarten: ['18842-5'] }, /arten/], [{ dokumentarten: [{ code: '18842-5', anzeige: 'x', profile: ['https://x.example/kein-profil'] }] }, /arten/], [{ anmeldung: 'passwort' }, /anmeldung/], [{ name: '<b>x</b>' }, /name/],
  ];
  for (const [aend, grund] of falsch) assert.throws(() => G.gegenstellePruefen(Object.assign({}, MODUL, aend)), grund, JSON.stringify(aend));
});

test('[Austausch·Anmeldung] (5) Registrierung nur mit neutralen Angaben, öffentlicher Schlüssel ohne d; Assertion mit frischem jti und 60 s', async () => {
  const abruf = gegenstelle();
  await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf });
  const reg = JSON.parse(abruf.anfragen[1].koerper);
  assert.deepEqual(Object.keys(reg).sort(), ['client_id', 'client_name', 'jwk', 'scopes']);
  assert.equal(reg.client_name, 'Vivodepot');
  assert.match(reg.client_id, /^vd-[0-9a-f]{24}$/);
  assert.equal(reg.jwk.d, undefined);
  assert.deepEqual(reg.scopes, ['system/DocumentReference.c']);
  const form = new URLSearchParams(abruf.anfragen[2].koerper);
  const inhalt = JSON.parse(Buffer.from(form.get('client_assertion').split('.')[1], 'base64url').toString('utf8'));
  assert.equal(inhalt.exp - inhalt.iat, 60);
  assert.equal(inhalt.aud, BASIS + 'token');
  const zweiter = gegenstelle();
  await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: zweiter });
  const inhalt2 = JSON.parse(Buffer.from(new URLSearchParams(zweiter.anfragen[2].koerper).get('client_assertion').split('.')[1], 'base64url').toString('utf8'));
  assert.notEqual(inhalt2.jti, inhalt.jti);
  assert.notEqual(JSON.parse(zweiter.anfragen[1].koerper).client_id, reg.client_id, 'je Sendung ein eigener Client');
});

test('[Austausch·Schlüssel] der private Schlüssel ist nicht exportierbar, die Signatur prüft gegen den öffentlichen', async () => {
  const s = await S.schluesselpaarErzeugen();
  assert.equal(s.privateKey.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('jwk', s.privateKey));
  const jws = await S.clientAssertionBauen({ privateKey: s.privateKey, kid: 'k', clientId: 'c', tokenEndpoint: BASIS + 'token' });
  const [k, i, sig] = jws.split('.');
  assert.equal(JSON.parse(Buffer.from(k, 'base64url').toString('utf8')).alg, 'ES384', 'Vorgabe ist ES384 (SMART App Launch 2.2.0)');
  const pub = await crypto.subtle.importKey('jwk', s.publicJwk, { name: 'ECDSA', namedCurve: 'P-384' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-384' }, pub, Buffer.from(sig, 'base64url'), Buffer.from(k + '.' + i)));
});

/* SMART App Launch 2.2.0 (client-confidential-asymmetric.html): der Client SHALL ES384 und RS384 können. Die Brücke nimmt ES384,
   wenn die Stelle es nennt, sonst ES256, wenn nur das genannt ist; sonst geht keine Registrierung hinaus. */
test('[Austausch·Verfahren] ES384 vor ES256; ohne eines von beiden keine Anfrage an die Registrierung', async () => {
  const kopfAlg = (abruf) => JSON.parse(Buffer.from(new URLSearchParams(abruf.anfragen[2].koerper).get('client_assertion').split('.')[0], 'base64url').toString('utf8')).alg;
  const beide = gegenstelle({ sk: { token_endpoint_auth_signing_alg_values_supported: ['ES256', 'ES384'] } });
  await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: beide });
  assert.equal(kopfAlg(beide), 'ES384');
  assert.equal(JSON.parse(beide.anfragen[1].koerper).jwk.crv, 'P-384');
  const nur256 = gegenstelle();
  await B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: nur256 });
  assert.equal(kopfAlg(nur256), 'ES256', 'eine Stelle mit nur ES256 (gemessen: Testserver) bleibt erreichbar');
  assert.equal(JSON.parse(nur256.anfragen[1].koerper).jwk.crv, 'P-256');
  const rsa = gegenstelle({ sk: { token_endpoint_auth_signing_alg_values_supported: ['RS384'] } });
  await assert.rejects(B.senden({ gegenstelle: MODUL, art: '18842-5', text: BRIEF, abruf: rsa }), /kein-verfahren/);
  assert.equal(rsa.anfragen.filter((x) => x.methode === 'POST').length, 0, 'keine Registrierung, kein Token');
  assert.equal(S.verfahrenWaehlen(['none', 'HS256']), null, 'Rot-Beweis: ein symmetrisches Verfahren wird nie gewählt');
});

function auftrag(ueber) {
  return Object.assign({ typ: 'vd-austausch-senden', fassung: 1, id: 'A'.repeat(22), bis: Date.now() + 60000, gegenstelle: MODUL, art: '18842-5',
    daten: new TextEncoder().encode(BRIEF).buffer }, ueber || {});
}
const HER = ['https://privat-de.vivodepot.org'];

test('[Austausch·Auftrag] ein gültiger Auftrag aus bekannter Herkunft wird angenommen', () => {
  const a = B.auftragPruefen(auftrag(), HER[0], HER, Date.now());
  assert.ok(a && a.bekannt);
  assert.equal(a.text, BRIEF);
  assert.ok(B.auftragPruefen(auftrag(), 'null', HER, Date.now()).bekannt === false, 'vom Stick: angenommen, mit Warnung');
});

test('[Austausch·Auftrag·Rot-Beweis] fremde Herkunft, fremdes Feld, abgelaufen, falsche id, kein ArrayBuffer, falsche Gegenstelle: verworfen', () => {
  const jetzt = Date.now();
  assert.equal(B.auftragPruefen(auftrag(), 'https://boese.example', HER, jetzt), null);
  for (const ueber of [{ extra: 1 }, { bis: jetzt - 1 }, { id: 'kurz' }, { daten: BRIEF }, { typ: 'vd-pod-ablegen' }, { fassung: 2 },
    { gegenstelle: Object.assign({}, MODUL, { basis: 'http://x.example/' }) }, { art: '11502-2' },
    { daten: new TextEncoder().encode('{"resourceType":"Bundle","type":"collection"}').buffer }]) {
    assert.equal(B.auftragPruefen(auftrag(ueber), HER[0], HER, jetzt), null, JSON.stringify(Object.keys(ueber)));
  }
});
