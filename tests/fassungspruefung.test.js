'use strict';
/* ═════════════════════════════════════════════════════════════════
   fassungspruefung.test.js — der Versions-Check der gehosteten Fassung (U2-ADR-097 §1, die eine Ausnahme; 09.12.2026)
   ─────────────────────────────────────────────────────────────────
   Die Fassungsdatei ist ein JWS (ES256), typ vivodepot/fassung, signiert von einer Ausgabestelle mit rolle fassung, deren
   Zertifikat unter dem Anker steht. Es gibt keinen zweiten Anker: Rezepte und Fassung signiert derselbe Schlüssel, die Trennung
   trägt allein rolle und typ (Entscheidung Krypto 09.12.2026). Der Service Worker holt nur Text, das Urteil fällt in der Seite.
   KEIN ECHTES SCHLÜSSELMATERIAL: Anker und Ausgabe-Schlüssel entstehen je Lauf frisch.
   Jede Probe trägt ihren Rot-Beweis (die Gegenprobe, an der sie anschlagen muss).
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { MessageChannel } = require('node:worker_threads');
const { ladeKern } = require('./load-kern.js');
const { webcrypto } = require('./load-issuer.js');
const { rezeptSignaturPruefen } = require('../tools/lib/rezept-signatur-pruefen.js');

const REPO = path.join(__dirname, '..');
const JETZT = new Date('2026-12-09T12:00:00Z');
const IAT = Math.floor(JETZT.getTime() / 1000) - 3600;
const TAG = 24 * 3600;
const QUELLE = 'https://fassung.example.org/vivodepot/fassung.jws';
const EIGENE = 'v1.0.1083';

const { V } = ladeKern();

async function paarEd() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  return { pub: { kty: 'OKP', crv: 'Ed25519', x: pub.x }, priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
async function paarEs() {
  const kp = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  return { pub: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y }, priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}

// Anker (EdDSA) → Ausgabestelle (ES256, wie die Secure Enclave) mit der genannten rolle.
async function kette({ rolle = 'fassung', kid } = {}) {
  const anker = await paarEd();
  const stelle = await paarEs();
  const credentialSubject = { anbieterId: 'vivodepot/ausgabestelle-probe', anbieterTyp: V.AUSGABESTELLE_ANBIETERTYP, publicKeyJwk: stelle.pub, rolle };
  const certJws = await V._signJWS({ issuer: 'did:web:vivodepot.de', issuanceDate: '2026-08-23T00:00:00Z', expirationDate: '2027-12-01T00:00:00Z', credentialSubject },
    await V._jwsImportSignKey(anker.priv), kid ? { kid } : {});
  return { anker, stelle, certJws };
}
async function fassungJws(k, x = {}, schluessel) {
  const nutzlast = { typ: V.FASSUNG_TYP, fassung: 'v1.0.1084', datum: '2026-12-08', sha256: 'a'.repeat(64), iat: IAT, exp: IAT + 30 * TAG,
    ausstellerZertifikatJws: k.certJws, ...x };
  return V._signJWS(nutzlast, await V._jwsImportSignKey((schluessel || k.stelle).priv), {});
}
const pruefen = (text, k, o = {}) => V.fassungJwsPruefen(text, { ankerJwk: k.anker.pub, jetzt: JETZT, eigeneFassung: EIGENE, ...o });

test('[Fassung·Kette] neuere Fassung → „neuer“, gleiche → „neueste“; Rot-Beweis: falsche Signatur → nicht prüfbar', async () => {
  const k = await kette();
  const r = await pruefen(await fassungJws(k), k);
  assert.deepEqual([r.ergebnis, r.fassung, r.datum], ['neuer', 'v1.0.1084', '2026-12-08']);
  assert.equal((await pruefen(await fassungJws(k, { fassung: EIGENE }), k)).ergebnis, 'neueste');
  const fremd = await paarEs();
  const rot = await pruefen(await fassungJws(k, {}, fremd), k);
  assert.deepEqual([rot.ergebnis, rot.grund], ['nicht-pruefbar', 'signatur']);
});

test('[Fassung·Trennung] gleicher Schlüssel, Rezept-Zertifikat: kryptografisch gültig und trotzdem abgewiesen (Krypto 09.12.)', async () => {
  const rezept = await kette({ rolle: 'rezept' });
  const r = await pruefen(await fassungJws(rezept), rezept);
  assert.deepEqual([r.ergebnis, r.grund], ['nicht-pruefbar', 'rolle']);
  // Rot-Beweis: dieselbe Nutzlast mit rolle fassung trägt.
  const fassung = await kette();
  assert.equal((await pruefen(await fassungJws(fassung), fassung)).ergebnis, 'neuer');
  // typ eines Rezepts unter einem Fassungs-Zertifikat: abgewiesen.
  const t = await pruefen(await fassungJws(fassung, { typ: 'vivodepot/rezept' }), fassung);
  assert.deepEqual([t.ergebnis, t.grund], ['nicht-pruefbar', 'typ']);
});

test('[Fassung·Trennung] der Rezept-Prüfer nimmt keine Fassung an, auch nicht unter einem Rezept-Zertifikat', async () => {
  const rezept = await kette({ rolle: 'rezept' });
  const bytes = Buffer.from('{"slug":"privat-de"}');
  const jws = await fassungJws(rezept, { slug: 'privat-de', rezeptPruefsumme: require('node:crypto').createHash('sha256').update(bytes).digest('hex') });
  const r = await rezeptSignaturPruefen('privat-de', { rezeptBytes: bytes, jwsText: jws, ankerJwk: rezept.anker.pub, jetzt: JETZT });
  assert.equal(r.gueltig, false);
  assert.match(r.grund, /anderen Typ/);
  // Rot-Beweis: mit typ vivodepot/rezept trägt dieselbe Signatur beim Rezept-Prüfer.
  const echt = await fassungJws(rezept, { typ: 'vivodepot/rezept', slug: 'privat-de', rezeptPruefsumme: require('node:crypto').createHash('sha256').update(bytes).digest('hex') });
  assert.equal((await rezeptSignaturPruefen('privat-de', { rezeptBytes: bytes, jwsText: echt, ankerJwk: rezept.anker.pub, jetzt: JETZT })).gueltig, true);
});

test('[Fassung·Einfrieren] exp höchstens iat + 90 Tage, abgelaufen nie „neueste“ (Zusatz a)', async () => {
  const k = await kette();
  assert.equal((await pruefen(await fassungJws(k, { exp: IAT + 90 * TAG }), k)).ergebnis, 'neuer', 'Rot-Beweis: genau 90 Tage tragen');
  assert.deepEqual(Object.values(await pruefen(await fassungJws(k, { exp: IAT + 90 * TAG + 1 }), k)).slice(0, 2), ['nicht-pruefbar', 'laufzeit']);
  const alt = await pruefen(await fassungJws(k, { fassung: EIGENE, iat: IAT - 40 * TAG, exp: IAT - 10 * TAG }), k);
  assert.equal(alt.ergebnis, 'nicht-pruefbar', 'eine abgelaufene, gültig signierte Datei heißt nie „neueste“');
});

test('[Fassung·Älter] eine signierte Fassung unter der eigenen heißt „nicht prüfbar“, nie „neueste“ (Zusatz b)', async () => {
  const k = await kette();
  const r = await pruefen(await fassungJws(k, { fassung: 'v1.0.1082' }), k);
  assert.deepEqual([r.ergebnis, r.grund], ['nicht-pruefbar', 'fassung-aelter']);
  assert.equal((await pruefen(await fassungJws(k, { fassung: 'v1.0.1083' }), k)).ergebnis, 'neueste', 'Rot-Beweis: gleich ist „neueste“');
  assert.equal((await pruefen(await fassungJws(k, { fassung: '1083' }), k)).grund, 'fassung', 'fremde Form');
  assert.equal((await pruefen(await fassungJws(k, { datum: undefined }), k)).grund, 'datum', 'ohne Datum');
});

test('[Fassung·Größe] über 4 KiB verworfen, nicht abgeschnitten (Zusatz c)', async () => {
  const k = await kette();
  const gross = await fassungJws(k, { auffuellung: 'x'.repeat(V.FASSUNG_MAX_BYTES) });
  assert.deepEqual([(await pruefen(gross, k)).ergebnis, (await pruefen(gross, k)).grund], ['nicht-pruefbar', 'zu-gross']);
  for (const leer of [null, '', 'kein.jws', 42]) assert.equal((await pruefen(leer, k)).ergebnis, 'nicht-pruefbar');
});

test('[Fassung·Anker] Weg über den Anker-Satz mit kid; Rot-Beweis: unbekannter kid', async () => {
  const k = await kette({ kid: 'anker-probe-1' });
  const satz = [{ kid: 'anker-probe-1', alg: 'EdDSA', jwk: k.anker.pub, gueltigAb: '2026-08-23', gueltigBis: null, nurPruefenBis: null }];
  const jws = await fassungJws(k);
  assert.equal((await V.fassungJwsPruefen(jws, { ankerSatz: satz, jetzt: JETZT, eigeneFassung: EIGENE })).ergebnis, 'neuer');
  const fremd = [{ ...satz[0], kid: 'anker-probe-2' }];
  assert.equal((await V.fassungJwsPruefen(jws, { ankerSatz: fremd, jetzt: JETZT, eigeneFassung: EIGENE })).grund, 'zertifikat');
  // Ohne Anker-Angabe gilt der Produkt-Anker; ein Probe-Zertifikat trägt dort nie.
  assert.equal((await V.fassungJwsPruefen(jws, { jetzt: JETZT, eigeneFassung: EIGENE })).ergebnis, 'nicht-pruefbar');
});

/* ── Der Service Worker: bestimmt die Quelle selbst aus der Startseite seines Ursprungs, holt genau eine Datei, gibt nur Text weiter ──
   Einwand Krypto 09.12. (HOCH, zwei Runden): die Nachricht trägt keine Adresse; die Quelle kommt aus der Bau-Region der
   Startseite, frisch vom eigenen Server — nie aus dem Cache, den jedes Skript der Seite beschreiben kann. */
