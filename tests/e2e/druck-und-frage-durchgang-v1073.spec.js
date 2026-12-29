'use strict';
/* Zwei Stellen aus dem Durchgang als fremde Nutzerin am Stand v1073 (25.11.2026).
   N1 — Am Handy stand nach der Sicherungskopie in der Kopfleiste nur der Knopf „Ja, angekommen“, die Frage dazu nicht: der Satz
   des Speicherstatus ist unter 760 px ausgeblendet. Jetzt steht die kurze Frage (saveStatusUnbestaetigtFrage) beim Knopf; am
   breiten Bildschirm bleibt der ganze Satz und die kurze Frage verborgen.
   N3 — Der Browser-Druck einer Bereichsseite kam leer heraus: die Druckregel blendete jedes Kind von body ohne data-druckbar aus,
   auch wenn gar kein druckbares Blatt offen war. Jetzt greift sie nur, solange ein solches Blatt im Dokument steht. */
const { test, expect } = require('@playwright/test');
const { depotAnlegen, oeffneSektor, KERN_URL_PRIVAT_DE } = require('./helpers');

async function unbestaetigtAnlegen(page, breite) {
  await page.setViewportSize({ width: breite, height: breite < 768 ? 812 : 900 });
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {}
  });
  await page.goto(KERN_URL_PRIVAT_DE);
  await page.waitForSelector('#w-anlegen', { state: 'visible' });
  await page.evaluate(() => { try { delete window.showSaveFilePicker; } catch (_) {} });
  await depotAnlegen(page);
  await expect(page.locator('.tb-save-status')).toHaveClass(/ist-unbestaetigt/, { timeout: 5000 });
}

test('[N1·375] nach der Sicherungskopie steht am Handy die Frage beim Knopf „Ja, gespeichert“', async ({ page }) => {
  await unbestaetigtAnlegen(page, 375);
  const frage = page.locator('#tb-save-status .tb-save-frage');
  const knopf = page.locator('#tb-save-knopf');
  await expect(knopf).toBeVisible();
  await expect(frage).toBeVisible();
  // Der erwartete Text aus dem deutschen Sprachmodul (ohne Testfläche des Kerns).
  const erwartet = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'tools', 'textsatz-de-modul.json'), 'utf8'))
    .texte['strings:saveStatusUnbestaetigtFrage.text'];
  const text = (await frage.textContent()).trim();
  expect(text.length, 'die Frage hat einen Text').toBeGreaterThan(0);
  expect(text).toBe(erwartet);
  const f = await frage.boundingBox(), k = await knopf.boundingBox();
  expect(Math.abs((f.y + f.height / 2) - (k.y + k.height / 2)), 'Frage und Knopf in einer Zeile').toBeLessThan(k.height);
  expect(k.x - (f.x + f.width), 'die Frage steht direkt vor dem Knopf').toBeLessThan(24);
});

test('[N1·1280] am breiten Bildschirm steht der ganze Satz, die kurze Frage bleibt verborgen', async ({ page }) => {
  await unbestaetigtAnlegen(page, 1280);
  await expect(page.locator('#tb-save-status .tb-save-text')).toBeVisible();
  await expect(page.locator('#tb-save-status .tb-save-frage')).toBeHidden();
});

test('[N3] der Browser-Druck einer Bereichsseite enthält die Feldinhalte, ein offenes Druckblatt blendet sie aus', async ({ page }) => {
  await page.goto(KERN_URL_PRIVAT_DE);
  await page.waitForSelector('#w-anlegen', { state: 'visible' });
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await oeffneSektor(page, 'identity');
  await page.emulateMedia({ media: 'print' });
  const sichtbar = () => page.evaluate(() => {
    const feld = [...document.querySelectorAll('#content input, #content textarea')].find((e) => e.value === 'Maria');
    return feld ? feld.checkVisibility({ checkVisibilityCSS: true }) : null;
  });
  expect(await sichtbar(), 'im Druck steht das Feld mit dem Vornamen').toBe(true);
  // Rot-Beweis: steht ein druckbares Blatt im Dokument, druckt nur dieses; die Bereichsseite tritt zurück.
  await page.evaluate(() => { const b = document.createElement('div'); b.id = 'probe-blatt'; b.setAttribute('data-druckbar', ''); b.textContent = 'Blatt'; document.body.appendChild(b); });
  expect(await sichtbar(), 'mit offenem Druckblatt ist die Bereichsseite im Druck ausgeblendet').toBe(false);
  await page.evaluate(() => document.getElementById('probe-blatt').remove());
  expect(await sichtbar(), 'nach dem Schließen des Blatts druckt die Bereichsseite wieder').toBe(true);
});

/* APP-DRUCK-NACHT-DUNKEL (22.12.2026): Bei eingeschalteter Nacht druckte die App helle Schrift auf dunklem Grund. */
test('[Druck·Nacht] die Bereichsseite druckt bei Nacht wie am Tag: dunkle Schrift auf Weiß, auch mit hohem Kontrast', async ({ page }) => {
  await page.goto(KERN_URL_PRIVAT_DE);
  await page.waitForSelector('#w-anlegen', { state: 'visible' });
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await oeffneSektor(page, 'identity');
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  const messen = (klassen) => page.evaluate((an) => {
    for (const k of ['dark-mode', 'high-contrast']) document.documentElement.classList.toggle(k, an.includes(k));
    const zf = document.createElement('canvas'); zf.width = zf.height = 1; const g = zf.getContext('2d', { willReadFrequently: true });
    const malen = (farben) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1); for (const f of farben) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const farben = [], schwach = [];
    for (const e of document.querySelectorAll('body, #app, #app *')) {
      if (!e.checkVisibility()) continue;
      const s = getComputedStyle(e), wer = e.id || e.className || e.tagName;
      farben.push([wer, s.color, s.backgroundColor, s.borderTopColor, s.borderLeftColor].join(' | '));
      if (!e.closest('#content') || e.closest('button') || !(e.matches('input, textarea, select') || [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()))) continue;
      const k = 1.05 / (L(malen([s.color])) + 0.05);   // gegen Weiß: Hintergründe druckt der Browser ab Werk nicht
      if (k < 4.5) schwach.push(wer + ' ' + k.toFixed(2) + ':1');
    }
    return { farben, schwach, grund: getComputedStyle(document.body).backgroundColor };
  }, klassen);
  const dunkel = await messen(['dark-mode']);
  expect(dunkel.schwach.length, 'Rot-Beweis: die Nacht am Schirm fiele auf Papier auf').toBeGreaterThan(5);
  await page.emulateMedia({ media: 'print' });
  const tag = await messen([]);
  expect(tag.farben.length).toBeGreaterThan(20);
  expect(tag.grund).toBe('rgb(255, 255, 255)');
  expect(tag.schwach).toEqual([]);
  expect(await messen(['dark-mode'])).toEqual(tag);
  const kontrast = await messen(['high-contrast']);
  expect(kontrast.schwach).toEqual([]);
  expect(await messen(['dark-mode', 'high-contrast'])).toEqual(kontrast);
});
