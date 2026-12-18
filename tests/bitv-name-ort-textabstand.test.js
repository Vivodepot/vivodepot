'use strict';
/* ════════════════════════════════════════════════════════════════════════
   BITV-Messung vom 06.12.2026 (B16-ADR-033): drei Befunde, je ein Fix an der Quelle.
   ────────────────────────────────────────────────────────────────────────
   2.5.3 „Label in Name“: „Herausgeben“ hieß für Vorlese-Programme „Weitergabe“, „A+“ hieß „Schrift vergrößern“.
     Wer per Sprache „Herausgeben klicken“ sagte, traf den Knopf nicht. Der Name entsteht jetzt in einer Kernfunktion
     (nameMitSichtbaremText) und enthält den sichtbaren Text, in jeder Sprache.
   1.3.1 Ort in der Seitenleiste: der aktive Eintrag war nur an der Klasse „aktiv“ zu erkennen. renderSidebar setzt
     aria-current="page" an genau diesen Einträgen.
   1.4.12 Textabstand bei 320 px: der Foto-Knopf schnitt seinen Platzhalter ab (overflow: hidden, Platzhalter mit eigenem
     Rand in einem gleich großen Knopf). Der Knopf schneidet nichts mehr ab, das Bild rundet sich selbst.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const lesen = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
/* Die Textsätze über den Weg der Anwendung: im öffentlichen Zuschnitt fehlt ein Produkt-Textsatz ohne Gegenstück, dann gehört
   das Produkt nicht zum Zuschnitt und seine Sprache fällt hier weg (wie in tools/vier-produkte-erzeugen.js). */
const SPRACHEN = ['de', 'de-pro', 'en', 'en-pro'].flatMap((s) => {
  try { return [{ s, texte: JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', 'textsatz-' + s + '-modul.json')), 'utf8')).texte }]; }
  catch (e) { if (e.code === 'VORLAGE_NICHT_OEFFENTLICH') return []; throw e; }
});
const text = (texte, k) => texte['strings:' + k + '.text'];
const enthaelt = (name, sichtbar) => name.toLocaleLowerCase().includes(sichtbar.toLocaleLowerCase());
const kernName = () => ladeKern({ zusatzBindungen: ['nameMitSichtbaremText'] }).V.__zusatz.nameMitSichtbaremText;

test('[BITV·2.5.3] nameMitSichtbaremText: der Name enthält immer den sichtbaren Text', () => {
  const n = kernName();
  assert.equal(n('Einlesen', 'Daten einlesen'), 'Daten einlesen', 'enthält der Zweck den Text, ist er der Name');
  assert.equal(n('A+', 'Schrift vergrößern'), 'A+ Schrift vergrößern', 'sonst steht der Text vorn');
  assert.equal(n('Herausgeben'), 'Herausgeben', 'ohne Zweck ist der Text der Name');
  assert.equal(n('', 'Schrift vergrößern'), 'Schrift vergrößern', 'ohne Text bleibt der Zweck');
  // Rot-Beweis: die alte Zuordnung „Weitergabe“ für „Herausgeben“ hätte den Text nicht enthalten.
  assert.equal(enthaelt('Weitergabe', 'Herausgeben'), false);
});

test('[BITV·2.5.3] in jeder Sprache trägt der Name der Kopfknöpfe ihren sichtbaren Text', () => {
  const n = kernName();
  for (const { s, texte } of SPRACHEN) {
    const paare = [
      [text(texte, 'kopfEinlesen'), text(texte, 'einlesenKnopf')],
      [text(texte, 'kopfHerausgeben'), undefined],
      ['A+', text(texte, 'a11ySchrift')],
    ];
    for (const [sichtbar, zweck] of paare) {
      assert.ok(sichtbar, s + ': sichtbarer Text fehlt im Textsatz');
      const name = n(sichtbar, zweck);
      assert.ok(enthaelt(name, sichtbar), s + ': „' + name + '“ enthält „' + sichtbar + '“ nicht');
    }
  }
});

test('[BITV·2.5.3] die Kopfknöpfe holen ihren Namen aus nameMitSichtbaremText, kein Name ohne Text', () => {
  const { html } = ladeKern();
  assert.ok(html.includes('data-einlesen-zentral="1" aria-label="\' + escapeAttr(nameMitSichtbaremText(STRINGS.kopfEinlesen, STRINGS.einlesenKnopf))'));
  assert.ok(html.includes('data-weitergeben-zentral="1" aria-label="\' + escapeAttr(nameMitSichtbaremText(STRINGS.kopfHerausgeben))'));
  assert.ok(html.includes("schrift.setAttribute('aria-label', nameMitSichtbaremText(schrift.textContent.trim(), STRINGS.a11ySchrift))"));
  assert.ok(!html.includes('aria-label="\' + escapeHTML(STRINGS.navWeitergeben) + \'">\' + escapeHTML(STRINGS.kopfHerausgeben)'), 'alter Name „Weitergabe“ am Knopf „Herausgeben“');
});

test('[BITV·1.3.1] renderSidebar setzt aria-current="page" genau an den aktiven Einträgen', () => {
  const { html } = ladeKern();
  const start = html.indexOf('function renderSidebar()');
  const ende = html.indexOf('\nfunction ', start + 10);
  const koerper = html.slice(start, ende);
  assert.ok(/querySelectorAll\('\.nav-item'\)\.forEach\(\(b\) => \{ if \(b\.classList\.contains\('aktiv'\)\) b\.setAttribute\('aria-current', 'page'\); else b\.removeAttribute\('aria-current'\); \}\)/.test(koerper),
    'renderSidebar markiert den Ort nicht für Vorlese-Programme');
});

test('[BITV·1.4.12] der Foto-Knopf schneidet nichts ab, der Platzhalter füllt ihn ohne eigenen Rand', () => {
  // Das Stil-Modul trägt seine Teile (grundlage, Profil …) als Felder; gelesen wird die Regel, deren Selektor genau dieser ist.
  const stil = Object.values(JSON.parse(lesen('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil).join('\n');
  const regel = (sel) => { const m = new RegExp('(?:^|[}\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(stil); return m ? m[1] : null; };
  const foto = regel('.deckblatt-foto');
  assert.ok(foto, 'Regel .deckblatt-foto fehlt');
  assert.ok(!/overflow:\s*hidden/.test(foto), 'der Foto-Knopf schneidet seinen Inhalt ab (1.4.12)');
  const innen = regel('.deckblatt-foto > .deckblatt-platzhalter');
  assert.ok(innen && /width:\s*100%/.test(innen) && /height:\s*100%/.test(innen) && /border:\s*0/.test(innen), 'der Platzhalter füllt den Knopf nicht');
  assert.ok(/border-radius:\s*var\(--radius-kreis\)/.test(regel('.deckblatt-bild') || ''), 'das Bild rundet sich nicht selbst');
});
