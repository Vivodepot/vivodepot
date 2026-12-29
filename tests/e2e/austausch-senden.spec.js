'use strict';
/* ════════════════════════════════════════════════════════════════════════
   E2E — An eine Institution senden: aus der Anwendung über die Austausch-Brücke an eine FHIR-Gegenstelle (Nachtrag zu U2-ADR-512,
   29.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Kern und Brücke stehen unter ihren festen Adressen (https://privat-de.vivodepot.org, https://share.vivodepot.de/austausch/) und
   kommen aus einer Route dieses Kontexts: der gebackene Kern wie in der E2E-Strecke (tests/e2e/global-setup.js), die Brücke aus
   share/austausch/ aus dem Fertigungsschritt. Die Gegenstelle ist eine Route unter https://gegenstelle.example (dieselbe Basis wie das Modul
   tests/fixtures/austausch/gegenstelle-probe.json). Sie spielt SMART Backend Services (smart-configuration mit ES384 und
   private_key_jwt, register-client, token) und nimmt POST DocumentReference mit 201 und Location an; sie antwortet mit CORS für
   die Herkunft der Brücke. Nichts davon geht ins Netz.

   WAS DIESE STRECKE HÄLT
     1. Das Gegenstellen-Modul kommt nur signiert in das offene Depot (modulEinlassenGeprueft mit Wegwerf-Anker, wie
        tests/austausch-senden-kern.test.js signiertEinlassen).
     2. Bereich Gesundheit → Herausgeben → Patientenkurzakte (fhir-ips) → Ausgabewahl: „An eine Institution senden“ steht dort.
     3. Vor dem Klick auf „Senden“ in der Brücke geht keine Anfrage an die Gegenstelle.
     4. Die Gegenstelle prüft die Client-Assertion (ES384) gegen den registrierten öffentlichen Schlüssel und gibt erst dann ein Token;
        DocumentReference geht nur mit diesem Token.
     5. Die Gegenstelle erhält genau die Bytes der Patientenkurzakte, die als Datei hinausginge (derselbe Blob, den
        „Herunterladen“ speichern würde; zwei Ausgaben derselben Akte unterscheiden sich in den urn:uuid, darum wird der Blob
        dieser einen Ausgabe gefangen).
     6. Nach 201 nennt „Herausgegeben“ die Stelle, und der Kern selbst stellt keine Anfrage außerhalb seiner Herkunft.
   Die Angaben der Person sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { oeffneApp, depotAnlegen, oeffneSektor } = require('./helpers.js');
const { signiertEinlassen } = require('./signiert-einlassen');

const W = path.join(__dirname, '..', '..');
const KERN_HERKUNFT = 'https://privat-de.vivodepot.org';
const BRUECKE_HERKUNFT = 'https://share.vivodepot.de';
const BRUECKE_URL = BRUECKE_HERKUNFT + '/austausch/bruecke.html';
const MODUL = JSON.parse(fs.readFileSync(path.join(W, 'tests/fixtures/austausch/gegenstelle-probe.json'), 'utf8'));
const STELLE = new URL(MODUL.basis);
const JETZT = '2026-11-29T12:00:00Z';

test.describe.configure({ timeout: 120000 });

/* Die Gegenstelle der Probe. Hält fest, was ankam; prüft die Assertion wie ein Server nach SMART Backend Services. */
function gegenstelleBauen() {
  const s = { anfragen: [], clients: new Map(), tokens: new Set(), dokumente: [], abgewiesen: [] };
  const cors = { 'access-control-allow-origin': BRUECKE_HERKUNFT, 'access-control-allow-methods': 'GET, POST',
    'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-expose-headers': 'location', vary: 'origin' };
  const json = (status, k, extra) => ({ status, headers: Object.assign({ 'content-type': 'application/json' }, cors, extra || {}), body: JSON.stringify(k) });
  const b64u = (t) => Buffer.from(t, 'base64url');
  function assertionPruefen(form) {
    const p = new URLSearchParams(form);
    if (p.get('grant_type') !== 'client_credentials') return 'grant_type';
    if (p.get('client_assertion_type') !== 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer') return 'assertion_type';
    const teile = String(p.get('client_assertion') || '').split('.');
    if (teile.length !== 3) return 'assertion-form';
    const kopf = JSON.parse(b64u(teile[0]).toString('utf8'));
    const inhalt = JSON.parse(b64u(teile[1]).toString('utf8'));
    const c = s.clients.get(inhalt.iss);
    if (!c || inhalt.sub !== inhalt.iss) return 'client-unbekannt';
    if (kopf.alg !== 'ES384' || kopf.kid !== c.kid) return 'kopf';
    if (inhalt.aud !== STELLE.origin + '/token') return 'aud';
    const jetzt = Math.floor(Date.now() / 1000);
    if (!(inhalt.exp > jetzt && inhalt.exp - inhalt.iat <= 300) || typeof inhalt.jti !== 'string' || inhalt.jti.length < 16) return 'zeit-oder-jti';
    const schluessel = crypto.createPublicKey({ key: c.jwk, format: 'jwk' });
    const echt = crypto.verify('sha384', Buffer.from(teile[0] + '.' + teile[1]), { key: schluessel, dsaEncoding: 'ieee-p1363' }, b64u(teile[2]));
    if (!echt) return 'signatur';
    if (p.get('scope') !== MODUL.scope) return 'scope';
    return null;
  }
  async function bedienen(route) {
    const r = route.request();
    const u = new URL(r.url());
    s.anfragen.push({ methode: r.method(), pfad: u.pathname, herkunft: (await r.headerValue('origin')) || null });
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (r.method() === 'GET' && u.pathname === '/.well-known/smart-configuration') {
      return route.fulfill(json(200, { token_endpoint: STELLE.origin + '/token', registration_endpoint: STELLE.origin + '/' + MODUL.registrierung,
        token_endpoint_auth_methods_supported: ['private_key_jwt'], token_endpoint_auth_signing_alg_values_supported: ['ES384'],
        grant_types_supported: ['client_credentials'], scopes_supported: [MODUL.scope], capabilities: ['client-confidential-asymmetric'] }));
    }
    if (r.method() === 'POST' && u.pathname === '/' + MODUL.registrierung) {
      const k = JSON.parse(r.postData() || '{}');
      const felder = Object.keys(k).sort().join(',');
      if (felder !== 'client_id,client_name,jwk,scopes' || !k.jwk || k.jwk.d !== undefined || k.jwk.kty !== 'EC' || k.jwk.crv !== 'P-384') {
        s.abgewiesen.push('registrierung ' + felder);
        return route.fulfill(json(400, { error: 'invalid_client_metadata' }));
      }
      const kid = k.client_id + '-key-1';
      s.clients.set(k.client_id, { jwk: { kty: k.jwk.kty, crv: k.jwk.crv, x: k.jwk.x, y: k.jwk.y }, kid, registrierung: k });
      return route.fulfill(json(201, { client_id: k.client_id, next_steps: { client_assertion_kid: kid } }));
    }
    if (r.method() === 'POST' && u.pathname === '/token') {
      const fehler = assertionPruefen(r.postData() || '');
      if (fehler) { s.abgewiesen.push('token ' + fehler); return route.fulfill(json(401, { error: 'invalid_client' })); }
      const token = crypto.randomBytes(24).toString('base64url');
      s.tokens.add(token);
      return route.fulfill(json(200, { access_token: token, token_type: 'bearer', expires_in: 300, scope: MODUL.scope }));
    }
    if (r.method() === 'POST' && u.pathname === '/DocumentReference') {
      const auth = (await r.headerValue('authorization')) || '';
      if (!s.tokens.has(auth.replace(/^Bearer /, ''))) { s.abgewiesen.push('dokument ohne token'); return route.fulfill(json(401, { resourceType: 'OperationOutcome' })); }
      const dr = JSON.parse(r.postData() || '{}');
      const anhang = dr && dr.content && dr.content[0] && dr.content[0].attachment;
      s.dokumente.push({ dr, bytes: anhang && typeof anhang.data === 'string' ? Buffer.from(anhang.data, 'base64') : null });
      const id = String(s.dokumente.length);
      return route.fulfill({ status: 201, headers: Object.assign({ 'content-type': 'application/fhir+json', location: STELLE.origin + '/DocumentReference/' + id + '/_history/1' }, cors),
        body: JSON.stringify(Object.assign({ id }, dr)) });
    }
    s.abgewiesen.push('unbekannt ' + r.method() + ' ' + u.pathname);
    return route.fulfill(json(404, { resourceType: 'OperationOutcome' }));
  }
  return { s, bedienen };
}

async function kontextBauen(browser, stelle) {
  const { gebackeneProdukteSicherstellen, GEBACKENE_PRODUKT_PFADE } = require('./global-setup.js');
  gebackeneProdukteSicherstellen();
  const ctx = await browser.newContext();
  await ctx.route(BRUECKE_HERKUNFT + '/austausch/**', (r) => {
    const name = new URL(r.request().url()).pathname.replace(/^\/austausch\//, '');
    const datei = path.join(require('../../tools/lib/seiten-fertigen.js').fertigerOrdner(), 'austausch', name);   // wie ausgeliefert
    if (!/^[a-z-]+\.(html|js|css)$/.test(name) || !fs.existsSync(datei)) return r.fulfill({ status: 404, body: '' });
    const typ = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' }[name.split('.').pop()];
    return r.fulfill({ status: 200, contentType: typ, body: fs.readFileSync(datei) });
  });
  await ctx.route(STELLE.origin + '/**', stelle.bedienen);
  await ctx.route(KERN_HERKUNFT + '/**', (r) => (new URL(r.request().url()).pathname === '/'
    ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(GEBACKENE_PRODUKT_PFADE['privat-de']) })
    : r.fulfill({ status: 404, body: '' })));
  return ctx;
}