const SW_TEXT = fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8');
const URSPRUNG = 'https://app.example.org';
const START = URSPRUNG + '/';
const startseite = (marke) => '<!DOCTYPE html><script>\n/* AB_WERK_BRANDING_PRODUKT:BEGIN */\nconst AB_WERK_BRANDING_PRODUKT = '
  + JSON.stringify(marke) + ';\n/* AB_WERK_BRANDING_PRODUKT:END */\n</script>' + '<p>Rest der Seite</p>'.repeat(50);
// fetchImpl bekommt nur die Abrufe AUSSER der Startseite; die Startseite beantwortet `seite` (Text) bzw. ihr Ruf landet in `startRufe`.
function swLaden(fetchImpl, { seite = startseite({ herkunft: 'vivodepot', fassungsquelle: QUELLE }), quelltext = SW_TEXT, cacheSeite = null, startRufe = [] } = {}) {
  const lauscher = {};
  const self = { addEventListener: (n, f) => { lauscher[n] = f; }, location: { origin: URSPRUNG, href: URSPRUNG + '/sw.js' }, registration: { scope: START }, skipWaiting: () => {} };
  const caches = { open: async () => ({ match: async (u) => (cacheSeite != null && (u === './' || u === './vivodepot.html')) ? { ok: true, text: async () => cacheSeite } : undefined }) };
  const fetch = async (u, o) => {
    if (u === START) { startRufe.push([u, o]); return seite == null ? { ok: false } : { ok: true, text: async () => seite }; }
    return fetchImpl(u, o);
  };
  vm.runInNewContext(quelltext, { self, fetch, URL, TextDecoder, AbortController, setTimeout, clearTimeout, Promise, console, caches });
  // Absenderin ist die Startseite der Schale (K-10: der Worker nimmt FASSUNG_PRUEFEN nur von einer Seite der Schale an).
  return async (daten = { type: 'FASSUNG_PRUEFEN' }, quelle = { type: 'window', url: START }) => {
    const post = [];
    let warten = Promise.resolve();
    // Die Antwort entsteht im vm-Kontext (eigener Object-Prototyp); kopiert, damit der strikte Vergleich den Inhalt prüft, nicht die Herkunft.
    lauscher.message({ data: daten, source: quelle, ports: [{ postMessage: (m) => post.push(JSON.parse(JSON.stringify(m))) }], waitUntil: (p) => { warten = p; } });
    await warten;
    return post;
  };
}
const antwortMit = (text, kopf = {}) => ({ ok: true, headers: { get: (n) => kopf[n.toLowerCase()] ?? null }, arrayBuffer: async () => new TextEncoder().encode(text).buffer });
const stromMit = (stuecke, gelesen) => ({ ok: true, headers: { get: () => null },
  arrayBuffer: async () => { throw new Error('nie ganz lesen'); },
  body: { getReader: () => { let i = 0; return { read: async () => { if (i >= stuecke.length) return { done: true }; gelesen.n++; return { done: false, value: new TextEncoder().encode(stuecke[i++]) }; }, cancel: async () => { gelesen.abgebrochen = true; } }; } } });

