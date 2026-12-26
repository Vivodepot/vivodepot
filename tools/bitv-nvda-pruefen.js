'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   BITV-Prüfung mit NVDA: Was sagt ein Screenreader an, wenn man mit Tab durch Kern und Lese-App geht? (05.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die axe-Scans der E2E-Reisen lesen das DOM. Ob NVDA zu jedem Bedienelement einen Namen spricht, sehen sie nicht.
   Dieses Werkzeug startet NVDA über guidepup, geht die Prüfwege (WEGE) in Chromium mit der Tastatur ab und schreibt jede
   Ansage mit: Eingang, Anlegen, ein Bereich, eine Fehlermeldung, ein Situationsblatt, ein Fenster, in der Lese-App Eingang,
   Einfügen und eine geöffnete Datei. Ein Prüfweg nennt, was angesagt werden muss (`erwartet`); fehlt es, ist das ein Befund. Eine Ansage, die nur aus Rollen- und Zustandswörtern besteht („button“, „link“,
   „Schalter, nicht gedrückt“), hat keinen Namen. Das ist ein Befund nach BITV 2.0 / EN 301 549, 9.4.1.2 (Name, Rolle, Wert).

   Aufrufe:
     node tools/bitv-nvda-pruefen.js [--ziel <ordner>] [--stand <commit>] [--gegenprobe]
         Nur auf Windows mit NVDA (über `npx @guidepup/setup setup --ci` eingerichtet). Schreibt
         <ziel>/nvda-mitschrift.json und <ziel>/nvda-bericht.pdf. Exit 1 bei einem Befund.
         --gegenprobe baut vor dem Lauf in eine Kopie der Lese-App einen Schalter ohne Namen ein. Der Lauf muss dann rot
         enden; endet er grün, erkennt die Prüfung den Fehler nicht, und das ist ebenfalls Exit 1.
     node tools/bitv-nvda-pruefen.js --ohne-nvda [--ziel <ordner>]
         Geht dieselben Prüfwege ohne NVDA, auf jedem System: statt der Ansage steht der Name aus dem DOM in der Mitschrift.
         Zeigt nur, dass die Wege begehbar sind; über den Screenreader sagt dieser Lauf nichts.
     node tools/bitv-nvda-pruefen.js --mitschrift <datei.json>
         Wertet eine vorhandene Mitschrift aus, auf jedem System. Ohne Argument auf einem anderen System als Windows
         endet es mit Exit 2 und dem Hinweis auf --mitschrift; die Auswertung prüft tests/bitv-nvda-ansage.test.js.

   Stufe: Release. Der Workflow bitv-nvda.yml startet es von Hand, einmal je Release am Zugkopf.
   Auswertung und Prüfwege: tools/lib/bitv-nvda-auswertung.js, ohne Fremdmodul. Probe: tests/bitv-nvda-ansage.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mitSperre } = require('./lib/netz-sperre.js');
const { ansageOhneNamen, auswerten, gegenprobeKopie, WEGE, MAX_TABS } = require('./lib/bitv-nvda-auswertung.js');

const REPO = path.join(__dirname, '..');
const PASSWORT = 'nvda-pruefung-2026';

// Name des Elements mit Fokus, als Ersatz für die Ansage beim Lauf ohne NVDA; gemeldete Texte kommen aus den Live-Bereichen.
const FOKUS_NAME = () => {
  const e = document.activeElement;
  if (!e || e === document.body) return 'Seite';
  const ids = (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map((i) => document.getElementById(i)).filter(Boolean);
  const name = e.getAttribute('aria-label') || ids.map((x) => x.textContent).join(' ') || [...(e.labels || [])].map((l) => l.textContent).join(' ')
    || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? e.title : (e.innerText || e.textContent || e.title)) || '';
  return (name.replace(/\s+/g, ' ').trim().slice(0, 120) + '  ' + (e.getAttribute('role') || { A: 'link', BUTTON: 'button' }[e.tagName] || 'edit')).trim();
};
function leserOhneNvda() {
  let page = null, protokoll = [];
  return {
    name: 'ohne NVDA', seite: (p) => { page = p; }, start: async () => {}, stop: async () => {},
    clearSpokenPhraseLog: async () => { protokoll = []; },
    press: async (taste) => {
      await page.keyboard.press(taste);
      protokoll.push(await page.evaluate(FOKUS_NAME));
      protokoll.push(...await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((e) => e.textContent.trim()).filter(Boolean)));
    },
    lastSpokenPhrase: async () => page.evaluate(FOKUS_NAME),
    spokenPhraseLog: async () => protokoll.slice(),
  };
}

function berichtHtml(mitschrift, befunde) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const zeilen = (mitschrift.seiten || []).map((s) => '<h2>' + esc(s.id) + '</h2><ol>' +
    (s.ansagen || []).map((a) => '<li' + (ansageOhneNamen(a) ? ' style="color:#a00;font-weight:bold"' : '') + '>' + esc(a) + '</li>').join('') +
    '</ol>').join('');
  return '<!doctype html><html lang="de"><meta charset="utf-8"><title>NVDA-Prüfung</title>' +
    '<body style="font-family:sans-serif;font-size:11pt"><h1>NVDA-Prüfung: Name, Rolle, Wert (EN 301 549, 9.4.1.2)</h1>' +
    '<p>Stand ' + esc(mitschrift.stand || '') + ', ' + esc(mitschrift.zeit || '') + '. Gelesen mit: ' + esc(mitschrift.leser || '') +
    '. Befunde: ' + befunde.length + '.</p>' + zeilen + '</body></html>';
}

