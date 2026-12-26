'use strict';
/* Bürgerweg durch alle VIER gebackenen Produkte (privat-de/en, pro-de/en), nur über Klicks
   und die vorhandenen Ausgabe-Auslöser: anlegen, in JEDEM Bereich ein Feld füllen, sichern,
   schließen, wieder öffnen und ALLE Werte vergleichen; jede Ausgabeart auslösen, den
   Download fangen und mit Fremdwerkzeugen prüfen (pdfinfo/pdftotext/xmllint/JSON.parse);
   die Datei in der Lese-App öffnen; Sprachumschalter der Lese-App; axe.
   Der Abgleich läuft überall gegen DIESELBEN Feldwerte (`werte`), damit ein Verlust in
   irgendeinem Ausgang auffällt. Ausgeschriebene Tests statt Schleife: die Zählung
   in tests/a423-e2e-zahl.test.js erkennt Schleifen nur an bekannten Stellen.
   Geteilt (11.12.2026): Je Produkt ein serieller Block aus vier Tests auf EINER Seite, damit jeder Teil seine eigene Zeitgrenze
   hat und keiner sie mit dem ganzen Weg ausschöpft. Die Grenze von 300 s je Test bleibt; der Weg durch ein Produkt war mit 45
   Ausgaben an sie gestoßen. Die Teile hängen aneinander (serial): fällt einer, entfallen die folgenden, und eine Wiederholung
   fährt den Block von vorn. */
const { test, expect, devices } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  KERN_URL_PRIVAT_DE, KERN_URL_PRIVAT_EN, KERN_URL_PRO_DE, KERN_URL_PRO_EN,
  oeffneApp, depotAnlegen, oeffneSektor, setzeFeld, ausgabeWegHerunterladen,
} = require('./helpers');

const PW = 'buergerweg-vier-produkte-2026';
const LESE_APP = 'file://' + require('../../tools/lib/lese-fertigen.js').leseGefertigtPfad();
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

function werkzeug(cmd, args, eingabe) {
  try { return execFileSync(cmd, args, { encoding: 'utf8', input: eingabe, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) {
    throw new Error(cmd + ' ' + args.join(' ') + ' → ' + String(e.stderr || e.message).slice(0, 300));
  }
}
const ohneLeer = (s) => String(s).replace(/\s+/g, '');

async function fsaAttrappe(page) {
  await page.evaluate(() => {
    window.__bwBytes = null;
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({
        name: 'buergerweg.vivodepot',
        createWritable: async () => {
          let s = '';
          return { write: async (c) => { s += typeof c === 'string' ? c : await c.text(); }, close: async () => { window.__bwBytes = s; } };
        },
      }),
    });
  });
}

// Ein Feld je Bereich: das erste sichtbare Text-/Textarea-Feld mit data-edit (sonst der erste Listeneintrag), Wert eindeutig je Produkt+Bereich.
async function alleBereicheFuellen(page, slug) {
  const ids = await page.evaluate(() => { const b = window.__vdOeffentlich.bereicheAlle(); return (Array.isArray(b) ? b : Object.values(b)).map((x) => x.id); });
  const werte = [];
  for (const id of ids) {
    await oeffneSektor(page, id);
    const kandidaten = await page.evaluate(() => [...document.querySelectorAll('#content [data-edit]')].filter((x) => !x.disabled && !x.readOnly && (x.type === 'text' || x.tagName === 'TEXTAREA')).map((x) => x.dataset.edit));
    let feld = null;
    // identity: der Personenwert (givenName) zuerst — die Personen-vCard prüft genau diesen Wert; in Pro stehen seit der
    // Betrieb-Teilung (Stapel 2) die Betriebsangaben vorn, und eine Personen-vCard trägt keine Rechtsform.
    if (id === 'identity' && kandidaten.includes('givenName')) kandidaten.unshift('givenName');
    for (const k of kandidaten) { if (await page.locator('[data-edit="' + k + '"]').first().isVisible()) { feld = k; break; } }
    const wert = 'KLK' + slug.replace(/-/g, '') + id.replace(/[^A-Za-z0-9]/g, '') + 'X' + werte.length;
    if (!feld) {
      // Ein Bereich, der nur aus einer Liste besteht (Tiere, U2-ADR-479): der erste Eintrag entsteht inline,
      // sein erstes Textfeld trägt den Wert; Verlassen der Gruppe übernimmt den Eintrag.
      const eintragFeld = page.locator('#content [data-liste-inline] input[data-eintrag-edit]:not([type=date]):not([type=checkbox]):not([type=hidden]), #content [data-liste-inline] textarea[data-eintrag-edit]').first();
      expect(await eintragFeld.count(), 'Bereich ' + id + ' hat kein füllbares Textfeld').toBeGreaterThan(0);
      await eintragFeld.fill(wert);
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      // E3 (19.12.2026, direkte Felder): der Eintrag steht als Eingaben; geprüft wird, dass das Verlassen den Wert ins Depot geschrieben hat.
      await expect.poll(() => page.evaluate((b) => JSON.stringify(window.__vdOeffentlich.ankerDaten().sektoren[b] || {}), id)).toContain(wert);
      werte.push({ bereich: id, feld: null, wert });
      continue;
    }
    await setzeFeld(page, feld, wert);
    werte.push({ bereich: id, feld, wert });
  }
  return werte;
}

