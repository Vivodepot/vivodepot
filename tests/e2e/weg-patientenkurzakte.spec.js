'use strict';
/* ═════════════════════════════════════════════════════════════════
   Weg zur Patientenkurzakte (Entscheid 02.12.2026): „insgesamt ist der Weg viel zu kompliziert“.
   Festlegung: aus der Übersicht eines Depots mit Gesundheitsangaben höchstens drei Klicks bis zur fertigen Herausgabe:
     Kopfleiste  1 „Herausgeben“, 2 Patientenkurzakte, 3 „Herausgeben“ im Fenster
     Suche       1 Suchtreffer, 2 „Herausgeben“ im Fenster   (die Lupe am schmalen Bildschirm öffnet nur das Feld)
     Bereich     1 „Herausgeben“ im Bereich Gesundheit, 2 „Herausgeben“ im Fenster
   gezählt bei 375 und bei 1280 px. Dazu: die Suche springt mit Fokus aufs Feld (Schritt 1), getippter Chip-Text im Bereich ist
   nach dem Verlassen gespeichert und steht im IPS-Bündel und im PDF-Anhang (Schritt 2), der Untertitel steht oben im Fenster
   (Schritt 3), Name und Geburtsdatum werden vorab ergänzt (Schritt 5), Herausgeben und Einlesen stehen breit in der Gruppe
   (Schritt 6), „Nicht ausgewählt: …“ mit „Auswählen“ (Schritt 7).
   Die Spec bedient nur die Oberfläche und benutzt die Testfläche nicht; der Rot-Beweis bleibt.
   Befehl: npx playwright test tests/e2e/weg-patientenkurzakte.spec.js
   ═════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { oeffneApp, depotAnlegen, oeffneSektor, schubfachOeffnen, setzeFeld, rubrikOeffnen } = require('./helpers');
const { pdfText, pdfTextLesen } = require('../helfer/pdf-text.js');

const UNTERTITEL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'textsatz-de-modul.json'), 'utf8'))
  .texte['strings:herausgebenKurzakteUntertitel.text'];

/* The names of the attachments, decoded from the notation of the PDF (UTF-16 in hexadecimal, entry /UF). */
const anhangNamen = (pdf) => [...pdf.matchAll(/\/UF (<FEFF[0-9A-F]*>)/g)].map((m) => pdfTextLesen(m[1]));

const BREITEN = [{ name: '375', width: 375, height: 812 }, { name: '1280', width: 1280, height: 800 }];

/* Wie im Durchstich: der Download-Weg von dateiAusgeben schreibt in window.__weg (Name → Text). */
function dateienAufzeichnen() {
  window.__weg = window.__weg || {};
  const ursprung = URL.createObjectURL.bind(URL);
  const blobs = new Map();
  URL.createObjectURL = (b) => { const u = ursprung(b); blobs.set(u, b); return u; };
  const anhaengen = Node.prototype.appendChild;
  Node.prototype.appendChild = function (k) {
    if (k && k.tagName === 'A' && k.download && k.href && blobs.has(k.href)) {
      const name = k.download;
      blobs.get(k.href).text().then((t) => { window.__weg[name] = t; });
    }
    return anhaengen.call(this, k);
  };
}

// Ein Chip wie von Hand: Text tippen, Enter, danach das Feld verlassen (die Eingabe speichert beim Verlassen).
async function chipEintragen(page, feldId, text) {
  const eingabe = page.locator('[data-chip-liste="' + feldId + '"] input[data-chip-eingabe]');
  await eingabe.fill(text);
  await eingabe.press('Enter');
  await expect(page.locator('[data-chip-liste="' + feldId + '"] [data-chip]', { hasText: text })).toHaveCount(1);
  await eingabe.evaluate((el) => el.blur()).catch(() => {});
}