// Geht einen Prüfweg: Zustand herstellen, Tasten drücken, jede Ansage mitschreiben. Ein Weg, der abbricht, steht als Fehler in der Mitschrift.
async function wegMitschreiben(leser, page, weg) {
  const eintrag = { id: weg.id, ansagen: [] };
  try {
    if (leser.seite) leser.seite(page);
    if (weg.vor) await weg.vor(page);
    await page.bringToFront();
    await page.waitForTimeout(1500);
    await leser.clearSpokenPhraseLog();
    for (const taste of weg.tasten) { await leser.press(taste); eintrag.ansagen.push(await leser.lastSpokenPhrase()); }
    await page.waitForTimeout(700);
    eintrag.protokoll = await leser.spokenPhraseLog();
    if (weg.erwartet) eintrag.erwartet = await weg.erwartet(page);
  } catch (e) { eintrag.fehler = String((e && e.message) || e).split('\n')[0]; }
  return eintrag;
}

async function lauf({ ziel, gegenprobe, stand, ohneNvda }) {
  const leser = ohneNvda ? leserOhneNvda() : require('@guidepup/guidepup').nvda;
  const { chromium } = require('playwright');
  // Die Bausteine der Reisen: gebackenes Produkt, Depot anlegen, Datei sichern und in der Lese-App öffnen.
  const reise = require('../tests/e2e-cross/support/helpers.js');
  fs.mkdirSync(ziel, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nvda-'));
  const leseUrl = gegenprobe ? pathToFileURL(gegenprobeKopie(require('./lib/lese-fertigen.js').leseGefertigtPfad(), path.join(tmp, 'vivodepot-lesen.html'))).href : undefined;
  const beginn = Date.now();
  const mitschrift = { stand: stand || '', zeit: new Date().toISOString(), leser: leser.name || 'NVDA', gegenprobe: !!gegenprobe, seiten: [] };
  await leser.start();
  const browser = await chromium.launch(mitSperre({ headless: !!ohneNvda }));
  try {
    const kontext = await browser.newContext({ acceptDownloads: true });
    const depotSeite = await kontext.newPage();
    await reise.kern.oeffnen(depotSeite);
    await reise.kern.depotAnlegen(depotSeite, { name: 'Maria Mustermann', pw: PASSWORT });
    const datei = await reise.kern.speichernNachTmp(depotSeite, tmp);
    for (const weg of WEGE) {
      if (weg.depot) { mitschrift.seiten.push(await wegMitschreiben(leser, depotSeite, weg)); continue; }
      const eigener = await browser.newContext();
      const page = await eigener.newPage();
      if (weg.seite === 'kern') await reise.kern.oeffnen(page);
      else if (leseUrl) await page.goto(leseUrl);
      else await reise.lesen.oeffnen(page);
      if (weg.datei) await reise.lesen.dateiOeffnen(page, datei, PASSWORT);
      mitschrift.seiten.push(await wegMitschreiben(leser, page, weg));
      await eigener.close();
    }
  } finally {
    await browser.close();
    await leser.stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  mitschrift.dauerSekunden = Math.round((Date.now() - beginn) / 1000);
  const befunde = auswerten(mitschrift);
  mitschrift.befunde = befunde;
  fs.writeFileSync(path.join(ziel, 'nvda-mitschrift.json'), JSON.stringify(mitschrift, null, 2) + '\n');
  const pdfBrowser = await chromium.launch(mitSperre());
  try {
    const p = await pdfBrowser.newPage();
    await p.setContent(berichtHtml(mitschrift, befunde));
    await p.pdf({ path: path.join(ziel, 'nvda-bericht.pdf'), format: 'A4' });
  } finally { await pdfBrowser.close(); }
  return { befunde, dauer: mitschrift.dauerSekunden };
}

async function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const datei = arg('--mitschrift');
  const ohneNvda = argv.includes('--ohne-nvda');
  if (!datei && !ohneNvda && process.platform !== 'win32') {
    console.error('bitv-nvda: der Lauf braucht Windows und NVDA; auf diesem System nur --ohne-nvda oder --mitschrift <datei.json>');
    return 2;
  }
  if (datei) {
    const befunde = auswerten(JSON.parse(fs.readFileSync(datei, 'utf8')));
    for (const b of befunde) console.log('✖ ' + b.seite + ' Tab ' + b.tab + ': „' + b.ansage + '“ ohne Namen');
    console.log('bitv-nvda: ' + befunde.length + ' Befund(e) in ' + datei);
    return befunde.length ? 1 : 0;
  }
  const gegenprobe = argv.includes('--gegenprobe');
  const { befunde, dauer } = await lauf({ ziel: arg('--ziel') || 'bitv-nvda', gegenprobe, ohneNvda, stand: arg('--stand') });
  for (const b of befunde) console.log('✖ ' + b.seite + ' Tab ' + b.tab + ': „' + b.ansage + '“ ohne Namen');
  console.log('bitv-nvda: ' + befunde.length + ' Befund(e), Dauer ' + dauer + ' s' + (gegenprobe ? ' (Gegenprobe)' : ''));
  if (gegenprobe) return befunde.some((b) => b.seite === 'lese-app' && b.tab > 0) ? 1 : 2;
  return befunde.length ? 1 : 0;
}

module.exports = { ansageOhneNamen, auswerten, gegenprobeKopie, WEGE, MAX_TABS };

if (require.main === module) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 3; });
}
