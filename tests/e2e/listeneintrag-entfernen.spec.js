// @ts-check
/* LISTENEINTRAG-ENTFERNEN-UNSICHTBAR (23.12.2026): ein bestehender Listeneintrag trägt seine Felder direkt, der frühere Dialog mit „Entfernen“
   entfällt. Der Stil blendete den Knopf am Eintrag weiter aus, ein Eintrag ließ sich nicht mehr löschen. Gehalten wird:
   · „Entfernen“ steht sichtbar am Eintrag, unter den Feldern, breit und bei 375 px; Abbrechen in der Rückfrage lässt den Eintrag stehen,
     Entfernen löscht genau ihn, und nach Speichern und Öffnen bleibt er weg;
   · an jeder Liste jedes Bereichs ist kein bedienbarer Knopf des Eintrags ausgeblendet („Depot für dieses Kind anlegen“, Pfeile, Dokument). */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, schubfachOeffnen, rubrikOeffnen, listenEintragAnlegen, listenEintraegeLesen } = require('./helpers');

const PW = 'e2e-passwort-123';
async function dateiAttrappe(page) {
  await page.evaluate(() => {
    window.__listeBytes = null;
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: async () => ({ name: 'liste.vivodepot', createWritable: async () => {
      let stueck = '';
      return { write: async (c) => { stueck += typeof c === 'string' ? c : (c && typeof c.text === 'function' ? await c.text() : ''); }, close: async () => { window.__listeBytes = stueck; } };
    } }) });
  });
}
async function entfernen(page, browser, breite) {
  await page.setViewportSize({ width: breite, height: breite === 375 ? 812 : 900 });
  await oeffneApp(page);
  await dateiAttrappe(page);
  await depotAnlegen(page, { pw: PW });
  if (breite < 768) await schubfachOeffnen(page);
  await oeffneSektor(page, 'mobility');
  const liste = page.locator('#content [data-feld-liste="vehicles"]');
  // Der erste Eintrag entsteht wie von Hand, der zweite steht als Gegenprobe daneben.
  await rubrikOeffnen(page, '[data-feld-liste="vehicles"]');
  await liste.locator('[data-liste-inline="vehicles"] [data-eintrag-edit="registrationPlate"]').fill('B-WEG 1');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect.poll(async () => (await listenEintraegeLesen(page, 'mobility', 'vehicles')).length).toBe(1);
  await listenEintragAnlegen(page, 'mobility', 'vehicles', { registrationPlate: 'B-DA 2' });
  await rubrikOeffnen(page, '[data-feld-liste="vehicles"]');

  const eintrag = liste.locator('.liste-eintraege > li').first();
  const knopf = eintrag.locator('[data-eintrag-entfernen="0"]');
  await expect(knopf, '„Entfernen“ steht am Eintrag').toBeVisible();
  await expect(knopf).toHaveText('Entfernen');
  const lage = await eintrag.evaluate((li) => {
    const r = (s) => li.querySelector(s).getBoundingClientRect(), k = r('[data-eintrag-entfernen]'), l = li.getBoundingClientRect();
    return { darunter: k.top >= r('[data-liste-index]').bottom, drin: k.left >= l.left && k.right <= l.right && k.bottom <= l.bottom, hoch: k.height,
      rollt: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(lage.darunter, 'der Knopf steht unter den Feldern').toBe(true);
  expect(lage.drin, 'der Knopf steht ganz in der Karte').toBe(true);
  expect(lage.hoch).toBeGreaterThanOrEqual(24);
  expect(lage.rollt, 'kein seitliches Rollen').toBeLessThanOrEqual(0);

  const schilder = async () => (await listenEintraegeLesen(page, 'mobility', 'vehicles')).map((e) => e.registrationPlate);
  // Rückfrage: „Abbrechen“ ist der Hauptknopf, „Entfernen“ der zweite in Warnfarbe.
  await knopf.click();
  await expect(page.locator('#m-zweit')).toHaveText('Entfernen');
  await page.click('#m-ok');
  await expect(page.locator('#modal-rueck.an')).toHaveCount(0);
  expect(await schilder(), 'Abbrechen entfernt nichts').toEqual(['B-WEG 1', 'B-DA 2']);
  await knopf.click();
  await page.click('#m-zweit');
  await expect(liste.locator('.liste-eintraege > li')).toHaveCount(1);
  expect(await schilder(), 'genau dieser Eintrag ist weg').toEqual(['B-DA 2']);

  // Schließen schreibt die Datei; ein zweiter Browser-Kontext ohne Gerätespeicher öffnet sie.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('#tb-marke');
  const ok = page.locator('#m-ok');
  if (await ok.waitFor({ state: 'visible', timeout: 2000 }).then(() => true).catch(() => false)) await ok.click();
  await page.waitForSelector('#w-anlegen', { state: 'visible' });
  const bytes = await page.evaluate(() => window.__listeBytes);
  expect(bytes, 'die Datei ist geschrieben').toBeTruthy();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const neu = await ctx.newPage();
    await oeffneApp(neu);
    await neu.click('#w-datei');
    await neu.setInputFiles('#co-datei', { name: 'liste.vivodepot', mimeType: 'application/octet-stream', buffer: Buffer.from(bytes, 'utf8') });
    await neu.fill('#co-pw', PW);
    await neu.click('#w-oeffnen');
    await neu.waitForSelector('#app.an', { state: 'attached' });
    expect((await listenEintraegeLesen(neu, 'mobility', 'vehicles')).map((e) => e.registrationPlate), 'nach Speichern und Öffnen weiter weg').toEqual(['B-DA 2']);
  } finally { await ctx.close(); }
}
test('[Listeneintrag·Entfernen·375] sichtbar am Eintrag, löscht nach der Rückfrage, bleibt nach dem Öffnen weg', async ({ page, browser }) => { await entfernen(page, browser, 375); });
test('[Listeneintrag·Entfernen·1440] sichtbar am Eintrag, löscht nach der Rückfrage, bleibt nach dem Öffnen weg', async ({ page, browser }) => { await entfernen(page, browser, 1440); });

test('[Listeneintrag·Knöpfe·Klasse] an keiner Liste ist ein bedienbarer Knopf des Eintrags ausgeblendet', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  const ergebnis = { funde: [], knoepfe: {}, geprueft: 0 };
  const bereiche = await page.locator('#sidebar [data-sektor]').evaluateAll((k) => [...new Set(k.map((e) => e.getAttribute('data-sektor')))]);
  for (const bereich of bereiche) {
    await oeffneSektor(page, bereich);
    // Je Liste mit direkten Feldern ihr erstes Textfeld; dort je zwei Einträge, damit auch die Pfeile stehen.
    const listen = await page.evaluate(() => [...document.querySelectorAll('#content [data-feld-liste]')].filter((l) => l.querySelector('[data-liste-inline]'))
      .map((l) => { const t = l.querySelector('[data-liste-inline] input[type="text"][data-eintrag-edit]'); return { id: l.getAttribute('data-feld-liste'), feld: t && t.getAttribute('data-eintrag-edit') }; }));
    for (const { id, feld } of listen) for (const n of [1, 2]) {
      const e = feld ? { [feld]: 'Probe ' + n } : {};
      if (id === 'childrenAndDependants') { e.type = 'leiblich'; e.person = { ref: 'kind-' + n }; }
      await listenEintragAnlegen(page, bereich, id, e);
    }
    const teil = await page.evaluate((ids) => {
      const funde = [], arten = []; let geprueft = 0;
      for (const id of ids) {
        const li = document.querySelector('#content [data-feld-liste="' + id + '"] > .liste-eintraege > li');
        if (!li || !li.querySelector(':scope > .liste-inline')) continue;
        geprueft++;
        for (const k of li.querySelectorAll(':scope > button')) {
          const art = [...k.attributes].map((a) => a.name).find((n) => n.startsWith('data-')), s = getComputedStyle(k);
          arten.push(art);
          if (!k.disabled && (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0')) funde.push(id + ': ' + art);
        }
      }
      return { funde, arten, geprueft };
    }, listen.map((l) => l.id));
    ergebnis.geprueft += teil.geprueft;
    ergebnis.funde.push(...teil.funde.map((f) => bereich + '.' + f));
    for (const a of teil.arten) ergebnis.knoepfe[a] = (ergebnis.knoepfe[a] || 0) + 1;
  }
  expect(ergebnis.geprueft, 'Listen geprüft').toBeGreaterThanOrEqual(20);
  expect(ergebnis.knoepfe['data-eintrag-entfernen'], '„Entfernen“ an jeder Liste').toBe(ergebnis.geprueft);
  expect(ergebnis.knoepfe['data-kind-subdepot'], 'Vorbedingung: der Kind-Depot-Knopf ist gezeichnet').toBe(1);
  expect(ergebnis.funde).toEqual([]);
});