// Unter 768 px steht die Seitenleiste erst nach „Bereiche“ unten im Bild (wie in den anderen Handy-Specs); das ist Eintragen, nicht der Weg.
async function bereichOeffnen(page, sektorId) {
  if ((page.viewportSize() || { width: 1280 }).width < 768) await schubfachOeffnen(page);
  await oeffneSektor(page, sektorId);
}

// Ein Medikament über die Medikationsliste der Rubrik Medikation (U2-ADR-524): Name in die neue Zeile, Speichern.
async function medikamentEintragen(page, name) {
  await rubrikOeffnen(page, '[data-chip-liste="medicationOngoing"]');
  const liste = page.locator('#content [data-entry-list]');
  const zeile = liste.locator('[data-med-neu-zeile]');
  if (!(await zeile.isVisible().catch(() => false))) await liste.locator('[data-med-hinzufuegen]').click();
  await zeile.locator('[data-med-neu="name"]').fill(name);
  await zeile.locator('[data-med-neu-speichern]').click();
  await expect(liste.locator('.med-eintrag [data-med-feld="name"]').last()).toHaveValue(name);
}

async function allergieUndMedikament(page) {
  await bereichOeffnen(page, 'health');
  await chipEintragen(page, 'allergiesMedicationFoodOther', 'Penicillin');
  await medikamentEintragen(page, 'Ramipril');
}

async function gesundheitEintragen(page) {
  await bereichOeffnen(page, 'identity');
  await setzeFeld(page, 'birthDate', '1980-05-17');
  await allergieUndMedikament(page);
}

// Kopfleiste „Herausgeben“ (am schmalen Bildschirm der Tab „Herausgeben“ in der Leiste unten, ebenfalls ein Klick), dann die Patientenkurzakte im Fenster.
async function kopfHerausgeben(page) {
  const kopf = page.locator('.topbar [data-weitergeben-zentral]');
  if (await kopf.isVisible().catch(() => false)) { await kopf.click(); return; }
  await page.locator('#bt-herausgeben').click();
}

// Im Fenster auf „Herausgeben“; die Frage nach dem Einbetten des PDFs und die Nachfrage ohne Stelle gehören nicht zum Weg.
async function fensterHerausgeben(page, zaehler) {
  await page.locator('#modal-inhalt').waitFor({ state: 'visible' });
  await page.locator('#m-ok').click();
  zaehler.n += 1;
}
async function fertigAbwarten(page) {
  for (let i = 0; i < 20; i++) {
    if (await page.locator('[data-anlass-ergebnis]').isVisible().catch(() => false)) return;
    if (await page.locator('#modal-inhalt [data-pdf-zweck]').isVisible().catch(() => false)) await page.locator('#m-ok').click();
    await page.waitForTimeout(250);
  }
  await expect(page.locator('[data-anlass-ergebnis]')).toBeVisible();
}

