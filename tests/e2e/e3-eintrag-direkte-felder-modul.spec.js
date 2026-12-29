// @ts-check
/* E3, Anteil des Erscheinungsbilds (Zielbild Dummy 4 „direkte Felder“, Designhandbuch §12): im Detail eines Bereichs steht die gewählte
   Rubrik ohne Rahmen, die Felder sind sichtbar ohne Aufklappen; ein bestehender Listeneintrag ist eine Karte mit den
   Werten der Elementart eintrag. Auf 375 und 1440 px. Die Regeln stehen im Stilsatz des Erscheinungsbilds, nicht im Kern. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, rubrikZeileTippen, schubfachOeffnen, listenEintragAnlegen } = require('./helpers');

async function direktePruefen(page, breite) {
  await page.setViewportSize({ width: breite, height: breite === 375 ? 812 : 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  if (breite < 768) await schubfachOeffnen(page);   // schmal: die Seitenleiste liegt hinter dem Menü-Knopf
  await oeffneSektor(page, 'mobility');
  await listenEintragAnlegen(page, 'mobility', 'vehicles', { registrationPlate: 'B-AB 1' });
  const i = await page.evaluate(() => {
    const karte = document.querySelector('#content [data-feld-liste="vehicles"]').closest('.feldgruppen-karte[data-karte]');
    const schluessel = karte && karte.getAttribute('data-karte');
    const stelle = Array.from(document.querySelectorAll('#content .bereich-liste-zeile')).findIndex((z) => z.getAttribute('data-rubrik') === schluessel);
    if (stelle < 0) throw new Error('die Rubrik der Fahrzeuge fehlt in der Liste');
    return stelle;
  });
  await rubrikZeileTippen(page, i);

  const offen = page.locator('#content .bereich-detail .feldgruppen-karte[data-rubrik-offen]');
  await expect(offen).toHaveCount(1);
  // Die Kopfzeile der Rubrik weicht, sobald der Kopf des Details selbst ihre Überschrift trägt; bis dahin nennt nur sie die Rubrik.
  if (await page.locator('#content .bereich-detail-ueberschrift').count()) await expect(offen.locator(':scope > summary')).toBeHidden();
  expect(await offen.evaluate((el) => getComputedStyle(el).borderTopWidth), 'kein Rahmen um die offene Rubrik').toBe('0px');
  const eintrag = offen.locator('.liste-eintraege > li').first();
  await expect(eintrag.locator('[data-eintrag-edit="registrationPlate"]'), 'die Eingabe steht ohne Aufklappen da').toBeVisible();
  const form = await eintrag.evaluate((li) => {
    const muster = document.createElement('div');
    muster.style.cssText = 'background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-4); padding: var(--abstand-3)';
    li.parentElement.appendChild(muster);
    const lies = (el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderTopWidth, s.borderTopColor, s.borderTopLeftRadius, s.paddingTop, s.paddingLeft]; };
    const aus = { ist: lies(li), soll: lies(muster) };
    muster.remove();
    return aus;
  });
  expect(form.ist, 'der Listeneintrag trägt die Werte der Elementart eintrag').toEqual(form.soll);
  if (breite === 375) {
    const ueber = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(ueber, 'kein seitliches Rollen bei 375 px').toBeLessThanOrEqual(0);
  }
}
test('[E3·Modul·375] die offene Rubrik ohne Rahmen, der Eintrag als Karte des Handbuchs', async ({ page }) => { await direktePruefen(page, 375); });
test('[E3·Modul·1440] die offene Rubrik ohne Rahmen, der Eintrag als Karte des Handbuchs', async ({ page }) => { await direktePruefen(page, 1440); });
