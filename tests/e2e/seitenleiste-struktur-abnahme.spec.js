'use strict';
/* ════════════════════════════════════════════════════════════════════════
   E2E — Seitenleiste Zug 4: Browser-Abnahme („Seitenleiste",
   10.08.2026, echter Klickweg durch jeden verschobenen Eintrag)
   ────────────────────────────────────────────────────────────────────────
   Zug 1: zwei Gruppen statt einer („Nachsehen" — drei Lesesichten — und
   „Austausch" — Einlesen/Herausgeben/Sub-Depots), Depot verlassen
   bleibt ungruppiert ganz unten.
   Zug 2: die zwei Erklärseiten (Sub-Depot-Konzept, Bestandsübersicht)
   verlassen die Navigation, bleiben aber über einen Verweis am Kopf der
   jeweiligen Handlungssicht erreichbar.
   ════════════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const { inLeisteKlicken, oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

test('„Mehr“ (früher „Austausch und Überblick“): ein eingeklappter Punkt unter den Anlässen, alle drei Lesesichten per Klick erreichbar (Navigation A, 05.10.2026; Umbau U-3)', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);

  // Navigation A: EIN Gruppentitel („Bereiche“), die übrigen Wege stehen im eingeklappten Punkt. Er ist zu, bis man ihn öffnet.
  await expect(page.locator('#sidebar .gruppe-titel')).toHaveText(['Bereiche', 'Anlässe']);
  const punkt = page.locator('#sidebar details.nav-gruppe-austausch');
  await expect(punkt.locator('summary')).toHaveText('Mehr');
  await expect(page.locator('#sidebar [data-mappe]')).toBeHidden();

  await inLeisteKlicken(page, '[data-mappe]');
  // Seit D3 (30.11.2026) öffnet der Eintrag die Seite „Dokumente“ (nicht mehr die Mappe der Dateien).
  await expect(page.locator('[data-dok-liste-seite] .bereich-kopf h2')).toContainText('Dokumente');

  await inLeisteKlicken(page, '[data-prueftermine]');
  await expect(page.locator('#content')).toContainText('Prüftermine');

  await inLeisteKlicken(page, '[data-uebergabe-protokoll]');
  await expect(page.locator('#content')).toContainText('Herausgegeben');
});

test('„Mehr“: jeder Weg steht genau einmal darin, Sub-Depots per Klick erreichbar (Herausgegeben steht oben, Umbau U-3)', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);

  const punkt = page.locator('#sidebar details.nav-gruppe-austausch');
  // Umbau U-3 Schritt 3 (15.11.2026): Einlesen und Herausgeben stehen oben in der Kopfleiste (je einmal), in „Mehr“ nur die schmalen Einträge fürs Handy.
  for (const anker of ['data-einlesen-zentral', 'data-weitergeben-zentral']) await expect(page.locator('.topbar [' + anker + ']')).toHaveCount(1);
  for (const anker of ['data-einlesen-schmal', 'data-weitergeben-schmal', 'data-mappe', 'data-prueftermine', 'data-verwaltete-depots']) {
    await expect(page.locator('#sidebar [' + anker + ']')).toHaveCount(1);
    await expect(punkt.locator('[' + anker + ']')).toHaveCount(1);
  }
  await expect(page.locator('#sidebar [data-uebergabe-protokoll]')).toHaveCount(1);
  await expect(punkt.locator('[data-uebergabe-protokoll]')).toHaveCount(0);

  await inLeisteKlicken(page, '[data-verwaltete-depots]');
  await expect(page.locator('.bereich-kopf h2')).toContainText('Sub-Depots');
});

test('„Sub-Depot" ist kein Sidebar-Eintrag mehr, aber über einen Verweis in „Sub-Depots" per Klick erreichbar', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);

  await expect(page.locator('[data-subdepot-konzept]')).toHaveCount(0);

  await inLeisteKlicken(page, '[data-verwaltete-depots]');
  // C04b (02.11.2026): „Was ein Sub-Depot ist“ ist ein Aufklapper (Muster 12); darin der Weg zur ganzen Seite.
  const kopf = page.locator('#verwaltete-wofuer-kopf');
  await expect(kopf).toHaveText('Sub-Depot');   // Titel aus strings:navSubKonzept (Texte sachlich, 29.11.2026)
  await expect(kopf).toHaveAttribute('aria-expanded', 'false');
  await kopf.click();
  await expect(kopf).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#verwaltete-wofuer-passwort')).toBeVisible();
  const link = page.locator('#verwaltete-subkonzept-link');
  await expect(link).toBeVisible();
  await expect(link).toHaveText('Ganze Erklärung öffnen');
  await link.click();
  await expect(page.locator('.bereich-kopf h2')).toContainText('Sub-Depot');
});

test('„Inhalt des Depots" ist kein Sidebar-Eintrag mehr, aber über einen Verweis in „Meine Dokumente" per Klick erreichbar', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);

  await expect(page.locator('[data-bestand-auswahl]')).toHaveCount(0);

  // Seit D3 (30.11.2026) führt der Eintrag auf die Seite „Dokumente“; die Mappe mit dem Verweis liegt einen Schritt weiter.
  await inLeisteKlicken(page, '[data-mappe]');
  await page.click('[data-dok-liste-mappe]');
  const link = page.locator('#mappe-bestand-link');
  await expect(link).toBeVisible();
  await expect(link).toHaveText('Inhalt des Depots');
  await link.click();
  // Seit 30.10.2026 ein Dialog; „Meine Dokumente“ bleibt dahinter stehen (UX-DOKUMENT-ABLEGEN). Geschlossen wird über das Kreuz,
  // ein Fußknopf „Schließen“ steht nicht daneben (DIALOG-SCHLIESSEN-DOPPELT).
  await expect(page.locator('#modal-inhalt')).toContainText('Zu hinterlegende Angaben');
  await expect(page.locator('#m-x')).toHaveAttribute('aria-label', 'Schließen');
  await expect(page.locator('#m-ok')).toBeHidden();
  await page.click('#m-x');
  await expect(link).toBeVisible();
});

test('„Depot verlassen" bleibt ganz unten, ohne eigene Gruppenüberschrift', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  const sidebarHtml = await page.locator('#sidebar').innerHTML();
  // Jede Marke muss gefunden sein: ein −1 machte den Vergleich und den Schnitt unten leer grün (bis 05.10.2026 so geschehen,
  // als „Verwaltete Depots“ umbenannt wurde). Wächter der Klasse: tools/e2e-fundstelle-ungeprueft-pruefen.js.
  const verlassenPos = sidebarHtml.indexOf('data-verlassen');
  const austauschPos = sidebarHtml.indexOf('nav-gruppe-austausch');
  const subDepotsPos = sidebarHtml.indexOf('Sub-Depots');
  expect(austauschPos, 'Austausch steht in der Leiste').toBeGreaterThanOrEqual(0);
  expect(subDepotsPos, 'Sub-Depots steht in der Leiste').toBeGreaterThanOrEqual(0);
  expect(verlassenPos, 'Depot verlassen steht in der Leiste').toBeGreaterThanOrEqual(0);
  expect(verlassenPos).toBeGreaterThan(austauschPos);
  // Zwischen der letzten AUSTAUSCH-Zeile und „Depot verlassen" steht keine weitere
  // .gruppe-titel-Überschrift.
  const zwischenteil = sidebarHtml.slice(subDepotsPos, verlassenPos);
  expect(zwischenteil).not.toContain('gruppe-titel');
});
