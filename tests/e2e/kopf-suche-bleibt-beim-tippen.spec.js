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

// Zwei Fälle seit der Entscheidung vom 17.11.2026: mit Sicherungskopie (Ruhezustand) und ohne (rote Anzeige mit Knopf). In beiden bleibt das
// Suchfeld im Kopf (Entscheid 02.12.2026), und der Kopf wechselt beim Eintragen nicht hin und her.
async function sprungBeobachten(page) {
  await page.evaluate(() => {
    const tb = document.querySelector('.topbar');
    window.__kopfSprung = { start: tb.classList.contains('tb-eng-0'), wechsel: [], status: [] };
    new MutationObserver(() => {
      const w = window.__kopfSprung, jetzt = tb.classList.contains('tb-eng-0');
      if (jetzt !== w.start) w.wechsel.push((document.querySelector('#tb-save-status') || {}).className || '');
    }).observe(tb, { attributes: true, attributeFilter: ['class'] });
    const st = document.querySelector('#tb-save-status');
    new MutationObserver(() => { window.__kopfSprung.status.push(st.className); }).observe(st, { attributes: true, attributeFilter: ['class'] });
  });
}
async function zweiFelderEintragen(page) {
  await oeffneSektor(page, 'identity');
  await setzeFeld(page, 'birthDate', '1980-05-17');
  await setzeFeld(page, 'givenName', 'Mara');
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => window.__kopfSprung);
  expect(w.status.some((c) => c.includes('ist-ungespeichert')), 'Vorbedingung: der Status ist durch den Zustand „ungespeichert“ gegangen').toBe(true);
  return w;
}

test('[Kopf·Suche] Eintragen bei 1280 px mit Sicherungskopie: die Suche springt nicht auf die Lupe, auch nicht für einen Augenblick', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.click('#tb-depot-pille');
  await page.locator('#tb-depot-menue-sicherungskopie').click();   // die Speicher-Attrappe richtet oeffneApp ein
  await expect(page.locator('#wiedereinstieg-hinweis')).toBeVisible();   // einmaliger Hinweis nach der ersten Sicherungskopie
  await page.click('#m-ok');
  await expect(page.locator('#tb-save-status'), 'Vorbedingung: mit Sicherungskopie ist die Anzeige nicht rot').toHaveClass(/ist-gespeichert/);
  await page.waitForTimeout(300);
  await expect(page.locator('.topbar #suche-eingabe'), 'bei 1280 steht das Suchfeld im Kopf').toBeVisible();
  await sprungBeobachten(page);
  const w = await zweiFelderEintragen(page);
  expect(w.start).toBe(false);
  expect(w.wechsel, 'die Suche ist während des Eintragens nie auf die Lupe gesprungen').toEqual([]);
  await expect(page.locator('.topbar #suche-eingabe')).toBeVisible();
});

test('[Kopf·Suche] Eintragen bei 1280 px ohne Sicherungskopie: rote Anzeige mit Knopf, der Kopf bleibt beim Eintragen stehen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(300);
  await expect(page.locator('#tb-save-status')).toHaveClass(/ist-keine-datei/);
  await sprungBeobachten(page);
  const w = await zweiFelderEintragen(page);
  expect(w.start, 'auch rot steht das Suchfeld im Kopf').toBe(false);
  expect(w.wechsel, 'der Kopf wechselt während des Eintragens nicht zwischen Suchfeld und Lupe').toEqual([]);
  await expect(page.locator('#suche-eingabe'), 'die Suche bleibt erreichbar').toBeVisible();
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
