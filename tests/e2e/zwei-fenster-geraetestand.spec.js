'use strict';
/* Zwei Fenster auf einem Gerätestand, im echten Browser mit echter IndexedDB (22.12.2026, U2-ADR-097 §13).
   Die Regeln prüft node in tests/speichermeldung-nur-nach-schreiben.test.js und tests/speicherkonflikt-oeffnungswege.test.js an einer
   nachgebauten Datenbank. Nur der Browser zeigt, dass zwei Seiten wirklich dieselbe Datenbank teilen, dass Prüfen und Schreiben dort eine
   Transaktion sind und dass die Frage und die Sätze auf dem Bildschirm stehen.
   Rot-Beweis im selben Lauf: „Trotzdem überschreiben“ ersetzt den Stand, die Messung sieht also einen Verlust, wenn es ihn gibt. */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { oeffneApp, depotAnlegen, oeffneSektor, setzeFeld, einmalDialogeSchliessen } = require('./helpers');

const PW = 'zwei-fenster-probe-2026';
const PW_NEU = 'Zebra-Kanal-Mond-Wolke-Feder-Tisch-9';
const DE = require('../../tools/textsatz-de-modul.json').texte;
const T = (k) => { const t = DE['strings:' + k + '.text']; if (!t) throw new Error('Text fehlt: ' + k); return t.split('{marke}').join('Vivodepot'); };

// Der Record, wie er in der Datenbank steht: am Kern vorbei gelesen.
const record = (page) => page.evaluate(() => new Promise((ok, fehler) => {
  const req = indexedDB.open('vivodepot');
  req.onerror = () => fehler(String(req.error));
  req.onsuccess = () => {
    const alle = req.result.transaction('depots', 'readonly').objectStore('depots').getAll();
    alle.onsuccess = () => { req.result.close(); ok(alle.result.length === 1 ? alle.result[0].cipherBlob : 'Records: ' + alle.result.length); };
    alle.onerror = () => fehler(String(alle.error));
  };
}));
// Meldungen verschwinden nach Sekunden: mitschreiben, was im Meldebereich erscheint.
const meldungenMitschreiben = (page) => page.evaluate(() => {
  window.__meldungen = [];
  new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => window.__meldungen.push(n.textContent))))
    .observe(document.getElementById('toast-host'), { childList: true });
});
const gesagt = (page, schluessel) => page.evaluate((t) => window.__meldungen.some((m) => m.includes(t)), T(schluessel));
const sichern = (page) => page.evaluate(() => window.__vdOeffentlich.depotPersistieren());
const dateiFangen = (page) => page.evaluate(() => {
  window.__bytes = null;
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: async () => ({
    name: 'zwei-fenster.vivodepot',
    createWritable: async () => { let s = ''; return { write: async (c) => { s += typeof c === 'string' ? c : await c.text(); }, close: async () => { window.__bytes = s; } }; },
  }) });
});
async function vomGeraet(ctx, pw) {
  const p = await ctx.newPage();
  await oeffneApp(p, { willkommen: '#co-pw' });
  await p.fill('#co-pw', pw);
  await p.click('#w-oeffnen');
  await p.waitForSelector('#app.an', { state: 'attached' });
  return p;
}
async function strasse(ctx, pw) {   // der Stand auf dem Gerät, in einem frischen Fenster geöffnet
  const p = await vomGeraet(ctx, pw);
  const wert = await p.evaluate(() => (window.__vdOeffentlich.ankerDaten().sektoren.identity || {}).street);
  await p.close();
  return wert;
}
async function strasseSetzen(p, wert) { await oeffneSektor(p, 'identity'); await setzeFeld(p, 'street', wert); }
const frage = (p) => expect(p.locator('#modal-rueck.an #modal-titel')).toHaveText(T('ueberschreibTitelIntern'));

