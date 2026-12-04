'use strict';
/* ═════════════════════════════════════════════════
   T-CROSS-46 — die im Studio angelegte Anfrage läuft bis zur Person und zurück zur Stelle, am Stück (13.11.2026)
   ─────────────────────────────────────────────────
   Bisher endete das Studio bei den drei Karten (T-CROSS-45), und die Anwendung der Person öffnete nur von Hand gebaute Anfragen
   (tests/e2e/kette07-anfrage.spec.js, T-CROSS-18). Diese Reise nimmt, was das Studio ausgibt, und nichts sonst:
     1. Studio: die Stelle legt über den Assistenten eine Anfrage an und liest Link und Passwort aus den Karten.
     2. Person: eine frische Anwendung öffnet genau diesen Link (nur der Ort der Anwendung wird auf die gebackene Datei gesetzt,
        das Fragment bleibt Byte für Byte), legt das Depot an, trägt die fehlende Angabe nach, gibt frei und verschließt die
        Antwort mit dem Passwort aus dem Studio.
     3. Stelle: die Lese-App öffnet die Antwort mit demselben Passwort; Vorgang, Grundlage und Angaben stehen auf dem Blatt.
   Bei 1280 und 375 px. Der Weg ins Studio folgt dem Start nach dem Dummy (27.11.2026): die Anfrage unter „Weitere Wege“.
   ROT-BEWEIS: GENERATOR_HTML_PATH=<Kopie von vivodepot-studio.html ohne die CSP-Meta-Zeile (sonst sperrt der geänderte Skript-Hash
   das Studio schon vor dem ersten Feld), in der `'#anfrage=' + roh` zu `'#anfrage-x=' + roh` geändert ist> → alle Tests rot, beim
   Warten auf #anfrage-einstieg-angaben (die Anwendung erkennt keine Anfrage im Link). GEGENPROBE: dieselbe Kopie nur ohne die
   CSP-Zeile → alle Tests grün.
   ═════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { URLS, frischerTmp, tmpAufraeumen, downloadNachTmp, lesen } = require('./support/helpers.js');

const STUDIO = process.env.GENERATOR_HTML_PATH ? 'file://' + path.resolve(process.env.GENERATOR_HTML_PATH) : URLS.generator;
const STELLE = 'Bürgerservice Musterstadt';
const ANTWORT_AN = 'termine@musterstadt.example';

/* 1 · Studio: Anfrage über den Assistenten, Beispiel „Terminanfrage“ (Vorname, Nachname, E-Mail). */
async function anfrageImStudio(browser, breite) {
  const ctx = await browser.newContext({ locale: 'de-DE', viewport: { width: breite, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(STUDIO);
  await p.click('#sp-de');
  // Seit dem Start nach dem Dummy steht die Anfrage unter „Weitere Wege“ (wie in T-CROSS-45).
  await p.evaluate(() => { const d = document.getElementById('start-weitere'); if (d) d.open = true; });
  await p.click('#ein-anfrage');
  await p.fill('#aa-von', STELLE);
  await p.click('#aa-weiter-1');
  await p.click('[data-beispiel="termin"]');
  await p.click('#aa-weiter-2');
  await p.click('[data-grundlage="studio:ihreEinwilligung.text"]');
  await p.click('#aa-weiter-3');
  await p.fill('#aa-an', ANTWORT_AN);
  await p.click('#aa-weiter-4');
  await p.click('#aa-weiter-5');
  await p.click('#aa-erzeugen');
  await expect(p.locator('#aa-karte-link')).toBeVisible();
  const link = await p.locator('#aa-link-voll').textContent();
  const passwort = (await p.locator('#aa-passwort').textContent()).trim();
  const brief = await p.locator('#aa-brief').inputValue();
  await ctx.close();
  return { link: link.trim(), passwort, brief };
}

/* Der Link zeigt auf die ausgelieferte Anwendung; hier wird nur der Ort davor gegen die gebackene Datei getauscht. */
function linkAufAnwendung(link) {
  const i = link.indexOf('#');
  expect(i > 0, 'der Link trägt ein Fragment').toBe(true);
  return URLS.kern + link.slice(i);
}

/* 2 · Person: frische Anwendung, öffnet den Link, legt das Depot an, antwortet. Liefert den Pfad der Antwort-Datei. */
async function antwortDerPerson(browser, breite, link, passwort, tmp) {
  const ctx = await browser.newContext({ locale: 'de-DE', viewport: { width: breite, height: 900 }, acceptDownloads: true });
  const b = await ctx.newPage();
  await b.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({ name: 'cross-e2e-t46.vivodepot', createWritable: async () => ({ write: async () => {}, close: async () => {} }) }),
    });
  });
  await b.goto(linkAufAnwendung(link));

  // Die Anfrage steht vor dem Depot: die Stelle und die Angaben mit Namen.
  await b.waitForSelector('#anfrage-einstieg-angaben', { state: 'visible' });
  await expect(b.locator('#modal-inhalt')).toContainText(STELLE);
  await expect(b.locator('#anfrage-einstieg-angaben li')).toHaveCount(3);
  await b.click('#m-ok');

  // Der gewöhnliche Anlege-Weg.
  await b.waitForSelector('#id-vorname', { state: 'visible' });
  await b.fill('#id-vorname', 'Hedwig');
  await b.fill('#id-nachname', 'Brandt');
  if (await b.isVisible('#id-pw-eigen-weg')) await b.click('#id-pw-eigen-weg');
  await b.fill('#id-pw', 'e2e-passwort-123');
  await b.fill('#id-pw2', 'e2e-passwort-123');
  await b.click('#m-ok');

  // Danach steht die Person vor der Anfrage; was fehlt, trägt sie an Ort und Stelle nach.
  await b.waitForSelector('#anfrage-kopf', { state: 'visible', timeout: 30000 });
  await expect(b.locator('#anfrage-kopf')).toContainText(STELLE);
  const fehlt = b.locator('[data-anfrage-fehlt]');
  for (let n = await fehlt.count(), i = 0; i < n; i++) {
    const kennung = await b.locator('[data-anfrage-fehlt]').first().getAttribute('data-anfrage-fehlt');
    expect(kennung, 'fehlen darf nach dem Anlegen nur die E-Mail').toMatch(/email/i);
    await b.fill('[data-anfrage-fuellen="' + kennung + '"] [data-edit]', 'hedwig.brandt@example.org');
    await b.keyboard.press('Tab');
    await b.waitForTimeout(250);
  }
  await expect(fehlt).toHaveCount(0);

  // Antworten: Bestätigung, Übersicht, Passwort aus dem Studio, Herunterladen.
  await b.click('#anfrage-antworten');
  await b.waitForSelector('#anfrage-bestaetigt', { state: 'visible' });
  await expect(b.locator('#anfrage-wohin')).toContainText(ANTWORT_AN);
  await b.check('#anfrage-bestaetigt');
  await b.click('#m-ok');
  await b.waitForSelector('#modal-inhalt', { state: 'visible' });
  await b.click('#m-ok');
  await b.waitForSelector('#antwort-pw', { state: 'visible' });
  await b.fill('#antwort-pw', passwort);
  const pfad = await downloadNachTmp(b, tmp, async () => {
    await b.click('#m-ok');
    await b.waitForSelector('#ausgabe-datei', { state: 'visible', timeout: 15000 });
    await b.click('#m-ok');
  });
  await ctx.close();
  return pfad;
}

