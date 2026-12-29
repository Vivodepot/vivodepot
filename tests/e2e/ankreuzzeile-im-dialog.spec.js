// @ts-check
/* ankreuzzeile-im-dialog.spec.js — im Dialog steht die Beschriftung neben dem Kästchen, nicht darunter (26.12.2026).
   Befund: `.modal label` und `.modal input` schlugen die Zeile .export-uebersicht-zeile. Das Kästchen trug einen Abstand nach unten, die
   Schrift saß auf seiner Unterkante, langer Text lief unter das Kästchen. Gemessen im Browser: erste Textzeile und Kästchen auf einer
   Höhe, jede Folgezeile rechts vom Kästchen, Zeile hoch genug zum Antippen. Rot-Beweis: ohne die Regel in der Gestaltung sind die
   Messungen rot. Eine Zeile mit Auswahlliste behält ihre Anordnung. */
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

const KURZ = 'Gewicht';
const LANG = 'Telefonnummer — bisher: „030 1234567“ · in der Datei: „0170 9876543“, zuletzt geändert auf einem anderen Gerät am Vormittag';

async function messen(page) {
  const kasten = (id, text) => '<li><label class="export-uebersicht-zeile"><input type="checkbox" id="' + id + '"> ' + text + '</label></li>';
  // A dialog of the app itself, opened on its surface, carries the sample lines.
  await h.schubfachOeffnen(page);   // narrow screen: the list of areas lies behind the tab
  await h.oeffneSektor(page, 'people');
  await page.click('[data-person-hinzufuegen]');
  await page.waitForSelector('#modal-rueck #modal-inhalt', { state: 'visible' });
  await page.evaluate((koerperHTML) => { document.querySelector('#modal-rueck #modal-inhalt').innerHTML = koerperHTML; },
    '<ul class="export-uebersicht-liste">' + kasten('az-kurz', KURZ) + kasten('az-lang', LANG)
    + '<li><label class="export-uebersicht-zeile" id="az-wahl">Auswahl <select class="feld-input"><option>Bitte wählen</option></select></label></li></ul>'
    + '<p id="az-absatz"><label class="export-uebersicht-zeile"><input type="checkbox"> ' + KURZ + '</label></p>');
  await page.waitForSelector('#modal-rueck .modal #az-lang', { state: 'visible' });
  return page.evaluate(() => {
    const zeile = (id) => {
      const k = document.getElementById(id), l = k.closest('label'), r = document.createRange();
      r.selectNodeContents(k.nextSibling);
      const b = k.getBoundingClientRect(), t = [...r.getClientRects()].filter((x) => x.width > 1);
      return { mitte: b.top + b.height / 2, rechts: b.right, hoehe: l.getBoundingClientRect().height, erste: t[0].top + t[0].height / 2,
        links: Math.min(...t.map((x) => x.left)), zeilen: new Set(t.map((x) => Math.round(x.top))).size };
    };
    return { kurz: zeile('az-kurz'), lang: zeile('az-lang'), wahl: getComputedStyle(document.getElementById('az-wahl')).display,
      punkt: getComputedStyle(document.getElementById('az-kurz').closest('li')).listStyleType,
      absatzAbstand: getComputedStyle(document.getElementById('az-absatz')).marginTop };
  });
}

for (const [name, groesse] of [['Rechner', { width: 1280, height: 900 }], ['Handy', { width: 375, height: 812 }]]) {
  test(`[Ankreuzzeile·${name}] die Beschriftung steht neben dem Kästchen, auch über mehrere Zeilen`, async ({ page }) => {
    await page.setViewportSize(groesse);
    await h.oeffneApp(page);
    await h.depotAnlegenSchnell(page, { name: 'Elisabeth Muster', pw: 'e2e-passwort-123' });
    const m = await messen(page);
    test.info().annotations.push({ type: 'ankreuzzeile', description: JSON.stringify(m) });
    expect(m.lang.zeilen, 'Vorbedingung: der lange Text bricht um').toBeGreaterThan(1);
    for (const z of [m.kurz, m.lang]) {
      expect.soft(Math.abs(z.erste - z.mitte), 'erste Textzeile auf Höhe des Kästchens').toBeLessThanOrEqual(3);
      expect.soft(z.links, 'jede Textzeile rechts vom Kästchen').toBeGreaterThanOrEqual(z.rechts);
      expect.soft(z.hoehe, 'Zeile hoch genug zum Antippen').toBeGreaterThanOrEqual(44);
    }
    expect.soft(m.punkt, 'kein Aufzählungspunkt neben dem Kästchen').toBe('none');
    expect.soft(m.absatzAbstand, 'im Absatz kein zweiter Abstand um die Zeile').toBe('0px');
    expect(m.wahl, 'die Zeile mit Auswahlliste bleibt ein Block').toBe('block');
  });
}
