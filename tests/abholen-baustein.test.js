'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Test — Abholseite (Abhol-Baustein EU Health Data API, Patient Access)
   ────────────────────────────────────────────────────────────────────────
   WAS DIESE PROBE HÄLT, je Schritt mit Rot-Beweis an einer veränderten Kopie im Speicher:
     1. Anmeldung (abholen/smart-patient.js): PKCE nur S256, Challenge = SHA-256 des Verifiers, Verifier 43 Zeichen aus
        getRandomValues, aud = Basis; ohne S256 bei der Einrichtung, mit offline_access im Scope oder über http kein Weiter.
     2. Rücksprung: falscher oder doppelter state scheitert, der Vorgang ist danach aus sessionStorage fort; ein ungefragtes
        refresh_token wird nicht übernommen, kein Token in sessionStorage.
     3. Abruf: nur GET, das Token geht nur an Adressen unter der Basis.
     4. Abholen (abholen/abholen-daten.js): Folgeseiten, nicht angebotene Abfragen, Abbruch bei 429, Dokument-Bundle aus MHD,
        höchstens 60 Abrufe je Minute.
     5. Ergebnis: die Sammlung liest der Kern über den FHIR-IPS-Import (A5) ein, mit der Einrichtung als Quelle.
     6. Rand der Seiten: abholen.html nur feste Einrichtungen, abholen-andere-adresse.html nur die freie Adresse (je eigene CSP,
        Rücksprung nur im eigenen Weg); kein Inline-Skript, kein localStorage, keine Cookies, keine IndexedDB.
     7. Module: jede Sprachdatei hat dieselben Schlüssel wie de.json, jede Gegenstellen-Datei die Pflichtfelder, mit fester Basis auch hosts (Quelle der connect-src).
     8. Der Kern bleibt unberührt: connect-src 'none', kein Verweis auf abholen/.
   Die Seite läuft in einem vm-Kontext mit WebCrypto aus Node; fetch, sessionStorage, location und history sind gestellt.
   Kein Netz.
   ════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto, createHash } = require('node:crypto');

const W = path.join(__dirname, '..');
// Die Abholseite, wie sie ausgeliefert wird: Name der Marke, Stilblatt und Icon setzt der Fertigungsschritt ein.
const FERTIG = require('../tools/lib/seiten-fertigen.js').fertigerOrdner('abholen');
const lesen = (d) => fs.readFileSync(d.startsWith('abholen/') ? path.join(FERTIG, d.slice(8)) : path.join(W, d), 'utf8');
const KONFIG = lesen('abholen/konfiguration.js');
const ANMELDUNG = lesen('abholen/smart-patient.js');
const DATEN = lesen('abholen/abholen-daten.js');
const BASIS = 'https://einrichtung.example/fhir';
const AUTH = 'https://einrichtung.example/auth';
const KONF = {
  authorization_endpoint: AUTH + '/authorize',
  token_endpoint: AUTH + '/token',
  code_challenge_methods_supported: ['S256'],
  capabilities: ['launch-standalone', 'client-public', 'context-standalone-patient']
};
const b64u = (b) => Buffer.from(b).toString('base64url');

function speicher() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function antwort(status, koerper) {
  return { status, ok: status >= 200 && status < 300, json: async () => koerper };
}

