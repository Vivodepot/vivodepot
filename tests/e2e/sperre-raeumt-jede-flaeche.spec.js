'use strict';
/* Befund DOKUMENT-NACH-SPERREN-SICHTBAR (HOCH, 20.12.2026): Nach der Sperre blieb ein offenes Vollbild (Patientenverfügung) mit Name,
   Geburtsdatum und Anschrift über dem Sperrschirm stehen. Das Aufräumen kannte zwei Flächen (#content, Dialog), nicht den Rest.

   Die Probe legt auf jede Fläche außerhalb davon eine eigene Marke, sperrt über jeden Weg und sucht das ganze Dokument ab: Quelltext, Titel und
   Feldwerte. Echt geöffnet werden Dokument, Hilfe, Blatt und Suche. Gepflanzt werden Meldung, Ansage, Band, Kopfleiste, ein Attribut am festen
   Gerüst und eine Fläche, die der Kern nicht kennt: Sie hält fest, dass eine Regel räumt und keine Liste von Namen.
   VORLESEN-NACH-SPERRE (HOCH): Die Stimme las nach der Sperre weiter. Gemessen an einer Attrappe der Sprachausgabe.
   Danach steht der Sperrschirm vorn, und nach dem Wiedereintritt ist die Kopfleiste dieselbe wie vorher.

   Rot ohne den Aufruf von _startGeruestHerstellen in _eingangsschirmDomAufraeumen. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const { ladeKern } = require('../load-kern.js');
const { leseAppHtml } = require('../produkt-html-erzeugen.js');
const { oeffneApp, depotAnlegen, oeffneSektor, setzeFeld, einmalDialogeSchliessen, KERN_URL } = require('./helpers');

const PW = 'sperre-flaechen-pw-2026';
const NACHNAME = 'Sperrqq7Nachname';
const MARKEN = {
  ansicht: 'SPERRMARKE-ANSICHT', suche: 'SPERRMARKE-SUCHE', meldung: 'SPERRMARKE-MELDUNG', ansage: 'SPERRMARKE-ANSAGE', band: 'SPERRMARKE-BAND',
  kopfleiste: 'SPERRMARKE-KOPFLEISTE', seitenleiste: 'SPERRMARKE-SEITENLEISTE', attribut: 'SPERRMARKE-ATTRIBUT', festesFeld: 'SPERRMARKE-FESTES-FELD',
  unbekannteFlaeche: 'SPERRMARKE-UNBEKANNT', druckrahmen: 'SPERRMARKE-DRUCKRAHMEN', name: NACHNAME,
};

/* Vor dem Start: eine Attrappe der Sprachausgabe und zwei Felder im festen Gerüst (heute hat es keine; Eingetipptes steht nicht im Attribut). */
async function vorbereiten(page, url = KERN_URL) {
  await page.addInitScript(() => {
    window.close = () => {};
    const stimme = { speaking: false, getVoices: () => [{ lang: 'de-DE', name: 'Probe', localService: true }], speak() { this.speaking = true; },
      cancel() { this.speaking = false; }, addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: stimme });
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    new MutationObserver((_, waechter) => {
      const wirt = document.getElementById('toast-host');
      if (!wirt) return;
      waechter.disconnect();
      for (const [id, type] of [['probe-feld', 'text'], ['probe-haken', 'checkbox']]) {
        const el = document.createElement('input'); el.id = id; el.type = type; wirt.before(el);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await oeffneApp(page, { url });
}
const spricht = (page) => page.evaluate(() => window.speechSynthesis.speaking);

async function reste(page) {
  return page.evaluate((marken) => {
    const werte = [];
    document.querySelectorAll('input, textarea').forEach((el) => { if (el.value) werte.push(el.value); });
    const alles = document.documentElement.outerHTML + '\n' + document.title + '\n' + werte.join('\n');
    const r = Object.keys(marken).filter((k) => alles.includes(marken[k]));
    for (const id of ['pv-dok-overlay', 'hilfe-overlay', 'notfallblatt-overlay']) if (document.getElementById(id)) r.push('#' + id);
    const haken = document.getElementById('probe-haken');
    if (haken && haken.checked) r.push('#probe-haken');
    return r.sort();
  }, MARKEN);
}

async function flaechenFuellen(page) {
  await oeffneSektor(page, 'identity');
  await setzeFeld(page, 'street', MARKEN.ansicht);
  await page.evaluate((m) => {
    const V = window.__vdOeffentlich;
    const s = V.ankerDaten().sektoren;
    s.identity = Object.assign({}, s.identity, { givenName: 'Maria', familyName: m.name, birthDate: '1958-03-14' });
    s.advanceCare = Object.assign({}, s.advanceCare, { applicableSituations: ['sterbeprozess'] });
    V.markiereGespeichert();   // die Frist sperrt nie bei offener Änderung
    document.getElementById('probe-feld').value = m.festesFeld;
    document.getElementById('probe-haken').checked = true;
    document.getElementById('tb-vorlesen').click();
    const suche = document.getElementById('suche-eingabe'); suche.value = m.suche;
    const neu = (text) => { const el = document.createElement('div'); el.textContent = text; return el; };
    document.getElementById('toast-host').appendChild(neu(m.meldung));
    document.getElementById('autosave-live').textContent = m.ansage;
    document.getElementById('stale-band').textContent = m.band;
    document.querySelector('.topbar').appendChild(neu(m.kopfleiste));
    document.getElementById('sidebar').appendChild(neu(m.seitenleiste));
    document.getElementById('tb-depot-pille').setAttribute('title', m.attribut);
    document.body.appendChild(neu(m.unbekannteFlaeche));
    const rahmen = document.createElement('iframe'); rahmen.title = m.druckrahmen; document.body.appendChild(rahmen);
    V.dokumentOeffnen('patientenverfuegung');
    document.getElementById('pv-dok-overlay').appendChild(neu(m.name));   // unabhängig davon, ob die Vorlage den Namen druckt
    V.notfallblattOeffnen();
  }, MARKEN);
  await page.evaluate(() => document.querySelector('[data-hilfe]').click());
}

const WEGE = {
  'Frist im Hintergrund abgelaufen': async (page) => {
    await page.clock.install();
    await page.evaluate(() => window.__vdOeffentlich._hintergrundBeginnen());
    await page.clock.fastForward('31:00');
  },
  'Seite wird verlassen (pagehide)': (page) => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))),
  'Schließen-Knopf': (page) => page.evaluate(() => {
    document.getElementById('tb-schliessen').click();
    const trotzdem = document.getElementById('m-dritt'); if (trotzdem) trotzdem.click();
  }),
  'Wortmarke zur Startseite': (page) => page.evaluate(() => {
    document.getElementById('tb-marke').click();
    const trotzdem = document.getElementById('m-dritt'); if (trotzdem) trotzdem.click();
  }),
};

for (const [weg, sperren] of Object.entries(WEGE)) {
  test('[Sperre·Flächen] ' + weg + ': keine Fläche trägt noch eine Angabe, der Sperrschirm ist vorn', async ({ page }) => {
    await vorbereiten(page);
    await depotAnlegen(page, { pw: PW });
    await flaechenFuellen(page);
    const vorher = await reste(page);
    expect(vorher, 'Aufbau: jede Fläche trägt vor der Sperre ihre Marke').toEqual(
      [...Object.keys(MARKEN), '#pv-dok-overlay', '#hilfe-overlay', '#notfallblatt-overlay', '#probe-haken'].sort());
    expect(await spricht(page), 'Aufbau: die Stimme liest').toBe(true);

    await sperren(page);
    await expect(page.locator('#overlay-titel')).toBeVisible();
    expect(await reste(page), 'nach der Sperre').toEqual([]);
    expect(await spricht(page), 'die Stimme schweigt').toBe(false);
    const vorn = await page.evaluate(() => {
      const r = document.getElementById('overlay-titel').getBoundingClientRect();
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!(e && e.closest('#overlay'));
    });
    expect(vorn, 'der Sperrschirm liegt vorn').toBe(true);
  });
}

test('[Sperre·Marke] ein Partnerprodukt behält Logo und Namen in der Kopfzeile', async ({ page }, testInfo) => {
  const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const partner = { modulTyp: 'branding', moduleVersion: 1, herkunft: 'partner-probe', name: 'Probebank Musterort',
    domain: 'probebank.example', farbePrimaer: '#1b3a5c', logo: LOGO, modell: 'white-label' };
  // Die Marke steht wie beim Bau in der Bau-Region; ohne CSP-Zeile, deren Prüfsummen nur für den unveränderten Kern gelten.
  const region = /(AB_WERK_BRANDING_PRODUKT:BEGIN \*\/)[\s\S]*?(\/\* AB_WERK_BRANDING_PRODUKT:END)/;
  const html = fs.readFileSync(fileURLToPath(KERN_URL), 'utf8');
  if (!region.test(html)) throw new Error('Bau-Region nicht gefunden');
  const body = html.replace(region, (_, vor, nach) => vor + '\nconst AB_WERK_BRANDING_PRODUKT = ' + JSON.stringify(partner) + ';\n' + nach)
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  const datei = testInfo.outputPath('partner.html');
  fs.writeFileSync(datei, body);
  await vorbereiten(page, pathToFileURL(datei).href);
  await depotAnlegen(page, { pw: PW });
  const marke = () => page.evaluate(() => [document.querySelector('.logo-wort').textContent, document.querySelectorAll('.logo-mark img').length,
    document.querySelectorAll('.logo-mark svg').length]);
  expect(await marke(), 'Aufbau: die Partnermarke steht').toEqual(['Probebank Musterort', 1, 0]);
  await WEGE['Frist im Hintergrund abgelaufen'](page);
  await expect(page.locator('#overlay-titel')).toBeVisible();
  expect(await marke()).toEqual(['Probebank Musterort', 1, 0]);
});

test('[Sperre·Fehler] scheitert das Räumen an einem Element, fallen die übrigen Flächen trotzdem', async ({ page }) => {
  await vorbereiten(page);
  await depotAnlegen(page, { pw: PW });
  await flaechenFuellen(page);
  await page.evaluate(() => {
    Object.defineProperty(document.getElementById('tb-marke'), 'childNodes', { get() { throw new Error('Probe'); } });
  });
  await WEGE['Frist im Hintergrund abgelaufen'](page);
  await expect(page.locator('#overlay-titel')).toBeVisible();
  expect(await reste(page)).toEqual([]);
});

test('[Sperre·Ansage] eine Ansage, die beim Sperren noch aussteht, kommt nicht mehr', async ({ page }) => {
  await vorbereiten(page);
  await depotAnlegen(page, { pw: PW });
  await oeffneSektor(page, 'health');
  const ansage = () => page.evaluate(() => document.getElementById('autosave-live').textContent);
  await page.locator('[data-edit="bloodType"]').selectOption('A+');
  await expect.poll(ansage, { message: 'Aufbau: ohne Sperre kommt die Ansage' }).not.toBe('');
  const stand = await page.evaluate(() => {
    const V = window.__vdOeffentlich;
    const feld = document.querySelector('[data-edit="bloodType"]');
    document.getElementById('autosave-live').textContent = '';
    feld.value = 'B+'; feld.dispatchEvent(new Event('change', { bubbles: true }));
    V.markiereGespeichert(); V._hintergrundWipeVielleicht();
    return !!document.getElementById('co-pw');
  });
  expect(stand, 'gesperrt, bevor die Ansage fällig ist').toBe(true);
  await page.waitForTimeout(900);   // die Ansage ist um 600 ms entprellt
  expect(await ansage()).toBe('');
});

test('[Sperre·Vorschau] gefüllte Vorschau: Abbrechen behält die Eingabe, Verlassen schließt Vollbild und Stimme', async ({ page }) => {
  await vorbereiten(page);
  await page.click('#w-anfangen');
  await page.waitForSelector('#app.an', { state: 'attached' });
  await page.evaluate((m) => {
    const d = window.__vdOeffentlich.ankerDaten();
    delete d._beispiel; d.sektoren = Object.fromEntries(Object.keys(d.sektoren || {}).map((k) => [k, {}]));
    d.sektoren.identity = { street: m };
    document.querySelector('[data-hilfe]').click();
    document.getElementById('tb-marke').click();
  }, MARKEN.ansicht);
  await page.click('#m-abbr');
  expect(await page.evaluate(() => JSON.stringify(window.__vdOeffentlich.ankerDaten())), 'die Eingabe bleibt').toContain(MARKEN.ansicht);
  await page.evaluate(() => {
    document.getElementById('tb-marke').click();
    window.speechSynthesis.speak({});   // Stimme nach der Rückfrage, sonst hielte schon die Wortmarke sie an
    document.getElementById('m-zweit').click();
  });
  await expect(page.locator('#w-anlegen')).toBeVisible();
  expect(await reste(page)).toEqual([]);
  expect(await spricht(page)).toBe(false);
});

for (const breite of [1280, 390]) {
  test('[Sperre·Wiedereintritt] ' + breite + ' px: nach dem Entsperren steht die Anwendung wie vorher', async ({ page }) => {
    await page.setViewportSize({ width: breite, height: 800 });
    await oeffneApp(page);
    await depotAnlegen(page, { pw: PW });
    const bild = () => page.evaluate(() => {
      const t = (w) => { const e = document.querySelector(w); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; };
      const namen = Array.from(document.querySelectorAll('.topbar button, .bottom-tabs button, #sidebar button'))
        .filter((b) => b.getClientRects().length).map((b) => (b.id || '') + '|' + (b.getAttribute('aria-label') || b.textContent.trim()));
      return { kopf: t('.topbar'), tabs: t('#bottom-tabs'), seite: t('#sidebar'), namen, kinder: Array.from(document.body.children).map((e) => e.tagName + '#' + e.id) };
    });
    const eintreten = async () => {
      await page.fill('#co-pw', PW);
      await page.click('#w-oeffnen');
      await page.waitForSelector('#app.an', { state: 'attached' });
      await einmalDialogeSchliessen(page);
    };
    // Zweimal: die zweite Sperre trifft Elemente, die erst nach der ersten entstanden sind.
    await einmalDialogeSchliessen(page);
    const vorher = await bild();
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => { window.__vdOeffentlich.markiereGespeichert(); window.__vdOeffentlich._hintergrundWipeVielleicht(); });
      await eintreten();
      expect(await bild(), 'Durchgang ' + (i + 1)).toEqual(vorher);
    }
    // Die Kopfleiste ist nicht nur da, sie arbeitet.
    if (breite === 1280) {
      await page.click('#tb-depot-pille');
      await expect(page.locator('#tb-depot-menue-verwaltung')).toBeVisible();
    } else {
      await page.click('#bt-bereiche');
      await expect(page.locator('html')).toHaveClass(/menue-auf/);
    }
  });
}