async function werteLesen(page, werte) {
  const gelesen = [];
  for (const w of werte) {
    await oeffneSektor(page, w.bereich);
    if (w.feld) gelesen.push(await page.locator('[data-edit="' + w.feld + '"]').inputValue());
    else gelesen.push(await page.locator('#content [data-feld-liste] .liste-eintraege li').first().evaluate((li) => [li.innerText, ...[...li.querySelectorAll('input, textarea')].map((e) => e.value)].join(' ')).then((t) => (t.includes(w.wert) ? w.wert : t)));
  }
  return gelesen;
}

async function schliessen(page) {
  // Der Hinweis „So kommen Sie später wieder hinein" folgt der ersten Sicherung und verdeckt die Topbar.
  if (await page.locator('#m-ok').isVisible().catch(() => false)) await page.click('#m-ok');
  await page.click('#tb-marke');
  if (await page.locator('#m-ok').isVisible().catch(() => false)) await page.click('#m-ok');
  await page.waitForSelector('#w-anlegen', { state: 'visible', timeout: 10000 });
}

async function axeHart(page, name) {
  const r = await new AxeBuilder({ page }).withTags(WCAG).exclude('.logo-wort').exclude('.welcome-wort').analyze();
  const hart = r.violations.filter((v) => (v.impact === 'critical' || v.impact === 'serious') && v.id !== 'color-contrast');
  expect(hart.map((v) => v.id + ' (' + v.nodes.length + ') ' + v.nodes[0].target.join(' ')), 'axe ' + name).toEqual([]);
}

// Löst einen Ausgabeweg aus und fängt JEDEN Download (Datei + Name) bis zur Ruhe.
async function ausloesen(page, name, aufruf, arg) {
  const fang = [];
  const h = async (d) => { const p = await d.path(); fang.push({ name: d.suggestedFilename(), bytes: fs.readFileSync(p) }); };
  page.on('download', h);
  const fehler = [];
  const f = (m) => { if (m.type() === 'error' && !m.text().includes('frame-ancestors')) fehler.push(m.text()); };
  page.on('console', f);
  await page.evaluate(aufruf, arg);
  await page.waitForTimeout(700);
  /* Häkchen in Gruppen (Entscheidung 17.11.2026, Punkt 4): sensible Angaben sind nie vorausgewählt. Führt der Weg nur solche (FHIR-Weg
     mit Gesundheitsangaben), steht „0 Angaben“ und „Herausgeben“ ist gesperrt. Die Person hakt an, was mitgehen soll; hier alle, wie
     der Verlust-Abgleich „mit Freigabe“ es verlangt. Nur dann: ein Weg mit Vorauswahl bleibt unberührt. */
  const herausgeben = page.locator('#m-ok').first();
  if (await herausgeben.isVisible().catch(() => false) && await herausgeben.isDisabled().catch(() => false)) {
    await page.evaluate(() => document.querySelectorAll('#modal-inhalt input.export-haken:not(:disabled):not(:checked)').forEach((h) => h.click()));
    await page.waitForTimeout(300);
  }
  // v908: nach der Übersicht kann die Zweckfrage folgen (#m-ok = „Zum Aufbewahren“), darum ein zweites #m-ok.
  for (const sel of ['#m-ok', '#exp-fortfahren', '#m-ok']) {
    if (await page.locator(sel).first().isVisible().catch(() => false)) { await page.locator(sel).first().click().catch(() => {}); await page.waitForTimeout(700); }
  }
  if (await ausgabeWegHerunterladen(page, { timeout: 1500 })) await page.waitForTimeout(700);
  page.off('download', h); page.off('console', f);
  return { name, fang, fehler };
}

