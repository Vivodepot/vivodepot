'use strict';
/* kleine-ziele-und-textabstand.spec.js — BITV-Messung 20.12.2026
   ─────────────────────────────────────────────────────────────────
   1. WCAG 1.4.12 bei 320 px: mit vergrößertem Textabstand bleibt die untere Leiste im Bild, jede Beschriftung steht in ihrem Tab.
      Vorher ragte „Exportieren“ rechts hinaus, ohne dass man dorthin scrollen konnte.
   2. WCAG 2.5.8: die Aufklappzeilen der Einstellungen sind mindestens 24 px hoch (vorher rund 20 px).
   3. Kästchen mit Beschriftung: eine Elementart. In jeder Umgebung steht das Kästchen auf der Mitte der ersten Textzeile.
   4. WCAG 1.4.10 und BITV 11.7 mit eigener Schrift (breite Festbreitenschrift in 20 px wie in Firefox mit eigenen Einstellungen) bei 390 px: kein Text
      läuft über den Rand. Vorher lief „Eintragen“ in den Aufgaben eines Anlasses aus seinem Knopf (die Mindestbreite ersetzte die
      Inhaltsbreite) und „Vorschlag“ bei den Dokumenten hing ohne Umbruchstelle am letzten Wort des Namens.
   5. Haken und Titel einer Aufgabe stehen auf einer Höhe, bei Standardschrift und eigener Schrift, 390 und 320 px; nur Stand und
      Knopf brechen in die nächste Zeile. Ebenso Haken und Frage einer Assistenten-Zeile (nachgestellt).
   Rot-Beweis: ohne die Regeln in tools/erscheinung/stil/grundlage.css fallen alle Tests durch. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor } = require('./helpers');

test('[Textabstand·320] die untere Leiste bleibt im Bild, jede Beschriftung in ihrem Tab', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addStyleTag({ content: '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}' });
  await page.waitForTimeout(400);
  const lage = await page.evaluate(() => [...document.querySelectorAll('#bottom-tabs .bt-tab')].map((t) => {
    const a = t.getBoundingClientRect(), b = t.querySelector('.bt-label').getBoundingClientRect();
    return { id: t.id, imBild: a.left >= 0 && a.right <= innerWidth + 0.5, imTab: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.bottom <= innerHeight + 0.5 };
  }));
  expect(lage.length).toBeGreaterThan(2);
  expect(lage.filter((x) => !x.imBild || !x.imTab)).toEqual([]);
});

test('[Zielgröße·Einstellungen] jede Aufklappzeile ist mindestens 24 px hoch', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#tb-einstellungen').click();
  await expect(page.locator('#modal-rueck .einst-abschnitt > summary').first()).toBeVisible();
  const klein = await page.evaluate(() => [...document.querySelectorAll('#modal-rueck .einst-abschnitt > summary')]
    .filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 23.9).map((e) => e.textContent.trim().slice(0, 40)));
  expect(klein).toEqual([]);
});

/* Gemessen wird je Zeile die Mitte des Kästchens gegen die Mitte der ersten Textzeile, im echten Dialog und an nachgestellten Zeilen in Dialog
   und Inhalt: kurz, mit Umbruch, mit Zusatz. */
