'use strict';
/* aktiv-ohne-klammer-1440.spec.js — keine grüne Klammer am Rechner (Designhandbuch 14.12.2026; U2-ADR-236, Nachtrag 19.12.2026).
   Bei 1440 px und offenem Bereich trägt kein aktiver Eintrag der Seitenleiste eine Linie links: weder der Bereich (.nav-item.aktiv)
   noch der gewählte Abschnitt (.nav-rubrik, .vd-abschnitt-zeile). Gemessen wird am gerenderten Produkt, in jedem Modus (hell, Nacht,
   hoher Kontrast, Vollmacht) und auf allen Wegen, die links eine Klammer zeichnen können: Rand links, Innenschatten mit x ungleich 0,
   Balken über ::before/::after, Hintergrundbild, border-image. Der aktive Eintrag ist die weiße Karte mit Ring.
   Rot-Beweis: der frühere Innenschatten (inset 2px 0 0) am gewählten Abschnitt und ein Balken über ::before werden erkannt. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor } = require('./helpers');

const MODI = [
  ['hell', [], []], ['Nacht', ['dark-mode'], []], ['hoher Kontrast', ['high-contrast'], []], ['Vollmacht', [], ['modus-vollmacht']],
];

const messe = (page) => page.evaluate(() => {
  const SEL = '#sidebar .nav-item.aktiv, .nav-rubrik[aria-current="true"], .vd-abschnitt-zeile[aria-current="true"], #sidebar [aria-current="true"], #sidebar [aria-current="page"]';
  const sichtbar = (c) => !!c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c);
  const funde = [];
  let zahl = 0;
  for (const el of document.querySelectorAll(SEL)) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    zahl++;
    const name = el.tagName.toLowerCase() + '.' + [...el.classList].join('.');
    const c = getComputedStyle(el);
    if (parseFloat(c.borderLeftWidth) > 0 && c.borderLeftStyle !== 'none' && sichtbar(c.borderLeftColor)) funde.push(name + ' Rand links ' + c.borderLeftWidth + ' ' + c.borderLeftColor);
    for (const t of (c.boxShadow || 'none').split(/,(?![^(]*\))/)) {
      if (!/inset/.test(t)) continue;
      const x = parseFloat(t.replace(/rgba?\([^)]*\)/, '').replace('inset', '').trim());
      if (x !== 0 && !Number.isNaN(x)) funde.push(name + ' Innenschatten ' + t.trim());
    }
    if (c.backgroundImage && c.backgroundImage !== 'none') funde.push(name + ' Hintergrundbild ' + c.backgroundImage.slice(0, 60));
    if (c.borderImageSource && c.borderImageSource !== 'none') funde.push(name + ' border-image');
    for (const ps of ['::before', '::after']) {
      const p = getComputedStyle(el, ps);
      if (!p || p.content === 'none' || p.content === 'normal' || p.display === 'none') continue;
      const w = parseFloat(p.width), h = parseFloat(p.height);
      if (w > 0 && w <= 8 && h >= 8 && (sichtbar(p.backgroundColor) || (p.backgroundImage && p.backgroundImage !== 'none'))) funde.push(name + ps + ' Balken ' + p.width);
      if (parseFloat(p.borderLeftWidth) > 0 && p.borderLeftStyle !== 'none' && sichtbar(p.borderLeftColor)) funde.push(name + ps + ' Rand links');
    }
  }
  return { zahl, funde };
});

const modusSetzen = (page, html, app) => page.evaluate(([html, app]) => {
  const r = document.documentElement, a = document.getElementById('app');
  for (const k of ['dark-mode', 'high-contrast']) r.classList.toggle(k, html.includes(k));
  a.classList.toggle('modus-vollmacht', app.includes('modus-vollmacht'));
}, [html, app]);

test('[Navigation·keine Klammer·1440] am Rechner in allen Modi keine Linie links am aktiven Eintrag, mit Rot-Beweis', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, 'health');   // offener Bereich: Bereich und gewählter Abschnitt sind aktiv
  await page.waitForTimeout(300);
  for (const [name, html, app] of MODI) {
    await modusSetzen(page, html, app);
    await page.waitForTimeout(150);
    const m = await messe(page);
    expect(m.zahl, name + ': Bereich und Abschnitt sind aktiv').toBeGreaterThanOrEqual(2);
    expect(m.funde, name + ': keine Klammer').toEqual([]);
  }
  await modusSetzen(page, [], []);
  await page.screenshot({ path: test.info().outputPath('aktiv-1440.png') });   // Bild für die Abnahme

  // Rot-Beweis: der frühere Innenschatten am gewählten Abschnitt und ein Balken über ::before.
  const schatten = await page.addStyleTag({ content: '.nav-rubrik[aria-current="true"] { box-shadow: inset 2px 0 0 rgb(79, 101, 57) !important; }' });
  expect((await messe(page)).funde.length, 'Rot-Beweis: Innenschatten erkannt').toBeGreaterThan(0);
  await schatten.evaluate((el) => el.remove());
  const balken = await page.addStyleTag({ content: '#sidebar .nav-item.aktiv { position: relative; } #sidebar .nav-item.aktiv::before { content: ""; position: absolute; left: 0; top: 0; width: 3px; height: 100%; background: rgb(87, 109, 74); }' });
  expect((await messe(page)).funde.length, 'Rot-Beweis: Balken über ::before erkannt').toBeGreaterThan(0);
  await balken.evaluate((el) => el.remove());
});
