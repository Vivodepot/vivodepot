'use strict';
/* Auslieferungsprobe am Abnahme-Ordner — die Probe vor jedem Release, headless und ohne Testfläche.

   Gefahren wird auf genau den Bytes eines Ordners, wie tools/vier-produkte-erzeugen.js --wie-ausgeliefert ihn baut (mit sw.js
   daneben), über http://127.0.0.1 (ein Server dieser Probe), nur über die Oberfläche. Keine Testfläche: das
   ausgelieferte Produkt trägt die Testfläche nicht. Dateien (Sicherung, PDF, IPS) fängt Playwright als Download in seinem
   eigenen Temp-Ordner; nichts landet im Download-Ordner der Person.

   Umgebung:
     VD_PRODUKT_ORDNER=<abnahme-ordner>  der geprüfte Ordner (privat-de/, vivodepot-lesen.html, …). Ohne: diese Probe baut
                                          privat-de wie ausgeliefert in ein Temp-Verzeichnis und legt die Lese-App daneben.
     VD_ALT_ORDNER=<abnahme-ordner>      die Fassung davor. Mit: ein Depot entsteht dort und öffnet im neuen Ordner unter
                                          derselben Herkunft (Gerätespeicher). Ohne: die Altdatei aus
                                          tests/fixtures/vorfuehrung-zugang-zum-recht/ öffnet im neuen Ordner.

   Schritte: (1) Altbestand öffnet und wird aktualisiert, Medikation bleibt · (2) anlegen mit Wiederherstellungs-Code, das
   Code-Fenster als Blatt bei 375 px · (3) Medikationszeile mit Etiketten, Sicherungskopie ohne Klartext · (4) öffnen mit
   Passwort, mit Code und neuem Passwort, danach altes Passwort abgewiesen · (5) Arzttermin: PDF/A, IPS, QR · (6) Vollimport
   und Lese-App de/en · (7) Service Worker registriert, App lädt offline neu · zuletzt: Prüfsummen des Ordners vorher = nachher.
   Die Prüfungen auf Datei-Ebene stehen rein in auslieferungsprobe-ordner-pruefen.js, ihre Rot-Beweise in
   tests/auslieferungsprobe-ordner-pruefen.test.js. */
const { test, expect } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const P = require('./auslieferungsprobe-ordner-pruefen.js');
const { oeffneSektor, rubrikOeffnen, einmalDialogeSchliessen } = require('./helpers.js');

const REPO = path.join(__dirname, '..', '..');
const ALT_DATEI = path.join(REPO, 'tests', 'fixtures', 'vorfuehrung-zugang-zum-recht', 'altdatei-demo-de-2026-09-10.vivodepot');
const ALT_DATEI_PW = 'zugang-zum-recht-vorfuehrung-2026';   // steht im README der Fixture
const ALT_DATEI_NAME = 'Elisabeth Wredenhagen Sonnenschein';   // givenName, familyName, secondLastName der Fixture, wie die Übersicht sie zeigt
const MEDIKAMENT = { name: 'Ramipril', staerke: '5 mg', wann: 'morgens' };
// Je Lauf frisch, nie ausgegeben.
const PW1 = 'Pa-' + crypto.randomBytes(12).toString('base64url');
const PW2 = 'Pb-' + crypto.randomBytes(12).toString('base64url');
const PRODUKT = 'privat-de';
const LESE_APP = path.join(REPO, 'vivodepot-lesen.html');

test.describe.configure({ mode: 'serial' });

const lauf = { neu: null, alt: process.env.VD_ALT_ORDNER ? path.resolve(process.env.VD_ALT_ORDNER) : null, temp: null, server: null, basis: null, summenVorher: null, sicherung: null };