/* Die Lese-App baut ihre ganze Ansicht in #app und ersetzt sie beim Schließen. Gemessen mit offener Hilfe und stehendem Druckrahmen. */
test('[Sperre·Lese-App] nach „Schließen“ steht keine Angabe mehr im Dokument, auch nicht aus Hilfe und Druckrahmen', async ({ page }) => {
  const geschrieben = [];
  const { V } = ladeKern({
    Blob: function (teile) { this.text = String((teile && teile[0]) || ''); },
    showSaveFilePicker: async () => ({ name: 'b.vivodepot', createWritable: async () => ({ write: async (b) => { geschrieben.push(b.text); }, close: async () => {} }) }),
  });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  V.sektorFeldSetzen('identity', 'familyName', NACHNAME);
  await V.depotHerunterladen();
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'sperre-lese-'));
  try {
    const datei = path.join(ordner, 'depot.vivodepot');
    fs.writeFileSync(datei, geschrieben[geschrieben.length - 1], 'utf8');
    await page.goto('file://' + leseAppHtml('privat-de'));
    await page.evaluate(() => { window.print = () => {}; });   // ohne Druckdialog bleibt der Rahmen stehen
    await page.locator('#datei-input').setInputFiles(datei);
    await page.locator('#pw-feld').fill(PW);
    await page.locator('#pw-form').evaluate((f) => f.requestSubmit());
    await expect(page.locator('#content')).toContainText(NACHNAME, { timeout: 15000 });
    await page.click('#btn-drucken');
    await expect(page.locator('#druck-inhalt')).toHaveCount(1);
    await page.click('#btn-hilfe');
    await expect(page.locator('#hilfe-ansicht')).toBeVisible();
    expect(await reste(page), 'Aufbau').toEqual(['name']);
    await page.click('#btn-schliessen');
    await expect(page.locator('#btn-neu')).toBeVisible();
    expect(await reste(page), 'nach dem Schließen').toEqual([]);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
