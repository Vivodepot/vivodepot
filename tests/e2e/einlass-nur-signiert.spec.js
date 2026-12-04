'use strict';
/* Einlass nur geprüft, signiert, zertifiziert — der Weg über den Dateiwähler im echten Browser.

   Entscheidung 28.11.2026: vorher kann nichts eingelassen werden. Ein unsigniertes Modul über „Erweiterung einlesen“ wird darum
   ohne Rückfrage abgewiesen; die frühere Frage „… Verwenden?“ (`#erweiterung-hinzufuegen-frage`) erscheint nicht mehr, und das
   Modul landet nicht im Depot. Dass es nicht im Depot liegt, prüft für alle Register
   die Einheitsprobe [Einlass·nur-signiert]; hier läuft der Einlass über die Oberfläche (nur das Anlegen davor nutzt den schnellen Weg, Entscheid 02.12.2026). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, einstellungenAbschnittOeffnen } = require('./helpers');

const KONSOLE_HARMLOS = [
  /Content Security Policy directive '(frame-ancestors|report-uri|sandbox)' is ignored when delivered via/i,
];
const istHarmloseKonsole = (t) => KONSOLE_HARMLOS.some((re) => re.test(String(t)));

const PW = 'einlass-nur-signiert-pw-1129';
const MODUL = { modulTyp: 'rechtsraum', rechtsraum: 'FR', sprache: 'de', moduleVersion: 1,
  typen: { 'enduring-power-of-attorney': { katalogVersion: 1, wortlaut: 'Probe nur signiert' } } };

test('[Einlass·nur-signiert·Browser] ein unsigniertes Modul über den Dateiwähler: keine Rückfrage, nicht im Depot', async ({ page }) => {
  const fehler = [];
  page.on('console', (m) => { if (m.type() === 'error' && !istHarmloseKonsole(m.text())) fehler.push(m.text()); });
  page.on('pageerror', (e) => fehler.push(String(e)));

  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  const datei = path.join(os.tmpdir(), 'einlass-nur-signiert-e2e-' + process.pid + '-' + Date.now() + '.json');
  fs.writeFileSync(datei, JSON.stringify(MODUL), 'utf8');
  try {
    await page.locator('#tb-einstellungen').click();
    await einstellungenAbschnittOeffnen(page, '#einst-modul-einlassen');
    await page.locator('#einst-modul-datei').setInputFiles(datei);
    await page.waitForTimeout(1500);
    await expect(page.locator('#erweiterung-hinzufuegen-frage'), 'keine Rückfrage für ein unsigniertes Modul').toHaveCount(0);
    expect(fehler, 'kein Absturz').toEqual([]);
  } finally {
    try { fs.unlinkSync(datei); } catch (_) { /* Aufräumen */ }
  }
});