function artefaktPruefen(d, werte) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  const p = path.join(t, d.name.replace(/[^\w.-]/g, '_'));
  fs.writeFileSync(p, d.bytes);
  if (process.env.BW_DUMP) { fs.mkdirSync(process.env.BW_DUMP, { recursive: true }); fs.writeFileSync(path.join(process.env.BW_DUMP, d.name), d.bytes); }
  try {
    if (/\.pdf$/i.test(d.name)) {
      expect(werkzeug('pdfinfo', [p]), 'pdfinfo ' + d.name).toMatch(/Pages:\s+[1-9]/);
      return ohneLeer(werkzeug('pdftotext', ['-layout', p, '-']));
    }
    if (/\.xml$/i.test(d.name)) { werkzeug('xmllint', ['--noout', p]); return ohneLeer(d.bytes.toString('utf8')); }
    const s = d.bytes.toString('utf8');
    if (/\.(json)$/i.test(d.name) || /^\s*[{[]/.test(s)) JSON.parse(s);
    expect(s.length, d.name + ' leer').toBeGreaterThan(0);
    return ohneLeer(s);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
}

const GRENZE = 300000;

/* Der Zustand eines Blocks: eine Seite für alle vier Teile, die gefüllten Werte, die gesicherte Datei, die Konsolenfehler. */
function zustand(slug, url) {
  return { slug, url, ctx: null, page: null, werte: null, personName: 'KLKperson' + slug.replace(/-/g, ''), lauf: { slug, ausgaben: [] }, fehler: [], verluste: [] };
}

async function seiteAuf(z, browser) {
  // Ein eigener Kontext mit dem Gerät des Projekts (playwright.config.js): axe verlangt eine Seite aus browser.newContext().
  const { defaultBrowserType, ...geraet } = devices['Desktop Chrome'];
  z.ctx = await browser.newContext(geraet);
  z.page = await z.ctx.newPage();
  z.page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('frame-ancestors')) z.fehler.push(m.text()); });
  z.page.on('pageerror', (e) => z.fehler.push('pageerror: ' + e.message));
  await z.page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
}

async function seiteZu(z) {
  const datei = z.lauf.datei;
  if (datei) fs.rmSync(datei, { force: true });
  if (z.ctx) await z.ctx.close().catch(() => {});
}

// Teil 1: anlegen, in jedem Bereich ein Feld füllen, sichern, schließen, wieder öffnen, alle Werte vergleichen.
async function teilAnlegen(z) {
  test.setTimeout(GRENZE);
  const { page, slug } = z;
  await oeffneApp(page, { url: z.url });
  await fsaAttrappe(page);
  await depotAnlegen(page, { pw: PW });
  await page.evaluate(() => { window.__bwBytes = null; });
  z.werte = await test.step('anlegen und in jedem Bereich ein Feld füllen', () => alleBereicheFuellen(page, slug));
  await page.evaluate((n) => { window.__vdOeffentlich.personHinzufuegen({ name: n, tel: '0301234567', beziehung: 'Freund' }); window.__vdOeffentlich.bearbeitungSpeichern(); }, z.personName);
  await axeHart(page, slug + ' Bereich');
  await test.step('sichern, schließen, wieder öffnen, alle Werte vergleichen', async () => {
    await page.click('#tb-save-status .tb-save-knopf');
    await expect.poll(() => page.evaluate(() => window.__bwBytes !== null), { timeout: 8000 }).toBe(true);
    await schliessen(page);
    const bytes = await page.evaluate(() => window.__bwBytes);
    expect(bytes).toBeTruthy();
    const datei = path.join(os.tmpdir(), 'bw-' + slug + '-' + process.pid + '-' + Date.now() + '.vivodepot');
    z.lauf.datei = datei;
    fs.writeFileSync(z.lauf.datei, bytes, 'utf8');
    await page.click('#w-datei');
    await page.setInputFiles('#co-datei', z.lauf.datei);
    await page.fill('#co-pw', PW);
    await page.click('#w-oeffnen');
    await page.waitForSelector('#app.an', { state: 'attached' });
    const gelesen = await werteLesen(page, z.werte);
    expect(gelesen, 'nach dem Wiederöffnen fehlen Werte (Verlust)').toEqual(z.werte.map((w) => w.wert));
  });
}

