'use strict';
/* Auswertung der NVDA-Prüfung, ohne Fremdmodul: die Prüfwege, die Wörter für Rolle und Zustand, die Auswertung einer
   Mitschrift und die Kopie der Lese-App für die Gegenprobe. Der Lauf mit NVDA und Chromium steht in tools/bitv-nvda-pruefen.js;
   die Probe tests/bitv-nvda-ansage.test.js lädt nur diese Datei und erreicht so kein Modul außerhalb von node-core und Repo. */
const fs = require('node:fs');

const MAX_TABS = 80;

const tabs = (n) => Array(n).fill('Tab');
const V = (page, f, x) => page.evaluate(([name, wert]) => window.__vdOeffentlich[name](wert), [f, x]);
const gruppenOeffnen = (page) => page.evaluate(() => {
  document.querySelectorAll('#content details').forEach((d) => { d.open = true; });
  document.querySelectorAll('#content .bereich-detail > .sektion, #content .feldgruppen-karte').forEach((e) => e.setAttribute('data-rubrik-offen', ''));
});

/* Die Prüfwege. `vor` bringt die Seite in den Zustand, `tasten` drückt der Screenreader, `erwartet` liefert danach Texte, die
   angesagt worden sein müssen. Wege mit `depot` teilen sich eine Seite mit einem angelegten Depot; die Feldkennungen gibt es in
   jedem Rezept, das Situationsblatt ist das erste mit einer anklickbaren Feldzeile. */
