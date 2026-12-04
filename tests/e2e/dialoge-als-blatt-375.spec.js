'use strict';
/* Entscheid 17.11.2026 (Desktop-Dummy Z. 252–255): jedes Fenster über ui.modal steht schmal (bis 767 px) als Blatt von unten, ohne Ausnahme.
   Gemessen bei 375 × 812: das Fenster liegt am unteren Rand an, volle Breite, der Hauptknopf #m-ok liegt ganz im Fenster der Anzeige und wird
   nicht von #bottom-tabs verdeckt (elementFromPoint in der Knopfmitte trifft den Knopf oder ein Kind), beim Wiederherstellungs-Code (auch bei 320)
   ist jede Gruppe ganz sichtbar und ungeteilt; zwischen den Gruppen darf er umbrechen. Bei 1280 bleibt dasselbe Fenster mittig (Gegenprobe). Nur Darstellung: die Probe schließt nichts über neue Wege.
   Fenster: (1) Anlegen mit Eingabe (Name, Kennwort), über die Anlege-Aufforderung wie in anlegen-fenster-pw2-sichtbar.spec.js;
   (2) Schritt 2 des Anlegens mit dem Code (#whc-angebot), Weg wie in wiederherstellungs-code.spec.js (anlegenBisAngebot). */
const { test, expect } = require('@playwright/test');
const { oeffneApp } = require('./helpers');

const PW = 'blatt-375-passwort-2026';

async function dateiAttrappe(page) {
  await page.evaluate(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({ name: 'blatt.vivodepot', createWritable: async () => ({ write: async () => {}, close: async () => {} }) }),
    });
  });
}

async function anlegeFensterOeffnen(page) {
  await oeffneApp(page);
  await page.click('#w-anfangen');
  await page.waitForSelector(':is([data-anlegen-weg], [data-bereich-leer="vorschau"] [data-umschau-eintragen]):visible', { state: 'attached' });
  await page.click(':is([data-anlegen-weg], [data-bereich-leer="vorschau"] [data-umschau-eintragen]):visible');
  await page.waitForSelector('#id-vorname', { state: 'visible' });
  await page.waitForTimeout(400);   // Einblenden abwarten
}

async function codeFensterOeffnen(page) {
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await oeffneApp(page);
  await dateiAttrappe(page);
  await anlegeFensterOeffnenOhneStart(page);
  await page.fill('#id-vorname', 'Ayse');
  await page.fill('#id-nachname', 'Beispiel');
  if (await page.isVisible('#id-pw-eigen-weg')) await page.click('#id-pw-eigen-weg');
  await page.fill('#id-pw', PW);
  await page.fill('#id-pw2', PW);
  await page.click('#m-ok');
  const ende = Date.now() + 15000;
  while (Date.now() < ende && !(await page.locator('#whc-angebot').isVisible().catch(() => false))) {
    if (await page.locator('#wiedereinstieg-hinweis').isVisible().catch(() => false)) await page.click('#m-ok');
    await page.waitForTimeout(100);
  }
  await expect(page.locator('#whc-angebot')).toBeVisible();
  await page.waitForTimeout(400);
}

async function anlegeFensterOeffnenOhneStart(page) {
  await page.click('#w-anfangen');
  await page.waitForSelector(':is([data-anlegen-weg], [data-bereich-leer="vorschau"] [data-umschau-eintragen]):visible', { state: 'attached' });
  await page.click(':is([data-anlegen-weg], [data-bereich-leer="vorschau"] [data-umschau-eintragen]):visible');
  await page.waitForSelector('#id-pw', { state: 'attached' });
}

/* Maße des offenen Fensters und des Hauptknopfs; der Treffer in der Knopfmitte sagt, ob etwas darüber liegt (zum Beispiel #bottom-tabs). */
function masse(page) {
  return page.evaluate(() => {
    const b = document.getElementById('modal-inhalt');
    const r = b.getBoundingClientRect();
    const st = getComputedStyle(b);
    const ok = document.getElementById('m-ok');
    const o = ok.getBoundingClientRect();
    const hit = document.elementFromPoint(o.left + o.width / 2, o.top + o.height / 2);
    const code = document.getElementById('whc-code');
    let codeInfo = null;
    if (code) {
      /* Je Vierergruppe ihre Zeilen-Rechtecke: Kacheln sind <span>, sonst die Gruppen im Text (durch Leerzeichen getrennt). */
      const rechtecke = [];
      const spans = Array.from(code.querySelectorAll('span'));
      if (spans.length) for (const s of spans) rechtecke.push(Array.from(s.getClientRects()));
      else {
        const t = code.firstChild; const text = t ? t.textContent : '';
        let i = 0;
        for (const g of text.split(' ')) {
          const rg = document.createRange(); rg.setStart(t, i); rg.setEnd(t, i + g.length);
          rechtecke.push(Array.from(rg.getClientRects()).filter((q) => q.width > 0));
          i += g.length + 1;
        }
      }
      const alle = rechtecke.flat();
      codeInfo = {
        gruppen: rechtecke.length,
        geteilt: rechtecke.filter((q) => new Set(q.map((x) => Math.round(x.top))).size !== 1).length,
        zeilen: new Set(alle.map((q) => Math.round(q.top))).size,
        links: Math.min(...alle.map((q) => q.left)), rechts: Math.max(...alle.map((q) => q.right)),
        scrollBreite: code.scrollWidth, clientBreite: code.clientWidth,
      };
    }
    return { unten: r.bottom, oben: r.top, links: r.left, breite: r.width, hoehe: innerHeight, weite: innerWidth,
      rundOben: parseFloat(st.borderTopLeftRadius), rundUnten: parseFloat(st.borderBottomLeftRadius),
      okOben: o.top, okUnten: o.bottom, okMitteBreit: o.width > 0 && o.height > 0,
      okGetroffen: !!(hit && hit.closest('#m-ok')), traeger: hit ? (hit.id || hit.className || hit.tagName) : 'nichts',
      hatBlatt: b.classList.contains('modal-blatt'), zweiSchritte: !!b.querySelector('[data-zwei-schritte]'), codeInfo };
  });
}

