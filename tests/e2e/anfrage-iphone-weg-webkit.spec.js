'use strict';
/* Die Anfrage auf dem iPhone-Profil in WebKit, ohne nachgestellte Signale.
   @webkit-gegenstueck-zu: tests/e2e/anfrage-iphone-weg.spec.js
   Die Probe daneben fährt Chromium mit gesetzten Werten und geht alle Fälle durch; hier die drei Wege, die am Browser hängen:
   zurück aus dem Hinweis „In der App anlegen“, der Tipp ins nächste Feld, eine abgewiesene Eingabe beim Neuzeichnen.
   Unter Linux erkennt der Kern in WebKit kein iPhone; dort werden die Wege ausgelassen (tests/e2e/webkit-plattform.js). */
const fs = require('node:fs');
const { test, expect, webkit, devices } = require('@playwright/test');
const { GEBACKENE_PRODUKT_PFADE } = require('./global-setup.js');
const { safariSignaleVomWebkit, GRUND_OHNE_SAFARI_SIGNALE } = require('./webkit-plattform.js');

// FIXME-ID: ANFRAGE-IPHONE-WEBKIT-NUR-MACOS
test.skip(!safariSignaleVomWebkit(), GRUND_OHNE_SAFARI_SIGNALE);

const ADRESSE = 'https://probe.invalid/vivodepot.html';
const ANFRAGE = {
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Pflegeheim Beispielhof', zweck: 'Aufnahme', grundlage: 'Heimvertrag',
  vorgang: 'AUF-2026-0001', gueltigBis: '2099-12-31',
  felder: [{ kennung: 'health.insuranceNumber', zweck: 'Abrechnung', pflicht: true },
    { kennung: 'identity.birthName', zweck: 'Aufnahmebogen', pflicht: false },
    { kennung: 'identity.birthDate', zweck: 'Aufnahmebogen', pflicht: false }],
  antwort: { art: 'einmalpasswort', an: 'aufnahme@beispielhof.example.de' },
};
const HASH = '#anfrage=' + Buffer.from(JSON.stringify({ anfrage: ANFRAGE }), 'utf8').toString('base64url');
const FELD1 = '[data-anfrage-fuellen="health.insuranceNumber"] [data-edit]';
const FELD2 = '[data-anfrage-fuellen="identity.birthName"] [data-edit]';
const uebernommen = (page, kennung) => page.locator('[data-anfrage-kennung="' + kennung + '"] .anfrage-wert');
const teil = (page, k) => page.locator('[data-anfrage-fuellen="identity.birthDate"] [data-datum-teil="' + k + '"]');
const woanders = (page) => page.locator('#anfrage-kopf h3').tap();

/* Ein eigener WebKit-Browser je Fall, die Anfrage ist offen und der iPhone-Hinweis steht da; geschlossen wird in jedem Ausgang. */
async function amIphone(fn) {
  const browser = await webkit.launch(require('../../tools/lib/netz-sperre.js').mitSperre());
  try {
    const page = await (await browser.newContext(Object.assign({}, devices['iPhone 13'], { locale: 'de-DE' }))).newPage();
    const html = fs.readFileSync(GEBACKENE_PRODUKT_PFADE['privat-de']);
    await page.route('https://probe.invalid/**', (r) => (r.request().url().split('#')[0] === ADRESSE
      ? r.fulfill({ status: 200, contentType: 'text/html', body: html }) : r.fulfill({ status: 404, body: '' })));
    await page.goto(ADRESSE + HASH);
    await expect(page.locator('#anfrage-einstieg-angaben')).toBeVisible();
    await page.tap('#m-ok');
    await expect(page.locator('#safari-app-anlegen'), 'WebKit löst den iPhone-Hinweis selbst aus').toBeVisible();
    await fn(page);
  } finally { await browser.close(); }
}
async function imDepot(page) {
  await page.locator('#modal-rueck.an button', { hasText: /Im Browser anlegen/ }).tap();
  await page.fill('#id-vorname', 'Erika'); await page.fill('#id-nachname', 'Probe');
  if (await page.isVisible('#id-pw-eigen-weg')) await page.tap('#id-pw-eigen-weg');
  await page.fill('#id-pw', 'e2e-passwort-123'); await page.fill('#id-pw2', 'e2e-passwort-123');
  await page.tap('#m-ok');
  await expect(page.locator('#anfrage-kopf')).toBeVisible({ timeout: 60000 });
  if (await page.isVisible('#safari-datei-nach-anlegen')) await page.tap('#m-zweit');
}
async function datumTippen(page, tag, monat, jahr) {
  for (const [k, w] of [['t', tag], ['m', monat], ['j', jahr]]) { await teil(page, k).tap(); await teil(page, k).fill(w); }
}

test('[Anfrage·iPhone·WebKit] nach „Verstanden“ steht die Anfrage wieder da', async () => {
  test.setTimeout(120000);
  await amIphone(async (page) => {
    await page.tap('#m-ok');
    await expect(page.locator('#safari-app-anlegen')).toHaveCount(0);
    await expect(page.locator('#anfrage-einstieg-angaben')).toBeVisible();
  });
});

test('[Anfrage·iPhone·WebKit·Feldwechsel] der erste Tipp ins nächste Feld setzt den Cursor dorthin, beide Angaben sind übernommen', async () => {
  test.setTimeout(120000);
  await amIphone(async (page) => {
    await imDepot(page);
    // Die Meldung nach dem Anlegen liegt auf dem kleinen Bildschirm über dem Feld und nähme den Tipp an den gesehenen Ort an.
    await expect(page.locator('#toast-host .toast')).toHaveCount(0, { timeout: 30000 });
    await page.locator(FELD1).tap();
    await page.keyboard.type('A123456780');
    await page.locator(FELD2).scrollIntoViewIfNeeded();
    const b = await page.locator(FELD2).boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);   // Ort wie gesehen, kein Warten auf ein ruhiges Ziel
    await page.keyboard.type('Muster', { delay: 60 });
    await expect(page.locator(FELD2)).toHaveValue('Muster');
    await woanders(page);
    await expect(uebernommen(page, 'health.insuranceNumber')).toContainText('A123456780');
    await expect(uebernommen(page, 'identity.birthName')).toContainText('Muster');
  });
});

test('[Anfrage·iPhone·WebKit·Neben Korrektur] die eingetragene Angabe erscheint, die falsche Änderung bleibt zum Berichtigen stehen', async () => {
  test.setTimeout(120000);
  await amIphone(async (page) => {
    await imDepot(page);
    await datumTippen(page, '06', '05', '1980');
    await page.locator(FELD2).tap();
    await datumTippen(page, '01', '01', '2099');
    await woanders(page);
    await expect(page.locator('[data-anfrage-fuellen="identity.birthDate"] [role="alert"]')).toBeVisible();
    await page.locator(FELD2).tap();
    await page.keyboard.type('Muster');
    await page.locator('[data-anfrage-fuellen-ok="identity.birthName"]').tap();
    await expect(uebernommen(page, 'identity.birthName')).toContainText('Muster');
    await expect(teil(page, 'j')).toHaveValue('2099');
    await datumTippen(page, '06', '05', '1981');
    await woanders(page);
    await expect(uebernommen(page, 'identity.birthDate')).toContainText('1981');
  });
});
