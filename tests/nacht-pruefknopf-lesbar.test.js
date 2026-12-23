'use strict';
/* Jeder Knopf im Kern trägt eine Form.
   Ein <button> ohne Knopfvorlage und ohne eigene Regel im Erscheinungsbild fällt auf die
   Grundfläche des Browsers zurück. Im Nachtmodus steht dann helle Schrift auf hellgrauer
   Fläche (gemessen 1,03:1), ohne Radius. Anlass: „Als geprüft markieren“ auf der Seite
   Prüftermine trug nur die Größenklasse btn-klein.

   Grün ist ein Knopf, wenn er
   (a) eine Knopfvorlage trägt, deren Klasse die Gestaltungsdefinition
       (tools/erscheinung/definition.json, Elementarten unten) als Selektor führt, oder
   (b) eine begründete eigene Form hat (EIGENE_FORM): Die Klasse hat im Erscheinungsbild
       eine Regel, die die Fläche setzt. Das prüft die Probe selbst nach.

   Erfasst werden Knöpfe im Markup (statisch und in Zeichenketten), ihre Klassen auch aus
   zusammengesetzten Ausdrücken, aus einer danach gesetzten className und aus
   document.createElement('button'). */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..');
const kern = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
const definition = JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'erscheinung', 'definition.json'), 'utf8'));
const STIL = path.join(WURZEL, 'tools', 'erscheinung', 'stil');
const stil = ['dummy.css', 'grundlage.css', 'ohne-icons.css', 'salbei-glas.css']
  .map((d) => fs.readFileSync(path.join(STIL, d), 'utf8')).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Elementarten der Definition, die einen Knopf tragen (Handbuch §6 Knopfvorlagen und die
// übrigen klickbaren Elementarten). Zustandsklassen (aktiv) zählen nicht als Vorlage.
const KNOPF_ARTEN = ['knopf-haupt', 'knopf-neben', 'knopf-text', 'symbolknopf', 'tab', 'segment-knopf',
  'kachel', 'depot-pille', 'abschnitt-zeile', 'handy-liste-zeile', 'seitenleisten-zeile-aktiv'];
const ZUSTAND = new Set(['aktiv']);

// Eigene Form: Klasse → warum sie keine Knopfvorlage trägt.
const EIGENE_FORM = {
  'a11y-btn': 'Symbolknopf der Kopfleiste (Schrift, Kontrast, Darstellung, Lupe)',
  'anlass': 'Kachel der Lebenslagen',
  'bab-x': 'Kreuz im Hinweisband',
  'banner-knopf-dunkel': 'Knopf auf dem farbigen Hinweisband',
  'banner-knopf-hell': 'Knopf auf dem farbigen Hinweisband',
  'bereich-detail-zurueck': 'Zurück-Link der Bereichsansicht',
  'bereich-karte': 'Karte eines Bereichs',
  'btn-dezent': 'Textknopf ohne Fläche',
  'btn-mini': 'kleiner Werkzeugknopf in Listen und Chips',
  'chip': 'Chip (Pille)',
  'chip-weg': 'Kreuz am Chip',
  'd37-cta': 'Textknopf im Namensband',
  'd37-weg': 'Kreuz im Namensband',
  'deckblatt-foto': 'Bildfläche des Deckblatts',
  'depot-menue-eintrag': 'Zeile im Depot-Menü',
  'dok-liste-kachel': 'Kachel der Dokumentliste',
  'einst-schalter': 'Schalter in den Einstellungen',
  'feld-mehrfach-pill': 'Pille der Mehrfachauswahl',
  'feld-umschau-eintragen': 'Eintragfeld der Umschau',
  'feld-verweis-sprung': 'Sprung-Link zu einem Feld',
  'geruest-chip': 'Chip im Gerüst',
  'geruest-frist-zeile': 'Zeile der Fristen im Gerüst',
  'geruest-info': 'Symbolknopf „i“ im Gerüst',
  'info-knopf': 'Symbolknopf „i“',
  'mappe-bereich-opt': 'Wahl eines Bereichs in der Mappe',
  'marke': 'Wortmarke in der Kopfleiste',
  'referenz-sprung': 'Sprung-Link zur Referenz',
  'regal-karte': 'Karte im Regal der Auszüge',
  'suche-leer-neu': 'Textknopf im leeren Suchergebnis',
  'suchtreffer-eintrag': 'Zeile eines Suchtreffers',
  'swb-x': 'Kreuz im Hinweisband zur neuen Fassung',
  'tb-pw-hinweis': 'Hinweisknopf in der Kopfleiste',
  'tb-save-knopf': 'Speicherknopf in der Kopfleiste',
  'toast-tipp-btn': 'Knopf in der Meldung',
  'uebersicht-zeile': 'Zeile der Übersicht',
  'vorfuehrung-notiz-mehr': 'Knopf auf dem Notizzettel der Vorführung',
  'vorfuehrung-ueberblick': 'Knopf im Streifen der Vorführung',
  'wb-x': 'Kreuz im Hinweisband',
  'wegkarte-zeile': 'Zeile der Wegkarte',
  'weitere-angaben-kopf': 'Aufklapper „Weitere Angaben“',
};

function vorlagenKlassen() {
  const v = new Set();
  (function lauf(o) {
    if (Array.isArray(o)) { o.forEach(lauf); return; }
    if (!o || typeof o !== 'object') return;
    if (KNOPF_ARTEN.includes(o.art) && typeof o.selektor === 'string') {
      for (const teil of o.selektor.split(',')) {
        const subjekt = teil.trim().split(/\s+/).pop();
        for (const m of subjekt.matchAll(/\.([a-z][a-z0-9-]*)/g)) if (!ZUSTAND.has(m[1])) v.add(m[1]);
      }
    }
    Object.values(o).forEach(lauf);
  })(definition);
  return v;
}

function woerter(ausdruck) {
  const w = [];
  for (const m of ausdruck.matchAll(/'([^']*)'/g)) {
    for (const x of m[1].split(/\s+/)) if (/^[a-z][a-z0-9-]*$/.test(x)) w.push(x);
  }
  return w;
}

