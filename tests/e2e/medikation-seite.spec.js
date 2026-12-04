'use strict';
/* Medikation als Liste (D38/D39, Desktop-Dummy „Medikation“) im echten Browser.
   Belegt:
     • 1280: leer steht die Zeile mit Medikament, Stärke und Wann offen; Speichern legt eine Zeile an; nach dem Wechsel des Bereichs steht
       sie mit ihren drei Werten da; „Weiteres Medikament hinzufügen“ öffnet die Zeile, Abbrechen verwirft; eine Änderung in der Zeile bleibt;
       die Felder stehen im Feldraster: Medikament über die ganze Zeile, Stärke und Wann nebeneinander darunter.
     • Kein Feldtext abgeschnitten (scrollWidth ≤ clientWidth je Eingabe) bei 1280 und 390.
     • Seitenleiste: nach dem Speichern steht bei der Rubrik Medikation der Stand „1/1“, nicht „leer“, ohne neues Zeichnen.
     • 375: angelegt wie bei 1280; die drei Felder stehen untereinander, jedes in voller Breite der Zeile.
     • Rot-Beweis: mit drei Spalten am Handy fällt die Breiten-Messung durch. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegen, oeffneSektor, rubrikOeffnen } = require('./helpers');

const FELD = '[data-chip-liste="medicationOngoing"]';
async function zurMedikation(page) {
  await oeffneSektor(page, 'health');
  await rubrikOeffnen(page, FELD);
  const liste = page.locator('#content [data-medikation-liste]');
  await expect(liste).toHaveCount(1);
  return liste;
}
async function anlegen(liste, werte) {
  const zeile = liste.locator('[data-med-neu-zeile]');
  await zeile.locator('[data-med-neu="name"]').fill(werte.name);
  await zeile.locator('[data-med-neu="strength"]').fill(werte.strength || '');
  await zeile.locator('[data-med-neu="dosis"]').fill(werte.dosis || '');
  await zeile.locator('[data-med-neu-speichern]').click();
}
/* Breite jedes der drei Felder der ersten Zeile im Verhältnis zur Zeile, ob sie auf einer Höhe stehen, ob Stärke und Wann auf einer
   Höhe stehen, und welche Felder ihren Text nicht ganz zeigen (scrollWidth > clientWidth). */
async function lage(liste) {
  return liste.locator('.med-eintrag .med-zeile').first().evaluate((z) => {
    const r = z.getBoundingClientRect();
    const e = [...z.querySelectorAll('input')];
    const f = e.map((i) => i.getBoundingClientRect());
    return { anteile: f.map((x) => Math.round((x.width / r.width) * 100)), eineHoehe: f.every((x) => Math.abs(x.top - f[0].top) < 2),
      staerkeWannEineHoehe: Math.abs(f[1].top - f[2].top) < 2,
      abgeschnitten: e.filter((i) => i.scrollWidth > i.clientWidth).map((i) => i.getAttribute('data-med-feld') + '=' + i.value) };
  });
}
/* Der Stand der Rubrik Medikation in der Seitenleiste. */
async function seitenleisteStand(page) {
  const knopf = page.locator('#sidebar [data-nav-rubrik]').filter({ hasText: 'Medikation' }).first();
  await expect(knopf).toBeVisible();
  return (await knopf.locator('.nav-rubrik-stand').textContent() || '').trim();
}

test('Medikation 1280: anlegen, bleibt, Abbrechen verwirft, Änderung bleibt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  let liste = await zurMedikation(page);
  await expect(liste.locator('[data-med-neu-zeile]')).toBeVisible();
  await expect(liste.locator('[data-med-hinzufuegen]')).toBeHidden();
  await anlegen(liste, { name: 'Beispielol', strength: '5 mg', dosis: 'morgens' });
  await expect(liste.locator('.med-eintrag')).toHaveCount(1);
  await expect(liste.locator('[data-med-neu-zeile]')).toBeHidden();
  await expect(liste.locator('[data-med-hinzufuegen]')).toBeVisible();

  await oeffneSektor(page, 'identity');
  liste = await zurMedikation(page);
  const z = liste.locator('.med-eintrag').first();
  await expect(z.locator('[data-med-feld="name"]')).toHaveValue('Beispielol');
  await expect(z.locator('[data-med-feld="strength"]')).toHaveValue('5 mg');
  await expect(z.locator('[data-med-feld="dosis"]')).toHaveValue('morgens');
  const l = await lage(liste);
  expect(l.anteile[0], 'Medikament über die ganze Zeile').toBeGreaterThanOrEqual(90);
  expect(l.staerkeWannEineHoehe, 'Stärke und Wann nebeneinander').toBe(true);
  expect(l.eineHoehe, 'Medikament steht über Stärke und Wann').toBe(false);
  expect(l.abgeschnitten, 'kein Feldtext abgeschnitten').toEqual([]);

  await liste.locator('[data-med-hinzufuegen]').click();
  await expect(liste.locator('[data-med-neu-zeile]')).toBeVisible();
  await liste.locator('[data-med-neu="name"]').fill('Verworfenol');
  await liste.locator('[data-med-neu-abbrechen]').click();
  await expect(liste.locator('.med-eintrag')).toHaveCount(1);
  await expect(liste.locator('[data-med-neu-zeile]')).toBeHidden();

  await z.locator('[data-med-feld="dosis"]').fill('abends');
  await z.locator('[data-med-feld="dosis"]').press('Tab');
  await oeffneSektor(page, 'identity');
  liste = await zurMedikation(page);
  await expect(liste.locator('.med-eintrag [data-med-feld="dosis"]').first()).toHaveValue('abends');
  await expect(liste.locator('.med-eintrag [data-med-feld="name"]').first()).toHaveValue('Beispielol');
});