test('[Zwei Fenster·Browser] das erste Fenster ersetzt die Eingaben des zweiten erst nach der Wahl der Person', async ({ context }) => {
  test.setTimeout(120_000);
  const a = await context.newPage();
  await oeffneApp(a);
  await depotAnlegen(a, { pw: PW });
  await strasseSetzen(a, 'Erste Straße 1');
  expect(await sichern(a)).toBe('intern');

  const b = await vomGeraet(context, PW);
  await strasseSetzen(b, 'Zweite Straße 2');
  expect(await sichern(b)).toBe('intern');
  const standB = await record(b);

  await a.bringToFront();
  await dateiFangen(a);
  await strasseSetzen(a, 'Dritte Straße 3');
  await a.evaluate(() => { window.__vdOeffentlich.depotPersistieren(); });
  await frage(a);
  expect(await record(a), 'vor der Antwort steht der Stand des zweiten Fensters').toBe(standB);
  await a.click('#m-ok');   // Erst als Datei sichern
  await expect.poll(() => a.evaluate(() => !!window.__bytes)).toBe(true);
  expect(await record(a), 'die Datei ersetzt den Stand auf dem Gerät nicht').toBe(standB);
  expect(await strasse(context, PW)).toBe('Zweite Straße 2');

  await a.bringToFront();
  await a.evaluate(() => { window.__vdOeffentlich.depotPersistieren(); });
  await frage(a);
  await a.click('#m-zweit');   // Trotzdem überschreiben
  await expect.poll(() => record(a)).not.toBe(standB);
  expect(await strasse(context, PW)).toBe('Dritte Straße 3');
});

for (const zugriff of [true, false]) {
  test(`[Zwei Fenster·Code·Browser] eine ältere Datei, mit dem Code geöffnet, ersetzt den neueren Gerätestand nicht (${zugriff ? 'mit' : 'ohne'} Dateizugriff)`, async ({ context }) => {
    test.setTimeout(120_000);
    const a = await context.newPage();
    await oeffneApp(a);
    await depotAnlegen(a, { pw: PW });
    await dateiFangen(a);
    await strasseSetzen(a, 'Alte Straße 1');
    // Der Code entsteht auf dem Weg der Person: Einstellungen, anzeigen, abtippen.
    await a.evaluate(() => window.__vdOeffentlich.flowEinstellungen());
    await a.evaluate(() => { const k = document.getElementById('einst-whc-einrichten'); const d = k.closest('details'); if (d) d.open = true; });
    await a.click('#einst-whc-einrichten');
    await a.waitForSelector('#whc-code', { state: 'visible' });
    const code = (await a.locator('#whc-code').textContent()).replace(/\s/g, '').match(/.{1,4}/g).join('-');
    await a.fill('#whc-kontrolle', code);
    await a.fill('#whc-pw', PW);
    await a.click('#m-ok');
    await expect(a.locator('#whc-code')).toHaveCount(0);
    expect(await a.evaluate(() => window.__vdOeffentlich.depotInDateiSichern())).toBe('datei');
    const bytes = await a.evaluate(() => window.__bytes);
    expect(bytes).toContain('"wiederherstellung"');
    await einmalDialogeSchliessen(a);   // Wiedereinstiegs-Hinweis der ersten Sicherung
    await strasseSetzen(a, 'Neue Straße 2');
    expect(await sichern(a)).toBe('intern');
    const neuer = await record(a);

    const datei = path.join(os.tmpdir(), 'zwei-fenster-' + process.pid + '-' + Date.now() + (zugriff ? 'm' : 'o') + '.vivodepot');
    fs.writeFileSync(datei, bytes, 'utf8');
    try {
      const b = await context.newPage();
      await oeffneApp(b, { willkommen: '#co-pw' });
      await meldungenMitschreiben(b);
      if (zugriff) await dateiFangen(b); else await b.evaluate(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; });
      await b.click('#co-neu');   // vom Entsperren zum Startschirm, dort „Datei öffnen“
      await b.click('#w-datei');
      await b.setInputFiles('#co-datei', datei);
      await b.click('#co-code');
      await b.fill('#whc-code-ein', code);
      await b.fill('#whc-pw-neu', PW_NEU);
      await b.fill('#whc-pw-neu2', PW_NEU);
      await b.click('#whc-oeffnen');
      await frage(b);
      expect(await record(b), 'vor der Antwort steht der neuere Stand').toBe(neuer);
      await b.click('#m-ok');   // Erst als Datei sichern
      await expect.poll(() => gesagt(b, zugriff ? 'zugangNurInDatei' : 'zugangDateiUnbestaetigt')).toBe(true);
      expect(await gesagt(b, zugriff ? 'zugangDateiUnbestaetigt' : 'zugangNurInDatei')).toBe(false);
      expect(await record(b), 'der neuere Stand auf dem Gerät bleibt').toBe(neuer);
      expect(await strasse(context, PW), 'er öffnet weiter mit dem bisherigen Passwort').toBe('Neue Straße 2');
    } finally { fs.rmSync(datei, { force: true }); }
  });
}
