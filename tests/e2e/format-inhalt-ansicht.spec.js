'use strict';
/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-465 Nachtrag (W6b) — „Was diese Datei enthält“ im Browser: Chip und Inhaltsliste entstehen aus Elementen. Ein Name,
   ein Wert und eine Herkunft aus der Datei stehen als Text da, auch wenn sie Tags tragen; als HTML kommen nur die zwei festen
   Zeichen aus ICONS hinein (Wort 08.11.2026). Die Node-Probe tests/format-herkunft.test.js prüft Form und Senken; diese Probe
   prüft, was der Browser daraus macht.
   ════════════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const { oeffneApp } = require('./helpers');

test('[W6b·Browser] Name mit <b> steht als Text in Chip und Inhaltsliste; nur die festen Zeichen sind SVG', async ({ page }) => {
  await oeffneApp(page);
  const r = await page.evaluate(() => {
    const zeilen = [
      { ziel: 'G1.F1', name: '<b>Muster</b>', art: 'depot', quelle: 'identity.familyName', wert: '<img src=x onerror="window.__boese=1">' },
      { ziel: 'G1.F2', name: 'Vertretung <b>fett</b>', art: 'vertreter', quelle: 'x', wert: 'Name' },
      { ziel: 'G1.F3', name: 'Frei', art: '<b>Herkunft</b>', quelle: 'x', wert: 'w' },
    ];
    const knoten = window.__vdOeffentlich._formatInhaltKnoten(zeilen, [{ ziel: 'G1.F1' }]);
    document.body.appendChild(knoten);
    knoten.open = true;
    return {
      b: knoten.querySelectorAll('b').length, img: knoten.querySelectorAll('img').length,
      svg: knoten.querySelectorAll('svg').length, boese: window.__boese === 1,
      name: knoten.querySelector('.format-inhalt-sprung').textContent,
      chip: [...knoten.querySelectorAll('.format-herkunft-chip')].map((c) => c.textContent.trim()),
      wert: knoten.querySelector('li[data-ziel="G1.F1"] .format-inhalt-wert').textContent.trim(),
    };
  });
  expect(r.b).toBe(0);
  expect(r.img).toBe(0);
  expect(r.boese).toBe(false);
  expect(r.name).toBe('<b>Muster</b>');
  expect(r.wert).toBe('<img src=x onerror="window.__boese=1">');
  // eine unbekannte Herkunft steht als Text im Chip der Zeile
  expect(r.chip).toContain('<b>Herkunft</b>');
  // zwei Vertreter-Chips (Kopf und Zeile) und ein Warnzeichen: drei feste Zeichen
  expect(r.svg).toBe(3);
  await expect(page.locator('.format-inhalt-name').first()).toHaveText('<b>Muster</b>');
});