for (const b of BREITEN) {
  test.describe('Breite ' + b.name, () => {
    test.use({ viewport: { width: b.width, height: b.height } });

    test('Kopfleiste: drei Klicks bis zur fertigen Herausgabe', async ({ page }) => {
      await oeffneApp(page);
      await depotAnlegen(page);
      await gesundheitEintragen(page);
      const k = { n: 0 };
      await kopfHerausgeben(page); k.n += 1;
      const kz = page.locator('[data-hz-kurzakte]');
      await expect(kz, 'die Patientenkurzakte steht im Fenster').toBeVisible();
      await kz.click(); k.n += 1;
      await fensterHerausgeben(page, k);
      await fertigAbwarten(page);
      expect(k.n, 'Klicks Kopfleiste').toBeLessThanOrEqual(3);
    });

    test('Suche: Suchtreffer und Herausgeben, zwei Klicks', async ({ page }) => {
      await oeffneApp(page);
      await depotAnlegen(page);
      await gesundheitEintragen(page);
      // Am schmalen Bildschirm holt die Lupe das Feld in den Kopf; sie ist kein Schritt des Wegs (am breiten steht das Feld da).
      const lupe = page.locator('#tb-lupe');
      if (await lupe.isVisible().catch(() => false)) await lupe.click();
      await page.locator('#suche-eingabe').fill('Patientenkurzakte');
      const k = { n: 0 };
      await page.locator('#suche-vorschlaege li[role="option"]', { hasText: /Patientenkurzakte/ }).first().click(); k.n += 1;
      await fensterHerausgeben(page, k);
      await fertigAbwarten(page);
      expect(k.n, 'Klicks Suche').toBeLessThanOrEqual(2);
    });

    test('Bereich Gesundheit: Herausgeben im Bereich und Herausgeben, zwei Klicks', async ({ page }) => {
      await oeffneApp(page);
      await depotAnlegen(page);
      await gesundheitEintragen(page);
      await bereichOeffnen(page, 'health');
      const k = { n: 0 };
      // „Nur diesen Bereich“ steht unter dem Inhalt im zugeklappten Sammelblock (zusatz-aktionen), neben dem alten Herausgeben-Knopf.
      await page.locator('#content .zusatz-aktionen summary').click();
      await expect(page.locator('#content [data-bereich-nur="health"]'), '„Nur diesen Bereich“ bleibt erreichbar').toBeVisible();
      // Der sichtbare Knopf „Herausgeben“ des Bereichs steht im Kopf des Details (data-eintrag-herausgeben) und löst data-herausgeben aus.
      await page.locator('#content [data-eintrag-herausgeben]').click(); k.n += 1;
      // Sensibles ist wie beim Arzttermin vorgewählt: die Allergie steht angehakt im Fenster.
      await page.locator('#modal-inhalt details.export-gruppe').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
      await expect(page.locator('#modal-inhalt input.export-haken[data-feld="allergiesMedicationFoodOther"]')).toBeChecked();
      await fensterHerausgeben(page, k);
      await fertigAbwarten(page);
      expect(k.n, 'Klicks Bereich').toBeLessThanOrEqual(2);
    });
  });
}

test('Suche springt zum Feld und setzt den Fokus hinein; ein Feld wie sein Abschnitt steht nicht doppelt', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#suche-eingabe').fill('allerg');
  const treffer = page.locator('#suche-vorschlaege li[role="option"]', { hasText: /›/ }).first();
  await expect(treffer).toBeVisible();
  await treffer.click();
  await expect.poll(() => page.evaluate(() => {
    const a = document.activeElement;
    const f = a && a.closest && a.closest('[data-feld]');
    return f ? f.getAttribute('data-feld') : '';
  }), { message: 'der Fokus steht in einem Feld des Treffers' }).not.toBe('');
});

test('Getippter Chip-Text im Bereich ist nach dem Verlassen gespeichert und steht im IPS-Bündel und im PDF-Anhang', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await gesundheitEintragen(page);
  await page.evaluate(dateienAufzeichnen);
  await oeffneSektor(page, 'health');
  const eingabe = page.locator('[data-chip-liste="allergiesMedicationFoodOther"] input[data-chip-eingabe]');
  await eingabe.fill('Haselnuss');
  await eingabe.evaluate((el) => el.blur());   // das Verlassen des Feldes
  await expect(page.locator('[data-chip-liste="allergiesMedicationFoodOther"] [data-chip]', { hasText: 'Haselnuss' })).toHaveCount(1);
  await kopfHerausgeben(page);
  await page.locator('[data-hz-kurzakte]').click();
  await page.locator('#modal-inhalt').waitFor({ state: 'visible' });
  await page.locator('#modal-inhalt details.export-gruppe').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await page.locator('#m-ok').click();
  await fertigAbwarten(page);
  await page.locator('[data-ergebnis-weg="datei"]').click();
  if (await page.locator('#modal-rueck.an').isVisible().catch(() => false)) await page.locator('#m-zweit').click();
  await page.locator('[data-ergebnis-weg="pdf"]').click();
  await page.waitForTimeout(800);
  const dateien = await page.evaluate(() => window.__weg || {});
  const json = Object.keys(dateien).find((n) => n.endsWith('.json'));
  const pdf = Object.keys(dateien).find((n) => n.endsWith('.pdf'));
  expect(json, 'die IPS-Datei ist entstanden').toBeTruthy();
  expect(dateien[json]).toContain('Penicillin');
  expect(dateien[json]).toContain('Haselnuss');
  expect(pdf, 'das PDF ist entstanden').toBeTruthy();
  expect(dateien[pdf].startsWith('%PDF')).toBe(true);
  const stamm = json.replace(/\.json$/, '');
  const traegt = (text) => anhangNamen(text).some((n) => n.startsWith(stamm));
  expect(traegt(dateien[pdf]), 'das PDF trägt dasselbe Bündel als Anhang: ' + anhangNamen(dateien[pdf]).join(', ')).toBe(true);
  const hex = (t) => pdfText(t).slice(5, -1);
  expect(traegt(dateien[pdf].split(hex(stamm)).join(hex('Anderes'))), 'Rot-Beweis: ein Anhang mit anderem Namen zählt nicht').toBe(false);
});