test('Medikation 375: anlegen, die drei Felder untereinander; Rot-Beweis mit drei Spalten', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  let liste = await zurMedikation(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await anlegen(liste, { name: 'Beispielol', strength: '5 mg', dosis: 'morgens' });
  await expect(liste.locator('.med-eintrag')).toHaveCount(1);
  const l = await lage(liste);
  expect(l.anteile.every((a) => a >= 90), 'jedes Feld in voller Breite: ' + l.anteile.join('/')).toBe(true);
  expect(l.eineHoehe).toBe(false);

  await page.addStyleTag({ content: '.med-zeile.med-zeile { grid-template-columns: 2fr 1fr 1fr !important; }' });
  const rot = await lage(liste);
  expect(rot.anteile.every((a) => a >= 90), 'Rot-Beweis: drei Spalten fallen durch (' + rot.anteile.join('/') + ')').toBe(false);
});

test('Medikation: der Stand in der Seitenleiste geht mit dem Speichern', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  const liste = await zurMedikation(page);
  expect(await seitenleisteStand(page)).toBe('leer');
  await anlegen(liste, { name: 'Beispielol', strength: '5 mg', dosis: 'morgens' });
  await expect(liste.locator('.med-eintrag')).toHaveCount(1);
  await expect.poll(() => seitenleisteStand(page), { message: 'Stand der Rubrik nach dem Speichern' }).toBe('1/1');
});

test('Medikation 390: kein Feldtext abgeschnitten', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  const liste = await zurMedikation(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await anlegen(liste, { name: 'Beispielol', strength: '5 mg', dosis: 'morgens' });
  await expect(liste.locator('.med-eintrag')).toHaveCount(1);
  const l = await lage(liste);
  expect(l.abgeschnitten, 'kein Feldtext abgeschnitten').toEqual([]);
});

/* Langer Text, wie er im Alltag steht (Bild am Endkopf v1077: bei 1280 war die Liste nur etwa ein Drittel der Karte breit und „morgens und
   abends“ abgeschnitten): bei 1280 und 390 zeigt jedes Feld seinen ganzen Text, und die Liste nimmt die Breite der Karte. */
for (const breite of [1280, 390]) {
  test('Medikation ' + breite + ': langer Wann-Text steht ganz da, die Liste nimmt die Breite der Karte', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await oeffneApp(page);
    await depotAnlegen(page);
    const liste = await zurMedikation(page);
    if (breite !== 1280) await page.setViewportSize({ width: breite, height: 844 });
    await anlegen(liste, { name: 'Metformin 1000 mg Filmtabletten', strength: '1000 mg', dosis: 'morgens und abends' });
    await expect(liste.locator('.med-eintrag')).toHaveCount(1);
    const l = await lage(liste);
    expect(l.abgeschnitten, 'kein Feldtext abgeschnitten').toEqual([]);
    // Eine Liste ist ein Block über die Kartenbreite, wie die übrigen Listen (Rot-Beweis am Endkopf v1077: eine halbe Spalte, 292 von 916 px).
    const anteil = await liste.evaluate((el) => Math.round((el.querySelector('.med-eintrag').getBoundingClientRect().width
      / el.closest('[data-karte]').getBoundingClientRect().width) * 100));
    expect(anteil, 'die Zeile nimmt die Breite der Karte (' + anteil + ' %)').toBeGreaterThanOrEqual(80);
  });
}
