'use strict';
/* bereichsliste-umbruch-sprache.spec.js — am Handy trennt die Bereichsliste lange Wörter nach den Regeln der Sprache (02.12.2026).
   Die Regel (hyphens: auto) wirkt nur richtig, wenn das Dokument die Sprache des Produkts trägt. Diese Sprache setzt das Sprachmodul
   (textsatzSprachkennungAnwenden). Sie steht nicht fest im Kern, sonst trennte die englische Fassung nach deutschen Regeln.
   Die Probe öffnet privat-de und privat-en bei 375 px und prüft lang am Dokument und die wirksame Regel jedes Titels der Liste.
   Seit der Bereichsansicht nach dem Designhandbuch (Produktentscheidung 19.12.2026: „nur Bereichsüberschrift, keine Vorschau der
   Angaben“) steht am Handy keine Unterzeile mehr; getrennt wird der Titel
   (.bereich-liste-titel), die Quelle der Regel prüft tests/bereich-gliederung-modul.test.js. Rot-Beweis: gegen den Kern vor dem Fix ist
   overflow-wrap „anywhere“ und hyphens „manual“. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegen, oeffneSektor, schubfachOeffnen, KERN_URL_PRIVAT_DE, KERN_URL_PRIVAT_EN } = require('./helpers');

for (const [sprache, url] of [['de', KERN_URL_PRIVAT_DE], ['en', KERN_URL_PRIVAT_EN]]) {
  test(`[Bereichsliste·Umbruch·${sprache}] am Handy trennt der Titel nach Silben der Sprache, nicht an beliebiger Stelle`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await oeffneApp(page, { url });
    await depotAnlegen(page, { name: 'Maria Mustermann' });
    await schubfachOeffnen(page);   // am Handy steht die Seitenleiste erst nach „Bereiche“ im Bild
    await oeffneSektor(page, 'identity');
    // oeffneSektor tippt am Handy die erste Zeile an; zurück zur Liste, deren Titel hier gemessen werden.
    // Die Vorschau der Angaben (.bereich-liste-inhalt) steht am Handy nicht mehr im Bild (Entscheidung 19.12.2026).
    const zurueck = page.locator('#content .bereich-detail-zurueck');
    if (await zurueck.isVisible().catch(() => false)) await zurueck.click();
    await page.waitForSelector('.bereich-liste-titel', { state: 'visible', timeout: 8000 });
    const m = await page.evaluate(() => ({
      lang: document.documentElement.getAttribute('lang'),
      vorschau: [...document.querySelectorAll('.bereich-liste-inhalt')].filter((e) => e.getClientRects().length).length,
      zeilen: [...document.querySelectorAll('.bereich-liste-titel')].filter((e) => e.getClientRects().length).map((e) => {
        const c = getComputedStyle(e);
        return { text: e.textContent, umbruch: c.overflowWrap, trennung: c.hyphens || c.webkitHyphens, breite: Math.round(e.getBoundingClientRect().width) };
      }),
    }));
    test.info().annotations.push({ type: 'bereichsliste-' + sprache, description: JSON.stringify(m) });
    // Die Kennung kommt aus dem Sprachmodul, mit Region (de-DE, en-GB …); gefragt ist die Sprache.
    expect(String(m.lang || '').split('-')[0], 'das Dokument trägt die Sprache des Produkts: ' + m.lang).toBe(sprache);
    expect(m.zeilen.length, 'Titel in der Liste sichtbar').toBeGreaterThan(0);
    expect(m.vorschau, 'am Handy steht keine Vorschau der Angaben unter dem Titel').toBe(0);
    for (const z of m.zeilen) {
      expect(z.umbruch, z.text + ': bricht an beliebiger Stelle').not.toBe('anywhere');
      expect(z.trennung, z.text + ': keine Silbentrennung').toBe('auto');
    }
    // Designhandbuch, Lücke 12: Der Stand steht in jeder Zeile gleich stark, auch in der gewählten Rubrik (dort stand er fett).
    const staende = (nacht) => page.evaluate((x) => { document.documentElement.classList.toggle('dark-mode', x);
      return [...document.querySelectorAll('.bereich-liste-stand')].filter((e) => e.getClientRects().length)
        .map((e) => ({ text: e.textContent, gewaehlt: !!e.closest('[aria-current="true"]'), staerke: getComputedStyle(e).fontWeight })); }, nacht);
    for (const [nacht, staerke] of [[false, '400'], [true, '500']]) {
      const s = await staende(nacht);
      expect(s.some((e) => e.gewaehlt && /\d+\/\d+/.test(e.text)), 'die gewählte Rubrik trägt einen Stand').toBe(true);
      for (const e of s) expect(e.staerke, (nacht ? 'nachts, ' : '') + e.text).toBe(staerke);
    }
  });
}
