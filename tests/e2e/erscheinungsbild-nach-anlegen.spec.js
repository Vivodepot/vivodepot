'use strict';
/* Das Erscheinungsbild bleibt nach dem Anlegen eines Depots an (Befund 17.11.2026), im echten Browser.
   Seit der Enge-Stufe tb-eng-s drückte die Kopfleiste beim Ordnen nach dem Anlegen die Sicherungsanzeige bei 768 und 1100 px auf 0 px
   Breite. Die Probe des Erscheinungsbilds las „ohne Fläche“ und schaltete das Modul ab: die Anwendung stand ohne ihre Gestaltung da.
   Belegt bei 768 und 1100 px: nach dem Anlegen kein Rückfall, die Sicherungsanzeige hat Fläche.
   Rot-Beweis: ohne die Mindestbreite der Sicherungsanzeige fällt das Erscheinungsbild bei einer der beiden Breiten zurück. Welche, hängt an der
   Kopfleiste: gemessen 21.12.2026 ohne die Mindestbreite fiel es vor dem Designhandbuch-Wagen (m17+m18) bei 768 px zurück, danach bei 1100 px
   (die Depot-Pille mit dem Personenkreis von 24 px ist breiter, die Enge-Stufen greifen anders). Der Rot-Beweis fährt darum beide Breiten. */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, sicherungskopieAnlegen, KERN_URL } = require('./helpers');

const MINDESTBREITE = '@media (min-width: 761px) { .tb-save-status:not([hidden]) { min-width: 20px !important; } }';

async function nachAnlegen(page, breite, url, ruhezustand) {
  await page.setViewportSize({ width: breite, height: 900 });
  await oeffneApp(page, url ? { url } : undefined);
  await depotAnlegen(page);
  // Die Enge-Stufe tb-eng-s wirkt nur im Ruhezustand der Anzeige; ohne Sicherungskopie steht sie rot mit Knopf und hat immer Fläche.
  if (ruhezustand) { await sicherungskopieAnlegen(page); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); }
  await page.waitForTimeout(800);
  return page.evaluate(() => ({
    rueckfall: typeof ERSCHEINUNGSBILD_RUECKFALL === 'undefined' ? 'unbekannt' : ERSCHEINUNGSBILD_RUECKFALL,
    marke: document.documentElement.getAttribute('data-erscheinungsbild'),
    anzeige: Math.round(document.getElementById('tb-save-status').getBoundingClientRect().width),
  }));
}

for (const breite of [768, 1100]) {
  test(`Erscheinungsbild ${breite}: nach dem Anlegen kein Rückfall, die Sicherungsanzeige hat Fläche`, async ({ page }) => {
    const r = await nachAnlegen(page, breite, undefined, true);
    expect(r.rueckfall, `${breite}: kein Rückfall des Erscheinungsbilds`).toBe(null);
    expect(r.marke, `${breite}: die Wurzel trägt keine Rückfall-Marke`).not.toBe('rueckfall');
    expect(r.anzeige, `${breite}: die Sicherungsanzeige hat Fläche`).toBeGreaterThanOrEqual(1);
  });
}

test('Erscheinungsbild Rot-Beweis: ohne die Mindestbreite der Sicherungsanzeige fällt es nach dem Anlegen bei 768 oder 1100 px zurück', async ({ browser }) => {
  test.setTimeout(90000);
  // Eine Kopie des gebackenen Produkts im selben Ordner (relative Nachbardateien bleiben erreichbar), ohne die Mindestbreite.
  const original = decodeURIComponent(KERN_URL.replace(/^file:\/\//, ''));
  const text = fs.readFileSync(original, 'utf8');
  expect(text.split(MINDESTBREITE).length, 'die Mindestbreite steht genau einmal im gebackenen Produkt').toBe(2);
  const kopie = path.join(path.dirname(original), 'rot-beweis-anzeige-' + process.pid + '-' + path.basename(original));
  fs.writeFileSync(kopie, text.replace(MINDESTBREITE, ''));
  try {
    const gefallen = [];
    for (const breite of [768, 1100]) {
      // je Breite ein frischer Kontext: ein angelegtes Depot ändert sonst den Start der nächsten Runde
      const kontext = await browser.newContext(); const page = await kontext.newPage();
      let r; try { r = await nachAnlegen(page, breite, 'file://' + kopie, true); } finally { await kontext.close(); }
      if (Array.isArray(r.rueckfall) && r.rueckfall.some((v) => v.element === '#tb-save-status')) gefallen.push(breite);
    }
    test.info().annotations.push({ type: 'zurückgefallen bei', description: gefallen.join(', ') || 'keiner Breite' });
    expect(gefallen.length, 'Rot-Beweis: ohne Mindestbreite fällt das Erscheinungsbild an der Sicherungsanzeige zurück (768 oder 1100 px)').toBeGreaterThan(0);
  } finally { fs.rmSync(kopie, { force: true }); }
});
