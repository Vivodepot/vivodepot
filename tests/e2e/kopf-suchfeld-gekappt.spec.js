'use strict';
/* kopf-suchfeld-gekappt.spec.js — das Suchfeld im Kopf zeigt seinen Platzhalter ganz oder weicht auf die Lupe (02.12.2026).
   ─────────────────────────────────────────────────────────────────
   Anlass: Bei 1280 px stand im Warnzustand „Nicht gespeichert“ im Suchfeld „Such“ unter dem Tastenhinweis: Der Platzhalter lief unter den Tastenhinweis.
   Der Platzhalter eines Eingabefelds zählt nicht in scrollWidth. Darum misst die Probe ihn selbst, mit der Schrift des Felds in einem
   eigenen Element, und vergleicht das Ende des Texts mit dem Anfang des Tastenhinweises.
   Die drei Warnzustände entstehen wie in der App: Speichern über den Datei-Weg, der Download klappt (unbestätigt), scheitert (fehlgeschlagen)
   oder scheitert am vollen Speicher (Speicher voll). Je Zustand gilt: Entweder steht das Feld im Kopf und sein Platzhalter passt ganz, oder im
   Kopf steht die Lupe und das Feld nicht.
   Rot-Beweis: gegen den Kern vor dem Fix ist im Zustand „Nicht gespeichert“ bei 1280 px der Platzhalter gekappt. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegen, oeffneSektor, setzeFeld } = require('./helpers');

async function sucheMessen(page) {
  return page.evaluate(() => {
    const platz = document.getElementById('tb-suche-platz');
    const i = platz && platz.querySelector('#suche-eingabe');
    const lupe = document.getElementById('tb-lupe');
    const lupeSichtbar = !!(lupe && lupe.getClientRects().length);
    if (!i || !i.getClientRects().length) return { feld: false, lupe: lupeSichtbar };
    const cs = getComputedStyle(i);
    const s = document.createElement('span');
    s.textContent = i.placeholder;
    s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0';
    s.style.font = cs.font;
    s.style.letterSpacing = cs.letterSpacing;
    document.body.appendChild(s);
    const textBreite = s.getBoundingClientRect().width;
    s.remove();
    const ir = i.getBoundingClientRect();
    const k = i.parentElement.querySelector('.suche-kurz');
    const kr = k && k.getClientRects().length ? k.getBoundingClientRect() : null;
    const textEnde = ir.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + textBreite;
    const grenze = kr ? kr.left : ir.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
    return { feld: true, lupe: lupeSichtbar, platzhalter: i.placeholder, textEnde: Math.round(textEnde), grenze: Math.round(grenze), gekappt: textEnde > grenze - 1 };
  });
}

test('[Kopf·Suchfeld] in den drei Warnzuständen steht bei 1280 px der Platzhalter ganz oder die Lupe', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  // Datei-Weg wie tests/e2e/10-speicher-fehlschlag-sichtbar.spec.js Fall A; der Download-Blob gelingt oder scheitert je nach Schalter.
  await page.evaluate(() => {
    try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {}
    delete window.showSaveFilePicker;
    const echt = window.URL.createObjectURL.bind(window.URL);
    window.__blobFehler = null;
    window.URL.createObjectURL = (b) => {
      if (window.__blobFehler === 'fehler') throw new Error('E2E: Download scheitert');
      if (window.__blobFehler === 'quota') { const e = new Error('E2E: Speicher voll'); e.name = 'QuotaExceededError'; e.vdGrund = 'quota'; throw e; }
      return echt(b);
    };
  });
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  const knopf = page.locator('#tb-save-knopf');
  const gesehen = [];
  for (const [name, schalter, klasse] of [['unbestaetigt', null, /ist-unbestaetigt/], ['fehlgeschlagen', 'fehler', /ist-fehlgeschlagen/], ['speichervoll', 'quota', /ist-fehlgeschlagen/]]) {
    await page.evaluate((s) => { window.__blobFehler = s; }, schalter);
    await oeffneSektor(page, 'identity');
    await setzeFeld(page, 'givenName', 'Maria ' + name);
    if (await knopf.isVisible()) await knopf.click({ timeout: 5000 });
    else await page.locator('#tb-save-status').click({ timeout: 5000 });
    await page.waitForTimeout(600);
    if (await page.locator('#m-ok').isVisible()) { await page.click('#m-ok'); await page.waitForTimeout(400); }
    await expect(page.locator('#tb-save-status'), name + ': Warnzustand erreicht').toHaveClass(klasse);
    const m = await sucheMessen(page);
    gesehen.push(name + ' ' + JSON.stringify(m));
    if (m.feld) expect(m.gekappt, name + ': Platzhalter im Suchfeld gekappt ' + JSON.stringify(m)).toBe(false);
    else expect(m.lupe, name + ': weder Suchfeld noch Lupe im Kopf').toBe(true);
  }
  test.info().annotations.push({ type: 'kopf-suche-1280', description: gesehen.join(' | ') });
});