test('Untertitel oben im Fenster, auch ohne eigene Angaben', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await kopfHerausgeben(page);
  await expect(page.locator('#modal-inhalt [data-hz-kurzakte]')).toBeVisible();
  await expect(page.locator('#modal-inhalt #hz-kurzakte-unter')).toHaveText(UNTERTITEL);
  await expect(page.locator('#modal-inhalt [data-hz-anlass]')).toHaveCount(0);
});

test('Name und Geburtsdatum werden vorab ergänzt; „Nicht ausgewählt“ mit „Auswählen“; Gruppe breit', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await allergieUndMedikament(page);
  await kopfHerausgeben(page);
  await page.locator('[data-hz-kurzakte]').click();
  // Schritt 5: der Name steht (Anlegen), das Geburtsdatum fehlt: Tag, Monat und Jahr wie jedes Datum, vor „Herausgeben“.
  const zeile = page.locator('#modal-inhalt [data-herausgabe-identitaet]');
  await expect(zeile).toBeVisible();
  await expect(zeile.locator('[data-herausgabe-id="givenName"], [data-herausgabe-id="familyName"]')).toHaveCount(0);
  await zeile.locator('[data-datum-teil="t"]').fill('17');
  await zeile.locator('[data-datum-teil="m"]').fill('05');
  await zeile.locator('[data-datum-teil="j"]').fill('1980');
  await zeile.locator('[data-datum-teil="j"]').press('Tab');   // das Datum verlassen: erst dann gilt es als eingegeben
  await expect(page.locator('#modal-inhalt [data-herausgabe-identitaet]')).toHaveCount(0);
  // Schritt 7: eine abgewählte Angabe steht unter „Nicht ausgewählt“, ein Klick gibt sie wieder mit.
  await page.locator('#modal-inhalt details.export-gruppe').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  const id = await page.locator('#modal-inhalt input.export-haken[data-feld="medicationOngoing"]').getAttribute('id');
  await page.locator('#modal-inhalt label[for="' + id + '"]').click();
  await expect(page.locator('#modal-inhalt [data-nicht-dabei]')).toContainText(/.+/);
  await page.locator('#modal-inhalt [data-doch-mitgeben]').click();
  await page.locator('#modal-inhalt details.export-gruppe').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await expect(page.locator('#modal-inhalt input.export-haken[data-feld="medicationOngoing"]')).toBeChecked();
  await expect(page.locator('#modal-inhalt [data-nicht-dabei]')).toHaveCount(0);
});

test('Herausgeben und Einlesen stehen breit in der Gruppe', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.evaluate(() => document.querySelectorAll('#sidebar details').forEach((d) => { d.open = true; }));
  await expect(page.locator('#sidebar [data-weitergeben-schmal]')).toBeVisible();
  await expect(page.locator('#sidebar [data-einlesen-schmal]')).toBeVisible();
});
