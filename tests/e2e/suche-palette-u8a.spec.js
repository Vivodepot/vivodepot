'use strict';
/* Die Suche als Palette schaltet das Erscheinungsbild nicht ab (U-8a, 17.11.2026)
   Befund: bei 1280 px fiel die Anwendung beim ersten Fokus in der Kopf-Suche auf ungestaltetes HTML zurück. Die Laufzeitprobe sah
   geschützte Anzeigen von der Palette (.suche-feld.suche-offen mit Schleier) überdeckt; der Container stand nicht in
   ueberdeckenErlaubt. Jetzt darf er überdecken, solange das Feld den Fokus hat (Klasse suche-offen).
     1 · Depot anlegen, Fokus in die Kopf-Suche, Begriff eingeben: Palette offen, kein Rückfall.
     2 · Rot-Beweis: dieselbe Laufzeitprobe mit der Liste ohne den Paletten-Eintrag meldet bei offener Palette „ueberdeckt“.
     3 · Escape schließt die Palette, die Klasse ist weg, kein Rückfall. */
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

const zustand = (page) => page.evaluate(() => ({
  rueckfall: document.documentElement.getAttribute('data-erscheinungsbild') === 'rueckfall',
  verstoesse: ERSCHEINUNGSBILD_RUECKFALL,
}));

test('Suche als Palette über der Ansicht lässt das Erscheinungsbild stehen, ohne den Eintrag wäre es überdeckt', async ({ browser }) => {
  test.setTimeout(120000);
  // 1440 px: seit der Barrierefreiheits-Leiste im Kopf (U-2) ist die Kopfleiste bei 1280 px eng (tb-eng-0), dort gilt die Lupe
  // (zweiter Fall). Gemessen 17.11.2026: bei 1440 px steht das Feld im Kopf (tb-suche-platz 176 px).
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 800 } });
  const page = await kontext.newPage();
  await h.oeffneApp(page, { url: h.KERN_URL_PRIVAT_DE });
  await h.depotAnlegenSchnell(page, { pw: 'e2e-passwort-123' });
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(150); }
  expect(await zustand(page), 'Start').toEqual({ rueckfall: false, verstoesse: null });

  const feld = page.locator('#tb-suche-platz > .suche-feld');
  await expect(feld, 'die Suche steht bei 1440 px in der Kopfleiste').toBeVisible();
  await page.locator('#suche-eingabe').fill('Vollmacht');
  await expect(feld).toHaveClass(/\bsuche-offen\b/);
  await page.waitForTimeout(600);   // Laufzeitprobe (250 ms gebündelt) gelaufen
  expect(await zustand(page), 'Palette offen').toEqual({ rueckfall: false, verstoesse: null });

  const ohne = await page.evaluate(() => erscheinungsbildSchutzProbe(document, Object.assign({}, ERSCHEINUNGSBILD_REGELN, {
    ueberdeckenErlaubt: ERSCHEINUNGSBILD_REGELN.ueberdeckenErlaubt.filter((s) => s.indexOf('.suche-feld.suche-offen') < 0),
  })));
  expect(ohne.some((v) => v.grund === 'ueberdeckt'), 'Rot-Beweis: ohne den Eintrag meldet die Probe eine Überdeckung').toBe(true);
  expect(await page.evaluate(() => erscheinungsbildSchutzProbe(document)), 'mit dem Eintrag').toEqual([]);

  await page.keyboard.press('Escape');
  await expect(feld).not.toHaveClass(/\bsuche-offen\b/);
  await page.waitForTimeout(600);
  expect(await zustand(page), 'nach Escape').toEqual({ rueckfall: false, verstoesse: null });
  await kontext.close();
});

