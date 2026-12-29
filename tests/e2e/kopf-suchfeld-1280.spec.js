'use strict';
/* kopf-suchfeld-1280.spec.js — Desktop-Dummy D87: bei 1280 px steht im Kopf das Suchfeld, nicht nur die Lupe.
   ─────────────────────────────────────────────────────────────────
   Der Kopf schaltet bei Enge stufenweise zurück (topbarPlatzAnpassen: zuerst weicht der Ruhetext des Speicher-Status, tb-eng-s; erst
   tb-eng-0 nimmt die Suche aus dem Kopf). Bei 1280 px darf höchstens tb-eng-s greifen: Suchfeld, Einlesen und Herausgeben stehen im Kopf wie im Dummy, die Leiste der Barrierefreiheit bleibt.
   Die Breiten der Kopf-Teile stehen in der Anmerkung des Laufs (zum Nachmessen gegen den Dummy).
   Rot-Beweis: wird der Kopf künstlich breiter, greift tb-eng-0 und die Probe erkennt es. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, sicherungskopieAnlegen } = require('./helpers');

async function kopfMessen(page) {
  return page.evaluate(() => {
    const tb = document.querySelector('.topbar');
    const teile = [...tb.children].filter((el) => el.getClientRects().length)
      .map((el) => (el.id || el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(el.getBoundingClientRect().width));
    const feld = document.querySelector('#tb-suche-platz');
    return {
      eng: ['tb-eng-s', 'tb-eng-k', 'tb-eng-0', 'tb-eng-1', 'tb-eng-2'].filter((k) => tb.classList.contains(k)),
      sucheSichtbar: !!(feld && feld.getClientRects().length && feld.getBoundingClientRect().width > 120),
      breite: Math.round(tb.clientWidth), inhalt: tb.scrollWidth, teile,
    };
  });
}

test('[Kopf·D87] bei 1280 px steht das Suchfeld im Kopf, die Suche weicht nicht, mit Rot-Beweis', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.waitForTimeout(400);
  // Ohne Sicherungskopie steht die Anzeige rot: auch dann bleibt das Suchfeld im Kopf (Entscheid 02.12.2026).
  const rotZustand = await kopfMessen(page);
  await expect(page.locator('#tb-save-status')).toHaveClass(/ist-keine-datei/);
  expect(rotZustand.eng, 'rot: die Suche weicht nicht: ' + rotZustand.teile.join(' · ')).not.toContain('tb-eng-0');
  // Neben dem Warntext weicht das Feld bis auf seine Mindestbreite von 120 px (tb-eng-h, Entscheid 02.12.2026), nicht weiter; ein gekappter Platzhalter setzte tb-eng-0.
  await expect(page.locator('#tb-suche-platz #suche-eingabe'), 'rot: Suchfeld im Kopf').toBeVisible();
  expect(await page.locator('#tb-suche-platz').evaluate((el) => Math.round(el.getBoundingClientRect().width)), 'rot: Suchfeld im Kopf: ' + rotZustand.teile.join(' · ')).toBeGreaterThanOrEqual(120);
  await page.screenshot({ path: test.info().outputPath('kopf-1280-ohne-sicherungskopie.png') });
  await sicherungskopieAnlegen(page);
  await page.waitForTimeout(400);
  const m = await kopfMessen(page);
  test.info().annotations.push({ type: 'kopf-1280', description: JSON.stringify(m) });
  expect(m.eng.filter((k) => k !== 'tb-eng-s'), 'bei 1280 weicht höchstens der Ruhetext des Speicher-Status: ' + m.teile.join(' · ')).toEqual([]);
  await expect(page.locator('#tb-save-status .tb-save-text'), 'der Status bleibt für Vorleseprogramme im Kopf').toHaveText(/\S/);
  // Wort D87: der Text weicht, der Haken bleibt sichtbar.
  const haken = () => page.evaluate(() => { const i = document.querySelector('#tb-save-status .ico'); const c = getComputedStyle(i, '::before');
    return i.getClientRects().length > 0 && c.content.includes('\u2713') && c.display !== 'none'; });
  if (m.eng.includes('tb-eng-s')) expect(await haken(), 'im Ruhezustand mit tb-eng-s steht der Haken sichtbar im Kopf').toBe(true);
  expect(m.sucheSichtbar, 'Suchfeld im Kopf: ' + m.teile.join(' · ')).toBe(true);
  await expect(page.locator('#tb-a11y'), 'die Leiste der Barrierefreiheit bleibt im Kopf').toBeVisible();
  await page.screenshot({ path: test.info().outputPath('kopf-1280-ruhezustand.png') });   // Bild für die Abnahme

  // Rot-Beweis Haken: ohne die Regel sieht die Probe keinen Haken.
  if (m.eng.includes('tb-eng-s')) {
    const ohne = await page.addStyleTag({ content: '#tb-save-status .ico::before { content: none !important; }' });
    expect(await haken(), 'Rot-Beweis: ohne Regel kein Haken').toBe(false);
    await ohne.evaluate((el) => el.remove());
  }
  // Rot-Beweis: ein künstlich breiterer Kopf löst die Enge-Stufe aus, und die Probe sieht es.
  await page.addStyleTag({ content: '#tb-a11y { min-width: 900px; }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(400);
  const rot = await kopfMessen(page);
  expect(rot.eng, 'Rot-Beweis: Enge-Stufe greift').toContain('tb-eng-0');
  expect(rot.sucheSichtbar, 'Rot-Beweis: Suchfeld weg').toBe(false);
});

/* Bedingung zu D87: eine Warnung verschwindet nie. Warnzustände behalten ihren Text in jeder Breite über 760 px, wo er passt (darunter zeigt
   der Kopf seit jeher Zeichen und Sichern-Knopf statt Text, Schutz-Block). Bei 1440, 1280 und 1024 px steht der Text sichtbar (über 20 px).
   Bleibt er nach allen Enge-Stufen gekappt (800 px: tb-eng-2 kürzte ihn bisher auf ein Bruchstück), setzt der Kopf tb-status-zeichen
   (Befund KOPF-STATUS-TEXT-ABGESCHNITTEN-768): dann darf der Text sichtbar weichen, aber nur dann, und Pflicht sind das Warn-Zeichen
   (Dreieck mit Fläche), die Warnfarbe des Status, der Sichern-Knopf mit der Trefferfläche der Nachbarn und der volle Text im Element als
   zugänglicher Name. Die Zustände setzt die Probe wie die App (Merker des Speicherns, dann renderSaveStatus), nicht über die Klasse allein.
   Rot-Beweis: im Ruhezustand weicht der Text bei Enge, die Messung erkennt das. */
