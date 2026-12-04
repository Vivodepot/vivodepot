'use strict';
/* Meldung (Toast) bei Handybreite: Sie liegt über der Tableiste und verdeckt keine Zeile des Inhalts (Posten TOAST-VERDECKT-375).
   Gemessen wird am Ende der Seite, dort wäre sonst die letzte Zeile unter der Meldung. Der Leseort springt nicht: Scrollposition
   und die Oberkante der obersten sichtbaren Zeile sind vor, während und nach der Meldung gleich. Rot-Beweis: der Stand davor
   lässt die letzte Zeile unter der Meldung (Meldung y 655–722, Zeile 619–693 in der Messung von Bau Div). */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

const PW = 'e2e-passwort-123';

const schneidet = (a, b) => a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;

/* Baut die Meldung im selben Aufbau wie ui.toast im Kern (div.toast > span [+ button.toast-tipp-btn] in #toast-host). */
function zeigeToast({ text, art, knopf }) {
  const el = document.createElement('div');
  el.className = 'toast ' + art + (knopf ? ' toast-tipp' : '');
  const t = document.createElement('span');
  if (knopf) t.className = 'toast-tipp-text';
  t.textContent = text;
  el.appendChild(t);
  if (knopf) { const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-tipp-btn'; b.textContent = 'Rückgängig'; el.appendChild(b); }
  document.getElementById('toast-host').appendChild(el);
}

async function probe(page, mitKnopf) {
  {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 375, height: 812 });
    await oeffneApp(page);
    await depotAnlegen(page, { pw: PW });
    // Inhalt so lang, dass die Seite scrollt; letzte Zeile ist eine echte Inhaltszeile im Hauptbereich.
    await page.evaluate(() => {
      const c = document.getElementById('content');
      const wrap = document.createElement('div');
      wrap.id = 'probe-liste';
      for (let i = 1; i <= 40; i++) {
        const z = document.createElement('p');
        z.className = 'probe-zeile';
        z.textContent = 'Zeile ' + i;
        z.style.cssText = 'margin:0;padding:12px 0;font-size:16px;line-height:24px';
        wrap.appendChild(z);
      }
      c.appendChild(wrap);
    });
    const ans = () => page.evaluate(() => {
      const zeilen = [...document.querySelectorAll('.probe-zeile')];
      const sichtbar = zeilen.find((z) => z.getBoundingClientRect().top >= 0);
      return { y: Math.round(window.scrollY), oben: sichtbar ? sichtbar.textContent : null,
        obenTop: sichtbar ? Math.round(sichtbar.getBoundingClientRect().top) : null };
    });
    // Kein dauerhaft leerer Streifen: am Seitenanfang ist der Bildschirm bis zur Tableiste mit Inhalt gefüllt; der Platz für die Meldung ist nur Scroll-Abstand am Ende.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    const gefuellt = await page.evaluate(() => {
      const tab = document.getElementById('bottom-tabs').getBoundingClientRect().top;
      const el = document.elementFromPoint(innerWidth / 2, tab - 12);
      return { tab, imInhalt: !!(el && el.closest('#content')), scrollY: window.scrollY };
    });
    expect(gefuellt.scrollY).toBe(0);
    expect(gefuellt.imInhalt, 'am Seitenanfang steht Inhalt bis zur Tableiste, kein leerer Streifen').toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const vorher = await ans();
    await page.evaluate(zeigeToast, { text: 'Das ist eine Meldung, die etwas länger ist und in zwei Zeilen umbricht.', art: 'info', knopf: mitKnopf });
    await page.waitForSelector('#toast-host .toast');
    await page.waitForTimeout(300);
    const waehrend = await ans();
    const rects = await page.evaluate(() => {
      const t = document.querySelector('#toast-host .toast').getBoundingClientRect();
      const letzte = [...document.querySelectorAll('.probe-zeile')].pop().getBoundingClientRect();
      return { toast: { top: t.top, bottom: t.bottom, left: t.left, right: t.right },
        letzte: { top: letzte.top, bottom: letzte.bottom, left: letzte.left, right: letzte.right } };
    });
    expect(schneidet(rects.toast, rects.letzte), `Meldung ${JSON.stringify(rects.toast)} schneidet die letzte Zeile ${JSON.stringify(rects.letzte)}`).toBe(false);
    expect(waehrend, 'Leseort springt nicht, wenn die Meldung kommt').toEqual(vorher);
    await page.evaluate(() => document.querySelector('#toast-host .toast').remove());
    await page.waitForTimeout(300);
    expect(await ans(), 'Leseort springt nicht, wenn die Meldung geht').toEqual(vorher);
    // Mitte der Seite: die Meldung berührt den Leseort ebenfalls nicht.
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(200);
    const mitte = await ans();
    await page.evaluate(zeigeToast, { text: 'Kurz.', art: 'ok', knopf: false });
    await page.waitForTimeout(300);
    expect(await ans(), 'in der Mitte bleibt der Leseort').toEqual(mitte);
  }
}

test('375 px: Meldung verdeckt am Seitenende keine Zeile des Inhalts, der Leseort springt nicht', async ({ page }) => { await probe(page, false); });
test('375 px: Meldung mit Knopf verdeckt am Seitenende keine Zeile des Inhalts, der Leseort springt nicht', async ({ page }) => { await probe(page, true); });
