'use strict';
/* Abgelegt, über das Logo verlassen, wieder geöffnet: das Dokument ist da (Befund DOKUMENT-IN-MAPPE-UNGESICHERT, 22.12.2026).
   Vorher zeigte der Kopf nach dem Ablegen weiter „Auf diesem Gerät aktuell“, gesichert wurde nichts, und nach dem nächsten Öffnen
   fehlte das Dokument. Je Weg: ablegen, sonst nichts ändern, über das Logo verlassen, Seite neu laden, mit Passwort öffnen.
   Die Schreibfunktionen einzeln prüft tests/aenderung-markiert-an-der-quelle.test.js. Stufe: Gruppe am Zugkopf. */
const { test, expect } = require('@playwright/test');
const { depotAnlegenSchnell: depotAnlegen, fsaStandardAttrappeEinrichten, oeffneSektor, setzeFeld, starteLokalenServer, mappeOeffnen } = require('./helpers');

const PW = 'ablegen-schliessen-2026';
const pdf = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + name, 'utf8') });
const png = (name) => ({ name, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64') });

let srv;
test.beforeAll(async () => { srv = await starteLokalenServer(); });
test.afterAll(() => srv.close());

// Der Speicherstatus im Kopf: auf dem Gerät gesichert, keine offene Änderung. Ohne Sicherungskopie steht er dann rot (Entscheidung 17.11.2026).
const gesichert = (page) => expect(page.locator('#tb-save-status')).toHaveClass(/ist-(?:gespeichert|keine-datei)/);
const waehlen = async (page, knopf, dateien) => {
  const [wahl] = await Promise.all([page.waitForEvent('filechooser'), page.click(knopf)]);
  await wahl.setFiles(dateien);
};
async function depotGesichert(page) {
  await fsaStandardAttrappeEinrichten(page);
  await page.goto(`http://localhost:${srv.address().port}/vivodepot.html`);
  await depotAnlegen(page, { name: 'Anna Beispiel', pw: PW });
  await oeffneSektor(page, 'identity');
  await setzeFeld(page, 'street', 'Beispielweg 1');
  await gesichert(page);
}
async function ueberDasLogoVerlassen(page, info, bild) {
  await page.click('#tb-marke');
  // Die Rückfrage steht; „trotzdem schließen“ verwirft nichts, was schon auf dem Gerät liegt.
  await expect(page.locator('#m-dritt')).toBeVisible();
  if (bild) await page.screenshot({ path: info.outputPath(bild) });
  await page.click('#m-dritt');
  await expect(page.locator('#app.an')).toHaveCount(0);
}
async function wiederOeffnen(page) {
  await page.reload();
  const pw = page.locator('input[type=password]:visible').first();
  await pw.waitFor();
  await pw.fill(PW);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#app.an', { state: 'attached', timeout: 15000 });
}
async function mappeZahl(page, zahl) {
  await mappeOeffnen(page);
  await expect(page.locator('.mappe-liste [data-mappe-id]')).toHaveCount(zahl);
}

test('[Ablegen·einzeln] eine Datei aus der Mappe', async ({ page }, info) => {
  await depotGesichert(page);
  await mappeOeffnen(page);
  await waehlen(page, '#mappe-add', [pdf('mietvertrag.pdf')]);
  await page.click('#m-ok');
  await mappeZahl(page, 1);
  await gesichert(page);
  await page.screenshot({ path: info.outputPath('nach-dem-ablegen.png') });
  await ueberDasLogoVerlassen(page, info, 'rueckfrage-beim-verlassen.png');
  await wiederOeffnen(page);
  await mappeZahl(page, 1);
  await page.screenshot({ path: info.outputPath('nach-dem-wieder-oeffnen.png') });
});

test('[Ablegen·mehrere] drei Dateien auf einmal', async ({ page }, info) => {
  await depotGesichert(page);
  await mappeOeffnen(page);
  await waehlen(page, '#mappe-add', [pdf('eins.pdf'), pdf('zwei.pdf'), png('drei.png')]);
  await page.click('#m-ok');
  await mappeZahl(page, 3);
  await gesichert(page);
  await ueberDasLogoVerlassen(page, info);
  await wiederOeffnen(page);
  await mappeZahl(page, 3);
});

test('[Ablegen·Foto] „Foto aufnehmen“ im Bereich', async ({ page }, info) => {
  await depotGesichert(page);
  await oeffneSektor(page, 'housing');
  const panel = page.locator('.doku-panel');
  if (!(await panel.evaluate((el) => el.open))) await panel.locator('summary').first().click();
  await waehlen(page, '[data-dok-hinzu-weg="foto"]', [png('Impfpass.png')]);
  await page.click('#m-ok');
  await expect(page.locator('[id^="dok-"].feld-hervorgehoben')).toContainText('Impfpass');
  await gesichert(page);
  await ueberDasLogoVerlassen(page, info);
  await wiederOeffnen(page);
  await mappeZahl(page, 1);
});

test('[Ablegen·Feld] das Foto im Kopf des Bereichs', async ({ page }, info) => {
  await depotGesichert(page);
  await waehlen(page, '#deckblatt-foto', [png('ich.png')]);
  await page.click('#m-ok');
  await expect(page.locator('#deckblatt-foto img')).toBeVisible();
  await gesichert(page);
  await ueberDasLogoVerlassen(page, info);
  await wiederOeffnen(page);
  await oeffneSektor(page, 'identity');
  await expect(page.locator('#deckblatt-foto img')).toBeVisible();
});

test('[Anlegen·Person] eine Person in „Meine Menschen“', async ({ page }, info) => {
  await depotGesichert(page);
  await oeffneSektor(page, 'people');
  await page.locator('[data-person-hinzufuegen]').first().click();
  await page.fill('#modal-inhalt [data-edit="name"]', 'Berta Beispiel');
  await page.click('#m-ok');
  await expect(page.locator('#content')).toContainText('Berta Beispiel');
  await gesichert(page);
  await ueberDasLogoVerlassen(page, info);
  await wiederOeffnen(page);
  await oeffneSektor(page, 'people');
  await expect(page.locator('#content')).toContainText('Berta Beispiel');
});
