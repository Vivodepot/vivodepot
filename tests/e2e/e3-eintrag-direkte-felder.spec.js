// @ts-check
/* E3 (19.12.2026, Designhandbuch §9/§12, Dummy 4 „direkte Felder“): im Eintrag stehen die Felder direkt, ohne Aufklapp-Karte.
   · Die Eingaben der offenen Rubrik sind sichtbar, ohne dass etwas aufgeklappt wird — auf 375 und 1440 px, ohne seitliches Rollen auf 375.
     Die Kopfzeile der Rubrik blendet das Erscheinungsbild aus (Probe des Modul-Wagens).
   · Ein bestehender Listeneintrag steht als Eingaben mit seinen Werten; eine Änderung wird beim Verlassen geschrieben, ohne Dialog.
   · Unter einem eingelesenen Feld steht klein die Herkunft. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, rubrikZeileTippen, schubfachOeffnen, listenEintragAnlegen, listenEintraegeLesen } = require('./helpers');

async function direktUndAendern(page, breite) {
  await page.setViewportSize({ width: breite, height: breite === 375 ? 812 : 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  if (breite < 768) await schubfachOeffnen(page);   // schmal: die Seitenleiste liegt hinter dem Menü-Knopf
  await oeffneSektor(page, 'mobility');
  await listenEintragAnlegen(page, 'mobility', 'vehicles', { registrationPlate: 'B-AB 1', vehicleRegistrationDocument: 'Ordner Auto' });
  // Die Rubrik mit den Fahrzeugen wählen, wie von Hand (am Handy erst die Liste, dann das Detail).
  const i = await page.evaluate(() => {
    const karte = document.querySelector('#content [data-feld-liste="vehicles"]').closest('.feldgruppen-karte[data-karte]');
    const schluessel = karte && karte.getAttribute('data-karte');
    const n = Array.from(document.querySelectorAll('#content .bereich-liste-zeile')).findIndex((z) => z.getAttribute('data-rubrik') === schluessel);
    return n >= 0 ? n : -1;
  });
  expect(i, 'die Rubrik der Fahrzeuge steht in der Liste').toBeGreaterThanOrEqual(0);
  await rubrikZeileTippen(page, i);

  const offen = page.locator('#content .bereich-detail .feldgruppen-karte[data-rubrik-offen]');
  await expect(offen).toHaveCount(1);

  const kennzeichen = offen.locator('[data-liste-index="0"] [data-eintrag-edit="registrationPlate"]');
  await expect(kennzeichen, 'die Eingabe steht ohne Aufklappen da').toBeVisible();
  await expect(kennzeichen).toHaveValue('B-AB 1');
  await expect(offen.locator('[data-eintrag-bearbeiten]')).toHaveCount(0);

  await kennzeichen.fill('B-CD 2');
  await kennzeichen.press('Tab');
  await page.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => {});
  await expect.poll(async () => (await listenEintraegeLesen(page, 'mobility', 'vehicles'))[0].registrationPlate).toBe('B-CD 2');
  expect((await listenEintraegeLesen(page, 'mobility', 'vehicles'))[0].vehicleRegistrationDocument).toBe('Ordner Auto');

  if (breite === 375) {
    const ueber = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(ueber, 'kein seitliches Rollen bei 375 px').toBeLessThanOrEqual(0);
  }
}
test('[E3·375] die offene Rubrik zeigt ihre Felder direkt, ein Listeneintrag wird in der Zeile geändert', async ({ page }) => { await direktUndAendern(page, 375); });
test('[E3·1440] die offene Rubrik zeigt ihre Felder direkt, ein Listeneintrag wird in der Zeile geändert', async ({ page }) => { await direktUndAendern(page, 1440); });

/* Verlassen ohne focusout (Datenverlust): Tab-Wechsel, Zurück und Schließen, während der Fokus noch im Eintrag steht. */
async function verlassenOhneFocusout(page, weg) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, 'identity');
  await oeffneSektor(page, 'mobility');
  await listenEintragAnlegen(page, 'mobility', 'vehicles', { registrationPlate: 'B-AB 1' });
  const feld = page.locator('#content [data-feld-liste="vehicles"] [data-liste-index="0"] [data-eintrag-edit="registrationPlate"]');
  await feld.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; el.focus(); });
  await feld.fill('B-ZU 9');
  await expect(feld).toBeFocused();
  if (weg === 'Tab-Wechsel') {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  } else if (weg === 'Zurück') {
    await page.goBack();
  } else {
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  }
  await expect.poll(async () => (await listenEintraegeLesen(page, 'mobility', 'vehicles'))[0].registrationPlate).toBe('B-ZU 9');
}
test('[E3·Verlassen] Tab-Wechsel mit dem Fokus im Eintrag: das Getippte steht im Depot', async ({ page }) => { await verlassenOhneFocusout(page, 'Tab-Wechsel'); });
test('[E3·Verlassen] Zurück mit dem Fokus im Eintrag: das Getippte steht im Depot', async ({ page }) => { await verlassenOhneFocusout(page, 'Zurück'); });
test('[E3·Verlassen] Schließen mit dem Fokus im Eintrag: das Getippte steht im Depot', async ({ page }) => { await verlassenOhneFocusout(page, 'Schließen'); });

/* Langer Feldhinweis in einem bestehenden Eintrag (U2-ADR-135 Nr. 3): hinter dem Info-Zeichen, mit der Tastatur erreichbar; wählt die Person
   den Anlass erst jetzt, steht er offen da. */
test('[E3·Hinweis] bestehender Eintrag: Anlass wählen öffnet den Hinweis, das Info-Zeichen folgt der Tastatur', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, 'identity');
  await listenEintragAnlegen(page, 'identity', 'formerNames', { name: 'Maria Beispiel', reason: 'heirat' });
  const eintrag = page.locator('#content [data-feld-liste="formerNames"] [data-liste-index="0"]');
  const i = await page.evaluate(() => {
    const n = Array.from(document.querySelectorAll('#content .bereich-liste-zeile')).findIndex((z) => z.getAttribute('data-rubrik') === 'identity|fg-identitaet-fruehere-namen');
    return n >= 0 ? n : -1;
  });
  expect(i, 'die Rubrik der früheren Namen steht in der Liste').toBeGreaterThanOrEqual(0);
  await rubrikZeileTippen(page, i);   // die Rubrik wählen, wie von Hand
  const anlass = eintrag.locator('[data-eintrag-edit="reason"]');
  await anlass.evaluate((el) => { el.value = 'personenstand'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const zeile = eintrag.locator('[data-sub-zeile="note"]');
  const alle = eintrag.locator('.weitere-angaben-kopf');
  if (await alle.count()) await alle.click();   // „Alle Angaben“, wie von Hand
  const blatt = zeile.locator('.infoblatt');
  await expect(blatt).toBeVisible();
  await expect(blatt).toContainText('§ 13 SBGG');
  const knopf = zeile.locator('.info-knopf');
  await expect(knopf).toHaveAttribute('aria-expanded', 'true');
  await knopf.focus();
  await page.keyboard.press('Enter');
  await expect(blatt).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(blatt).toBeVisible();
});