function knoepfe(text) {
  const z = text.split('\n');
  const out = [];
  const kommentar = (s) => /^\s*(\/\/|\*|\/\*)/.test(s);
  z.forEach((zeile, i) => {
    if (kommentar(zeile)) return;
    for (const anf of zeile.matchAll(/<button\b/g)) {
      // Ein Knopf, dessen Attribute in der nächsten Zeile weitergehen, zählt mit.
      const rest = zeile.slice(anf.index) + ' ' + (z[i + 1] || '');
      const m = rest.match(/^<button\b([^>]*)>/);
      if (!m) continue;
      let kl = null;
      const st = m[1].match(/class="([^"']*)"/);
      if (st) kl = st[1].split(/\s+/).filter(Boolean);
      else {
        const vor = rest.match(/class="([^"']*)'/);
        if (vor && vor[1].trim()) kl = vor[1].split(/\s+/).filter(Boolean);
        else {
          const dy = rest.match(/class="'\s*\+(.*?)\+\s*'"/);
          if (dy) {
            kl = woerter(dy[1]);
            const id = dy[1].match(/^\s*(?:escapeAttr\()?\s*(\w+)\s*\)?\s*$/);
            if (!kl.length && id) {
              for (let j = i; j >= Math.max(0, i - 15); j--) {
                const d = z[j].match(new RegExp('(?:const|let|var)\\s+' + id[1] + '\\s*=([^;]*);'));
                if (d) { kl = woerter(d[1]); break; }
              }
            }
          }
        }
      }
      if (kl === null) {
        for (let j = i + 1; j < Math.min(z.length, i + 4); j++) {
          const c = z[j].match(/\.className\s*=\s*([^;]*);/);
          if (c) { kl = woerter(c[1]); break; }
        }
      }
      out.push({ zeile: i + 1, klassen: kl || [] });
    }
    const ce = zeile.match(/(?:const|let|var)\s+(\w+)\s*=\s*document\.createElement\('button'\)/);
    if (ce) {
      let kl = [];
      const re = new RegExp('\\b' + ce[1] + '\\.className\\s*=\\s*([^;]*);');
      for (let j = Math.max(0, i - 25); j < Math.min(z.length, i + 25); j++) {
        const c = z[j].match(re);
        if (c) { kl = woerter(c[1]); break; }
      }
      out.push({ zeile: i + 1, klassen: kl });
    }
  });
  return out;
}

function ohneForm(text, vorlagen) {
  return knoepfe(text)
    .filter((k) => !k.klassen.some((c) => vorlagen.has(c) || Object.hasOwn(EIGENE_FORM, c)))
    .map((k) => k.zeile + ': ' + (k.klassen.join(' ') || '(keine Klasse)'));
}

function setztFlaeche(klasse) {
  const re = new RegExp('\\.' + klasse + '(?![\\w-])[^\\s>+~,]*$');
  for (const m of stil.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/(^|;)\s*background(-color)?\s*:/.test(m[2])) continue;
    if (m[1].split(',').some((s) => re.test(s.trim()))) return true;
  }
  return false;
}

const VORLAGEN = vorlagenKlassen();

test('die Definition führt die Knopfvorlagen aus Handbuch §6', () => {
  for (const k of ['btn', 'btn-sek', 'btn-text', 'vd-knopf--haupt', 'vd-knopf--neben', 'vd-knopf--text']) {
    assert.ok(VORLAGEN.has(k), 'Vorlage fehlt in der Definition: ' + k);
  }
});

test('jeder Knopf im Kern trägt eine Knopfvorlage oder eine begründete eigene Form', () => {
  const liste = ohneForm(kern, VORLAGEN);
  assert.deepStrictEqual(liste, [], 'Knopf ohne Form (fällt auf die Browser-Fläche zurück):\n' + liste.join('\n'));
});

test('jede eigene Form setzt im Erscheinungsbild die Fläche und wird im Kern benutzt', () => {
  const benutzt = new Set(knoepfe(kern).flatMap((k) => k.klassen));
  for (const k of Object.keys(EIGENE_FORM)) {
    assert.ok(setztFlaeche(k), 'eigene Form ohne Flächenregel im Erscheinungsbild: .' + k);
    assert.ok(benutzt.has(k), 'Ausnahme ohne Knopf im Kern: ' + k);
  }
});

test('[Rot-Beweis] die Probe erkennt einen Knopf ohne Form', () => {
  assert.strictEqual(ohneForm('x = \'<button type="button" class="btn-klein" data-a="1">\';', VORLAGEN).length, 1);
  assert.strictEqual(ohneForm('x = \'<button type="button" class="btn btn-sek btn-klein" data-a="1">\';', VORLAGEN).length, 0);
  assert.strictEqual(ohneForm('x = \'<button class="\' + escapeAttr(a ? \'nav-item aktiv\' : \'nav-item\') + \'">\';', VORLAGEN).length, 0);
  assert.strictEqual(ohneForm('const k = document.createElement(\'button\');\nk.className = \'zeile-x\';', VORLAGEN).length, 1);
  assert.ok(!setztFlaeche('btn-klein'), 'btn-klein ist nur eine Größe, keine Form');
});