// Die Lupe im Kopf (D87, M06): bei 375 px steht statt des Felds eine Lupe; sie öffnet die Palette, Escape bringt das Feld zurück in die Seitenleiste.
test('Lupe im Kopf bei 375 px öffnet die Palette ohne Rückfall, danach steht das Feld wieder in der Seitenleiste', async ({ browser }) => {
  test.setTimeout(120000);
  const kontext = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await kontext.newPage();
  await h.oeffneApp(page, { url: h.KERN_URL_PRIVAT_DE });
  await h.depotAnlegenSchnell(page, { pw: 'e2e-passwort-123' });
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(150); }
  const lupe = page.locator('#tb-lupe');
  await expect(lupe, 'die Lupe steht im Kopf').toBeVisible();
  await lupe.click();
  await expect(page.locator('#tb-suche-platz > .suche-feld'), 'das Feld ist im Kopf').toHaveClass(/\bsuche-offen\b/);
  await page.locator('#suche-eingabe').fill('Vollmacht');
  await page.waitForTimeout(600);
  expect(await zustand(page), 'Palette über der Lupe').toEqual({ rueckfall: false, verstoesse: null });
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar > .suche-feld'), 'zurück in der Seitenleiste').toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.classList.contains('suche-lupe-auf'))).toBe(false);
  await kontext.close();
});

/* Lesbarkeit der geöffneten Palette (22.12.2026): nachts standen Eingabe und Treffer hell auf hell. Gemessen wird die gemalte Farbe von Feld,
   Gruppenkopf, Treffer, Herkunft und Quellen-Zeichen in allen vier Modi; axe entscheidet hier nicht, weil der Schleier ein Pseudo-Element ist. */
function paletteMessen() {
  const zf = document.createElement('canvas'); zf.width = zf.height = 1;
  const g = zf.getContext('2d', { willReadFrequently: true });
  const malen = (farben) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1); for (const f of farben) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const aus = {};
  for (const [name, sel] of [['Eingabe', '#suche-eingabe'], ['Gruppe', '.suche-vorschlaege li.suche-gruppe'], ['Treffer', '.suche-vorschlaege .suche-treffer-label'],
    ['Herkunft', '.suche-vorschlaege .suche-treffer-quelle:not(.suche-alle-pfeil)'], ['Quelle', '.suche-vorschlaege .suche-quelle-i']]) {
    const el = document.querySelector('#tb-suche-platz ' + sel);
    if (!el) { aus[name] = 0; continue; }
    const kette = []; for (let e = el; e; e = e.parentElement) kette.unshift(getComputedStyle(e).backgroundColor);
    const a = L(malen([...kette, getComputedStyle(el).color])), b = L(malen(kette));
    aus[name] = Math.round(100 * (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) / 100;
  }
  return aus;
}

test('[U8a·Lesbarkeit] die geöffnete Palette hält 4,5:1 in allen vier Modi; die alte Nachtfläche fällt auf', async ({ browser }) => {
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 800 }, reducedMotion: 'reduce' });
  const page = await kontext.newPage();
  await h.oeffneApp(page, { url: h.KERN_URL_PRIVAT_DE });
  await h.depotAnlegenSchnell(page, { pw: 'e2e-passwort-123' });
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(150); }
  await page.locator('#suche-eingabe').fill('Vollmacht');
  await expect(page.locator('.suche-vorschlaege li[data-idx]').first()).toBeVisible();
  const messen = async (klassen) => {
    await page.evaluate((k) => { const c = document.documentElement.classList; c.remove('dark-mode', 'high-contrast'); if (k.length) c.add(...k); }, klassen);
    await page.waitForTimeout(400);
    return page.evaluate(paletteMessen);
  };
  for (const klassen of [[], ['dark-mode'], ['high-contrast'], ['dark-mode', 'high-contrast']]) {
    const k = await messen(klassen);
    for (const [name, wert] of Object.entries(k)) expect(wert, (klassen.join(' ') || 'hell') + ' ' + name).toBeGreaterThanOrEqual(4.5);
  }
  await page.addStyleTag({ content: 'html.dark-mode .suche-vorschlaege.suche-vorschlaege, html.dark-mode .suche-feld.suche-offen.suche-offen { background: var(--ink) !important; }' });
  const alt = await messen(['dark-mode']);
  expect(alt.Treffer).toBeLessThan(1.5);
  expect(alt.Eingabe).toBeLessThan(1.5);
  await kontext.close();
});
