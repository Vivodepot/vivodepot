'use strict';
/* Anfrage auf dem iPhone-Format (390 × 844, WebKit-Tab simuliert). Drei Zusagen:
   1. „Verstanden“ im Hinweis „In der App anlegen“ und „Abbrechen“ im Anlegen führen zurück vor die Anfrage.
   2. Der erste Tipp ins nächste Feld kommt an, auch wenn die eben ausgefüllte Angabe dabei nach oben wandert.
   3. Mit dem Tabulator geht der Fokus ins nächste Feld, statt beim Neuzeichnen verloren zu gehen. */
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');
const { GEBACKENE_PRODUKT_PFADE } = require('./global-setup.js');

const ADRESSE = 'https://probe.invalid/vivodepot.html';
const ANFRAGE = {
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Pflegeheim Beispielhof', zweck: 'Aufnahme', grundlage: 'Heimvertrag',
  vorgang: 'AUF-2026-0001', gueltigBis: '2099-12-31',
  felder: [{ kennung: 'identity.givenName', zweck: 'Anrede', pflicht: true },
    { kennung: 'health.insuranceNumber', zweck: 'Abrechnung', pflicht: true },
    { kennung: 'identity.birthName', zweck: 'Aufnahmebogen', pflicht: false }],
  antwort: { art: 'einmalpasswort', an: 'aufnahme@beispielhof.example.de' },
};
const GEBURTSDATUM = { kennung: 'identity.birthDate', zweck: 'Aufnahmebogen', pflicht: false };
const alsHash = (mehr) => '#anfrage=' + Buffer.from(JSON.stringify({ anfrage: Object.assign({}, ANFRAGE, { felder: ANFRAGE.felder.concat(mehr || []) }) }), 'utf8').toString('base64url');
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function anfrageOeffnen(page, mehr) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  });
  const html = fs.readFileSync(GEBACKENE_PRODUKT_PFADE['privat-de']);
  await page.route('https://probe.invalid/**', (r) => (r.request().url().split('#')[0] === ADRESSE
    ? r.fulfill({ status: 200, contentType: 'text/html', body: html }) : r.fulfill({ status: 404, body: '' })));
  await page.goto(ADRESSE + alsHash(mehr));
  await expect(page.locator('#anfrage-einstieg-angaben')).toBeVisible();
  await page.tap('#m-ok');
  await expect(page.locator('#safari-app-anlegen'), 'Vorbedingung: der iPhone-Hinweis kommt').toBeVisible();
}

test('[Anfrage·iPhone·Verstanden] nach „Verstanden“ steht die Anfrage wieder da', async ({ page }) => {
  await anfrageOeffnen(page);
  await page.tap('#m-ok');
  await expect(page.locator('#safari-app-anlegen')).toHaveCount(0);
  await expect(page.locator('#anfrage-einstieg-angaben')).toBeVisible();
});

const FELD1 = '[data-anfrage-fuellen="health.insuranceNumber"] [data-edit]';
const FELD2 = '[data-anfrage-fuellen="identity.birthName"] [data-edit]';
const uebernommen = (page, kennung) => page.locator('[data-anfrage-kennung="' + kennung + '"] .anfrage-wert');
async function imDepotVorDerAnfrage(page, mehr) {
  await anfrageOeffnen(page, mehr);
  await page.locator('#modal-rueck.an button', { hasText: /Im Browser anlegen/ }).tap();
  await page.fill('#id-vorname', 'Erika'); await page.fill('#id-nachname', 'Probe');
  if (await page.isVisible('#id-pw-eigen-weg')) await page.tap('#id-pw-eigen-weg');
  await page.fill('#id-pw', 'e2e-passwort-123'); await page.fill('#id-pw2', 'e2e-passwort-123');
  await page.tap('#m-ok');
  await expect(page.locator('#anfrage-kopf')).toBeVisible({ timeout: 30000 });
  if (await page.isVisible('#safari-datei-nach-anlegen')) await page.tap('#m-zweit');
}

test('[Anfrage·iPhone·Abbrechen] wer das Anlegen schließt, steht wieder vor der Anfrage', async ({ page }) => {
  await anfrageOeffnen(page);
  await page.locator('#modal-rueck.an button', { hasText: /Im Browser anlegen/ }).tap();
  await expect(page.locator('#id-vorname')).toBeVisible();
  await page.keyboard.press('Escape');   // „Abbrechen“ und das Kreuz gehen denselben Weg
  await expect(page.locator('#anfrage-einstieg-angaben')).toBeVisible();
});