// Die Ausgabewege einer Hälfte. 'fest': die festen Wege und ein PDF je Bereich; 'formate': jedes Format, ohne und mit Sensiblem.
async function wegeLesen(z, haelfte) {
  const { page, werte, personName } = z;
  if (haelfte === 'fest') {
    const situation = await page.evaluate(() => Object.keys(window.__vdOeffentlich.SITUATION_BY_ID || {})[0] || null);
    const wege = [
      ['voll-depot-pdf', () => window.__vdOeffentlich.flowVollDepotPdf({ zweck: 'aufbewahren' }), null, 'pdf', false],
      ['voll-depot-pdf-mit-sensiblem', () => window.__vdOeffentlich.flowVollDepotPdf({ sensibel: true, zweck: 'aufbewahren' }), null, 'pdf', true],
      ['notfallkarte-pdf', () => window.__vdOeffentlich.flowCardPdf({ zweck: 'aufbewahren' }), null, 'pdf', false],
      ['situation-pdf', (id) => window.__vdOeffentlich.flowSituationPdf(id, { zweck: 'aufbewahren' }), situation, 'pdf', false],
      ['zusammenstellung', (a) => window.__vdOeffentlich.flowZusammenstellungHerausgeben(a.k, 'Klick'), { k: ['identity.givenName'] }, 'pdf|json', false],
      ['anlass', (id) => window.__vdOeffentlich.flowAnlassExport(id), situation, 'pdf|json', false],
      ['fhir', () => window.__vdOeffentlich.flowSummaryExport('fhir-ips'), null, 'json', false],
      ['erbschein-xml', () => window.__vdOeffentlich.flowExtractXml(), null, 'xml', false],
    ];
    // Sensibles wird ohne Freigabe zurückgehalten (Opt-in); der Verlust-Abgleich läuft darum mit Freigabe.
    for (const b of werte) wege.push(['bereich-pdf-' + b.bereich, (id) => window.__vdOeffentlich.flowBereichPdf(id, { sensibel: true, zweck: 'aufbewahren' }), b.bereich, 'pdf', false, b.wert]);
    return wege;
  }
  const formate = await page.evaluate(() => (window.__vdOeffentlich.formatListe('export') || []).map((f) => f.id));
  const wege = [];
  for (const id of formate) wege.push(['format-' + id, (i) => window.__vdOeffentlich.flowFormatExport(i), id, null, false, id === 'vcard-menschen' ? personName : id === 'vcard-identitaet' ? werte[0].wert : null]);
  for (const id of formate) wege.push(['format-mit-sensiblem-' + id, (i) => window.__vdOeffentlich.flowFormatExport(i, { sensibel: true }), id, null, false, id === 'vcard-menschen' ? personName : null]);
  return wege;
}

// Teil 2 und 3: jede Ausgabeart einer Hälfte auslösen und den Fang prüfen.
async function teilAusgaben(z, haelfte, testInfo) {
  test.setTimeout(GRENZE);
  const { page, werte, slug, lauf } = z;
  expect(werte, 'Teil 1 hat keine Werte hinterlassen').toBeTruthy();
  const verluste = [];
  const ausgaben = [];
  await test.step('Ausgaben (' + haelfte + ') auslösen und den Fang prüfen', async () => {
    for (const [name, aufruf, arg, erwartet, alleWerte, einWert] of await wegeLesen(z, haelfte)) {
      const fn = /window\.__vdOeffentlich\.(\w+)/.exec(aufruf.toString())[1];
      if (!(await page.evaluate((n) => typeof window.__vdOeffentlich[n] === 'function', fn))) { ausgaben.push({ name, dateien: [], nicht_ausloesbar: true }); continue; }
      const r = await ausloesen(page, name, aufruf, arg);
      const uebersicht = { name, dateien: r.fang.map((d) => d.name), konsole: r.fehler.length };
      if (r.fang.length === 0) { uebersicht.kein_download = true; ausgaben.push(uebersicht); continue; }
      for (const d of r.fang) {
        let text;
        try { text = artefaktPruefen(d, werte); } catch (e) { verluste.push(name + ': ' + d.name + ' → ' + String(e.message).split('\n')[0].slice(0, 200)); continue; }
        if (name === 'voll-depot-pdf') lauf.ohneFreigabe = text;
        if (alleWerte) for (const w of werte) if (!text.includes(ohneLeer(w.wert))) verluste.push(name + ': ' + d.name + ' ohne ' + w.wert + ' (' + w.bereich + ')');
        if (einWert && !text.includes(ohneLeer(einWert))) verluste.push(name + ' ohne ' + einWert);
      }
      ausgaben.push(uebersicht);
    }
  });
  lauf.ausgaben.push(...ausgaben);
  testInfo.attach('ausgaben-' + slug + '-' + haelfte + '.json', { body: JSON.stringify(ausgaben, null, 1), contentType: 'application/json' });
  console.log('AUSGABEN ' + slug + ' ' + haelfte + ' ' + JSON.stringify(ausgaben.map((a) => a.name + ':' + (a.nicht_ausloesbar ? 'n/a' : a.kein_download ? '—' : a.dateien.join('+') + (a.konsole ? '!' + a.konsole : '')))));
  expect.soft(verluste, 'Werte gingen in einer Ausgabe verloren').toEqual([]);
}