test('[Kopf·D87·Warnung] ein Warnzustand des Speicher-Status behält seinen Text bei 1440, 1280, 1024 und 800 px oder zeigt sein Zeichen, mit Rot-Beweis', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  /* Wie renderSaveStatus einen Warnzustand setzt: die Klasse, ein Dreieck im Zeichen (16 px wie svgIcon), den Sichern-Knopf sichtbar. Die
     Funktion liegt nicht auf der Testfläche, und die Probe braucht die Fläche nicht. Der Ruhezustand ohne Zeichen. */
  const zustandSetzen = (z) => page.evaluate((z) => {
    const el = document.getElementById('tb-save-status');
    el.classList.remove('ist-gespeichert', 'ist-ungespeichert', 'ist-fehlgeschlagen', 'ist-unbestaetigt', 'ist-keine-datei');
    el.classList.add(z);
    const warn = z !== 'ist-gespeichert';
    el.querySelector('.ico').innerHTML = warn ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M12 3 2 21h20z"/></svg>' : '';
    document.getElementById('tb-save-knopf').hidden = !warn;
    window.dispatchEvent(new Event('resize'));
  }, z);
  const stand = async (breite, zustand) => {
    await page.setViewportSize({ width: breite, height: 800 });
    await zustandSetzen(zustand);
    await page.waitForTimeout(400);
    return page.evaluate(() => {
      const st = document.getElementById('tb-save-status');
      const t = st.querySelector('.tb-save-text'), ico = st.querySelector('.ico'), knopf = document.getElementById('tb-save-knopf');
      const nachbar = document.querySelector('#tb-a11y button');
      const wurzel = getComputedStyle(document.documentElement);
      const farbe = (v) => { const d = document.createElement('i'); d.style.color = wurzel.getPropertyValue(v).trim(); document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      const cs = getComputedStyle(st);
      const ir = ico.getBoundingClientRect(), kr = knopf.getBoundingClientRect();
      return {
        klasse: st.className,
        breite: Math.round(t.getBoundingClientRect().width),
        ausgeblendet: getComputedStyle(t).position === 'absolute',
        zeichenKlasse: !!document.querySelector('.topbar.tb-status-zeichen'),
        // Wo das Dreieck steht (dbed09966): nicht gekappt im Zeichen des Status (.ico), gekappt im Sichern-Knopf (zweites Zeichen), je genau eines.
        icoDreieck: !!(ico.querySelector('svg') && ir.width >= 12 && ir.height >= 12 && getComputedStyle(ico).display !== 'none'),
        knopfDreieck: (() => { const z = knopf.querySelector('svg:nth-of-type(2)'); if (!z || knopf.hidden) return false; const q = z.getBoundingClientRect(); return q.width >= 12 && q.height >= 12 && getComputedStyle(z).display !== 'none'; })(),
        // Seit dbed09966 sind die Warnungen rot: Rand in --error (Nacht: --feld-fehler-schrift).
        warnfarbe: cs.borderTopColor === farbe('--error') || cs.borderTopColor === farbe('--feld-fehler-schrift'),
        knopfHoehe: knopf.hidden ? 0 : Math.round(kr.height), nachbarHoehe: nachbar ? Math.round(nachbar.getBoundingClientRect().height) : 0,
        text: t.textContent.trim(),
      };
    });
  };
  await stand(1280, 'ist-ungespeichert');
  await page.screenshot({ path: test.info().outputPath('kopf-1280-warnzustand.png') });   // Bild für die Abnahme
  for (const breite of [1440, 1280, 1024, 800]) {
    for (const zustand of ['ist-ungespeichert', 'ist-fehlgeschlagen', 'ist-unbestaetigt']) {
      const s = await stand(breite, zustand);
      const wo = zustand + ' bei ' + breite + ' px';
      expect(s.klasse, wo + ': der Zustand ist gesetzt').toContain(zustand);
      expect(s.text.length, wo + ': der volle Text steht im Element').toBeGreaterThan(10);
      if (breite >= 1024) {
        expect(s.ausgeblendet, wo + ': der Text weicht nicht').toBe(false);
        expect(s.breite, wo + ': Text sichtbar').toBeGreaterThan(20);
      }
      if (!s.ausgeblendet) {
        expect(s.icoDreieck, wo + ': nicht gekappt steht das Warndreieck im Zeichen des Status').toBe(true);
        expect(s.knopfDreieck, wo + ': nicht gekappt kein zweites Dreieck im Sichern-Knopf').toBe(false);
      }
      if (s.ausgeblendet) {
        expect(s.zeichenKlasse, wo + ': ausgeblendet nur, wo der Text gekappt wäre (tb-status-zeichen)').toBe(true);
        expect(s.knopfDreieck, wo + ': gekappt steht das Warndreieck im Sichern-Knopf').toBe(true);
        expect(s.icoDreieck, wo + ': gekappt kein zweites Dreieck im Zeichen des Status').toBe(false);
        expect(s.warnfarbe, wo + ': der Status trägt die Warnfarbe').toBe(true);
        expect(s.knopfHoehe, wo + ': der Sichern-Knopf hat die Trefferfläche der Nachbarn').toBeGreaterThanOrEqual(s.nachbarHoehe);
      }
    }
  }
  // Rot-Beweis: im Ruhezustand weicht der Text, sobald der Kopf eng ist — dieselbe Messung sieht ihn dann nicht mehr.
  await page.addStyleTag({ content: '#tb-a11y { min-width: 700px; }' });
  const r = await stand(1280, 'ist-gespeichert');
  expect(r.breite, 'Rot-Beweis: Ruhezustand bei Enge ohne sichtbaren Text').toBeLessThanOrEqual(1);
  expect(r.ausgeblendet, 'Rot-Beweis: die Ausblendung wird erkannt').toBe(true);
});