const WEGE = [
  { id: 'kern', seite: 'kern', tasten: tabs(MAX_TABS) },
  { id: 'kern-bereich', seite: 'kern', depot: true, tasten: tabs(50),
    vor: async (page) => { await V(page, 'oeffneSektor', 'identity'); await gruppenOeffnen(page); } },
  { id: 'kern-fehlermeldung', seite: 'kern', depot: true, tasten: ['Tab'],
    vor: async (page) => {
      await V(page, 'oeffneSektor', 'identity'); await gruppenOeffnen(page);
      const datum = page.locator('.datum-dreifeld', { has: page.locator('[data-edit="birthDate"]') }).first();
      for (const [teil, wert] of [['t', '31'], ['m', '02'], ['j', '1965']]) await datum.locator('[data-datum-teil="' + teil + '"]').fill(wert);
    },
    erwartet: (page) => page.evaluate(() => {
      const f = document.querySelector('#content [aria-invalid="true"]');
      const m = f && document.getElementById((f.getAttribute('aria-describedby') || '').split(/\s+/).pop());
      return [m && m.textContent.trim() ? m.textContent.trim() : 'Fehlermeldung am Geburtsdatum (auf der Seite nicht gefunden)'];
    }) },
  { id: 'kern-situation', seite: 'kern', depot: true, tasten: ['Shift+Tab', 'Tab', 'Enter'],
    vor: async (page) => {
      for (const id of await page.evaluate(() => window.__vdOeffentlich.SITUATIONEN.map((s) => s.id))) {
        await V(page, 'oeffneSituation', id);
        const zeile = page.locator('.klick-durch[data-klick-feld]').first();
        if (await zeile.count()) { await zeile.focus(); return; }
      }
      throw new Error('kein Situationsblatt mit anklickbarer Feldzeile');
    },
    // Die Eingabetaste führt in den Bereich; angesagt sein muss das Feld, in dem der Fokus dann steht.
    erwartet: async (page) => [await page.evaluate(() => {
      const e = document.activeElement, feld = e && e.closest('[data-feld],[data-feld-liste]');
      if (!feld) return 'Feld im Bereich nach der Eingabetaste (Fokus steht nicht in einem Feld)';
      return ((e.labels && e.labels[0] && e.labels[0].textContent) || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim() || 'Name des Felds nach der Eingabetaste';
    })] },
  { id: 'kern-fenster', seite: 'kern', depot: true, tasten: [...tabs(15), 'Escape'],
    vor: async (page) => { await V(page, 'flowEinstellungen'); await page.waitForSelector('#modal-rueck.an'); } },
  { id: 'lese-app', seite: 'lesen', tasten: tabs(MAX_TABS) },
  { id: 'lese-app-einfuegen', seite: 'lesen', tasten: tabs(6),
    vor: async (page) => { await page.click('#weg-einfuegen'); await page.waitForSelector('#qr-text'); },
    erwartet: (page) => page.evaluate(() => [document.querySelector('h1').textContent.trim()]) },
  { id: 'lese-app-datei', seite: 'lesen', datei: true, tasten: tabs(40),
    vor: async (page) => { await page.locator('[data-sektor]').first().click(); await page.waitForSelector('#content .bereich-kopf'); } },
];

// Wörter, die NVDA für Rolle und Zustand spricht (Englisch und Deutsch). Was danach übrig bleibt, ist der Name.
const ROLLEN_UND_ZUSTAENDE = [
  'button', 'toggle button', 'menu button', 'link', 'visited link', 'same page link', 'edit', 'multi line', 'check box',
  'radio button', 'combo box', 'list box', 'tab', 'menu item', 'clickable', 'graphic', 'unlabeled', 'heading', 'level',
  'checked', 'not checked', 'pressed', 'not pressed', 'collapsed', 'expanded', 'selected', 'not selected', 'required',
  'invalid entry', 'blank', 'has auto complete', 'unavailable', 'read only', 'focused', 'out of', 'of',
  'schalter', 'umschalter', 'menüschalter', 'link', 'besuchter link', 'eingabefeld', 'mehrzeilig', 'kontrollkästchen',
  'auswahlschalter', 'kombinationsfeld', 'liste', 'register', 'menüeintrag', 'anklickbar', 'grafik', 'unbeschriftet',
  'überschrift', 'ebene', 'aktiviert', 'nicht aktiviert', 'gedrückt', 'nicht gedrückt', 'reduziert', 'erweitert',
  'ausgewählt', 'nicht ausgewählt', 'erforderlich', 'ungültige eingabe', 'leer', 'nicht verfügbar', 'schreibgeschützt',
];
const MUSTER = new RegExp('(?<!\\p{L})(' + ROLLEN_UND_ZUSTAENDE.slice().sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')(?!\\p{L})', 'giu');

// Eine Ansage ohne Namen: nach Abzug aller Rollen-, Zustands- und Zahlwörter bleibt nichts Lesbares übrig.
function ansageOhneNamen(ansage) {
  const rest = String(ansage || '').toLowerCase().replace(MUSTER, ' ').replace(/[\d\s,.;:()\-–]+/g, '');
  return rest.length === 0;
}

const glatt = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();

// Wertet eine Mitschrift { seiten: [{ id, ansagen, protokoll?, erwartet?, fehler? }] } aus. Liefert die Befunde je Prüfweg und Stelle.
function auswerten(mitschrift) {
  const befunde = [];
  for (const seite of mitschrift.seiten || []) {
    (seite.ansagen || []).forEach((a, i) => {
      if (ansageOhneNamen(a)) befunde.push({ seite: seite.id, tab: i + 1, ansage: a });
    });
    const gesagt = glatt([...(seite.ansagen || []), ...(seite.protokoll || [])].join(' '));
    for (const e of seite.erwartet || []) if (!gesagt.includes(glatt(e))) befunde.push({ seite: seite.id, tab: 0, ansage: '(nicht angesagt: „' + e + '“)' });
    if (seite.fehler) befunde.push({ seite: seite.id, tab: 0, ansage: '(Prüfweg nicht begehbar: ' + seite.fehler + ')' });
  }
  const leer = (mitschrift.seiten || []).filter((s) => !(s.ansagen || []).some((a) => String(a).trim()));
  for (const s of leer) befunde.push({ seite: s.id, tab: 0, ansage: '(keine einzige Ansage mitgeschrieben)' });
  return befunde;
}

// Eine Kopie der Lese-App mit einem Schalter ohne Namen direkt hinter <body>.
function gegenprobeKopie(quelle, ziel) {
  const html = fs.readFileSync(quelle, 'utf8');
  const neu = html.replace(/<body([^>]*)>/i, '<body$1><button type="button" data-gegenprobe="ohne-namen"></button>');
  if (neu === html) throw new Error('Gegenprobe: kein <body> in ' + quelle);
  fs.writeFileSync(ziel, neu);
  return ziel;
}

module.exports = { ansageOhneNamen, auswerten, gegenprobeKopie, WEGE, MAX_TABS };
