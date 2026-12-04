'use strict';
/* bereichsliste-umbruch-sprache.spec.js — am Handy trennt die Bereichsliste lange Wörter nach den Regeln der Sprache (02.12.2026).
   Die Regel (hyphens: auto) wirkt nur richtig, wenn das Dokument die Sprache des Produkts trägt. Diese Sprache setzt das Sprachmodul
   (textsatzSprachkennungAnwenden). Sie steht nicht fest im Kern, sonst trennte die englische Fassung nach deutschen Regeln.
   Die Probe öffnet privat-de und privat-en bei 375 px und prüft lang am Dokument und die wirksame Regel jeder Unterzeile der Liste.
   Die Quelle der Regel prüft tests/bereichsliste-umbruch-wort.test.js. Rot-Beweis: gegen den Kern vor dem Fix ist overflow-wrap „anywhere“ und
   hyphens „manual“. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegen, oeffneSektor, schubfachOeffnen, KERN_URL_PRIVAT_DE, KERN_URL_PRIVAT_EN } = require('./helpers');

for (const [sprache, url] of [['de', KERN_URL_PRIVAT_DE], ['en', KERN_URL_PRIVAT_EN]]) {
  test(`[Bereichsliste·Umbruch·${sprache}] am Handy trennt die Unterzeile nach Silben der Sprache, nicht an beliebiger Stelle`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await oeffneApp(page, { url });
    await depotAnlegen(page, { name: 'Maria Mustermann' });
    await schubfachOeffnen(page);   // am Handy steht die Seitenleiste erst nach „Bereiche“ im Bild
    await oeffneSektor(page, 'identity');
    // oeffneSektor tippt am Handy die erste Zeile an; zurück zur Liste, deren Unterzeilen hier gemessen werden.
    const zurueck = page.locator('#content .bereich-detail-zurueck');
    if (await zurueck.isVisible().catch(() => false)) await zurueck.click();
    await page.waitForSelector('.bereich-liste-inhalt', { state: 'visible', timeout: 8000 });
    const m = await page.evaluate(() => ({
      lang: document.documentElement.getAttribute('lang'),
      zeilen: [...document.querySelectorAll('.bereich-liste-inhalt')].filter((e) => e.getClientRects().length).map((e) => {
        const c = getComputedStyle(e);
        return { text: e.textContent, umbruch: c.overflowWrap, trennung: c.hyphens || c.webkitHyphens, breite: Math.round(e.getBoundingClientRect().width) };
      }),
    }));
    test.info().annotations.push({ type: 'bereichsliste-' + sprache, description: JSON.stringify(m) });
    // Die Kennung kommt aus dem Sprachmodul, mit Region (de-DE, en-GB …); gefragt ist die Sprache.
    expect(String(m.lang || '').split('-')[0], 'das Dokument trägt die Sprache des Produkts: ' + m.lang).toBe(sprache);
    expect(m.zeilen.length, 'Unterzeilen in der Liste sichtbar').toBeGreaterThan(0);
    for (const z of m.zeilen) {
      expect(z.umbruch, z.text + ': bricht an beliebiger Stelle').not.toBe('anywhere');
      expect(z.trennung, z.text + ': keine Silbentrennung').toBe('auto');
    }
  });
}