const ZEILEN = () => [...document.querySelectorAll('label')].filter((l) => l.getClientRects().length && l.querySelector(':scope > input:is([type=checkbox],[type=radio])')).map((l) => {
  const k = l.querySelector(':scope > input').getBoundingClientRect(), z = l.getBoundingClientRect();
  const gang = document.createTreeWalker(l, NodeFilter.SHOW_TEXT); let t = gang.nextNode(); while (t && !t.data.trim()) t = gang.nextNode();
  const b = document.createRange(); b.selectNodeContents(t); const e = [...b.getClientRects()].filter((r) => r.width > 1);
  return { text: t.data.trim().slice(0, 30), versatz: Math.abs((k.top + k.bottom) / 2 - (e[0].top + e[0].bottom) / 2), abstand: Math.round(e[0].left - k.right), einzug: e.every((r) => r.left > k.right),
    groesse: Math.round(k.width) + 'x' + Math.round(k.height), hoch: z.height };
});
for (const breite of [390, 1280]) {
  test('[Kästchen·Beschriftung] ' + breite + ' px: Kästchen und Beschriftung stehen auf einer Höhe, an jeder Stelle gleich', async ({ page }) => {
    await oeffneApp(page);
    await depotAnlegen(page);
    await page.locator('#tb-einstellungen').click();   // im breiten Fenster: schmal steht der Knopf nicht in der Kopfleiste
    await expect(page.locator('#modal-rueck .einst-abschnitt').first()).toBeVisible();
    await page.evaluate(() => { const k = document.querySelector('#einst-kreis-anlegen'); for (let d = k.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
    await page.click('#einst-kreis-anlegen');
    await expect(page.locator('#modal-rueck .kreis-baustein-zeile').first()).toBeVisible();
    await page.setViewportSize({ width: breite, height: 844 });
    await page.evaluate(() => {
      const lang = 'Eine lange Beschriftung, die am Handy umbricht und deren zweite Zeile unter der ersten beginnt, nicht unter dem Kästchen';
      const zeilen = ['', 'export-uebersicht-zeile', 'refm-check-zeile', 'doku-feld-check', 'mappe-sensibel-zeile', 'bereichssatz-zeile', 'feld-label'].flatMap((k) =>
        ['Kurz', lang, '<span>Im Span</span>', 'Text <span class="einst-hint">(Zusatz)</span>'].map((t) => '<label class="' + k + '"><input type="' + (k ? 'checkbox' : 'radio') + '"> ' + t + '</label>')).join('');
      for (const ziel of [document.getElementById('modal-inhalt'), document.getElementById('content')]) { const d = document.createElement('div'); d.innerHTML = zeilen; ziel.append(d); }
    });
    const z = await page.evaluate(ZEILEN);
    expect(z.length, 'Aufbau: echte und nachgestellte Zeilen').toBeGreaterThan(60);
    expect(z.filter((x) => x.versatz > 1.5 || !x.einzug || x.hoch < 43.9), 'auf einer Höhe, Umbruch eingerückt, Zeile als Trefferfläche').toEqual([]);
    expect([...new Set(z.map((x) => x.groesse))], 'eine Größe').toEqual(['24x24']);
  });
}

const UEBERSTAND = () => { const w = document.documentElement.clientWidth, aus = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { if (!n.data.trim() || !n.parentElement || n.parentElement.closest('[hidden],[aria-hidden="true"],.sr-only')) continue;
    const r = document.createRange(); r.selectNodeContents(n); if ([...r.getClientRects()].some((q) => q.width > 0 && q.right > w + 1)) aus.push(n.data.trim().slice(0, 40)); }
  return { quer: document.documentElement.scrollWidth - w, aus }; };

test('[Eigene Schrift·390] Anlass: kein Text läuft über den Rand', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#sidebar [data-anlass-auswahl]').click();
  await page.locator('[data-anlass="volljaehrig"]').first().click();
  await page.waitForSelector('.anlass-aufgaben .aufgabe .btn-mini');
  // Wie Firefox mit eigener Schrift: Courier New in Grundgröße 20 px statt 16 px (rem-Maße wachsen mit).
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addStyleTag({ content: 'html{font-size:125%!important}*{font-family:"Courier New",Courier,monospace!important}' });
  await page.waitForTimeout(300);
  expect(await page.evaluate(UEBERSTAND)).toEqual({ quer: 0, aus: [] });
});

test('[Haken·Titel] Haken und Titelanfang auf einer Höhe — Standard und eigene Schrift, 390 und 320 px', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#sidebar [data-anlass-auswahl]').click();
  await page.locator('[data-anlass="volljaehrig"]').first().click();
  await page.waitForSelector('.anlass-aufgaben .aufgabe .btn-mini');
  // Nachgestellte Assistenten-Zeile mit langer Frage (erfundener Text), wie die Assistenten sie bauen.
  await page.evaluate(() => {
    const z = document.createElement('div');
    z.className = 'aufgabe wizard-zeile';
    z.id = 'probe-wizard-zeile';
    z.innerHTML = '<span class="haken nein" aria-hidden="true"></span><div class="wizard-zeile-inhalt"><div class="wizard-zeile-frage">'
      + 'Wer soll im Ernstfall die Unterlagen zur Wohnung, zu den Verträgen und zu den laufenden Zahlungen erhalten?</div></div>';
    document.querySelector('.anlass-aufgaben').appendChild(z);
  });
  const abweichungen = [];
  for (const schrift of ['standard', 'eigene']) {
    if (schrift === 'eigene') await page.addStyleTag({ content: 'html{font-size:125%!important}*{font-family:"Courier New",Courier,monospace!important}' });
    for (const breite of [390, 320]) {
      await page.setViewportSize({ width: breite, height: 780 });
      await page.waitForTimeout(200);
      const funde = await page.evaluate(() => [...document.querySelectorAll('.anlass-aufgaben .aufgabe')].map((z) => {
        const h = z.querySelector(':scope > .haken');
        const t = z.querySelector(':scope > .aufgabe-titel, :scope > .wizard-zeile-inhalt');
        if (!h || !t) return null;
        const r = document.createRange();
        r.selectNodeContents(t);
        const erste = r.getClientRects()[0] || t.getBoundingClientRect();
        const hb = h.getBoundingClientRect();
        // Gleiche Zeile: die Mitte des Hakens liegt in der ersten Textzeile, und der Titel steht rechts neben dem Haken.
        const mitte = hb.top + hb.height / 2;
        const ok = mitte >= erste.top - 4 && mitte <= erste.bottom + 4 && erste.left >= hb.right - 0.5;
        return ok ? null : (z.id || t.textContent.trim().slice(0, 30));
      }).filter(Boolean));
      for (const f of funde) abweichungen.push(schrift + '·' + breite + ': ' + f);
    }
  }
  expect(abweichungen).toEqual([]);
});

test('[Eigene Schrift·390] Dokumente eines Bereichs: kein Text läuft über den Rand', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, 'housing');
  await page.waitForSelector('.doku-std-badge', { state: 'attached' });
  await page.evaluate(() => document.querySelectorAll('details.doku-panel').forEach((d) => { d.open = true; }));
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addStyleTag({ content: 'html{font-size:125%!important}*{font-family:"Courier New",Courier,monospace!important}' });
  await page.waitForTimeout(300);
  expect(await page.evaluate(UEBERSTAND)).toEqual({ quer: 0, aus: [] });
});