/* KOPF-WARNUNG-1280-SUCHE-WEICHT (Abnahme 02.12.2026): im Zustand „Noch nicht als Datei gesichert“ (ist-keine-datei, der längste Warntext des
   Kopfs) mit dem echten Text des Produkts. Bei 1440 und 1280 px stehen Suchfeld (Platzhalter ganz, nicht unter dem Tastenhinweis), Einlesen und
   Herausgeben im Kopf; bei 1024 px steht der Warntext sichtbar, Einlesen und Herausgeben bleiben erreichbar (Kopf oder Seitenleiste), die Suche darf
   als Lupe weichen; bei 375 px steht das Suchfeld oder die Lupe. Je Sprache
   (privat-de, privat-en). Der Zustand entsteht wie in der App: ohne IndexedDB gibt es nach dem Anlegen keine Datei.
   Rot-Beweis: ein künstlich breiterer Kopf nimmt bei 1280 Suche und Aktionen heraus, und die Probe erkennt es. */
const { KERN_URL_PRIVAT_DE, KERN_URL_PRIVAT_EN } = require('./helpers');

async function keineDateiKopf(page) {
  return page.evaluate(() => {
    const tb = document.querySelector('.topbar');
    const sicht = (el) => !!(el && el.getClientRects().length && el.getBoundingClientRect().width > 0);
    const st = document.getElementById('tb-save-status');
    const txt = st && st.querySelector('.tb-save-text');
    const i = document.querySelector('#tb-suche-platz #suche-eingabe');
    let suchePasst = null;
    if (sicht(i)) {
      const cs = getComputedStyle(i);
      const s = document.createElement('span');
      s.textContent = i.placeholder; s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px'; s.style.font = cs.font;
      document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove();
      const ir = i.getBoundingClientRect(); const k = i.parentElement.querySelector('.suche-kurz');
      const grenze = sicht(k) ? k.getBoundingClientRect().left : ir.right - parseFloat(cs.paddingRight);
      suchePasst = ir.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + w <= grenze - 1;
    }
    return {
      klasse: st ? st.className : '', stufen: [...tb.classList].filter((k) => /^tb-(eng|status)/.test(k)),
      warnText: txt ? txt.textContent : '', warnSichtbar: sicht(txt) && !tb.classList.contains('tb-status-zeichen') && txt.scrollWidth <= txt.clientWidth + 1,
      sucheFeld: sicht(document.getElementById('tb-suche-platz')) && sicht(i), suchePasst, lupe: sicht(document.getElementById('tb-lupe')),
      aktionen: sicht(document.getElementById('tb-aktionen')),
      // In der Seitenleiste zählt die Regel (nur-schmal greift), nicht ob die Gruppe gerade aufgeklappt ist.
      aktionenLeiste: ['[data-weitergeben-schmal]', '[data-einlesen-schmal]'].every((s) => { const e = document.querySelector('#sidebar ' + s); return !!(e && getComputedStyle(e).display !== 'none'); }),
    };
  });
}