/* Das Modul signiert einlassen, wie die Anwendung es allein annimmt: Zertifikat, Modulsignatur und Vermerk der Signierstelle
   (U2-ADR-499), über den gemeinsamen Helfer der Browser-Proben mit Wegwerf-Schlüsseln. */
async function gegenstelleEinlassen(page) {
  const r = await signiertEinlassen(page, MODUL, { jetzt: JETZT });
  // _moduleEinlassWirken baut die Einstellungen neu auf, wie nach dem Dateiwähler; geschlossen über das Kreuz #m-x (DIALOG-SCHLIESSEN-DOPPELT).
  await page.locator('#m-x').click();
  const anzahl = await page.evaluate(() => (window.__vdOeffentlich.ankerDaten().gegenstellenModule || []).length);
  return { angenommen: r.angenommen, grund: r.grund, anzahl };
}

test('[Austausch·E2E] Patientenkurzakte aus der Ausgabewahl an die Gegenstelle: erst nach „Senden“, mit geprüfter Anmeldung, byte-gleich, „Herausgegeben“ nennt die Stelle', async ({ browser }) => {
  const stelle = gegenstelleBauen();
  const ctx = await kontextBauen(browser, stelle);
  const kern = await ctx.newPage();
  const kernAnfragen = []; kern.on('request', (r) => kernAnfragen.push(r.url()));
  /* Der Blob der Patientenkurzakte, den „Herunterladen“ speichern würde: gefangen, wo der Kern ihn baut. */
  await kern.addInitScript(() => {
    const Echt = window.Blob;
    window.__ipsBlobs = [];
    window.Blob = class extends Echt {
      constructor(teile, opt) { super(teile, opt); if (opt && opt.type === 'application/fhir+json') window.__ipsBlobs.push(this); }
    };
  });

  await oeffneApp(kern, { url: KERN_HERKUNFT + '/' });
  await depotAnlegen(kern);
  await kern.evaluate(() => {
    const V = window.__vdOeffentlich;
    V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Penicillin' }]);
    V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Ramipril 5 mg morgens' }]);
  });
  const einlass = await gegenstelleEinlassen(kern);
  expect(einlass, 'das Modul kommt signiert in das Depot').toEqual({ angenommen: true, grund: null, anzahl: 1 });

  // Gesundheit → Herausgeben → alle Angaben → Patientenkurzakte.
  await oeffneSektor(kern, 'health');
  // Das Geburtsdatum erst jetzt: bei offener Identität gesetzt, fehlte es beim Export (die Anwendung fragte danach).
  await kern.evaluate(() => window.__vdOeffentlich.sektorFeldSetzen('identity', 'birthDate', '1961-04-12'));
  expect(await kern.evaluate(() => window.__vdOeffentlich.ankerDaten().sektoren.identity.birthDate)).toBe('1961-04-12');
  // Der Knopf im Kopf des Details (U-4, data-eintrag-herausgeben) oder, wo es ihn nicht gibt, der unter dem Inhalt: derselbe Weg.
  await kern.locator('[data-eintrag-herausgeben]:visible, [data-herausgeben="health"]:visible').first().click();
  const modal = kern.locator('#modal-inhalt');
  await expect(modal.locator('input.export-haken').first()).toBeAttached();
  await kern.evaluate(() => { for (const h of document.querySelectorAll('#modal-inhalt input.export-haken')) if (!h.checked) h.click(); });
  await kern.click('#m-ok');
  // Die Seite „Fertig“ nach dem Herausgeben; die Frage nach dem Einbetten des PDFs gehört nicht zum Weg.
  for (let i = 0; i < 40; i++) {
    if (await kern.locator('[data-anlass-ergebnis]').isVisible().catch(() => false)) break;
    if (await kern.locator('#modal-inhalt [data-pdf-zweck]').isVisible().catch(() => false)) await kern.click('#m-ok');
    await kern.waitForTimeout(250);
  }
  await expect(kern.locator('[data-anlass-ergebnis]')).toBeVisible();
  const senden = kern.locator('[data-fertig-senden]');
  await expect(senden, 'die Seite „Fertig“ bietet „An eine Institution senden“').toBeVisible({ timeout: 15000 });
  await expect(kern.locator('[data-fertig-datei="datei"]')).toContainText(/\.json/);

  const [bruecke] = await Promise.all([ctx.waitForEvent('page'), senden.click()]);
  await bruecke.waitForLoadState();
  expect(bruecke.url()).toBe(BRUECKE_URL);
  await expect(bruecke.locator('#auftrag')).toBeVisible({ timeout: 15000 });
  await expect(bruecke.locator('#auftrag-an')).toHaveText(MODUL.name);
  await expect(bruecke.locator('#auftrag-adresse')).toHaveText(STELLE.host);
  await expect(bruecke.locator('#auftrag-wer')).toHaveText('Vivodepot');
  await bruecke.waitForTimeout(1000);   // Klicksperre der Brücke nach dem Erscheinen des Auftrags
  expect(stelle.s.anfragen, 'vor „Senden“ geht nichts an die Gegenstelle').toEqual([]);
  await bruecke.click('#auftrag-ja');
  await expect(bruecke.locator('#status')).toHaveText('Angenommen (HTTP 201): /DocumentReference/1/_history/1', { timeout: 20000 });

  // Die Gegenstelle: Anmeldung geprüft, nichts abgewiesen, ein Dokument, alles von der Herkunft der Brücke.
  expect(stelle.s.abgewiesen).toEqual([]);
  const wege = stelle.s.anfragen.filter((a) => a.methode !== 'OPTIONS').map((a) => a.methode + ' ' + a.pfad);
  expect(wege).toEqual(['GET /.well-known/smart-configuration', 'POST /' + MODUL.registrierung, 'POST /token', 'POST /DocumentReference']);
  for (const a of stelle.s.anfragen) expect(a.herkunft, a.methode + ' ' + a.pfad + ' kommt von der Brücke').toBe(BRUECKE_HERKUNFT);
  const reg = [...stelle.s.clients.values()][0].registrierung;
  expect(reg.client_name).toBe('Vivodepot');
  expect(JSON.stringify(reg), 'die Registrierung trägt nichts aus dem Depot').not.toMatch(/Mustermann|Penicillin|1961/);
  expect(stelle.s.dokumente.length).toBe(1);
  const { dr, bytes } = stelle.s.dokumente[0];
  expect(dr.type.coding[0]).toMatchObject({ system: 'http://loinc.org', code: '60591-5' });

  // Byte-gleich mit der Datei, die „Herunterladen“ speichern würde.
  // Die Datei ist das erste Bündel des Vorgangs; ein Anhang im PDF kann ein weiteres desselben Inhalts bauen.
  const datei = await kern.evaluate(async () => {
    const b = window.__ipsBlobs;
    if (!b.length) return { anzahl: 0 };
    return { anzahl: b.length, b64: btoa(String.fromCharCode(...new Uint8Array(await b[0].arrayBuffer()))) };
  });
  expect(datei.anzahl, 'die Patientenkurzakte ist gebaut').toBeGreaterThan(0);
  const erwartet = Buffer.from(datei.b64, 'base64');
  expect(bytes && bytes.length, 'die Gegenstelle erhielt Bytes').toBeGreaterThan(100);
  expect(Buffer.compare(bytes, erwartet), 'die Gegenstelle erhielt genau die Bytes der Datei').toBe(0);
  expect(JSON.parse(bytes.toString('utf8')).resourceType).toBe('Bundle');

  // Im Kern: die Annahme gemeldet, „Herausgegeben“ nennt die Stelle, keine Anfrage außerhalb der eigenen Herkunft.
  await expect(kern.locator('.toast').filter({ hasText: MODUL.name }).first()).toBeVisible({ timeout: 15000 });
  const prot = await kern.evaluate(() => (window.__vdOeffentlich.ankerDaten().uebergabeProtokoll || []).map((e) => e.empfaenger));
  expect(prot).toEqual([MODUL.name]);
  await kern.click('[data-uebergabe-protokoll="1"]');
  await expect(kern.locator('#uebergabe-liste-host')).toContainText(MODUL.name, { timeout: 10000 });
  expect(kernAnfragen.filter((u) => !u.startsWith(KERN_HERKUNFT + '/') && !/^(data|blob):/.test(u)), 'der Kern stellt keine Anfrage').toEqual([]);
  await ctx.close();
});