function serverStarten(wurzeln) {
  const typ = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer((q, r) => {
    const teile = decodeURIComponent(new URL(q.url, 'http://x').pathname).split('/').filter(Boolean);
    const wurzel = wurzeln[teile.shift()];
    const p = wurzel && path.join(wurzel, ...teile);
    if (!p || !p.startsWith(wurzel + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': typ[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(p).pipe(r);
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res(srv)));
}

// Wie in der Auslieferung ohne Dateiziel-Wähler: das Depot liegt im Gerätespeicher, Sicherung und Ausgaben kommen als Download.
async function ohneDateiWaehler(page) {
  await page.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch (_) { /* fehlt schon */ } });
}

function seiteBeobachten(page) {
  const f = [];
  page.on('pageerror', (e) => f.push('pageerror: ' + e.message));
  return f;
}

// Die Schemaversion, die eine ausgelieferte Datei schreibt (SCHEMA_VERSION_AKTUELL im Kern).
function schemaVersionDerDatei(datei) {
  const m = /const SCHEMA_VERSION_AKTUELL = (\d+)/.exec(fs.readFileSync(datei, 'utf8'));
  expect(m, 'SCHEMA_VERSION_AKTUELL in ' + datei).toBeTruthy();
  return Number(m[1]);
}

// Die Medikation steht als Zeile mit Eingabefeldern, nicht als Text: der
// Name liegt im Wert eines Feldes, den der Seitentext von body nicht enthält. Geprüft wird nur der Wert, als Text im Inhalt
// oder als Wert eines Feldes, nie eine Beschriftung oder ein Aufbau der Anzeige: so bleibt die Probe gleich, ob die Fassung
// den Eintrag als Feld, als Chip oder als beschriftete Zeile zeigt. Die Zeile für einen neuen Eintrag zählt nicht mit, sie
// hält getippten, noch nicht gespeicherten Text. Rot-Beweis: Schritt 1 verlangt mit einem fremden Namen ein Rot.
async function medikamentImBereich(page, name = MEDIKAMENT.name, timeout = 10000) {
  await oeffneSektor(page, 'health');
  await expect.poll(() => page.locator('#content').evaluate((el, n) =>
    el.innerText.includes(n)
      || Array.from(el.querySelectorAll('input, textarea')).some((i) => !i.closest('[data-med-neu-zeile]') && String(i.value || '').includes(n)),
  name), { message: 'Medikament ' + name + ' im Bereich Gesundheit', timeout }).toBe(true);
}

async function download(page, ausloesen) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), ausloesen()]);
  return { name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) };
}

async function anlegenMitEtiketten(page, { vorname, nachname, pw }) {
  await page.fill('#id-vorname', vorname);
  await page.fill('#id-nachname', nachname);
  if (await page.locator('#id-pw-eigen-weg').isVisible().catch(() => false) && !(await page.locator('#id-pw').isVisible())) await page.click('#id-pw-eigen-weg');
  const pws = page.locator('input[type=password]:visible');
  await expect(pws).toHaveCount(2);
  await pws.nth(0).fill(pw);
  await pws.nth(1).fill(pw);
}

async function mitPasswortOeffnen(page, pw) {
  await page.locator('input[type=password]:visible').first().fill(pw);
  await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
}

