'use strict';
/* Sicherungsstatus in der Enge der Kopfleiste (Befund KOPF-STATUS-TEXT-ABGESCHNITTEN-768, 18.11.2026), im echten Browser.
   Bei 768 px (iPad hoch) stand nach dem Anlegen im Status nur „I“: der Text „Ihre Datei ist nicht aktuell“ war auf seine Mindestbreite
   gekappt. In der Enge-Stufe tb-eng-1 zeigt der Status jetzt in jedem Zustand ein Zeichen statt eines gekappten Textes, wie das Dreieck
   bei „ungespeichert“; der Text bleibt für Vorleseprogramme im Element.
   Belegt: kein sichtbar gekappter Text, ein sichtbares Zeichen mit Fläche, der Text steht noch im Element. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

function statusStand(page) {
  return page.evaluate(() => {
    const st = document.getElementById('tb-save-status');
    const t = st && st.querySelector('.tb-save-text');
    const r = t ? t.getBoundingClientRect() : { width: 0, height: 0 };
    const sichtbar = !!(t && t.getClientRects().length && r.width > 1 && r.height > 1 && getComputedStyle(t).clipPath === 'none');
    // Das Zeichen steht vor dem Text (.ico) oder, im gekappten Warnzustand, als Warndreieck im Knopf (18.11.2026, SPEICHERSTATUS-WARNUNG-ROT).
    const offen = (el) => { let e = el; while (e && e !== st) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return false; e = e.parentElement; } return true; };
    const zeichenEl = st ? [...st.querySelectorAll('.ico, .tb-save-knopf > svg:nth-of-type(2)')].find((el) => { const q = el.getBoundingClientRect(); return q.width >= 8 && q.height >= 8 && offen(el); }) : null;
    return {
      eng1: !!document.querySelector('.topbar.tb-eng-1'),
      klasse: st ? st.className : '',
      text: t ? t.textContent.trim() : '',
      sichtbar,
      gekappt: sichtbar && t.scrollWidth > t.clientWidth + 1,
      zeichen: !!zeichenEl,
    };
  });
}

test('Kopf 768: der Sicherungsstatus nach dem Anlegen zeigt ein Zeichen statt eines gekappten Textes', async ({ page }) => {
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await page.setViewportSize({ width: 768, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(300);
  const s = await statusStand(page);
  expect(s.eng1, 'Vorbedingung: die Kopfleiste steht bei 768 px in der Enge-Stufe tb-eng-1').toBe(true);
  expect(s.text.length, 'der Text des Status bleibt im Element (Vorleseprogramme)').toBeGreaterThan(0);
  expect(s.gekappt, `kein gekappter Text sichtbar (${s.klasse}: „${s.text}“)`).toBe(false);
  expect(s.sichtbar || s.zeichen, 'der Status zeigt seinen Text ganz oder ein Zeichen').toBe(true);
  expect(s.sichtbar ? true : s.zeichen, 'ohne sichtbaren Text steht ein Zeichen mit Fläche').toBe(true);
});