test('[Anfrage·iPhone·Feldwechsel] der erste Tipp ins nächste Feld setzt den Cursor dorthin, beide Angaben sind gespeichert', async ({ page }) => {
  await imDepotVorDerAnfrage(page);
  await page.locator(FELD1).tap();
  await page.keyboard.type('A123456780');
  await page.locator(FELD2).scrollIntoViewIfNeeded();
  const b = await page.locator(FELD2).boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);   // Ort wie gesehen, kein Warten auf ein ruhiges Ziel
  await page.keyboard.type('Muster', { delay: 60 });
  await expect(page.locator(FELD2)).toHaveValue('Muster');
  await page.locator('#anfrage-kopf h3').tap();
  await expect(page.locator('[data-anfrage-fehlt]'), 'danach stehen beide nicht mehr unter „fehlt“').toHaveCount(0);
  await expect(uebernommen(page, 'health.insuranceNumber')).toContainText('A123456780');
  await expect(uebernommen(page, 'identity.birthName')).toContainText('Muster');
  await page.locator('[data-uebergabe-protokoll]').first().dispatchEvent('click');   // die Seitenleiste ist am Handy zugeklappt
  await expect(page.locator('#anfragen-ort [data-anfrage-oeffnen]'), 'die Anfrage liegt genau einmal im Depot').toHaveCount(1);
});

test('[Anfrage·Tastatur] mit dem Tabulator geht es ins nächste Feld, der Fokus geht nicht verloren', async ({ page }) => {
  await imDepotVorDerAnfrage(page);
  await page.locator(FELD1).focus();
  await page.keyboard.type('A123456780');
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-anfrage-fehlt="health.insuranceNumber"]')).toHaveCount(0);
  await expect(page.locator(FELD2)).toBeFocused();
});

/* Was die Anwendung nicht annimmt, bleibt stehen und lässt sich berichtigen, auch wenn sich die Anfrage inzwischen neu zeichnet. */
const teil = (page, k) => page.locator('[data-anfrage-fuellen="identity.birthDate"] [data-datum-teil="' + k + '"]');
async function datumTippen(page, tag, monat, jahr) {
  for (const [k, w] of [['t', tag], ['m', monat], ['j', jahr]]) { await teil(page, k).tap(); await teil(page, k).fill(w); }
}
const woanders = (page) => page.locator('#anfrage-kopf h3').tap();

test('[Anfrage·Abgewiesen] eine abgewiesene Eingabe steht nach dem Neuzeichnen noch im Feld und lässt sich berichtigen', async ({ page }) => {
  await imDepotVorDerAnfrage(page, [GEBURTSDATUM]);
  await page.locator(FELD2).tap();
  await page.keyboard.type('Muster');
  await datumTippen(page, '01', '01', '2099');
  await woanders(page);
  await expect(page.locator('[data-anfrage-fuellen="identity.birthDate"] [role="alert"]'), 'der Fehler steht am Feld, der Cursor bleibt dort').toBeVisible();
  await woanders(page);   // erst jetzt verlässt der Cursor das Feld
  await expect(uebernommen(page, 'identity.birthName'), 'Vorbedingung: neu gezeichnet').toContainText('Muster');
  await expect(uebernommen(page, 'identity.birthDate'), 'Vorbedingung: abgewiesen').toHaveCount(0);
  await expect(teil(page, 'j')).toHaveValue('2099');
  await datumTippen(page, '06', '05', '1980');
  await woanders(page);
  await expect(uebernommen(page, 'identity.birthDate')).toContainText('1980');
});

test('[Anfrage·Abgewiesen·Korrektur] wird eine schon übernommene Angabe falsch geändert, bleibt sie zum Berichtigen stehen', async ({ page }) => {
  await imDepotVorDerAnfrage(page, [GEBURTSDATUM]);
  await datumTippen(page, '06', '05', '1980');
  await page.locator(FELD2).tap();
  await datumTippen(page, '01', '01', '2099');
  await woanders(page);
  await expect(page.locator('[data-anfrage-fuellen="identity.birthDate"] [role="alert"]'), 'der Fehler steht am Feld, der Cursor bleibt dort').toBeVisible();
  await woanders(page);   // erst jetzt verlässt der Cursor das Feld
  await page.waitForTimeout(400);
  await expect(teil(page, 'j')).toHaveValue('2099');
  await datumTippen(page, '06', '05', '1981');
  await woanders(page);
  await expect(uebernommen(page, 'identity.birthDate')).toContainText('1981');
});