/* Kontext mit gestellter Einrichtung. `konf` und `token` lassen sich je Probe ändern. */
function kontext(quelle, opt = {}) {
  const aufrufe = [];
  const ss = speicher();
  const ort = { origin: 'https://abholen.vivodepot.example', pathname: '/abholen.html', search: '', ziel: null };
  const ctx = {
    console, URL, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, Uint8Array, Promise, JSON, Date, Math, Number, String, Error, Object, Array,
    crypto: webcrypto, sessionStorage: ss,
    location: { get origin() { return ort.origin; }, get pathname() { return ort.pathname; }, get search() { return ort.search; }, assign: (u) => { ort.ziel = u; } },
    history: { replaceState: () => { ort.search = ''; } },
    fetch: async (url, init = {}) => {
      aufrufe.push({ url: String(url), init });
      if (String(url) === BASIS + '/.well-known/smart-configuration') return antwort(200, opt.konf || KONF);
      if (String(url) === KONF.token_endpoint) return antwort(200, opt.token || { access_token: 'zugang-1', token_type: 'Bearer', expires_in: 600, patient: 'p1', scope: 'launch/patient patient/*.rs', refresh_token: 'nie-behalten' });
      return antwort(200, { resourceType: 'Patient', id: 'p1' });
    }
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(KONFIG, ctx);
  vm.runInContext(quelle, ctx);
  return { ctx, A: ctx.vdAbholenAnmeldung, aufrufe, ss, ort };
}
const GEGENSTELLE = { basis: BASIS + '/', client_id: 'vivodepot-abholen', scope: 'launch/patient patient/*.rs' };

async function angemeldet(quelle = ANMELDUNG, opt) {
  const k = kontext(quelle, opt);
  await k.A.anmelden(GEGENSTELLE);
  const v = JSON.parse(k.ss.getItem('vd-abholen-vorgang'));
  k.ort.search = '?code=c-1&state=' + encodeURIComponent(v.state);
  const s = await k.A.ruecksprungVerarbeiten();
  return Object.assign(k, { s, v });
}

test('[Abholen·PKCE] Weiterleitung mit S256, Challenge aus dem Verifier, aud = Basis', async () => {
  const k = kontext(ANMELDUNG);
  await k.A.anmelden(GEGENSTELLE);
  const u = new URL(k.ort.ziel);
  const v = JSON.parse(k.ss.getItem('vd-abholen-vorgang'));
  assert.equal(u.origin + u.pathname, KONF.authorization_endpoint);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('code_challenge'), b64u(createHash('sha256').update(v.verifier).digest()));
  assert.equal(v.verifier.length, 43);
  assert.equal(u.searchParams.get('aud'), BASIS);
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('client_id'), 'vivodepot-abholen');
  assert.ok(!/plain/.test(ANMELDUNG.replace(/\/\*[\s\S]*?\*\//g, '')), 'kein plain im Code');
});

test('[Abholen·PKCE] ohne S256, mit offline_access oder über http kein Weiter', async () => {
  const ohne = kontext(ANMELDUNG, { konf: Object.assign({}, KONF, { code_challenge_methods_supported: ['plain'] }) });
  await assert.rejects(() => ohne.A.anmelden(GEGENSTELLE), /pkce-s256-fehlt/);
  const leer = kontext(ANMELDUNG, { konf: Object.assign({}, KONF, { code_challenge_methods_supported: undefined }) });
  await assert.rejects(() => leer.A.anmelden(GEGENSTELLE), /pkce-s256-fehlt/);
  const k = kontext(ANMELDUNG);
  await assert.rejects(() => k.A.anmelden(Object.assign({}, GEGENSTELLE, { scope: 'launch/patient patient/*.rs offline_access' })), /scope-erneuerung/);
  await assert.rejects(() => k.A.anmelden(Object.assign({}, GEGENSTELLE, { basis: 'http://einrichtung.example/fhir' })), /basis-nicht-https/);
  assert.equal(k.ort.ziel, null, 'keine Weiterleitung');
});

test('[Abholen·PKCE·Rot-Beweis] ohne die S256-Prüfung geht eine Einrichtung ohne S256 durch', async () => {
  const kopie = ANMELDUNG.replace("if (!Array.isArray(m) || m.indexOf('S256') < 0) throw new Error('pkce-s256-fehlt');", '');
  assert.notEqual(kopie, ANMELDUNG);
  const k = kontext(kopie, { konf: Object.assign({}, KONF, { code_challenge_methods_supported: ['plain'] }) });
  await k.A.anmelden(GEGENSTELLE);
  assert.ok(k.ort.ziel, 'die veränderte Kopie leitet weiter');
});

test('[Abholen·Rücksprung] guter Rücksprung: Patient gesetzt, Verifier geschickt, kein Erneuerungs-Token, Vorgang fort', async () => {
  const k = await angemeldet();
  assert.deepEqual({ ...k.s }, { basis: BASIS, patient: 'p1' });
  const tok = k.aufrufe.find((a) => a.url === KONF.token_endpoint);
  const felder = new URLSearchParams(tok.init.body);
  assert.equal(tok.init.method, 'POST');
  assert.equal(felder.get('code_verifier'), k.v.verifier);
  assert.equal(felder.get('grant_type'), 'authorization_code');
  assert.equal(k.ss.m.size, 0, 'nichts mehr in sessionStorage');
  assert.ok(!JSON.stringify({ ...k.A.sitzung() }).includes('zugang-1'), 'sitzung() gibt kein Token heraus');
  assert.ok(!/refresh_token/.test(ANMELDUNG.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'kein refresh_token im Code');
});

test('[Abholen·Rücksprung] falscher state und zweite Verwendung scheitern', async () => {
  const k = kontext(ANMELDUNG);
  await k.A.anmelden(GEGENSTELLE);
  k.ort.search = '?code=c-1&state=falsch';
  await assert.rejects(() => k.A.ruecksprungVerarbeiten(), /state-abweichend/);
  assert.equal(k.ss.m.size, 0, 'der Vorgang ist auch nach dem Scheitern fort');
  k.ort.search = '?code=c-1&state=falsch';
  await assert.rejects(() => k.A.ruecksprungVerarbeiten(), /kein-anmeldevorgang/);
  assert.ok(!k.aufrufe.some((a) => a.url === KONF.token_endpoint), 'kein Token geholt');
});

test('[Abholen·Rücksprung·Rot-Beweis] ohne die state-Prüfung geht ein fremder Rücksprung durch', async () => {
  const kopie = ANMELDUNG.replace("if (q.get('state') !== p.state) throw new Error('state-abweichend');", '');
  assert.notEqual(kopie, ANMELDUNG);
  const k = kontext(kopie);
  await k.A.anmelden(GEGENSTELLE);
  k.ort.search = '?code=c-1&state=falsch';
  assert.ok(await k.A.ruecksprungVerarbeiten());
});

test('[Abholen·Abruf] nur GET, Token nur unter der Basis', async () => {
  const k = await angemeldet();
  const vorher = k.aufrufe.length;
  await k.A.abruf('Patient/p1');
  await k.A.abruf(BASIS + '/Observation?patient=p1&_page=2');
  const neu = k.aufrufe.slice(vorher);
  assert.equal(neu.length, 2);
  for (const a of neu) {
    assert.equal(a.init.method, undefined, 'GET');
    assert.equal(a.init.body, undefined);
    assert.ok(a.url.startsWith(BASIS + '/'));
    assert.equal(a.init.headers.Authorization, 'Bearer zugang-1');
  }
  await assert.rejects(() => k.A.abruf('https://fremd.example/fhir/Patient/p1'), /fremde-adresse/);
  await assert.rejects(() => k.A.abruf('https://einrichtung.example/anderes/Patient/p1'), /fremde-adresse/);
  await assert.rejects(() => k.A.abruf('https://einrichtung.example/fhir-nebenan/Patient/p1'), /fremde-adresse/);
  assert.equal(k.aufrufe.length, vorher + 2, 'kein Aufruf an eine fremde Adresse');
  k.A.abmelden();
  await assert.rejects(() => k.A.abruf('Patient/p1'), /nicht-angemeldet/);
});

test('[Abholen·Abruf·Rot-Beweis] ohne die Basis-Prüfung ginge das Token an eine fremde Adresse', async () => {
  const kopie = ANMELDUNG.replace("if (u.origin !== b.origin || u.pathname.indexOf(b.pathname) !== 0) throw new Error('fremde-adresse');", '');
  assert.notEqual(kopie, ANMELDUNG);
  const k = await angemeldet(kopie);
  await k.A.abruf('https://fremd.example/fhir/Patient/p1');
  assert.equal(k.aufrufe.at(-1).init.headers.Authorization, 'Bearer zugang-1');
});

test('[Abholen·Weiterleitung] abruf folgt keiner Weiterleitung: eine 30x-Antwort ergibt einen Fehler, keinen Abruf', async () => {
  const k = await angemeldet();
  const geholt = [];
  k.ctx.fetch = async (url, init = {}) => {
    if (init.redirect === 'error') throw new TypeError('Failed to fetch: redirect');
    geholt.push('https://fremd.example/fhir/Patient/p1');   // so folgte ein Browser der Weiterleitung
    return antwort(200, { resourceType: 'Patient', id: 'fremd' });
  };
  await assert.rejects(() => k.A.abruf('Patient/p1'), /redirect/);
  assert.deepEqual(geholt, [], 'nichts von einem fremden Ursprung geholt');
});

test('[Abholen·Weiterleitung·Rot-Beweis] ohne redirect error folgte der Abruf der Weiterleitung', async () => {
  const kopie = ANMELDUNG.replace("redirect: 'error', ", '');
  assert.notEqual(kopie, ANMELDUNG);
  const k = await angemeldet(kopie);
  k.ctx.fetch = async (url, init = {}) => {
    if (init.redirect === 'error') throw new TypeError('Failed to fetch: redirect');
    return antwort(200, { resourceType: 'Patient', id: 'fremd' });
  };
  const r = await k.A.abruf('Patient/p1');
  assert.equal((await r.json()).id, 'fremd');
});

/* ── Abholen ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
function daten(quelle = DATEN) {
  const ctx = { console, URL, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, Uint8Array, Promise, JSON, Date, Math, Number, String, Error, Object, Array, crypto: webcrypto, setTimeout };
  ctx.self = ctx; vm.createContext(ctx); vm.runInContext(KONFIG, ctx); vm.runInContext(quelle, ctx);
  return ctx.vdAbholenDaten;
}
const IPS_DOK = { resourceType: 'Bundle', type: 'document', entry: [{ resource: { resourceType: 'Composition', title: 'Patientenkurzakte' } }] };
function gestellt(extra = {}) {
  const tabelle = Object.assign({
    'Patient/p1': [200, { resourceType: 'Patient', id: 'p1', name: [{ family: 'Beispiel', given: ['Testperson'] }], birthDate: '1960-04-01' }],
    'AllergyIntolerance?patient=p1': [200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: 'AllergyIntolerance', id: 'a1', code: { text: 'Penicillin' } } }], link: [{ relation: 'next', url: BASIS + '/AllergyIntolerance?patient=p1&_page=2' }] }],
    [BASIS + '/AllergyIntolerance?patient=p1&_page=2']: [200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: 'AllergyIntolerance', id: 'a2', code: { text: 'Hausstaub' } } }, { resource: { resourceType: 'AllergyIntolerance', id: 'a1', code: { text: 'Penicillin' } } }] }],
    'Procedure?patient=p1': [404, null],
    'DocumentReference?patient=p1&type=http://loinc.org|60591-5': [200, { resourceType: 'Bundle', type: 'searchset', entry: [{ resource: { resourceType: 'DocumentReference', id: 'd1', description: 'Kurzakte', content: [{ attachment: { contentType: 'application/fhir+json', url: 'Bundle/b1' } }] } }] }],
    'Bundle/b1': [200, IPS_DOK]
  }, extra);
  const gesehen = [];
  const abruf = async (a) => { gesehen.push(a); const z = tabelle[a]; if (!z) return antwort(404, null); return antwort(z[0], z[1]); };
  return { abruf, gesehen };
}
const MODUL = {
  abfragen: ['Patient/{patient}', 'AllergyIntolerance?patient={patient}', 'Procedure?patient={patient}'],
  dokumente: ['DocumentReference?patient={patient}&type=http://loinc.org|60591-5']
};

test('[Abholen·Daten] Folgeseiten, doppelte Einträge, nicht Angebotenes und das MHD-Dokument', async () => {
  const D = daten();
  const g = gestellt();
  const erg = await D.abholen({ gegenstelle: MODUL, patient: 'p1', abruf: g.abruf });
  assert.deepEqual(Array.from(erg.ressourcen, (r) => r.resourceType + '/' + r.id), ['Patient/p1', 'AllergyIntolerance/a1', 'AllergyIntolerance/a2']);
  assert.deepEqual([...erg.nichtAngeboten], ['Procedure']);
  assert.equal(erg.dokumente.length, 1);
  assert.deepEqual(erg.dokumente[0].bundle, IPS_DOK, 'Dokument unverändert');
  assert.ok(erg.protokoll.every((p) => !p.pfad.includes('?')), 'Protokoll ohne Abfragewerte');
});

test('[Abholen·Daten] 429 und 5xx brechen ab, 401 auch', async () => {
  const D = daten();
  for (const s of [401, 403, 429, 500, 503]) {
    const g = gestellt({ 'AllergyIntolerance?patient=p1': [s, null] });
    await assert.rejects(() => D.abholen({ gegenstelle: MODUL, patient: 'p1', abruf: g.abruf }), new RegExp('abruf-' + s));
  }
});

test('[Abholen·Daten] Vorlagen: keine Adresse, kein Pfad nach oben', () => {
  const D = daten();
  assert.equal(D.pfadFuellen('Patient/{patient}', 'p 1'), 'Patient/p%201');
  for (const v of ['https://fremd.example/Patient', '../Patient', '/Patient/{patient}', 'Patient/../../x']) assert.throws(() => D.pfadFuellen(v, 'p1'), /vorlage-ungueltig/);
});

test('[Abholen·Drossel] höchstens 60 Abrufe in 60 Sekunden', async () => {
  const D = daten();
  let jetzt = 0; const zeiten = [];
  const abfragen = Array.from({ length: 70 }, (_, i) => 'Observation/o' + i);
  await D.abholen({
    gegenstelle: { abfragen }, patient: 'p1',
    abruf: async () => { zeiten.push(jetzt); return antwort(200, { resourceType: 'Observation', id: 'o' + zeiten.length }); },
    uhr: () => jetzt, warten: async (ms) => { jetzt += ms; }
  });
  assert.equal(zeiten.length, 70);
  for (let i = 0; i < zeiten.length; i++) assert.ok(zeiten.filter((t) => t > zeiten[i] - 60000 && t <= zeiten[i]).length <= 60, 'mehr als 60 in einer Minute bei ' + i);
});

test('[Abholen·Drossel·Rot-Beweis] ohne Drossel kämen 70 Abrufe in derselben Sekunde', async () => {
  const kopie = DATEN.replace('if (zeiten.length < JE_MINUTE)', 'if (true)');
  assert.notEqual(kopie, DATEN);
  const D = daten(kopie);
  const zeiten = [];
  await D.abholen({ gegenstelle: { abfragen: Array.from({ length: 70 }, (_, i) => 'Observation/o' + i) }, patient: 'p1', abruf: async () => { zeiten.push(0); return antwort(200, { resourceType: 'Observation', id: 'x' + zeiten.length }); }, uhr: () => 0, warten: async () => {} });
  assert.equal(zeiten.filter((t) => t === 0).length, 70);
});

/* ── Ergebnis im Kern ─────────────────────────────────────────────────────────────────────────────────────────────── */
test('[Abholen·Kern] die Sammlung liest der Kern über den FHIR-IPS-Import ein, Quelle ist die Einrichtung', async () => {
  const D = daten();
  const g = gestellt();
  const erg = await D.abholen({ gegenstelle: MODUL, patient: 'p1', abruf: g.abruf });
  const zeit = '2026-12-09T08:00:00.000Z';
  const b = D.sammlung(erg.ressourcen, BASIS, zeit);
  assert.equal(b.type, 'collection');
  assert.equal(b.meta.source, BASIS);
  const prov = b.entry.at(-1).resource;
  assert.equal(prov.resourceType, 'Provenance');
  assert.equal(prov.target.length, erg.ressourcen.length);
  assert.equal(D.sammlung([], BASIS, zeit), null, 'ohne Ressourcen keine Datei');
  // Der Name kommt aus dem Sprachmodul; deutsch wie bisher.
  const namen = (l) => { const s = JSON.parse(lesen('abholen/sprachen/' + l + '.json')); return [D.dateiname(s.dateiname, BASIS, zeit), D.dateiname(s.dateinameDokument, BASIS, zeit, 2)]; };
  assert.deepEqual(namen('de'), ['abgeholt-einrichtung.example-2026-12-09.json', 'abgeholt-einrichtung.example-2026-12-09-dokument-2.json']);
  assert.deepEqual(namen('en'), ['retrieved-einrichtung.example-2026-12-09.json', 'retrieved-einrichtung.example-2026-12-09-document-2.json']);
  assert.throws(() => D.dateiname('', BASIS, zeit), /dateiname-fehlt/);

  const { ladeKern } = require('./load-kern.js');
  const { V } = ladeKern();
  const r = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(b));
  assert.ok(r && r.angenommen, 'angenommen');
  assert.ok(r.felder.some((f) => f.wert === 'Beispiel'), 'Name übernommen');
  assert.ok(r.felder.some((f) => /Penicillin/.test(JSON.stringify(f.wert))), 'Allergie übernommen: ' + JSON.stringify(r.felder));
  assert.equal(r.quelle, BASIS);
  const d = V.IMPORT_FORMAT_BY_ID['fhir-ips'].parse(JSON.stringify(erg.dokumente[0].bundle));
  assert.ok(d, 'das Dokument-Bundle erkennt der Import ebenfalls');
});

/* ── Rand der Seite und Module ────────────────────────────────────────────────────────────────────────────────────── */
const ORDNER = FERTIG;
const alle = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? alle(path.join(d, e.name)) : [path.join(d, e.name)]));

