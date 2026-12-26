'use strict';
/* Weg-Modul „SMART Health Link“ für tools/demo-aufnahme/klinik-ein-und-ausgang.js (29.11.2026)
   Ausgang: die App gibt das Dokument mit „Sicher weitergeben“ als verschlüsselte Datei und Einmal-Link heraus. Die Datei liegt
   auf der Ablage share.vivodepot.de. Die Annahme im Kliniksystem öffnet den Link, entschlüsselt und stellt das Dokument beim
   Testserver ein (IHE MHD ITI-105).
   Eingang: das Kliniksystem holt ein Dokument der Testperson vom Testserver (ITI-67/68), verschlüsselt es, legt es auf die Ablage und
   erzeugt einen Einmal-Link. Die App holt es über ihren Link-Empfang ab und legt das Original ab.
   Ablage: jede Anfrage an share.vivodepot.de läuft per curl, mit der Kopfzeile aus VD_ABLAGE_KOPF, wenn sie gesetzt ist. Die Abhol-Seite der App wird aus share/ des
   Produkt-Arbeitsbaums ausgeliefert, damit keine Live-Seite im Browser geöffnet wird. Jeder Einmal-Link wird genau einmal abgerufen
   und ist danach verbraucht; bricht der Lauf ab, ruft das Aufräumen ihn einmal ab. Nur die synthetische Testperson. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const T = require('../ehds-gegenstelle-pruefen.js');

const HOST = 'https://share.vivodepot.de';
// Die Kopfzeile für den Betrieb der Ablage steht nicht im Quelltext; der Lauf nimmt sie aus der Umgebung (VD_ABLAGE_KOPF="Name: Wert").
const KOPF = process.env.VD_ABLAGE_KOPF ? ['-H', process.env.VD_ABLAGE_KOPF] : [];
const b64u = (b) => Buffer.from(b).toString('base64url');
const ausB64u = (s) => Buffer.from(String(s), 'base64url');
const curl = (args) => execFileSync('curl', ['-s', '-m', '30', ...KOPF, ...args], { encoding: 'utf8' });

const offen = new Set();   // hochgeladen, noch nicht abgerufen
// VD_ABLAGE_ATTRAPPE=1: die Ablage liegt im Speicher (Probelauf ohne Upload; die Adressform bleibt dieselbe).
const ATTRAPPE = process.env.VD_ABLAGE_ATTRAPPE === '1' ? new Map() : null;
// VD_ABLAGE_EINGANG_LOKAL=1: nur der Eingang (Klinik → App) liegt in einer Ablage im Speicher; der Ausgang aus der App geht wie sonst.
// Die Klinikseite nennt dann keinen Host. (30.11.2026: Wort für genau eine Ablage auf share.vivodepot.de.)
const EINGANG_LOKAL = process.env.VD_ABLAGE_EINGANG_LOKAL === '1';
const LOKAL = new Map();
// VD_DEMO_SPRACHE=en: die Klinikseite auf Englisch (die App-Sprache wählt --produkt im Aufnahme-Werkzeug).
const EN = process.env.VD_DEMO_SPRACHE === 'en';
const TX = EN ? {
  kopf: 'Hospital system · Test environment · Testperson Beispiel', annahme: ['Receive in the hospital system', 'Received SMART Health Link', 'Accept'],
  bereit: ['Provide a document for the patient', 'SMART Health Link for the patient', 'Create link'],
  geoeffnet: (h, n) => 'Link opened, file fetched from ' + h + ': ' + n + ' bytes, encrypted (A256GCM)',
  entschl: (t, n) => 'Decrypted: ' + t + ', ' + n + ' bytes', fhirDok: 'FHIR document',
  eingestellt: (h, m, p, st, d) => 'Submitted to the test server ' + h + ': ' + m + ' ' + p + ' → HTTP ' + st + ', document ' + d,
  geholt: (h, m, p, st, n) => 'Fetched from the test server ' + h + ': ' + m + ' ' + p + ' → HTTP ' + st + ', ' + n + ' bytes',
  abgelegt: (h) => h ? 'Encrypted and stored on ' + h + ', retrievable once' : 'Encrypted and provided, retrievable once',
  label: 'Discharge report',
} : {
  kopf: 'Kliniksystem · Testumgebung · Testperson Beispiel', annahme: ['Annahme im Kliniksystem', 'Empfangener SMART Health Link', 'Annehmen'],
  bereit: ['Dokument für die Patientin bereitstellen', 'SMART Health Link für die Patientin', 'Link erzeugen'],
  geoeffnet: (h, n) => 'Link geöffnet, Datei von ' + h + ' abgerufen: ' + n + ' Byte, verschlüsselt (A256GCM)',
  entschl: (t, n) => 'Entschlüsselt: ' + t + ', ' + n + ' Byte', fhirDok: 'FHIR-Dokument',
  eingestellt: (h, m, p, st, d) => 'Eingestellt beim Testserver ' + h + ': ' + m + ' ' + p + ' → HTTP ' + st + ', Dokument ' + d,
  geholt: (h, m, p, st, n) => 'Vom Testserver ' + h + ' geholt: ' + m + ' ' + p + ' → HTTP ' + st + ', ' + n + ' Byte',
  abgelegt: (h) => h ? 'Verschlüsselt und auf ' + h + ' abgelegt, einmal abrufbar' : 'Verschlüsselt und bereitgestellt, einmal abrufbar',
  label: 'Entlassbrief',
};
function abrufen(url) {
  const schluessel = new URL(url); schluessel.searchParams.delete('recipient');   // die Abhol-Seite hängt recipient an (SHL-Spec, Direktweg)
  offen.delete(schluessel.href);
  if (LOKAL.has(schluessel.href)) { const d = LOKAL.get(schluessel.href); LOKAL.delete(schluessel.href); return d; }
  if (ATTRAPPE) { const d = ATTRAPPE.get(schluessel.href) || ''; ATTRAPPE.delete(schluessel.href); return d; }
  return curl([url]);
}
function hochladen(jwe, ziel, name, lokal) {
  const datei = path.join(ziel, name);
  fs.writeFileSync(datei, jwe);
  if (lokal) {
    const url = HOST + '/holen.php?t=' + crypto.randomBytes(24).toString('hex');
    LOKAL.set(url, jwe); offen.add(url);
    fs.writeFileSync(path.join(ziel, name + '.antwort.json'), JSON.stringify({ url, lokal: true }));
    return { url };
  }
  if (ATTRAPPE) {
    const url = HOST + '/holen.php?t=' + crypto.randomBytes(24).toString('hex');
    ATTRAPPE.set(url, jwe); offen.add(url);
    fs.writeFileSync(path.join(ziel, name + '.antwort.json'), JSON.stringify({ url, attrappe: true }));
    return { url };
  }
  const roh = curl(['-F', 'datei=@' + datei + ';type=application/jose', '-w', '\n%{http_code}', HOST + '/hochladen.php']);
  const antwort = JSON.parse(roh.slice(0, roh.lastIndexOf('\n')));
  fs.writeFileSync(path.join(ziel, name + '.antwort.json'), JSON.stringify(antwort));
  if (!antwort.url) throw new Error('Ablage ohne url');
  offen.add(antwort.url);
  return antwort;
}
function entschluesseln(jwe, key) {
  const [kopf, , iv, ct, tag] = jwe.trim().split('.');
  const d = crypto.createDecipheriv('aes-256-gcm', ausB64u(key), ausB64u(iv));
  d.setAAD(Buffer.from(kopf, 'ascii')); d.setAuthTag(ausB64u(tag));
  return Buffer.concat([d.update(ausB64u(ct)), d.final()]).toString('utf8');
}
function verschluesseln(text, key) {
  const kopf = b64u(JSON.stringify({ alg: 'dir', enc: 'A256GCM', cty: 'application/fhir+json' }));
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(kopf, 'ascii'));
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [kopf, '', b64u(iv), b64u(ct), b64u(c.getAuthTag())].join('.');
}
const nutzlast = (link) => JSON.parse(ausB64u(link.slice(link.indexOf('shlink:/') + 8)).toString('utf8'));

const KLINIK_HTML = '<!doctype html><meta charset="utf-8"><title>Kliniksystem</title><style>'
  + 'body{font:17px/1.5 system-ui,sans-serif;margin:0;color:#1b2430;background:#eef2f6}'
  + 'header{background:#24415f;color:#fff;padding:14px 40px;font-size:15px;letter-spacing:.02em}'
  + 'main{margin:32px 40px;background:#fff;border:1px solid #cfd8e2;border-radius:6px;padding:28px 32px;max-width:1100px}'
  + 'h1{font-size:24px;margin:0 0 18px}label{display:block;font-size:14px;color:#4a5866;margin-bottom:6px}'
  + 'textarea{width:100%;height:88px;font:13px/1.4 ui-monospace,monospace;border:1px solid #b9c6d3;border-radius:4px;padding:8px;box-sizing:border-box}'
  + 'button{margin-top:14px;font:inherit;background:#24415f;color:#fff;border:0;border-radius:4px;padding:9px 20px;cursor:pointer}'
  + 'ol{margin:22px 0 0;padding-left:22px;font-size:15px}li{margin:5px 0}code{font:13px ui-monospace,monospace}'
  + '</style><header id="kopf"></header><main><h1 id="t"></h1>'
  + '<label id="l"></label><textarea id="link"></textarea><button id="knopf"></button><ol id="schritte"></ol></main>';

async function klinikSeite(k, titel, beschriftung, knopf) {
  const s = await k.ctx.newPage();
  await s.setContent(KLINIK_HTML);
  await s.evaluate(([t, l, b, kopf]) => {
    document.getElementById('t').textContent = t;
    document.getElementById('l').textContent = l;
    document.getElementById('knopf').textContent = b;
    document.getElementById('kopf').textContent = kopf;
  }, [titel, beschriftung, knopf, TX.kopf]);
  return s;
}
const schritt = (s, z) => s.evaluate((t) => { const li = document.createElement('li'); li.textContent = t; document.getElementById('schritte').appendChild(li); }, z);
// VD_GEGENSTELLE_ATTRAPPE=1: kein Aufruf beim Testserver; Einliefern bestätigt nur, Abholen liefert das eingelesene Dokument zurück.
const GEGEN_ATTRAPPE = process.env.VD_GEGENSTELLE_ATTRAPPE === '1';
async function lauf(k, o) {
  if (!GEGEN_ATTRAPPE) return T.laufen(Object.assign({ basis: k.basis, abruf: T.netzAbruf() }, o));
  const id = 'attrappe-' + crypto.randomBytes(4).toString('hex');
  if (o.schritt === 'einliefern') return { schritte: [{ schritt: 'einliefern', dokument: id }], protokoll: [{ methode: 'POST', pfad: '/DocumentReference', status: 201 }] };
  return { schritte: [{ schritt: 'abholen' }], abgeholt: fs.readFileSync(k.datei, 'utf8'), protokoll: [{ methode: 'GET', pfad: '/Bundle/' + id, status: 200 }] };
}

let gesendetBundle = null;
module.exports = {
  async senden(app, k) {
    k.aufraeumen.push(async () => { for (const u of [...offen]) abrufen(u); });
    // App: „Sicher weitergeben“ am geöffneten Dokument
    await app.locator('[data-mappe-link]').first().click();
    for (let i = 0; i < 6 && !(await app.locator('#link-share-datei').isVisible().catch(() => false)); i++) {
      const ok = app.locator('#modal-rueck.an #m-ok');
      if (await ok.isVisible().catch(() => false)) await ok.click(); else await app.waitForTimeout(400);
    }
    await app.waitForTimeout(2000);
    const [dl] = await Promise.all([app.waitForEvent('download'), app.click('#link-share-datei')]);
    const jwe = fs.readFileSync(await dl.path(), 'utf8');
    const antwort = hochladen(jwe, k.ziel, 'ausgang.jose');
    await app.waitForTimeout(1000);
    await app.locator('#link-share-url').pressSequentially(antwort.url, { delay: 12 });
    await app.waitForTimeout(800);
    await app.click('#link-share-bauen');
    await app.waitForSelector('#link-share-host-ok', { state: 'visible', timeout: 5000 });
    await app.waitForTimeout(1500);
    await app.click('#link-share-host-ok');
    await app.waitForSelector('#link-share-ergebnis', { state: 'visible', timeout: 10000 });
    await app.locator('#link-share-link-anzeigen summary').click().catch(() => {});
    await app.waitForTimeout(3500);
    const link = String(await app.textContent('#link-share-uri') || '').trim();
    const p = nutzlast(link);

    // Kliniksystem: Annahme
    const klinik = await klinikSeite(k, ...TX.annahme);
    await k.zu(klinik, 'klinik-annahme');
    await klinik.locator('#link').fill(link);
    await klinik.waitForTimeout(2500);
    await klinik.click('#knopf');
    const chiffre = abrufen(p.url);
    await schritt(klinik, TX.geoeffnet(new URL(p.url).host, Buffer.byteLength(chiffre)));
    await klinik.waitForTimeout(1500);
    const klar = entschluesseln(chiffre, p.key);
    const bundle = JSON.parse(klar);
    const comp = (bundle.entry || []).map((e) => e.resource).find((r) => r && r.resourceType === 'Composition') || {};
    await schritt(klinik, TX.entschl(comp.title || TX.fhirDok, Buffer.byteLength(klar)));
    await klinik.waitForTimeout(1500);
    const ein = await lauf(k, { schritt: 'einliefern', typ: '18842-5', dateiText: klar });
    const se = ein.schritte.find((x) => x.schritt === 'einliefern');
    gesendetBundle = se.dokument;   // abholen holt genau dieses Bündel zurück, nie „das erste“ des Patienten
    const post = ein.protokoll.find((x) => x.methode === 'POST' && /DocumentReference/.test(x.pfad)) || {};
    await schritt(klinik, TX.eingestellt(new URL(k.basis).host, post.methode || '', post.pfad || '', post.status || '?', se.dokument));
    await klinik.waitForTimeout(3500);
    k.notiz('Ausgang: Link ' + new URL(p.url).host + ', ' + Buffer.byteLength(chiffre) + ' B, entschlüsselt gleich der Eingabe: '
      + (klar === fs.readFileSync(k.datei, 'utf8')) + ', ' + post.methode + ' ' + post.pfad + ' ' + post.status + ', Dokument ' + se.dokument);
    if (GEGEN_ATTRAPPE) return { dokument: se.dokument, ansicht: 'data:text/html;charset=utf-8,' + encodeURIComponent('<h1>Attrappe Testserver</h1><p>Dokument ' + se.dokument + '</p>') };
    const basis = k.basis.endsWith('/') ? k.basis : k.basis + '/';
    return { dokument: se.dokument, ansicht: new URL('ui/#/documents/' + encodeURIComponent(se.dokument), basis).href };
  },

  async ansicht(gegen) {
    await gegen.waitForTimeout(5000);
    await gegen.mouse.wheel(0, 400);
    await gegen.waitForTimeout(4000);
    await gegen.mouse.wheel(0, 600);
    await gegen.waitForTimeout(3500);
  },

  async abholen(app, k) {
    // Kliniksystem: ein Dokument der Testperson bereitstellen
    const klinik = await klinikSeite(k, ...TX.bereit);
    await k.zu(klinik, 'klinik-bereit');
    await klinik.waitForTimeout(1500);
    await klinik.click('#knopf');
    if (!gesendetBundle) throw new Error('kein eingeliefertes Bündel — abholen holt nur das eben eingelieferte');
    const ab = await lauf(k, { schritt: 'abholen', typ: '18842-5', bundleId: gesendetBundle });
    // Sicherung: weiter nur, wenn genau die eingelesene Datei zurückkommt (FHIR-Server können normalisieren: dann inhaltlich gleich)
    const ohneServerfelder = (t) => { const o = JSON.parse(t); delete o.id; if (o.meta) { delete o.meta.versionId; delete o.meta.lastUpdated; delete o.meta.source; } return JSON.stringify(o); };
    const gleich = (x, y) => { try { return ohneServerfelder(x) === ohneServerfelder(y); } catch (_) { return false; } };
    if (!gleich(ab.abgeholt, fs.readFileSync(k.datei, 'utf8'))) throw new Error('abgeholtes Bündel ist nicht die eingelesene Datei — Abbruch vor jedem Upload');
    const get = ab.protokoll.filter((x) => x.methode === 'GET').pop() || {};
    await schritt(klinik, TX.geholt(new URL(k.basis).host, get.methode, get.pfad, get.status, Buffer.byteLength(ab.abgeholt)));
    await klinik.waitForTimeout(1500);
    const key = crypto.randomBytes(32);
    const antwort = hochladen(verschluesseln(ab.abgeholt, key), k.ziel, 'eingang.jose', EINGANG_LOKAL);
    await schritt(klinik, TX.abgelegt(EINGANG_LOKAL ? null : new URL(antwort.url).host));
    const link = 'shlink:/' + b64u(JSON.stringify({ url: antwort.url, key: b64u(key), flag: 'U', label: TX.label, exp: Math.floor(Date.now() / 1000) + 3600 }));
    await klinik.locator('#link').fill(link);
    await klinik.waitForTimeout(4000);

    // App: Link einlesen, Abhol-Seite holt die Datei, Kern legt das Original ab
    await k.ctx.route(HOST + '/**', async (route) => {
      const r = route.request();
      const u = new URL(r.url());
      k.notiz('Abhol-Seite: ' + r.method() + ' ' + u.pathname);
      if (u.pathname === '/holen.php') {
        if (r.method() !== 'GET') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET' }, body: '' });
        return route.fulfill({ status: 200, contentType: 'application/jose', headers: { 'access-control-allow-origin': '*' }, body: abrufen(u.href) });
      }
      const datei = path.join(require(path.join(k.produktRepo, 'tools', 'lib', 'seiten-fertigen.js')).fertigerOrdner(), path.basename(u.pathname));
      if (!fs.existsSync(datei)) return route.fulfill({ status: 404, body: '' });
      const typ = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }[path.extname(datei)];
      return route.fulfill({ status: 200, contentType: typ || 'application/octet-stream', body: fs.readFileSync(datei) });
    });
    await k.zu(app, 'app');
    for (let i = 0; i < 6 && await app.locator('#modal-rueck.an').isVisible().catch(() => false); i++) {   // den Weitergabe-Dialog schließen
      for (const sel of ['#modal-rueck.an #m-verwerfen', '#modal-rueck.an #m-x']) {
        const b = app.locator(sel + ':visible').first();
        if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) { await b.click(); break; }
      }
      await app.waitForTimeout(400);
    }
    await app.waitForTimeout(800);
    await app.locator('[data-einlesen-zentral]').first().click();
    await app.click('[data-iz-link-pickup]');
    await app.locator('#pickup-link').fill(link);
    await app.waitForTimeout(1500);
    await app.click('#m-ok');
    await app.locator('#pickup-findings').waitFor({ state: 'visible', timeout: 10000 });
    await app.waitForTimeout(2500);
    const [abhol] = await Promise.all([app.waitForEvent('popup'), app.click('#m-ok')]);
    await k.zu(abhol, 'abholseite');
    await abhol.locator('#auftrag').waitFor({ state: 'visible', timeout: 10000 });
    await abhol.waitForTimeout(2500);
    await abhol.click('#auftrag-knopf');
    await abhol.waitForTimeout(2000);
    await k.zu(app, 'app');
    await app.waitForTimeout(1500);
    for (let i = 0; i < 6 && await app.locator('#modal-rueck.an').isVisible().catch(() => false); i++) {   // Empfangsdialog schließen
      for (const sel of ['#modal-rueck.an #m-x', '#modal-rueck.an #m-verwerfen']) {
        const b = app.locator(sel + ':visible').first();
        if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) { await b.click(); break; }
      }
      await app.waitForTimeout(500);
    }
    k.notiz('Eingang: ' + get.methode + ' ' + get.pfad + ' ' + get.status + ', ' + Buffer.byteLength(ab.abgeholt) + ' B, über Einmal-Link in die App, offen danach: ' + offen.size);
    return { dokument: get.pfad };
  },
};