test.beforeAll(async () => {
  test.setTimeout(240000);
  if (process.env.VD_PRODUKT_ORDNER) lauf.neu = path.resolve(process.env.VD_PRODUKT_ORDNER);
  else {
    // Ein Ordner wie ausgeliefert (konfektionieren mit wieAusgeliefert, wie tools/vier-produkte-erzeugen.js), die Lese-App daneben.
    const { konfektionieren } = require(path.join(REPO, 'tools', 'produkt-konfektionieren.js'));
    const { PRODUKTE, modulDateienFuer } = require(path.join(REPO, 'tools', 'lib', 'vier-produkte.js'));
    const { ladeIssuer } = require(path.join(REPO, 'tests', 'load-issuer.js'));
    lauf.temp = fs.mkdtempSync(path.join(os.tmpdir(), 'auslieferungsprobe-ordner-'));   // geräumt in afterAll
    const ordner = lauf.temp;
    konfektionieren({
      ziel: ordner, slug: PRODUKT, modulauswahl: [], wieAusgeliefert: true,
      vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt,
      unsignierteModulDateien: modulDateienFuer(PRODUKTE.find((x) => x.slug === PRODUKT)),
    });
    fs.copyFileSync(LESE_APP, path.join(ordner, 'vivodepot-lesen.html'));
    lauf.neu = ordner;
  }
  const ordnerKern = path.join(lauf.neu, PRODUKT, 'vivodepot.html');   // im geprüften Ordner, nie im Baum
  expect(fs.existsSync(ordnerKern), 'Ordner ohne ' + PRODUKT).toBe(true);
  expect(fs.existsSync(path.join(lauf.neu, PRODUKT, 'sw.js')), 'Ordner nicht wie ausgeliefert: sw.js fehlt').toBe(true);
  lauf.summenVorher = P.pruefsummenLesen(lauf.neu);
  lauf.server = await serverStarten(lauf.alt ? { neu: lauf.neu, alt: lauf.alt } : { neu: lauf.neu });
  lauf.basis = 'http://127.0.0.1:' + lauf.server.address().port;
});

test.afterAll(async () => {
  if (lauf.server) await new Promise((r) => lauf.server.close(r));
  if (lauf.temp) fs.rmSync(lauf.temp, { recursive: true, force: true });
});

const NEU_URL = () => lauf.basis + '/neu/' + PRODUKT + '/vivodepot.html';

test('[Auslieferungsprobe·1] ein Depot der Fassung davor öffnet, wird aktualisiert, die Angaben bleiben', async ({ page }) => {
  test.setTimeout(180000);
  const fehler = seiteBeobachten(page);
  await ohneDateiWaehler(page);
  if (lauf.alt) {
    await page.goto(lauf.basis + '/alt/' + PRODUKT + '/vivodepot.html');
    await page.locator('#w-anlegen, #w-anfangen').first().click();
    if (!(await page.locator('#id-vorname').isVisible().catch(() => false))) {
      await page.locator(':is([data-anlegen-weg], #tb-pw-hinweis, [data-bereich-leer="vorschau"] [data-umschau-eintragen]):visible').first().click();
    }
    await anlegenMitEtiketten(page, { vorname: 'Otto', nachname: 'Altfassung', pw: PW1 });
    await page.click('#m-ok');
    await einmalDialogeSchliessen(page);
    await oeffneSektor(page, 'health');
    const feld = page.getByRole('textbox', { name: 'Medikamente (laufend)' });
    if (await feld.count()) {
      await feld.first().fill(MEDIKAMENT.name + ' ' + MEDIKAMENT.staerke + ' ' + MEDIKAMENT.wann);   // Chip-Feld der Fassung davor
      await feld.first().press('Enter');
    } else {
      await rubrikOeffnen(page, '[data-chip-liste="medicationOngoing"]');
      const zeile = page.locator('#content [data-medikation-liste] [data-med-neu-zeile]');
      await zeile.locator('[data-med-neu="name"]').fill(MEDIKAMENT.name);
      await zeile.locator('[data-med-neu="strength"]').fill(MEDIKAMENT.staerke);
      await zeile.locator('[data-med-neu="dosis"]').fill(MEDIKAMENT.wann);
      await zeile.locator('[data-med-neu-speichern]').click();
    }
    await medikamentImBereich(page);
    await page.waitForTimeout(2500);   // der Gerätespeicher schreibt nach der Eingabe
    await page.goto(NEU_URL());
    await mitPasswortOeffnen(page, PW1);
  } else {
    await page.goto(NEU_URL());
    await page.click('#w-datei');
    await page.setInputFiles('#co-datei', ALT_DATEI);
    await page.fill('#co-pw', ALT_DATEI_PW);
    await page.click('#w-oeffnen');
  }
  await page.waitForSelector('#app.an', { state: 'attached', timeout: 30000 });
  // Der Hinweis erscheint nur, wenn die Schemaversion beim Öffnen steigt. Haben beide Fassungen dieselbe, öffnet das Depot
  // ohne Migration, und ein Hinweis wäre falsch. Die Altdatei der Fixture stammt aus einer älteren Schemaversion.
  const schemaNeu = schemaVersionDerDatei(path.join(lauf.neu, PRODUKT, 'vivodepot.html'));
  const migriert = lauf.alt ? schemaVersionDerDatei(path.join(lauf.alt, PRODUKT, 'vivodepot.html')) < schemaNeu : true;
  const hinweis = page.getByText('Depot beim Öffnen aktualisiert');
  if (migriert) {
    await expect(hinweis).toBeVisible();
    // Der Hinweis ist ein Dialog. Solange er offen steht, nimmt die Seite keinen Klick auf die Bereiche an, und der
    // Bereichswechsel in medikamentImBereich hinge bis zur Frist. „Später“ schließt ihn, ohne etwas zu sichern.
    await page.locator('#migrations-hinweis').waitFor({ state: 'visible' });
    await page.click('#m-zweit');
    await expect(page.locator('#migrations-hinweis')).toHaveCount(0);
  } else await expect(hinweis).toHaveCount(0);
  if (lauf.alt) await medikamentImBereich(page);
  else await expect(page.locator('body')).toContainText(ALT_DATEI_NAME);
  // Rot-Beweis der Prüfung selbst: ein Name, der nirgends gespeichert ist, findet sie nicht.
  let fremdGefunden = true;
  try { await medikamentImBereich(page, 'Nichtgespeichertol', 1500); } catch (_) { fremdGefunden = false; }
  expect(fremdGefunden, 'medikamentImBereich findet einen nicht gespeicherten Namen').toBe(false);
  expect(fehler).toEqual([]);
});