for (const breite of [1280, 375]) {
  test('T-CROSS-46 Studio → Person → Stelle am Stück bei ' + breite + ' px', async ({ browser }) => {
    const tmp = frischerTmp('t46-' + breite);
    try {
      const { link, passwort, brief } = await anfrageImStudio(browser, breite);
      expect(brief, 'der Brief trägt genau diesen Link').toContain(link);
      expect(brief, 'und nicht das Passwort').not.toContain(passwort);

      const antwortPfad = await antwortDerPerson(browser, breite, link, passwort, tmp);

      // 3 · Stelle: die Lese-App öffnet die Antwort mit dem Passwort aus dem Studio.
      const ctx = await browser.newContext({ locale: 'de-DE', viewport: { width: breite, height: 900 } });
      const l = await ctx.newPage();
      await lesen.oeffnen(l);
      await l.setInputFiles('#datei-input', antwortPfad);
      await l.waitForSelector('#antwort-pw', { state: 'visible' });
      await l.fill('#antwort-pw', passwort);
      await l.click('#antwort-form button[type="submit"]');
      await l.waitForSelector('#antwort-blatt', { state: 'visible' });
      await expect(l.locator('#antwort-grundlage')).toContainText('Ihre Einwilligung');
      await expect(l.locator('#antwort-felder')).toContainText('Hedwig');
      await expect(l.locator('#antwort-felder')).toContainText('Brandt');
      await expect(l.locator('#antwort-felder')).toContainText('hedwig.brandt@example.org');
      await ctx.close();
    } finally {
      tmpAufraeumen(tmp);
    }
  });
}