for (const breite of [390, 1280]) {
  test('[Weitergabe·Knopfreihe] ' + breite + ' px: die Knöpfe an einem Eintrag stehen mit Abstand, neben- und untereinander', async ({ page }) => {
    await oeffneApp(page);
    await depotAnlegen(page);
    await page.evaluate(() => {
      window.__vdOeffentlich.ankerDaten().uebergabeProtokoll = [{ kennung: 'probe-1', zeitpunkt: '2026-12-01T10:00:00.000Z', empfaenger: 'Praxis Muster', zweck: 'Termin', umfang: 'Notfallblatt', automatisch: true }];
    });
    await page.locator('#sidebar').getByRole('button', { name: 'Weitergaben' }).click();
    await page.locator('[data-uebergabe-ansehen="probe-1"]').click();
    await page.setViewportSize({ width: breite, height: 844 });
    const reihe = page.locator('#modal-rueck .uebergabe-eintrag-aktionen');
    await expect(reihe.locator('button').first()).toBeVisible();
    // Dieselbe Reihe mit so vielen Knöpfen, dass sie umbricht.
    const nah = await reihe.evaluate((r) => {
      while (r.children.length < 6) r.appendChild(r.children[0].cloneNode(true));
      const k = [...r.children].map((b) => b.getBoundingClientRect());
      const aus = [];
      k.forEach((a, i) => k.slice(i + 1).forEach((b, j) => {
        const quer = Math.max(a.left - b.right, b.left - a.right), hoch = Math.max(a.top - b.bottom, b.top - a.bottom);
        if (Math.max(quer, hoch) < 7.5) aus.push(i + '/' + (i + 1 + j) + ': ' + Math.round(Math.max(quer, hoch)));
      }));
      return { zeilen: new Set(k.map((b) => Math.round(b.top))).size > 1, aus };
    });
    expect(nah).toEqual({ zeilen: true, aus: [] });
  });
}