/* Einlesen und Herausgeben in der Seitenleiste (Stufe tb-eng-1): sichtbar, bedienbar und wirksam, die Gruppe aufgeklappt wie von Hand. */
async function seitenleisteAktionenPruefen(page, wo, m) {
  expect(m.aktionenLeiste, wo + ': Einlesen und Herausgeben in der Seitenleiste ' + JSON.stringify(m)).toBe(true);
  for (const s of ['[data-weitergeben-schmal]', '[data-einlesen-schmal]']) {
    const k = page.locator('#sidebar ' + s);
    await k.evaluate((el) => { for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; });
    await expect(k, wo + ': ' + s + ' sichtbar').toBeVisible();
    await expect(k, wo + ': ' + s + ' bedienbar').toBeEnabled();
  }
  await page.locator('#sidebar [data-weitergeben-schmal]').click();
  await expect(page.locator('#modal-inhalt'), wo + ': Herausgeben aus der Seitenleiste öffnet das Fenster').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-inhalt')).toBeHidden();
  await page.locator('#sidebar [data-einlesen-schmal]').click();
  await expect(page.locator('#sidebar [data-einlesen-schmal]'), wo + ': Einlesen aus der Seitenleiste öffnet die Einlese-Ansicht').toHaveClass(/aktiv/);
}