test('[Fassung·Dienst] Quelle aus der eigenen Schale; Abruf ohne Anmeldedaten, Referrer, Ablage und Weiterleitung; nur Text zurück', async () => {
  const rufe = [];
  const holen = swLaden(async (u, o) => { rufe.push([u, o]); return antwortMit('a.b.c'); });
  assert.deepEqual(await holen(), [{ ok: true, text: 'a.b.c' }]);
  const o = rufe[0][1];
  assert.deepEqual([rufe[0][0], o.method, o.credentials, o.referrerPolicy, o.cache, o.redirect], [QUELLE, 'GET', 'omit', 'no-referrer', 'no-store', 'error']);
  // Die Startseite: eigener Ursprung, frisch, ohne Weiterleitung.
  const start = [];
  await swLaden(async () => antwortMit('a.b.c'), { startRufe: start })();
  assert.deepEqual(start.map(([u, s]) => [u, s.cache, s.redirect, s.credentials]), [[START, 'no-store', 'error', 'same-origin']]);
});

test('[Fassung·Dienst·Cache] ein gefälschter Cache-Eintrag der Startseite löst keinen fremden Abruf aus (Krypto 09.12., zweite Runde); Rot-Beweis: Lesen aus dem Cache', async () => {
  const fremd = 'https://fremd.example/Daten-der-Person/f.jws';
  const gefaelscht = startseite({ herkunft: 'vivodepot', fassungsquelle: fremd });
  const rufe = [];
  await swLaden(async (u) => { rufe.push(u); return antwortMit('x'); }, { cacheSeite: gefaelscht })();
  assert.deepEqual(rufe, [QUELLE], 'geholt wird die Quelle der Startseite vom Server, nie die aus dem Cache');
  // Server ohne Startseite (offline, Fehler): kein Abruf, auch mit gefälschtem Cache.
  const leer = [];
  assert.deepEqual(await swLaden(async (u) => { leer.push(u); return antwortMit('x'); }, { cacheSeite: gefaelscht, seite: null })(), [{ ok: false }]);
  assert.deepEqual(leer, []);
  // Rot-Beweis: die Fassung, die die Startseite aus dem Cache las, holte die fremde Adresse.
  const ausCache = SW_TEXT.replace(/const r = await fetch\(seiteUrl\.href, \{[^}]*\}\);/, "const r = await (await caches.open(CACHE)).match('./');");
  assert.notEqual(ausCache, SW_TEXT);
  const rot = [];
  await swLaden(async (u) => { rot.push(u); return antwortMit('x'); }, { quelltext: ausCache, cacheSeite: gefaelscht })();
  assert.deepEqual(rot, [fremd]);
});