test('[Auslieferungsprobe·2–5] anlegen mit Code als Blatt, Medikation, Sicherung ohne Klartext, Passwort und Code, Arzttermin', async ({ page }) => {
  test.setTimeout(300000);
  const fehler = seiteBeobachten(page);
  await ohneDateiWaehler(page);
  await page.setViewportSize({ width: 375, height: 812 });
  let code;

  await test.step('2: anlegen, Wiederherstellungs-Code im Blatt bei 375 px einrichten', async () => {
    await page.goto(NEU_URL());
    await page.click('#w-anlegen');
    await page.waitForSelector('#id-vorname', { state: 'visible' });
    await anlegenMitEtiketten(page, { vorname: 'Nora', nachname: 'Neufassung', pw: PW1 });
    await page.click('#m-ok');
    await expect(page.locator('#whc-code')).toBeVisible({ timeout: 30000 });
    const blatt = await page.locator('#whc-code').evaluate((c) => {
      const m = c.closest('.modal'); const r = m.getBoundingClientRect();
      return { klasse: m.className, links: Math.round(r.left), breite: Math.round(r.width) };
    });
    expect(blatt.klasse).toMatch(/\bmodal-blatt\b/);
    expect([blatt.links, blatt.breite]).toEqual([0, 375]);
    code = (await page.locator('#whc-code').textContent()).replace(/[^0-9A-Za-z]/g, '');
    expect(code.length).toBeGreaterThanOrEqual(20);
    await page.fill('#whc-kontrolle', code);
    await page.click('#m-ok');
    await expect(page.locator('#whc-code')).toHaveCount(0);
    await einmalDialogeSchliessen(page);
    const reste = await page.evaluate((c) => [...document.querySelectorAll('input, textarea')].filter((e) => e.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().includes(c.toUpperCase())).length, code);
    expect(reste, 'der Code steht nach dem Einrichten in keinem Feld').toBe(0);
  });

  await test.step('3: Medikationszeile mit Etiketten, gespeicherte Zeile beschriftet', async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await oeffneSektor(page, 'health');
    await rubrikOeffnen(page, '[data-chip-liste="medicationOngoing"]');
    const zeile = page.locator('#content [data-medikation-liste] [data-med-neu-zeile]');
    for (const f of ['name', 'strength', 'dosis']) await expect(zeile.locator(`label:has([data-med-neu="${f}"]) .med-feld-etikett`)).toBeVisible();
    await expect(zeile.locator('[data-med-neu-speichern]')).toHaveClass(/(^|\s)btn(\s|$)/);
    await expect(zeile.locator('[data-med-neu-abbrechen]')).toHaveClass(/(^|\s)btn btn-sek(\s|$)/);
    await zeile.locator('[data-med-neu="name"]').fill(MEDIKAMENT.name);
    await zeile.locator('[data-med-neu="strength"]').fill(MEDIKAMENT.staerke);
    await zeile.locator('[data-med-neu="dosis"]').fill(MEDIKAMENT.wann);
    await zeile.locator('[data-med-neu-speichern]').click();
    const gespeichert = page.locator('#content [data-medikation-liste] .med-feld-etikett:visible');
    await expect.poll(() => gespeichert.count()).toBeGreaterThanOrEqual(3);
  });

  await test.step('3: Sicherungskopie — VIVODEPOT, kryptoVersion 4, kein Klartext', async () => {
    await page.getByRole('button', { name: 'Mein Depot' }).click();
    const d = await download(page, () => page.getByRole('menuitem', { name: 'Sicherungskopie erstellen' }).click());
    expect(P.sicherungPruefen(d.bytes, { klartext: ['Nora', 'Neufassung', MEDIKAMENT.name, MEDIKAMENT.wann, MEDIKAMENT.staerke] })).toEqual([]);
    lauf.sicherung = path.join(os.tmpdir(), 'auslieferungsprobe-' + process.pid + '-' + Date.now() + '.vivodepot');
    fs.writeFileSync(lauf.sicherung, d.bytes);
    const angekommen = page.getByRole('button', { name: 'Ja, angekommen' });
    if (await angekommen.isVisible().catch(() => false)) await angekommen.click();
  });

  await test.step('4: neu laden, mit Passwort öffnen', async () => {
    await page.reload();
    await mitPasswortOeffnen(page, PW1);
    await page.waitForSelector('#app.an', { state: 'attached', timeout: 30000 });
    await expect(page.locator('body')).toContainText('Nora');
  });

  await test.step('4: mit Code und neuem Passwort öffnen; danach öffnet das alte Passwort nicht mehr', async () => {
    await page.reload();
    await page.click('#co-code');
    await page.fill('#whc-code-ein', code);
    await page.fill('#whc-pw-neu', PW2);
    await expect(page.locator('#whc-pw-neu2')).toBeVisible();
    await page.fill('#whc-pw-neu2', PW2);
    const probe = page.getByLabel('Zur Probe', { exact: false });
    if (await probe.isVisible().catch(() => false)) await probe.fill(PW2);
    await page.click('#whc-oeffnen');
    await page.waitForSelector('#app.an', { state: 'attached', timeout: 30000 });
    await page.reload();
    await mitPasswortOeffnen(page, PW1);
    await expect(page.getByRole('alert').filter({ hasText: 'Das Passwort stimmt nicht.' })).toBeVisible();
    await mitPasswortOeffnen(page, PW2);
    await page.waitForSelector('#app.an', { state: 'attached', timeout: 30000 });
    await medikamentImBereich(page);
  });

  await test.step('5: Arzttermin — PDF/A mit Anhängen, IPS mit Medikation, QR', async () => {
    await page.locator('#sidebar').getByRole('button', { name: 'Arzttermin' }).click();
    await page.getByRole('button', { name: /Zusammenstellen/ }).click();
    await page.getByRole('textbox', { name: 'An', exact: true }).fill('Praxis Probe');
    for (const [etikett, wert] of [['Tag', '01'], ['Monat', '02'], ['Jahr', '1960']]) {
      const f = page.getByLabel(etikett, { exact: true });
      if (await f.isVisible().catch(() => false)) await f.fill(wert);
    }
    await page.getByRole('dialog').getByRole('button', { name: 'Herausgeben', exact: true }).click();
    await page.getByRole('button', { name: 'Ja', exact: true }).click();
    const speichern = page.getByRole('button', { name: 'Speichern', exact: true });
    await expect(speichern).toHaveCount(2);
    const pdf = await download(page, () => speichern.nth(0).click());
    const ips = await download(page, () => speichern.nth(1).click());
    const [pdfD, ipsD] = /\.pdf$/i.test(pdf.name) ? [pdf, ips] : [ips, pdf];
    expect(pdfD.name).toMatch(/\.pdf$/i);
    expect(P.pdfPruefen(pdfD.bytes, { wort: MEDIKAMENT.name, eingebettet: 1 })).toEqual([]);
    expect(P.ipsPruefen(ipsD.bytes, { medikament: MEDIKAMENT.name + ' ' + MEDIKAMENT.staerke, dosierung: MEDIKAMENT.wann })).toEqual([]);
    await page.getByRole('button', { name: 'Zeigen', exact: true }).click();
    await expect(page.getByText(/Teil 1 von \d/)).toBeVisible();
    await page.getByRole('button', { name: 'Schließen' }).last().click();
  });
  expect(fehler).toEqual([]);
});