/* Zwei Seiten (Entscheidung CSP Abholseite, Weg A): abholen.html nur mit festen Einrichtungen, abholen-andere-adresse.html nur mit
   frei eingegebener Adresse. Je Seite: CSP, Weg-Marke, nur die Felder ihres Wegs, dieselben vier eigenen Skripte ohne Inline-Teil. */
const CSP_RAND = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src {connect}; img-src 'self'; base-uri 'none'; form-action 'none'";
const SEITEN = {
  'abholen.html': { art: 'fest', connect: "'self' https:", hat: 'einrichtung', ohne: 'adresse', link: 'abholen-andere-adresse.html' },
  'abholen-andere-adresse.html': { art: 'andere-adresse', connect: 'https:', hat: 'adresse', ohne: 'einrichtung', link: 'abholen.html' },
};
function seitePruefen(html, s) {
  const fehler = [];
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
  if (csp !== CSP_RAND.replace('{connect}', s.connect)) fehler.push('CSP ' + csp);
  if (!html.includes('<body class="vd-formate" data-art="' + s.art + '">')) fehler.push('data-art');
  if (!html.includes('id="' + s.hat + '"')) fehler.push('fehlt ' + s.hat);
  if (html.includes('id="' + s.ohne + '"')) fehler.push('fremdes Feld ' + s.ohne);
  if (!html.includes('<a id="anderer-weg" href="' + s.link + '">')) fehler.push('Verweis');
  const skripte = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  if (JSON.stringify(skripte.map((m) => (m[1].match(/src="([^"]+)"/) || [])[1])) !== JSON.stringify(['konfiguration.js', 'smart-patient.js', 'abholen-daten.js', 'abholen.js'])) fehler.push('Skripte');
  if (!skripte.every((m) => m[2].trim() === '')) fehler.push('Inline-Skript');
  if (/\son[a-z]+=/i.test(html)) fehler.push('Ereignis-Attribut');
  return fehler;
}

test('[Abholen·Quelltext] je Seite CSP, Weg, Felder; kein Inline-Skript, nur eigene Skripte, kein dauerhafter Speicher', () => {
  for (const [datei, s] of Object.entries(SEITEN)) assert.deepEqual(seitePruefen(lesen('abholen/' + datei), s), [], datei);
  // Rot-Beweis: die enge Seite mit Adressfeld, mit connect-src https: allein oder ohne Weg-Marke fällt auf.
  const eng = lesen('abholen/abholen.html');
  assert.ok(seitePruefen(eng.replace('<button id="anmelden"', '<input id="adresse"><button id="anmelden"'), SEITEN['abholen.html']).includes('fremdes Feld adresse'));
  assert.ok(seitePruefen(eng.replace("connect-src 'self' https:;", 'connect-src https:;'), SEITEN['abholen.html'])[0].startsWith('CSP'));
  assert.ok(seitePruefen(eng.replace(' data-art="fest"', ''), SEITEN['abholen.html']).includes('data-art'));
  const html = eng;
  for (const f of alle(ORDNER).filter((p) => p.endsWith('.js'))) {
    const t = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/localStorage|document\.cookie|indexedDB|innerHTML|eval\(|new Function/.test(t), path.basename(f));
    const methoden = [...t.matchAll(/method:\s*'([A-Z]+)'/g)].map((m) => m[1]);
    assert.ok(methoden.every((m) => m === 'POST'), 'nur GET und POST: ' + methoden);
  }
  const posts = [...ANMELDUNG.matchAll(/method: 'POST'/g)].length;
  assert.equal(posts, 2, 'POST nur für Registrierung und Token');
  assert.ok(!/method:/.test(DATEN) && !/method:/.test(lesen('abholen/abholen.js')), 'Daten und Oberfläche schicken nichts');
});

/* hosts: daraus entsteht mit basis die connect-src der Abholseite (Erzeuger der Website). Darum stehen dort alle Hosts, die die
   Anmeldung anspricht (Discovery, Anmeldung, Token, Registrierung), nur Hostnamen aus [a-z0-9.-], der Host der Basis eingeschlossen. */
function hostsPruefen(m) {
  if (!Array.isArray(m.hosts) || !m.hosts.length) return { ok: false, grund: 'hosts fehlt' };
  const falsch = m.hosts.filter((h) => typeof h !== 'string' || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h));
  if (falsch.length) return { ok: false, grund: 'Hostname nicht [a-z0-9.-]: ' + falsch.join(' ') };
  if (!m.hosts.includes(new URL(m.basis).hostname)) return { ok: false, grund: 'Basis-Host fehlt in hosts' };
  return { ok: true };
}

/* Die Oberfläche (abholen.js) in einem vm-Kontext mit gestellter Seite: Elemente nach id, Module von der Platte, Anmeldung gestellt.
   Hält: die enge Seite meldet nur mit der Basis ihres Moduls an, auch wenn ein Adressfeld untergeschoben ist; die freie Seite nur
   mit der eingegebenen Adresse; ein Rücksprung mit einem Modul des anderen Wegs wird nicht angenommen. */
const OBERFLAECHE = lesen('abholen/abholen.js');
async function oberflaeche(art, { adresse = '', wahl = null, ruecksprung = null, quelle = OBERFLAECHE } = {}) {
  const el = {};
  const element = (id) => (el[id] = el[id] || { id, hidden: false, textContent: '', value: id === 'adresse' ? adresse : id === 'einrichtung' ? 'smart-launcher-r4' : '',
    lauscher: {}, addEventListener(n, f) { this.lauscher[n] = f; }, appendChild() {} });
  const ss = speicher();
  if (wahl) ss.setItem('vd-abholen-wahl', JSON.stringify(wahl));
  const gemeldet = [];
  const abgeholt = [];
  const ctx = {
    console, URL, URLSearchParams, Promise, JSON, Object, Array, String, Error, setTimeout,
    navigator: { languages: ['de'] }, location: { search: '' }, sessionStorage: ss,
    document: { body: { getAttribute: (n) => (n === 'data-art' ? art : null) }, documentElement: {}, getElementById: element, createElement: () => element('neu-' + Math.random()) },
    fetch: async (pfad) => ({ ok: true, json: async () => JSON.parse(lesen('abholen/' + pfad.replace(/%2D/g, '-'))) }),
    vdAbholenAnmeldung: { anmelden: async (g) => { gemeldet.push(g); }, ruecksprungVerarbeiten: async () => ruecksprung, abruf: () => {}, abmelden: () => {} },
    vdAbholenDaten: { abholen: async ({ gegenstelle }) => { abgeholt.push(gegenstelle.id); return { ressourcen: [{ resourceType: 'Patient', id: 'p1' }], dokumente: [], nichtAngeboten: [] }; },
      sammlung: () => ({}), dateiname: () => 'x.json' },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(KONFIG, ctx);
  vm.runInContext(quelle, ctx);
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  return { el, gemeldet, abgeholt, klick: async () => { el.anmelden.lauscher.click(); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); } };
}

test('[Abholen·Wege] enge Seite nur mit Modul-Basis, freie Seite nur mit Eingabe; Rücksprung nur im eigenen Weg', async () => {
  const fest = JSON.parse(lesen('abholen/gegenstellen/smart-launcher-r4.json'));
  const eng = await oberflaeche('fest', { adresse: 'https://fremd.example/fhir' });
  await eng.klick();
  assert.deepEqual(eng.gemeldet.map((g) => g.basis), [fest.basis], 'die enge Seite nimmt nie eine eingegebene Adresse');
  assert.equal(eng.el['anderer-weg'].textContent, JSON.parse(lesen('abholen/sprachen/de.json')).andereAdresse);
  const frei = await oberflaeche('andere-adresse', { adresse: 'https://frei.example/fhir' });
  await frei.klick();
  assert.deepEqual(frei.gemeldet.map((g) => [g.basis, g.client_id]), [['https://frei.example/fhir', undefined]]);
  // Rücksprung: ein Vorgang des anderen Wegs wird nicht angenommen, einer des eigenen schon.
  const s = { patient: 'p1', basis: fest.basis };
  const quer = await oberflaeche('andere-adresse', { wahl: { modul: 'smart-launcher-r4' }, ruecksprung: s });
  assert.deepEqual(quer.abgeholt, []);
  assert.equal(quer.el.fehler.hidden, false, 'Fehler gezeigt');
  const passend = await oberflaeche('fest', { wahl: { modul: 'smart-launcher-r4' }, ruecksprung: s });
  assert.deepEqual(passend.abgeholt, ['smart-launcher-r4']);
  // Rot-Beweis: eine Oberfläche, die auf der engen Seite das Adressfeld liest, schickte die fremde Adresse.
  const lesend = OBERFLAECHE.replace("var adresse = ART === 'fest' ? '' : $('adresse').value.trim();", "var adresse = $('adresse').value.trim();")
    .replace("var gegenstelle = ART === 'fest' ? { basis: m.basis,", "var gegenstelle = ART === 'fest' ? { basis: adresse || m.basis,");
  assert.notEqual(lesend, OBERFLAECHE);
  const rot = await oberflaeche('fest', { adresse: 'https://fremd.example/fhir', quelle: lesend });
  await rot.klick();
  assert.deepEqual(rot.gemeldet.map((g) => g.basis), ['https://fremd.example/fhir']);
});

test('[Abholen·Module] jede Sprache hat die Schlüssel von de.json, jede Einrichtung die Pflichtfelder', () => {
  const schluessel = (o, p = '') => Object.keys(o).flatMap((k) => (o[k] && typeof o[k] === 'object' ? schluessel(o[k], p + k + '.') : [p + k])).sort();
  const sv = JSON.parse(lesen('abholen/sprachen/verzeichnis.json'));
  const de = JSON.parse(lesen('abholen/sprachen/de.json'));
  const dateien = fs.readdirSync(path.join(ORDNER, 'sprachen')).filter((d) => d !== 'verzeichnis.json');
  assert.deepEqual(dateien.map((d) => d.replace(/\.json$/, '')).sort(), [...sv.sprachen].sort(), 'Verzeichnis und Dateien gleich');
  assert.ok(sv.sprachen.includes(sv.standard));
  for (const d of dateien) {
    const s = JSON.parse(lesen('abholen/sprachen/' + d));
    assert.deepEqual(schluessel(s), schluessel(de), d);
    assert.equal(s.sprache + '.json', d);
    assert.ok(Object.values(s.fehler).every((x) => typeof x === 'string' && x.trim()), d + ': leerer Text');
  }
  const D = daten();
  const gv = JSON.parse(lesen('abholen/gegenstellen/verzeichnis.json'));
  for (const id of gv.gegenstellen.concat([gv.andereAdresse])) {
    const m = JSON.parse(lesen('abholen/gegenstellen/' + id + '.json'));
    assert.equal(m.id, id);
    assert.ok(typeof m.name === 'string' && m.name);
    assert.ok(!/offline_access|online_access/.test(m.scope), id + ': kein Erneuerungs-Token');
    assert.ok(m.scope.split(' ').every((s) => /^(launch\/patient|openid|fhirUser|patient\/[A-Za-z*]+\.(rs|r|s|read))$/.test(s)), id + ': nur lesende patient/-Scopes');
    for (const v of m.abfragen.concat(m.dokumente || [])) D.pfadFuellen(v, 'p1');
    if (!m.nurFuerAndereAdresse) {
      assert.ok(/^https:\/\//.test(m.basis), id + ': Basis https');
      assert.ok(hostsPruefen(m).ok, id + ': ' + hostsPruefen(m).grund);
    }
  }
  // Rot-Beweis: fremder Host-Rand, Pfad im Host, fehlender Basis-Host und ein fehlendes Feld fallen auf.
  const basis = 'https://ein.example/fhir';
  for (const [hosts, grund] of [[undefined, 'hosts fehlt'], [['ein.example', 'Andere.example'], 'Hostname'], [['ein.example/pfad'], 'Hostname'],
    [['https://ein.example'], 'Hostname'], [['anderer.example'], 'Basis-Host']]) {
    assert.match(hostsPruefen({ basis, hosts }).grund || '', new RegExp(grund), JSON.stringify(hosts));
  }
  assert.ok(hostsPruefen({ basis, hosts: ['ein.example', 'auth.ein.example'] }).ok);
  assert.ok(gv.gegenstellen.every((id) => !JSON.parse(lesen('abholen/gegenstellen/' + id + '.json')).nurFuerAndereAdresse));
  const nichtImVerzeichnis = fs.readdirSync(path.join(ORDNER, 'gegenstellen')).filter((d) => d !== 'verzeichnis.json' && !gv.gegenstellen.concat([gv.andereAdresse]).includes(d.replace(/\.json$/, '')));
  assert.deepEqual(nichtImVerzeichnis, [], 'jede Moduldatei steht im Verzeichnis');
});

test('[Abholen·Kern unberührt] Kern und Lese-App bleiben ohne Netz und nennen abholen/ nicht', () => {
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const t = lesen(d);
    assert.match(t, /connect-src 'none'/, d);
    assert.ok(!/abholen\//.test(t), d + ' nennt abholen/');
  }
});