test('[Fassung·Dienst·Adresse] eine Adresse in der Nachricht wird nie geholt (Einwand Krypto 09.12.); Rot-Beweis: Worker, der sie nähme', async () => {
  const fremd = 'https://fremd.example/?d=Daten-der-Person';
  const rufe = [];
  const holen = swLaden(async (u) => { rufe.push(u); return antwortMit('a.b.c'); });
  // Die Adresse trägt in einem Lauf keine Abfrage: eine mit „?“ hielte schon die https-Prüfung in fassungHolen auf; Haupt- und Rot-Fall prüfen dieselbe Eingabe.
  const fremdOhneAbfrage = 'https://fremd.example/daten-der-person';
  for (const adresse of [fremd, fremdOhneAbfrage]) {
    rufe.length = 0;
    await holen({ type: 'FASSUNG_PRUEFEN', adresse });
    assert.deepEqual(rufe, [QUELLE], 'geholt wird nur die Quelle der Startseite, nie die Adresse der Nachricht: ' + adresse);
  }
  // Ohne Quelle in der Startseite: auch mit Adresse in der Nachricht kein Abruf.
  const leer = [];
  const ohne = swLaden(async (u) => { leer.push(u); return antwortMit('x'); }, { seite: startseite({ herkunft: 'vivodepot' }) });
  assert.deepEqual(await ohne({ type: 'FASSUNG_PRUEFEN', adresse: fremd }), [{ ok: false }]);
  assert.deepEqual(leer, []);
  // Rot-Beweis: ein Worker, der die Adresse aus der Nachricht nähme, holte die fremde Adresse; die Probe oben schlüge an.
  const nehmend = SW_TEXT.replace('const quelle = await fassungsquelleAusStartseite();', 'const quelle = adresseDerNachricht;')
    .replace('e.waitUntil(fassungHolen(e.ports[0]))', 'e.waitUntil((adresseDerNachricht = e.data.adresse, fassungHolen(e.ports[0])))')
    .replace("'use strict';", "'use strict';\nlet adresseDerNachricht = null;");
  assert.notEqual(nehmend, SW_TEXT);
  const rot = [];
  await swLaden(async (u) => { rot.push(u); return antwortMit('x'); }, { quelltext: nehmend })({ type: 'FASSUNG_PRUEFEN', adresse: fremdOhneAbfrage });
  assert.deepEqual(rot, [fremdOhneAbfrage], 'Rot-Beweis: ohne die Bindung an die Schale ginge die fremde Adresse hinaus');
});