function blattPruefen(m) {
  expect(m.hatBlatt, 'Klasse modal-blatt ohne Angabe des Aufrufers').toBe(true);
  expect(Math.abs(m.unten - m.hoehe), 'am unteren Rand angedockt').toBeLessThanOrEqual(1);
  expect(m.breite, 'volle Breite').toBeGreaterThanOrEqual(m.weite - 1);
  expect(m.rundOben, 'oben gerundet').toBeGreaterThan(0);
  expect(m.rundUnten, 'unten eckig').toBe(0);
  // Oben bleibt der abgedunkelte Hintergrund sichtbar. Ein Blatt reicht höchstens 88 % hoch (Dummy); das Anlegen-Fenster mit zwei Schritten
  // hat nach dem Zielbild seine eigene Höhe bis 32 px (--space-6) unter den oberen Rand.
  if (m.zweiSchritte) expect(m.oben, 'Anlegen-Fenster: oben bleibt ein Rand frei').toBeGreaterThanOrEqual(31);
  else expect(m.oben, 'höchstens 88 % der Höhe').toBeGreaterThanOrEqual(m.hoehe * 0.12 - 1);
  expect(m.okMitteBreit, 'Hauptknopf hat Fläche').toBe(true);
  expect(m.okOben, 'Hauptknopf ganz im Fenster der Anzeige (oben)').toBeGreaterThanOrEqual(0);
  expect(m.okUnten, 'Hauptknopf ganz im Fenster der Anzeige (unten)').toBeLessThanOrEqual(m.hoehe);
  expect(m.okGetroffen, 'in der Knopfmitte liegt der Hauptknopf zuoberst, nicht #bottom-tabs oder anderes (getroffen: ' + m.traeger + ')').toBe(true);
}

test('[Blatt·375] Anlegen-Fenster mit Eingabe steht als Blatt unten, Hauptknopf frei', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await anlegeFensterOeffnen(page);
  const m = await masse(page);
  blattPruefen(m);
  await page.screenshot({ path: testInfo.outputPath('dialoge-als-blatt-375-anlegen.png') });
});

/* Ein abgeschnittener Code sperrt aus (Klasse Sperre): darum auch bei 320 px. Am Handy steht der Code in der Leiterstufe; die Gruppen
   dürfen auf mehrere Zeilen umbrechen, nie innerhalb einer Gruppe, und jede Gruppe ist ganz sichtbar. Das Bild maskiert den Code:
   ein Code gehört in kein Bild, auch nicht der eines Wegwerf-Depots, denn die Testergebnisse reisen mit. */
async function codeSchrittPruefen(page, testInfo, breite) {
  await page.setViewportSize({ width: breite, height: 812 });
  await codeFensterOeffnen(page);
  const m = await masse(page);
  blattPruefen(m);
  expect(m.codeInfo, 'der Code steht im Fenster').not.toBeNull();
  expect(m.codeInfo.gruppen, 'sieben Vierergruppen').toBe(7);
  expect(m.codeInfo.geteilt, 'keine Gruppe ist über zwei Zeilen getrennt').toBe(0);
  console.log('[Blatt·' + breite + '] Code-Zeilen: ' + m.codeInfo.zeilen);
  expect(m.codeInfo.links, 'Code links ganz sichtbar').toBeGreaterThanOrEqual(0);
  expect(m.codeInfo.rechts, 'Code rechts ganz sichtbar').toBeLessThanOrEqual(m.weite);
  expect(m.codeInfo.scrollBreite, 'Code läuft nicht über seinen Kasten').toBeLessThanOrEqual(m.codeInfo.clientBreite + 1);
  await page.screenshot({ path: testInfo.outputPath('dialoge-als-blatt-' + breite + '-code.png'), mask: [page.locator('#whc-code')] });
}
test('[Blatt·375] Schritt 2 mit dem Wiederherstellungs-Code: Blatt unten, jede Gruppe ganz sichtbar und ungeteilt, Hauptknopf frei', async ({ page }, testInfo) => {
  await codeSchrittPruefen(page, testInfo, 375);
});
test('[Blatt·320] Schritt 2 mit dem Wiederherstellungs-Code: Blatt unten, jede Gruppe ganz sichtbar und ungeteilt, Hauptknopf frei', async ({ page }, testInfo) => {
  await codeSchrittPruefen(page, testInfo, 320);
});

test('[Blatt·1280] dasselbe Anlegen-Fenster bleibt breit mittig (Gegenprobe)', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await anlegeFensterOeffnen(page);
  const m = await masse(page);
  expect(m.breite, 'nicht volle Breite').toBeLessThan(m.weite - 100);
  expect(Math.abs((m.links + m.breite / 2) - m.weite / 2), 'waagrecht mittig').toBeLessThanOrEqual(2);
  expect(m.hoehe - m.unten, 'nicht am unteren Rand').toBeGreaterThan(8);
  await page.screenshot({ path: testInfo.outputPath('dialoge-als-blatt-1280-anlegen.png') });
});
