'use strict';
/* kopf-suche-bleibt-beim-tippen.spec.js — Der Kopf springt beim Eintragen nicht, und während jemand sucht, ordnet er sich nicht um
   (Entscheid 03.12.2026).
   ─────────────────────────────────────────────────────────────────
   Anlass: weg-patientenkurzakte.spec, Breite 1280, Suche, in 2 von 3 Läufen rot. Gemessen: Jede Eingabe zeigt für einen Augenblick
   „1 Änderung noch nicht gesichert“, bis das Speichern fertig ist. Der Wechsel des Status-Texts löste eine neue Messung des Kopfs aus
   (renderSaveStatus → topbarPlatzAnpassen), der lange Satz schob die Suche auf die Lupe (tb-eng-0) und Millisekunden später zurück.
   Ein Klick auf die Lupe oder ins Feld ging in dem Moment ins Leere. Das trifft jede Person, die bei 1280 px einträgt und dann sucht.
   1. Eintragen bei 1280 px: die Suche bleibt im Kopf, zu keinem Zeitpunkt der Eingabe greift tb-eng-0 (Beobachter über die ganze Zeit).
   2. Fokus und Begriff im Suchfeld, der Kopf wird enger, die Fenstergröße löst die Messung aus: Fokus und Vorschläge bleiben, der Klick auf
      den Treffer gelingt; nach dem Verlassen des Felds misst der Kopf neu und die Enge-Stufe greift.
   Rot-Beweis: auf dem Stand ohne die beiden Regeln (6c0bedfb9) meldet 1. das Springen bei jeder Eingabe und 2. den verlorenen Fokus. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, setzeFeld } = require('./helpers');

test('[Kopf·Suche] Eintragen bei 1280 px: die Suche springt nicht auf die Lupe, auch nicht für einen Augenblick', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(300);
  await expect(page.locator('#suche-eingabe'), 'bei 1280 steht das Suchfeld im Kopf').toBeVisible();
  await page.evaluate(() => {
    window.__kopfSprung = [];
    const tb = document.querySelector('.topbar');
    new MutationObserver(() => {
      if (tb.classList.contains('tb-eng-0')) window.__kopfSprung.push((document.querySelector('#tb-save-status') || {}).className || '');
    }).observe(tb, { attributes: true, attributeFilter: ['class'] });
  });
  await oeffneSektor(page, 'identity');
  await setzeFeld(page, 'birthDate', '1980-05-17');
  await setzeFeld(page, 'givenName', 'Mara');
  await page.waitForTimeout(500);
  const status = await page.locator('#tb-save-status').getAttribute('class');
  expect(status, 'Vorbedingung: gespeichert wurde (der Status ist durch den Zustand „ungespeichert“ gegangen)').toContain('ist-gespeichert');
  expect(await page.evaluate(() => window.__kopfSprung), 'die Suche ist während des Eintragens nie auf die Lupe gesprungen').toEqual([]);
  await expect(page.locator('#suche-eingabe')).toBeVisible();
});

test('[Kopf·Suche] während der Suche ordnet sich der Kopf nicht um; nach dem Verlassen misst er neu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(300);
  const feld = page.locator('#suche-eingabe');
  await feld.click();
  await feld.fill('Patientenkurzakte');
  const treffer = page.locator('#suche-vorschlaege li[role="option"]', { hasText: /Patientenkurzakte/ }).first();
  await expect(treffer).toBeVisible();

  // Der Kopf wird enger; die Fenstergröße löst die Messung aus (wie ein gedrehtes Tablet oder ein schmaler gezogenes Fenster).
  await page.addStyleTag({ content: '#tb-a11y { min-width: 900px; }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(300);

  expect(await page.evaluate(() => document.activeElement && document.activeElement.id), 'der Fokus bleibt im Suchfeld').toBe('suche-eingabe');
  await expect(feld).toHaveValue('Patientenkurzakte');
  await expect(treffer, 'die Vorschläge bleiben offen').toBeVisible();
  await treffer.click({ timeout: 5000 });

  // Nach dem Verlassen des Felds misst der Kopf neu: der breitere Kopf löst jetzt die Enge-Stufe aus.
  await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
  await expect.poll(() => page.evaluate(() => document.querySelector('.topbar').classList.contains('tb-eng-0')),
    { message: 'nach dem Verlassen misst der Kopf neu', timeout: 3000 }).toBe(true);
});