test('[Fassung·Dienst·Form] feste Form der Quelle: https, kein ?, kein #, keine Anmeldedaten; Rot-Beweis: ohne Formprüfung', async () => {
  const schlecht = ['https://fassung.example.org/f.jws?d=Daten', 'https://fassung.example.org/f.jws#d', 'http://fassung.example.org/f.jws',
    'https://a:b@fassung.example.org/f.jws', 'https://Fassung.example.org/f.jws', 'https://fassung.example.org', 'kein url', 42];
  for (const q of schlecht) {
    const rufe = [];
    const holen = swLaden(async (u) => { rufe.push(u); return antwortMit('x'); }, { seite: startseite({ herkunft: 'vivodepot', fassungsquelle: q }) });
    assert.deepEqual(await holen(), [{ ok: false }], String(q));
    assert.deepEqual(rufe, [], 'kein Abruf: ' + q);
    assert.equal(V._fassungsquelleForm(q), null, 'die Seite verwirft dieselbe Form: ' + q);
  }
  assert.equal(V._fassungsquelleForm(QUELLE), QUELLE);
  // Rot-Beweis: ohne die Formprüfung ginge die Abfrage mit Daten hinaus.
  const ohneForm = SW_TEXT.replace('? fassungsquelleForm(marke.fassungsquelle) : null', '? marke.fassungsquelle : null')
    .replace('if (url.protocol !== \'https:\' || url.username || url.password || url.search || url.hash) return antwort(false);', '');
  assert.notEqual(ohneForm, SW_TEXT);
  const rot = [];
  await swLaden(async (u) => { rot.push(u); return antwortMit('x'); }, { quelltext: ohneForm, seite: startseite({ fassungsquelle: schlecht[0] }) })();
  assert.deepEqual(rot, [schlecht[0]]);
  // Kaputte Bau-Region, keine Startseite vom Server: kein Abruf.
  for (const seite of [null, '<html>ohne Region</html>', '/* AB_WERK_BRANDING_PRODUKT:BEGIN */\nconst AB_WERK_BRANDING_PRODUKT = {kaputt;\n/* AB_WERK_BRANDING_PRODUKT:END */']) {
    const rufe = [];
    assert.deepEqual(await swLaden(async (u) => { rufe.push(u); return antwortMit('x'); }, { seite })(), [{ ok: false }]);
    assert.deepEqual(rufe, []);
  }
});