async function keineDateiPruefen(page, url, sprache) {
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page, { url });
  await depotAnlegen(page);
  await page.waitForTimeout(400);
  const gesehen = {};
  for (const breite of [1440, 1280, 1024]) {
    await page.setViewportSize({ width: breite, height: 900 });
    await page.waitForTimeout(500);
    const m = await keineDateiKopf(page);
    gesehen[breite] = m;
    expect(m.klasse, sprache + ' ' + breite + ': Vorbedingung keine Datei').toContain('ist-keine-datei');
    expect(m.warnSichtbar, sprache + ' ' + breite + ': Warntext „' + m.warnText + '“ steht ganz im Kopf ' + JSON.stringify(m)).toBe(true);
    // Bei 1440 und 1280 stehen Einlesen und Herausgeben im Kopf; bei 1024 dürfen sie wie in jeder engen Kopfleiste breit in die Gruppe der
    // Seitenleiste wechseln (Stufe tb-eng-1), erreichbar bleiben sie.
    if (breite >= 1280) expect(m.aktionen, sprache + ' ' + breite + ': Einlesen und Herausgeben im Kopf ' + JSON.stringify(m)).toBe(true);
    else if (!m.aktionen) await seitenleisteAktionenPruefen(page, sprache + ' 1024', m);
    gesehen[breite].zweig = m.aktionen ? 'kopf' : 'seitenleiste';
    if (breite >= 1280) {
      expect(m.sucheFeld, sprache + ' ' + breite + ': Suchfeld im Kopf ' + JSON.stringify(m)).toBe(true);
      expect(m.suchePasst, sprache + ' ' + breite + ': Platzhalter ganz ' + JSON.stringify(m)).toBe(true);
    } else {
      expect(m.sucheFeld ? m.suchePasst : m.lupe, sprache + ' 1024: Suchfeld ganz oder Lupe ' + JSON.stringify(m)).toBe(true);
    }
  }
  // Am Handy (375 px) bleibt die Suche erreichbar: das Feld ganz oder die Lupe im Kopf (Einlesen und Herausgeben stehen dort in der Leiste unten).
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(500);
  const h = await keineDateiKopf(page);
  gesehen[375] = h;
  expect(h.klasse, sprache + ' 375: Vorbedingung keine Datei').toContain('ist-keine-datei');
  expect(h.sucheFeld ? h.suchePasst : h.lupe, sprache + ' 375: Suchfeld ganz oder Lupe ' + JSON.stringify(h)).toBe(true);
  test.info().annotations.push({ type: 'kopf-keine-datei-' + sprache, description: JSON.stringify(gesehen) });
  // Rot-Beweis: ein künstlich breiterer Kopf nimmt Suche und Aktionen bei 1280 heraus.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addStyleTag({ content: '#tb-a11y { min-width: 900px; }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(400);
  const rot = await keineDateiKopf(page);
  expect(rot.sucheFeld && rot.aktionen, 'Rot-Beweis: die Probe sieht, wenn Suche und Aktionen weichen').toBe(false);
}

test('[Kopf·keine Datei·de] 1440/1280: Suche, Einlesen, Herausgeben im Kopf; 1024: Warntext und Aktionen, mit Rot-Beweis', async ({ page }) => {
  await keineDateiPruefen(page, KERN_URL_PRIVAT_DE, 'de');
});

test('[Kopf·keine Datei·en] 1440/1280: Suche, Einlesen, Herausgeben im Kopf; 1024: Warntext und Aktionen, mit Rot-Beweis', async ({ page }) => {
  await keineDateiPruefen(page, KERN_URL_PRIVAT_EN, 'en');
});

/* Beleg für den Zweig Seitenleiste (Entscheid 02.12.2026): bei 800 px, englisch, im Zustand „Noch nicht als Datei gesichert“ ist der Kopf sicher
   zu eng für Einlesen und Herausgeben (Stufe tb-eng-1). Die Probe stellt fest, dass dieser Zweig griff, und prüft ihn dann positiv; ein Fall,
   in dem die Aktionen im Kopf stehen, zählt hier nicht. */
test('[Kopf·keine Datei·en·Seitenleiste] bei Enge stehen Einlesen und Herausgeben bedienbar in der Seitenleiste', async ({ page }) => {
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page, { url: KERN_URL_PRIVAT_EN });
  await depotAnlegen(page);
  await page.setViewportSize({ width: 800, height: 900 });
  await page.waitForTimeout(500);
  const m = await keineDateiKopf(page);
  test.info().annotations.push({ type: 'kopf-seitenleiste-en-800', description: JSON.stringify(m) });
  expect(m.klasse, 'Vorbedingung keine Datei').toContain('ist-keine-datei');
  expect(m.stufen, 'der Zweig Seitenleiste greift (tb-eng-1) ' + JSON.stringify(m)).toContain('tb-eng-1');
  expect(m.aktionen, 'die Aktionen stehen nicht im Kopf ' + JSON.stringify(m)).toBe(false);
  await seitenleisteAktionenPruefen(page, 'en 800', m);
});