test('[Auslieferungsprobe·6] Vollimport auf leerem Gerät und Lese-App de/en öffnen die Sicherung', async ({ page }) => {
  test.setTimeout(180000);
  expect(lauf.sicherung, 'Sicherung aus Schritt 3').toBeTruthy();
  const fehler = seiteBeobachten(page);
  await ohneDateiWaehler(page);
  await page.goto(NEU_URL());
  await page.click('#w-datei');
  await page.setInputFiles('#co-datei', lauf.sicherung);
  await page.fill('#co-pw', PW1);
  await page.click('#w-oeffnen');
  await page.waitForSelector('#app.an', { state: 'attached', timeout: 30000 });
  await medikamentImBereich(page);

  for (const sprache of ['de', 'en']) {
    await page.goto(lauf.basis + '/neu/vivodepot-lesen.html');
    if (sprache === 'en') {
      await page.click('#sprache-en');
      await expect(page.locator('h1').first()).toContainText('Reading view');
    }
    await page.setInputFiles('#datei-input', lauf.sicherung);
    await page.fill('#pw-feld', PW1);
    await page.locator('#pw-form button[type=submit]').click();
    await expect(page.locator('body')).toContainText('Nora');
    if (sprache === 'de') {
      await page.locator('[data-sektor="health"]').first().click();
      await expect(page.locator('body')).toContainText('Hinterlegt, nur mit Freigabe sichtbar');
    }
  }
  fs.rmSync(lauf.sicherung, { force: true });
  expect(fehler).toEqual([]);
});

test('[Auslieferungsprobe·7] der Service Worker registriert sich und die App lädt offline neu', async ({ page, context }) => {
  test.setTimeout(120000);
  await page.goto(NEU_URL());
  expect(await page.evaluate(() => window.__abWerkServiceWorkerVorhanden)).toBe(true);
  const reg = await page.evaluate(() => Promise.race([
    navigator.serviceWorker.ready.then((r) => ({ aktiv: !!r.active, skript: r.active ? r.active.scriptURL.split('/').pop() : null })),
    new Promise((res) => setTimeout(() => res(null), 20000)),
  ]));
  expect(reg, 'sw.js registriert sich').toEqual({ aktiv: true, skript: 'sw.js' });
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator('#w-anlegen, #co-pw').first()).toBeVisible();
  } finally { await context.setOffline(false); }
});

test('[Auslieferungsprobe·Ordner] die Prüfsummen des Ordners sind nach der Probe dieselben', () => {
  expect(P.pruefsummenVergleichen(lauf.summenVorher, P.pruefsummenLesen(lauf.neu))).toEqual([]);
});