test('[Fassung·Dienst] über 4 KiB verworfen, nicht abgeschnitten, beim Lesen abgebrochen; Fehler und Nicht-OK ergeben ok:false', async () => {
  const gross = 'x'.repeat(4097);
  assert.deepEqual(await swLaden(async () => antwortMit(gross))(), [{ ok: false }]);
  assert.deepEqual(await swLaden(async () => antwortMit('x', { 'content-length': '5000' }))(), [{ ok: false }]);
  assert.deepEqual(await swLaden(async () => antwortMit('x'.repeat(4096)))(), [{ ok: true, text: 'x'.repeat(4096) }], 'Rot-Beweis: genau 4 KiB tragen');
  // Stückweise: bei Überlauf abgebrochen, der Rest wird nicht mehr gelesen.
  const g = { n: 0 };
  assert.deepEqual(await swLaden(async () => stromMit(['x'.repeat(3000), 'x'.repeat(3000), 'x'.repeat(3000)], g))(), [{ ok: false }]);
  assert.deepEqual([g.n, g.abgebrochen], [2, true]);
  const k = { n: 0 };
  assert.deepEqual(await swLaden(async () => stromMit(['ab', 'c'], k))(), [{ ok: true, text: 'abc' }]);
  assert.deepEqual(await swLaden(async () => ({ ok: false }))(), [{ ok: false }]);
  assert.deepEqual(await swLaden(async () => { throw new Error('netz'); })(), [{ ok: false }]);
});

/* ── Die Seite: Knopf nur gehostet und nur mit Fassungsquelle der Marke ── */
const MARKE = { modulTyp: 'branding', moduleVersion: 1, herkunft: 'vivodepot', name: 'Vivodepot', domain: 'vivodepot.de', fassungsquelle: QUELLE };
function gehostet(text, extra) {
  const gesendet = [];
  return {
    gesendet,
    opts: {
      MessageChannel,
      navigator: { serviceWorker: {
        register: async () => ({}), getRegistration: async () => null,
        controller: { postMessage: (m, ports) => { gesendet.push(m); ports[0].postMessage(text === null ? { ok: false } : { ok: true, text }); } },
      } },
      location: { protocol: 'https:', href: 'https://app.example.org/privat/' },
      ...extra,
    },
  };
}

test('[Fassung·Knopf] erscheint nur gehostet mit Fassungsquelle; Rot-Beweis: ohne Quelle, auf file://', () => {
  const mit = ladeKern({ ...gehostet('').opts, brandingProdukt: MARKE });
  assert.equal(mit.V._markeFassungsquelle(), QUELLE);
  assert.ok(mit.V.einstellungenHTML().includes('id="einst-fassung-pruefen"'));
  const ohne = ladeKern(gehostet('').opts);
  assert.equal(ohne.V._markeFassungsquelle(), null, 'der Kern trägt keine Adresse');
  assert.ok(!ohne.V.einstellungenHTML().includes('id="einst-fassung-pruefen"'));
  const datei = ladeKern({ ...gehostet('').opts, brandingProdukt: MARKE, location: { protocol: 'file:', href: 'file:///x/vivodepot.html' } });
  assert.ok(!datei.V.einstellungenHTML().includes('id="einst-fassung-pruefen"'), 'die Datei-Fassung hat keinen Check');
});

test('[Fassung·Knopf] der Klick schickt keine Adresse und meldet das Urteil der Seite', async () => {
  const k = await kette();
  // Ein Probe-Zertifikat trägt nie am Produkt-Anker: der Klick meldet darum „nicht prüfbar“, nie „neueste“.
  const g = gehostet(await fassungJws(k));
  const { V: W } = ladeKern({ ...g.opts, brandingProdukt: MARKE });
  const rufe = [];
  W.ui.toast = (text, art) => rufe.push(text);
  await W._fassungPruefen();
  assert.deepEqual(g.gesendet, [{ type: 'FASSUNG_PRUEFEN' }], 'nur die Art, keine Adresse, keine Daten (Einwand Krypto 09.12.)');
  assert.equal(rufe[rufe.length - 1], W.STRINGS.einstFassungNichtPruefbar);
  // Rot-Beweis: kein Text vom Dienst → ebenso „nicht prüfbar“, kein Wurf.
  const leer = gehostet(null);
  const { V: L } = ladeKern({ ...leer.opts, brandingProdukt: MARKE });
  const r2 = [];
  L.ui.toast = (text) => r2.push(text);
  await assert.doesNotReject(() => L._fassungPruefen());
  assert.equal(r2[r2.length - 1], L.STRINGS.einstFassungNichtPruefbar);
});