test('[Anfrage·Eintragen] „Eintragen“ in einer Zeile lässt die abgewiesene Eingabe einer anderen stehen', async ({ page }) => {
  await imDepotVorDerAnfrage(page, [GEBURTSDATUM]);
  await datumTippen(page, '01', '01', '2099');
  await woanders(page);
  await expect(page.locator('[data-anfrage-fuellen="identity.birthDate"] [role="alert"]')).toBeVisible();
  await page.locator(FELD2).tap();
  await page.keyboard.type('Muster');
  await page.locator('[data-anfrage-fuellen-ok="identity.birthName"]').tap();
  await expect(uebernommen(page, 'identity.birthName')).toContainText('Muster');
  await expect(teil(page, 'j')).toHaveValue('2099');
});

/* Neben einer schon übernommenen, gerade falsch geänderten Angabe zeigt „Eintragen“ in einer anderen Zeile sein Ergebnis sofort. */
async function falschGeaendert(page, mehr) {
  await imDepotVorDerAnfrage(page, [GEBURTSDATUM].concat(mehr || []));
  await datumTippen(page, '06', '05', '1980');
  await page.locator(FELD2).tap();
  await datumTippen(page, '01', '01', '2099');
  await woanders(page);
  await expect(page.locator('[data-anfrage-fuellen="identity.birthDate"] [role="alert"]')).toBeVisible();
}

test('[Anfrage·Eintragen·Neben Korrektur] die eingetragene Angabe erscheint, die falsche Änderung bleibt zum Berichtigen stehen', async ({ page }) => {
  await falschGeaendert(page);
  await page.locator(FELD2).tap();
  await page.keyboard.type('Muster');
  await page.locator('[data-anfrage-fuellen-ok="identity.birthName"]').tap();
  await expect(uebernommen(page, 'identity.birthName')).toContainText('Muster');
  await expect(uebernommen(page, 'identity.birthDate'), 'es gilt weiter die übernommene Angabe').toContainText('1980');
  await expect(teil(page, 'j')).toHaveValue('2099');
  await datumTippen(page, '06', '05', '1981');
  await woanders(page);
  await expect(uebernommen(page, 'identity.birthDate')).toContainText('1981');
  await expect(teil(page, 'j'), 'berichtigt: die Zeile ist fort').toHaveCount(0);
});

test('[Anfrage·Liste] ein neuer Listeneintrag erscheint, die abgewiesene Eingabe einer anderen Zeile bleibt stehen', async ({ page }) => {
  const LISTE = 'identity.idDocuments';
  await falschGeaendert(page, [{ kennung: LISTE, zweck: 'Aufnahmebogen', pflicht: false }]);
  await page.locator('[data-anfrage-fuellen="' + LISTE + '"] [data-eintrag-hinzufuegen]').tap();
  const dialog = page.locator('#modal-inhalt');
  await dialog.locator('[data-edit="documentNumber"]').fill('PROBE-1');
  await page.locator('#m-ok').tap();
  await expect(page.locator('[data-anfrage-kennung="' + LISTE + '"]')).toBeVisible();
  await expect(page.locator('[data-anfrage-fuellen="' + LISTE + '"]'), 'kein zweites Mal anzulegen').toHaveCount(0);
  await expect(teil(page, 'j')).toHaveValue('2099');
});

test('[Zusammenstellen·Liste] eine leere Liste nimmt beim Zusammenstellen einen Eintrag an', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });   // die Leiste steht offen da
  await h.oeffneApp(page);
  await h.depotAnlegenSchnell(page);
  await h.inLeisteKlicken(page, '[data-weitergeben-zentral]');
  await page.click('[data-hz-zusammenstellen]');
  await expect(page.locator('#zus-treffer')).toBeVisible();
  const zeile = page.locator('[data-zus-fuellen="identity.idDocuments"]');
  await page.locator('[data-zus-gruppe="identity"] > summary').click();
  await zeile.locator('[data-eintrag-hinzufuegen]').click();
  await page.locator('#modal-inhalt [data-edit="documentNumber"]').fill('PROBE-1');
  await page.locator('#m-ok').click();
  await expect(zeile, 'die Liste ist ausgefüllt').toHaveCount(0);
  await expect(page.locator('[data-zus-kennung="identity.idDocuments"]')).toBeVisible();
});
