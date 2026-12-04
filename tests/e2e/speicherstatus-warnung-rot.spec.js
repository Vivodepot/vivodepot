'use strict';
/* Speicherstatus als Warnung erkennbar (Befund SPEICHERSTATUS-WARNUNG-ROT, 18.11.2026), im echten Browser.
   Die Warnzustände im Kopf (keine aktuelle Datei, ungespeichert, unbestätigt) standen auf Gold oder Salbei und wurden nicht als
   Warnung gelesen. Jetzt: Schrift, Rand und Zeichen in Rot (--error, gleich dem Rot des Desktop-Dummys) auf der Fehlerfläche, das übliche
   Warndreieck als einziges Zeichen. Wo der Text gekappt ist (768 px, Handy), steht nur dieses eine Zeichen; Antippen nennt den Text in
   einem Blatt und speichert nicht ungefragt. In voller Breite steht das Dreieck vor dem Text.
   Gemessen: berechnete Farben, Kontrast (WCAG 1.4.3 Schrift ≥ 4,5:1, 1.4.11 Rand gegen den Kopf ≥ 3:1), Zahl der sichtbaren Zeichen. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

const ROT = 'rgb(163, 58, 42)';

function stand(page) {
  return page.evaluate(() => {
    const st = document.getElementById('tb-save-status');
    const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
    const kontrast = (a, b) => { const x = lum(rgb(a)); const y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const sichtbar = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width >= 8 && r.height >= 8 && cs.visibility !== 'hidden' && cs.display !== 'none' && el.getClientRects().length > 0; };
    const cs = getComputedStyle(st);
    const kopf = getComputedStyle(document.querySelector('.topbar')).backgroundColor;
    const t = st.querySelector('.tb-save-text');
    const textSichtbar = !!(t && sichtbar(t) && getComputedStyle(t).clipPath === 'none');
    const zeichen = [...st.querySelectorAll('svg')].filter((s) => { let e = s; while (e && e !== st) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return false; e = e.parentElement; } return sichtbar(s); });
    const ico = st.querySelector('.ico');
    return {
      klasse: st.className, text: t ? t.textContent.trim() : '', textSichtbar,
      // Im Kopf steht ein Kurztitel (KOPF-WARNUNG-LANGE-SAETZE, Entscheid 02.12.2026); der volle Satz steht im Hinweistext und im Blatt.
      voll: st.getAttribute('title') || (t ? t.textContent.trim() : ''),
      farbe: cs.color, rand: cs.borderTopColor, flaeche: cs.backgroundColor,
      kontrastSchrift: kontrast(cs.color, cs.backgroundColor), kontrastRand: kontrast(cs.borderTopColor, kopf),
      zeichen: zeichen.length,
      zeichenFarbe: zeichen.length ? getComputedStyle(zeichen[0]).color : '',
      dreieckVorText: !!(ico && t && sichtbar(ico) && textSichtbar && ico.getBoundingClientRect().right <= t.getBoundingClientRect().left + 1),
    };
  });
}

async function anlegenOhneSpeicher(page, breite) {
  // Ohne IndexedDB gibt es nach dem Anlegen keine aktuelle Datei: der Zustand keine aktuelle Datei, noch nie als Datei gesichert.
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await page.setViewportSize({ width: breite, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(300);
}

test('1280: „Noch nicht als Datei gesichert“ steht rot mit Warndreieck vor dem Text, lesbar', async ({ page }) => {
  await anlegenOhneSpeicher(page, 1280);
  const s = await stand(page);
  expect(s.klasse, 'Vorbedingung: Zustand keine aktuelle Datei').toContain('ist-keine-datei');
  expect(s.textSichtbar, 'in voller Breite steht der Text').toBe(true);
  expect(s.farbe, 'Schrift in Rot').toBe(ROT);
  expect(s.rand, 'Rand in Rot').toBe(ROT);
  expect(s.dreieckVorText, 'das Warndreieck steht vor dem Text').toBe(true);
  expect(s.zeichenFarbe, 'das Zeichen ist rot').toBe(ROT);
  expect(s.kontrastSchrift, 'Schrift auf der Fläche ≥ 4,5:1').toBeGreaterThanOrEqual(4.5);
  expect(s.kontrastRand, 'Rand gegen den Kopf ≥ 3:1').toBeGreaterThanOrEqual(3);
});

// Zwei einzelne Tests statt einer Schleife: die Zählung der E2E-Tests (A423) führt schleifenerzeugte Tests als Sonderliste.
async function gekapptPruefen(page, breite) {
    await anlegenOhneSpeicher(page, breite);
    const s = await stand(page);
    expect(s.klasse).toContain('ist-keine-datei');
    expect(s.textSichtbar, 'der Text ist gekappt').toBe(false);
    expect(s.zeichen, 'genau ein sichtbares Zeichen statt zwei nebeneinander').toBe(1);
    expect(s.zeichenFarbe, 'das Zeichen ist rot').toBe(ROT);
    expect(s.kontrastRand, 'Rand gegen den Kopf ≥ 3:1').toBeGreaterThanOrEqual(3);
    await page.locator('#tb-save-knopf').click();
    const blatt = page.locator('#tb-save-warn-blatt');
    await expect(blatt, 'Antippen öffnet das Blatt').toBeVisible();
    await expect(blatt).toContainText(s.voll);
    expect((await stand(page)).klasse, 'Antippen allein speichert nicht').toContain('ist-keine-datei');
    // Umbau des Blatts (19.11.2026): die Überschrift nach Zustand, beim nie Gesicherten ohne Satz darunter (die übrigen Zustände belegt
    // eine Unit-Probe am Kern; die Wortlaute stehen hier fest, damit die Spec ohne die Testfläche des Kerns auskommt), „Jetzt als Datei sichern“ gefüllt als Hauptknopf,
    // daneben leise „Später“. „Später“ schließt nur, das rote Zeichen bleibt stehen.
    const b = await page.evaluate(() => {
      const blatt = document.getElementById('tb-save-warn-blatt');
      const haupt = blatt.querySelector('.btn');
      const spaeter = blatt.querySelector('.btn-text');
      const satz = blatt.querySelector('.infoblatt-titel + p');
      const flaeche = (el) => getComputedStyle(el).backgroundColor;
      const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      const kontrast = (a, c) => { const x = lum(rgb(a)); const y = lum(rgb(c)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const muster = document.createElement('button'); muster.className = 'btn'; document.body.appendChild(muster);
      const hauptMuster = flaeche(muster); muster.remove();   // ein Hauptknopf außerhalb des Kopfs
      return {
        satz: satz && !satz.hidden ? satz.textContent : '', titel: (blatt.querySelector('.infoblatt-titel') || {}).textContent, titelSoll: 'Noch nicht als Datei gesichert',
        haupt: haupt && haupt.textContent, hauptSoll: 'Jetzt als Datei sichern', hauptFlaeche: haupt && flaeche(haupt), hauptMuster, hauptKontrast: haupt ? kontrast(getComputedStyle(haupt).color, flaeche(haupt)) : 0,
        spaeter: spaeter && spaeter.textContent, spaeterSoll: 'Später', spaeterFlaeche: spaeter && flaeche(spaeter),
        spaeterHoehe: spaeter ? spaeter.getBoundingClientRect().height : 0,
        reihe: haupt && spaeter ? (haupt.compareDocumentPosition(spaeter) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 : false,
      };
    });
    expect(b.titel, 'die Überschrift sagt: noch nicht als Datei gesichert').toBe(b.titelSoll);
    expect(b.satz, 'noch nie gesichert: kein Satz mit einem Zeitpunkt darunter').toBe('');
    expect(b.haupt, 'Hauptknopf').toBe(b.hauptSoll);
    expect(b.hauptFlaeche, 'der Hauptknopf ist gefüllt wie jeder Hauptknopf, nicht weiß wie die Knöpfe im Kopf').toBe(b.hauptMuster);
    expect(b.hauptFlaeche, 'gefüllt, nicht weiß').not.toBe('rgb(255, 255, 255)');
    expect(b.hauptKontrast, 'die Schrift des Hauptknopfs ist lesbar (≥ 4,5:1)').toBeGreaterThanOrEqual(4.5);
    expect(b.spaeter, 'zweiter Knopf „Später“').toBe(b.spaeterSoll);
    expect(b.spaeterFlaeche, 'der zweite Knopf ist leise, ohne Fläche').toBe('rgba(0, 0, 0, 0)');
    expect(b.spaeterHoehe, 'der leise Knopf bleibt ein volles Tippziel').toBeGreaterThanOrEqual(44);
    expect(b.reihe, 'der Hauptknopf steht vorn').toBe(true);
    await blatt.locator('.btn-text').click();
    await expect(blatt, '„Später“ schließt das Blatt').toBeHidden();
    const nach = await stand(page);
    expect(nach.klasse, '„Später“ speichert nicht, der Zustand bleibt').toContain('ist-keine-datei');
    expect(nach.zeichenFarbe, 'das rote Zeichen bleibt stehen').toBe(ROT);
}

test('768: ein einziges rotes Warnzeichen; Antippen nennt den Text und speichert nicht', async ({ page }) => { await gekapptPruefen(page, 768); });
test('375: ein einziges rotes Warnzeichen; Antippen nennt den Text und speichert nicht', async ({ page }) => { await gekapptPruefen(page, 375); });

test('ungespeichert und unbestätigt stehen in derselben Warnfarbe wie „keine aktuelle Datei“', async ({ page }) => {
  await anlegenOhneSpeicher(page, 1280);
  for (const k of ['ist-ungespeichert', 'ist-unbestaetigt']) {
    const s = await page.evaluate((k) => {
      const st = document.getElementById('tb-save-status');
      for (const x of ['ist-keine-datei', 'ist-ungespeichert', 'ist-unbestaetigt', 'ist-gespeichert', 'ist-fehlgeschlagen']) st.classList.remove(x);
      st.classList.add(k);
      const cs = getComputedStyle(st);
      return { farbe: cs.color, rand: cs.borderTopColor };
    }, k);
    expect(s.farbe, k + ': Schrift in Rot').toBe(ROT);
    expect(s.rand, k + ': Rand in Rot').toBe(ROT);
  }
});