test('[Fassung·Marke] fassungsquelle: feste Form, sonst verworfen; Rot-Beweis: http, Abfrage', () => {
  const ok = V.brandingModulPruefen({ moduleVersion: 1, herkunft: 'probe', fassungsquelle: QUELLE });
  assert.equal(ok.gueltig, true);
  assert.equal(ok.branding.fassungsquelle, QUELLE);
  const rot = V.brandingModulPruefen({ moduleVersion: 1, herkunft: 'probe', farbePrimaer: '#4F6539', fassungsquelle: 'http://x.example.org/f' });
  assert.equal(rot.branding.fassungsquelle, null);
  assert.ok(rot.verworfene.some((v) => v.schluessel === 'fassungsquelle'));
  const abfrage = V.brandingModulPruefen({ moduleVersion: 1, herkunft: 'probe', farbePrimaer: '#4F6539', fassungsquelle: QUELLE + '?d=x' });
  assert.equal(abfrage.branding.fassungsquelle, null, 'eine Abfrage in der Quelle wird verworfen');
});

test('[Fassung·Kern] die Kern-CSP bleibt bei connect-src \'none\'; der Kern ruft nichts selbst ab', () => {
  const html = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const csp = /<meta http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  assert.ok(csp && /connect-src 'none'/.test(csp[1]), 'connect-src none in der Kern-CSP');
  const koerper = html.slice(html.indexOf('async function _fassungAusDienstHolen'), html.indexOf('serviceWorkerRegistrieren();', html.indexOf('async function _fassungAusDienstHolen')));
  assert.ok(koerper.length > 100);
  assert.doesNotMatch(koerper, /\bfetch\s*\(/, 'der Abruf liegt im Service Worker');
});

/* ── Z1 des Zusicherungs-Scanners sieht sw.js nicht. Darum hier: sw.js ruft außer dem eigenen Host nur
   die eine Fassungsquelle ab. Genau drei Abrufe stehen im Worker, jeder an seiner Stelle: der Schalen-Abruf `fetch(req)` hinter
   der Sperre fremder Herkünfte, der Startseiten-Abruf hinter der Prüfung auf den eigenen Ursprung, und `fetch(url.href, …)` in
   fassungHolen hinter der Formprüfung. Ein weiterer oder ein verschobener Abruf schlägt an, ebenso eine Adresse aus der Nachricht. */
function swAbrufeVerstoesse(text) {
  const ohneKommentare = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const v = [];
  const treffer = [...ohneKommentare.matchAll(/\b(fetch|importScripts|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/g)];
  if (treffer.length !== 3) v.push('Abrufe im Worker: ' + treffer.length + ' statt 3');
  if (/e\.data\.adresse|adresse\s*[:,)]/.test(ohneKommentare) || !ohneKommentare.includes('e.waitUntil(fassungHolen(e.ports[0]))')) v.push('die Nachricht reicht eine Adresse an den Abruf');
  const handler = ohneKommentare.slice(ohneKommentare.indexOf("addEventListener('fetch'"));
  const sperre = handler.indexOf('if (url.origin !== self.location.origin) return;');
  const schale = handler.indexOf('await fetch(req)');
  if (sperre < 0 || schale < 0 || schale < sperre) v.push('Schalen-Abruf nicht hinter der Sperre fremder Herkünfte');
  const start = ohneKommentare.slice(ohneKommentare.indexOf('async function fassungsquelleAusStartseite'));
  const eigen = start.indexOf('if (seiteUrl.origin !== self.location.origin) return null;');
  const startAbruf = start.indexOf('await fetch(seiteUrl.href,');
  if (eigen < 0 || startAbruf < 0 || startAbruf < eigen) v.push('Startseiten-Abruf nicht hinter der Prüfung auf den eigenen Ursprung');
  const holen = ohneKommentare.slice(ohneKommentare.indexOf('async function fassungHolen'));
  const https = holen.indexOf("if (url.protocol !== 'https:'");
  const abruf = holen.indexOf('await fetch(url.href,');
  if (https < 0 || abruf < 0 || abruf < https) v.push('Fassungs-Abruf nicht hinter der https-Prüfung');
  return v;
}

/* K-10 (Kryptogutachten, 14.12.2026): den Abruf am CSP der Seite vorbei löst nur eine Seite der Schale aus — wie SKIP_WAITING.
   Eine andere App im selben Ursprung, ein Worker oder eine Nachricht ohne Absenderin bekommt keine Antwort, und es gibt keinen Abruf. */
test('[Fassung·Dienst·Schale] nur eine Seite der Schale löst den Abruf aus; Rot-Beweis: ohne Bindung holt jede Absenderin', async () => {
  const rufe = [];
  const startRufe = [];
  const holen = swLaden(async (u, o) => { rufe.push(u); return antwortMit('a.b.c'); }, { startRufe });
  assert.deepEqual(await holen(undefined, { type: 'window', url: URSPRUNG + '/vivodepot.html?x=1#y' }), [{ ok: true, text: 'a.b.c' }], 'Schale mit Anhang');
  rufe.length = 0; startRufe.length = 0;
  const fremd = [['andere App', { type: 'window', url: URSPRUNG + '/vivodepot-lesen.html' }], ['Worker', { type: 'worker', url: START }],
    ['fremder Ursprung', { type: 'window', url: 'https://fremd.example.org/' }], ['ohne Absenderin', null]];
  for (const [name, quelle] of fremd) assert.deepEqual(await holen(undefined, quelle), [], name);
  assert.deepEqual([rufe.length, startRufe.length], [0, 0], 'kein Abruf ohne Seite der Schale');
  const ohneBindung = SW_TEXT.replace(' && istSchalenSeite(e.source)) e.waitUntil(fassungHolen', ') e.waitUntil(fassungHolen');
  assert.notEqual(ohneBindung, SW_TEXT, 'Vorbedingung: die Bindung steht genau so im Worker');
  assert.deepEqual(await swLaden(async () => antwortMit('a.b.c'), { quelltext: ohneBindung })(undefined, { type: 'window', url: URSPRUNG + '/vivodepot-lesen.html' }),
    [{ ok: true, text: 'a.b.c' }], 'die Mutation trägt den Fehler');
});

test('[Fassung·Dienst·Abrufe] sw.js ruft außer dem eigenen Host nur die Fassungsquelle ab; Rot-Beweis: weiterer oder verschobener Abruf', () => {
  const sw = fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8');
  assert.deepEqual(swAbrufeVerstoesse(sw), []);
  const dritter = sw.replace("self.addEventListener('activate'", "fetch('https://fremd.example.org/x');\nself.addEventListener('activate'");
  assert.ok(swAbrufeVerstoesse(dritter).some((x) => /4 statt 3/.test(x)), 'weiterer Abruf');
  const ohneEigen = sw.replace('if (seiteUrl.origin !== self.location.origin) return null;', '');
  assert.ok(swAbrufeVerstoesse(ohneEigen).some((x) => /Ursprung/.test(x)), 'Ursprungs-Prüfung entfernt');
  const ohneSperre = sw.replace('if (url.origin !== self.location.origin) return;', '');
  assert.ok(swAbrufeVerstoesse(ohneSperre).some((x) => /Sperre/.test(x)), 'Sperre entfernt');
  const ohneHttps = sw.replace("if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return antwort(false);", '');
  assert.ok(swAbrufeVerstoesse(ohneHttps).some((x) => /https/.test(x)), 'https-Prüfung entfernt');
  const mitAdresse = sw.replace('e.waitUntil(fassungHolen(e.ports[0]))', 'e.waitUntil(fassungHolen(e.ports[0], e.data.adresse))');
  assert.ok(swAbrufeVerstoesse(mitAdresse).some((x) => /Adresse/.test(x)), 'Adresse aus der Nachricht');
  const importiert = sw.replace("self.addEventListener('activate'", "importScripts('https://fremd.example.org/x.js');\nself.addEventListener('activate'");
  assert.ok(swAbrufeVerstoesse(importiert).length > 0, 'importScripts');
});