// Teil 4: die gesicherte Datei in der Lese-App, Sprachumschalter, axe; am Ende die Konsolenfehler des ganzen Wegs.
async function teilLeseApp(z, browser) {
  test.setTimeout(GRENZE);
  const { slug, werte, lauf } = z;
  expect(lauf.datei, 'Teil 1 hat keine Datei hinterlassen').toBeTruthy();
  await test.step('Lese-App: Datei öffnen, Werte sichtbar, Sprachumschalter, axe', async () => {
    const ctx = await browser.newContext({ locale: slug.endsWith('-en') ? 'en-GB' : 'de-DE' });
    const seite = await ctx.newPage();
    const lf = [];
    seite.on('pageerror', (e) => lf.push('pageerror: ' + e.message));
    await seite.goto(LESE_APP);
    await seite.setInputFiles('#datei-input', lauf.datei);
    await seite.locator('#pw-feld').waitFor();
    await axeHart(seite, slug + ' Lese-App Passwort');
    const sprache = seite.locator('#sprache-en');
    const hatUmschalter = (await sprache.count()) > 0;
    expect.soft(hatUmschalter, 'Lese-App hat keinen DE/EN-Umschalter vor dem Entschlüsseln').toBe(true);
    if (hatUmschalter) {
      const zuerst = await seite.locator('h1').first().innerText();
      await seite.locator(slug.endsWith('-en') ? '#sprache-de' : '#sprache-en').click();
      const danach = await seite.locator('h1').first().innerText();
      expect.soft(danach, 'Sprachwechsel ändert die Überschrift nicht').not.toEqual(zuerst);
      await seite.locator(slug.endsWith('-en') ? '#sprache-en' : '#sprache-de').click();
      expect.soft(await seite.locator('h1').first().innerText(), 'Zurückschalten stellt die Überschrift nicht wieder her').toEqual(zuerst);
    }
    await seite.fill('#pw-feld', PW);
    await seite.locator('#pw-form button[type=submit]').click();
    await seite.waitForTimeout(1500);
    const fehlt = [];
    const unklar = [];
    for (const w of werte) {
      const knopf = seite.locator('[data-sektor="' + w.bereich + '"]').first();
      if (await knopf.count()) await knopf.click();
      await seite.waitForTimeout(150);
      const text = ohneLeer(await seite.locator('body').innerText());
      // Sensibles hält auch das PDF ohne Freigabe zurück; nur was dort steht, MUSS die Lese-App zeigen.
      if (!text.includes(ohneLeer(w.wert)) && (lauf.ohneFreigabe || '').includes(ohneLeer(w.wert))) { fehlt.push(w); }
      else if (!text.includes(ohneLeer(w.wert))) {
        // Zurückgehaltenes heißt „hinterlegt, nur mit Freigabe sichtbar", nicht „nicht hinterlegt".
        if (!/Freigabe|release/.test(await seite.locator('#app').innerText())) unklar.push(w);
      }
    }
    await axeHart(seite, slug + ' Lese-App offen');
    await ctx.close();
    expect.soft(unklar.map((w) => w.bereich + '=' + w.wert), 'zurückgehaltene Werte zeigen in der Lese-App nicht den Freigabe-Satz').toEqual([]);
    expect.soft(fehlt.map((w) => w.bereich + '=' + w.wert), 'in der Lese-App fehlen Werte').toEqual([]);
    expect.soft(lf).toEqual([]);
  });
  expect.soft(z.fehler, 'Konsolenfehler im Bürgerweg: ' + z.fehler.join(' | ')).toEqual([]);
}

test.describe('[Bürgerweg·privat-de]', () => {
  test.describe.configure({ mode: 'serial' });
  const z = zustand('privat-de', KERN_URL_PRIVAT_DE);
  test.beforeAll(async ({ browser }) => { await seiteAuf(z, browser); });
  test.afterAll(async () => { await seiteZu(z); });
  test('[Bürgerweg·privat-de·1] anlegen, füllen, sichern, öffnen', async () => { await teilAnlegen(z); });
  test('[Bürgerweg·privat-de·2] Ausgaben: feste Wege und je Bereich', async ({}, ti) => { await teilAusgaben(z, 'fest', ti); });
  test('[Bürgerweg·privat-de·3] Ausgaben: jedes Format', async ({}, ti) => { await teilAusgaben(z, 'formate', ti); });
  test('[Bürgerweg·privat-de·4] Lese-App, Sprachumschalter, axe', async ({ browser }) => { await teilLeseApp(z, browser); });
});
test.describe('[Bürgerweg·privat-en]', () => {
  test.describe.configure({ mode: 'serial' });
  const z = zustand('privat-en', KERN_URL_PRIVAT_EN);
  test.beforeAll(async ({ browser }) => { await seiteAuf(z, browser); });
  test.afterAll(async () => { await seiteZu(z); });
  test('[Bürgerweg·privat-en·1] anlegen, füllen, sichern, öffnen', async () => { await teilAnlegen(z); });
  test('[Bürgerweg·privat-en·2] Ausgaben: feste Wege und je Bereich', async ({}, ti) => { await teilAusgaben(z, 'fest', ti); });
  test('[Bürgerweg·privat-en·3] Ausgaben: jedes Format', async ({}, ti) => { await teilAusgaben(z, 'formate', ti); });
  test('[Bürgerweg·privat-en·4] Lese-App, Sprachumschalter, axe', async ({ browser }) => { await teilLeseApp(z, browser); });
});
if (require('./helpers').baubar('pro-de')) {
test.describe('[Bürgerweg·pro-de]', () => {
  test.describe.configure({ mode: 'serial' });
  const z = zustand('pro-de', KERN_URL_PRO_DE);
  test.beforeAll(async ({ browser }) => { await seiteAuf(z, browser); });
  test.afterAll(async () => { await seiteZu(z); });
  test('[Bürgerweg·pro-de·1] anlegen, füllen, sichern, öffnen', async () => { await teilAnlegen(z); });
  test('[Bürgerweg·pro-de·2] Ausgaben: feste Wege und je Bereich', async ({}, ti) => { await teilAusgaben(z, 'fest', ti); });
  test('[Bürgerweg·pro-de·3] Ausgaben: jedes Format', async ({}, ti) => { await teilAusgaben(z, 'formate', ti); });
  test('[Bürgerweg·pro-de·4] Lese-App, Sprachumschalter, axe', async ({ browser }) => { await teilLeseApp(z, browser); });
});
}
if (require('./helpers').baubar('pro-en')) {
test.describe('[Bürgerweg·pro-en]', () => {
  test.describe.configure({ mode: 'serial' });
  const z = zustand('pro-en', KERN_URL_PRO_EN);
  test.beforeAll(async ({ browser }) => { await seiteAuf(z, browser); });
  test.afterAll(async () => { await seiteZu(z); });
  test('[Bürgerweg·pro-en·1] anlegen, füllen, sichern, öffnen', async () => { await teilAnlegen(z); });
  test('[Bürgerweg·pro-en·2] Ausgaben: feste Wege und je Bereich', async ({}, ti) => { await teilAusgaben(z, 'fest', ti); });
  test('[Bürgerweg·pro-en·3] Ausgaben: jedes Format', async ({}, ti) => { await teilAusgaben(z, 'formate', ti); });
  test('[Bürgerweg·pro-en·4] Lese-App, Sprachumschalter, axe', async ({ browser }) => { await teilLeseApp(z, browser); });
});
}
