'use strict';
/* ═════════════════════════════════════════════════════════════════
   Studio · Formatvorlagen aus VD-FORMATE (24.11.2026, „wir bauen modular, also bauen wir einmal“)
   ─────────────────────────────────────────────────────────────────
   Das Studio gleicht nichts von Hand an. Es bäckt den Block VD-FORMATE (tools/gestaltung-definition.js, vorlagenBacken) aus dem
   Ab-Werk-Modul der vier Produkte in die Region STUDIO-FORMATE (tools/studio-erscheinung-backen.js), trägt die Wurzelklasse
   .vd-formate am body und gibt jedem Element an einer Stelle (vdFormatKlasse) die Klasse seiner Elementart.
     F1  die Region ist genau das, was der Erzeuger aus Definition und Modul bäckt
     F2  der body trägt die Wurzelklasse; das Backwerkzeug liest das Modul der vier Produkte, keinen eigenen Pfad
     F3  die Zuordnung je Elementart (Überschrift, Beschriftung, Feldarten, Knöpfe, Hinweis, Fehler, Karte, Dialog)
     F4  das handgepflegte CSS setzt an Feldern, Karten und Dialogen keine Form, die der Block setzt
     F7  Definitionsblock und Region stehen nebeneinander (kein verschachtelter Bereich)
   ROT-BEWEIS: eine von Hand veränderte Region weicht vom Erzeuger ab.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const B = require('../tools/studio-erscheinung-backen.js');

const HTML = require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(fs.readFileSync(GEN_PATH, 'utf8'));   // samt Grundstil des Studios
/* K-S2 (19.12.2026): Definitionsblock und Region STUDIO-FORMATE stehen nicht mehr im Studio, sondern im Stil-Teil studio-formate des
   Studio-Moduls ab Werk (tools/erscheinung/stil/studio-formate.css → tools/erscheinung/erscheinungsbild-studio-modul.json). */
const STIL_FORMATE = fs.readFileSync(B.STIL_FORMATE, 'utf8');
const STUDIO_MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-studio-modul.json'), 'utf8'));

test('[Formatvorlagen·F1] der Stil-Teil studio-formate ist der gebackene Block VD-FORMATE; das Studio trägt keine Region', () => {
  assert.equal(B.formateLesen(HTML), null, 'die Region STUDIO-FORMATE gehört nicht ins Studio');
  const r = B.formateLesen(STIL_FORMATE);
  assert.ok(r, 'keine Region STUDIO-FORMATE im Stil-Teil');
  assert.equal(STIL_FORMATE, B.stilFormateErzeugen());
  assert.match(r, /\.vd-formate \.vd-feld \{/);
  assert.ok(String(STUDIO_MODUL.stil['studio-formate']).includes('.vd-formate .vd-feld {'), 'das Studio-Modul trägt den Stil-Teil');
});

test('[Formatvorlagen·F2] Wurzelklasse am body; das Backwerkzeug liest das Ab-Werk-Modul der vier Produkte', () => {
  assert.match(HTML, /<body class="vd-formate">/);
  assert.equal(B.MODUL, require('../tools/lib/vier-produkte.js').ERSCHEINUNGSBILD_AB_WERK_PFAD);
});

function element(tag, klasse, attrs) {
  const a = attrs || {};
  return { tagName: tag.toUpperCase(), className: klasse || '', getAttribute: (n) => (n in a ? a[n] : null) };
}

test('[Formatvorlagen·F3] jede Elementart bekommt an einer Stelle ihre Klasse', () => {
  const g = ladeGenerator();
  const k = (tag, klasse, attrs) => g.sandbox.vdFormatKlasse(element(tag, klasse, attrs));
  assert.equal(k('h1'), 'vd-h1'); assert.equal(k('h2'), 'vd-h2'); assert.equal(k('h3'), 'vd-h3'); assert.equal(k('h4'), 'vd-h3');
  assert.equal(k('label'), 'vd-beschriftung');
  assert.equal(k('input', '', { type: 'text' }), 'vd-feld'); assert.equal(k('input', '', { type: 'password' }), 'vd-feld'); assert.equal(k('input'), 'vd-feld');
  assert.equal(k('input', '', { type: 'checkbox' }), ''); assert.equal(k('input', '', { type: 'file' }), '');
  assert.equal(k('input', 'vk-name-eingabe', { type: 'text' }), '', 'die Bearbeitung des Feldnamens in der Karte bleibt ohne Feldform');
  assert.equal(k('textarea', 'vk-name-eingabe'), '', 'der umbrechende Feldname in der Karte bleibt ohne Feldform');
  assert.equal(k('select'), 'vd-feld--auswahl'); assert.equal(k('textarea'), 'vd-feld--mehrzeilig');
  assert.equal(k('button'), 'vd-knopf--haupt'); assert.equal(k('button', 'haupt-knopf'), 'vd-knopf--haupt'); assert.equal(k('button', 'as-knopf klein'), 'vd-knopf--haupt');
  assert.equal(k('button', 'sekundaer'), 'vd-knopf--neben'); assert.equal(k('button', 'mini'), 'vd-knopf--neben'); assert.equal(k('button', 'btn-sekundaer'), 'vd-knopf--neben');
  assert.equal(k('button', 'link-knopf'), 'vd-knopf--text'); assert.equal(k('a', 'link-knopf'), 'vd-knopf--text');
  assert.equal(k('button', '', { role: 'tab' }), '', 'Reiter sind eine eigene Art'); assert.equal(k('button', '', { 'aria-pressed': 'true' }), '', 'Schalter sind eine eigene Art');
  assert.equal(k('button', 'chip'), '');
  assert.equal(k('p', 'pal-gruppenname'), 'vd-nav-gruppe'); assert.equal(k('p', 'gruppe-kopf'), 'vd-nav-gruppe');
  assert.equal(k('p', 'hint'), 'vd-hinweis'); assert.equal(k('p', 'hint rot'), 'vd-fehler');
  assert.equal(k('div', 'karte-innen'), 'vd-karte'); assert.equal(k('section', 'nach-sichern'), 'vd-karte'); assert.equal(k('div', 'ns-liste'), 'vd-karte');
  assert.equal(k('dialog', 'dlg dlg-gross'), 'vd-dialog');
  // el() vergibt die Klasse beim Bauen, ohne die eigene zu verlieren
  const e = g.sandbox.vdFormatKlassen(element('button', 'mini gefahr'));
  assert.equal(e.className, 'mini gefahr vd-knopf--neben');
  assert.equal(g.sandbox.vdFormatKlassen(e).className, 'mini gefahr vd-knopf--neben', 'zweimal angewandt bleibt eine Klasse');
  assert.match(HTML, /vdFormatKlassen\(e\);\n  \(kinder \|\| \[\]\)/, 'el() ruft die Zuordnung');
  assert.match(HTML, /function boot\(\) \{\n  vdFormateAnwenden\(document\);/, 'boot() ordnet das feste Markup zu');
});

function handCss() {
  const bloecke = [];
  HTML.replace(/<style(?: id="([^"]*)")?>([\s\S]*?)<\/style>/g, (m, id, css) => { if (!id || id === 'studio-erscheinung') bloecke.push(css); return m; });
  return bloecke.join('\n').replace(/\/\* STUDIO-ERSCHEINUNG:BEGIN[\s\S]*?STUDIO-ERSCHEINUNG:END \*\//, '').replace(/\/\*[\s\S]*?\*\//g, '');
}
function befundeF4(css) {
  const f = [];
  const FORM = /(^|;)\s*(border(-radius)?|background(-color)?)\s*:/;
  const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim();
    const teile = sel.split(',').map((s) => s.trim());
    const ziel = teile.some((t) => /^(input\[type=(text|email|tel|search)\]|select|textarea|\.vk-steuer (input|select|textarea)|\.as-eingabe|\.karte-innen|\.bsp-karte|\.blatt-meta|\.bk-blatt|\.nach-sichern|\.ns-liste|dialog\.dlg|\.link-knopf|button\.(sekundaer|mini))$/.test(t));
    if (ziel && FORM.test(m[2])) f.push(sel.slice(0, 80));
  }
  return f;
}
test('[Formatvorlagen·F4] das handgepflegte CSS setzt an Feldern, Karten, Dialog und Knöpfen keine Form, die VD-FORMATE setzt', () => {
  assert.deepEqual(befundeF4(handCss()), []);
  assert.deepEqual(befundeF4('textarea { min-height: 84px; }'), [], 'Höhe und Abstand bleiben bei der Stelle');
  assert.equal(befundeF4('  .karte-innen { border: 1px solid red; }').length, 1, 'Rot-Beweis: eine eigene Kartenform fällt');
});

test('[Formatvorlagen·Rot-Beweis] eine von Hand veränderte Region weicht vom Erzeuger ab', () => {
  const anders = STIL_FORMATE.replace('.vd-formate .vd-feld {', '.vd-formate .vd-feld { border-radius: 16px;');
  assert.notEqual(anders, STIL_FORMATE);
  assert.notEqual(anders, B.stilFormateErzeugen());
});

/* F7 (27.11.2026): Definitionsblock und Region STUDIO-FORMATE stehen nebeneinander, nicht ineinander.
   In the studio itself the only region inside another is a list that the build fills and that the generator of the format check sets into its own
   region (FILLED_LISTS, 23.12.2026). Without its marks the build could not fill it. */
function verschachtelt(text) {
  const R = /\/\* ([A-Z0-9_-]+):BEGIN\b[^\n]*\*\/[\s\S]*?\/\* \1:END\b[^\n]*\*\//g;
  return (text.match(/\/\* [A-Z0-9_-]+:BEGIN\b/g) || []).length - (text.match(R) || []).length;
}
/* The regions that lie inside another one, as `outer > inner`. */
function innere(text) {
  const aus = [];
  for (const m of text.matchAll(/\/\* ([A-Z0-9_-]+):BEGIN\b[^\n]*\*\/([\s\S]*?)\/\* \1:END\b[^\n]*\*\//g)) {
    for (const i of m[2].matchAll(/\/\* ([A-Z0-9_-]+):BEGIN\b/g)) aus.push(m[1] + ' > ' + i[1]);
  }
  return aus;
}
test('[Formatvorlagen·F7] kein Bereich im Bereich: der Definitionsblock steht vor STUDIO-FORMATE', () => {
  const listen = require('../tools/build-format-modul-pruefer.js').FILLED_LISTS.map((n) => 'FORMAT-MODUL-PRUEFER > ' + n);
  assert.deepEqual(innere(HTML), listen);
  assert.equal(verschachtelt(HTML), listen.length, 'kein weiterer Bereich ohne Gegenstück');
  assert.equal(verschachtelt(STIL_FORMATE), 0);
  const s = B.formateSpanne(STIL_FORMATE);
  assert.ok(s && STIL_FORMATE.slice(s[0], s[1]).startsWith('/* GESTALTUNG-DEFINITION:BEGIN'), 'die Spanne beginnt mit dem Definitionsblock');
});
test('[Formatvorlagen·F7·Rot-Beweis] der Definitionsblock in der Region fällt auf', () => {
  const s = B.formateSpanne(STIL_FORMATE);
  const block = STIL_FORMATE.slice(s[0], s[1]);
  const g = block.indexOf(B.F_BEGIN);
  const alt = STIL_FORMATE.slice(0, s[0]) + B.F_BEGIN + '\n' + block.slice(0, g) + block.slice(g + B.F_BEGIN.length + 1) + STIL_FORMATE.slice(s[1]);
  assert.notEqual(alt, STIL_FORMATE);
  assert.ok(verschachtelt(alt) > 0);
  const gepflanzt = HTML.replace('/* TORWAECHTER:END */', '/* FREMD:BEGIN */\n/* FREMD:END */\n/* TORWAECHTER:END */');
  assert.notEqual(gepflanzt, HTML);
  assert.ok(innere(gepflanzt).includes('TORWAECHTER > FREMD'), 'ein Bereich in einem anderen Bereich des Studios fällt auf');
});

/* F5 (27.11.2026, Umbauplan Schritt 5): Die Umbruchpunkte des Studios kommen aus der Definition (grundwerte.umbrueche: schmal bis
   767 px, breit ab 768 px), gemessen mit tools/gestaltung-freie-werte.js (messen) an den Stilblöcken des Studios ohne die
   erzeugten Regionen. Offen und benannt bleiben die zwei Regeln für die dreispaltige Fläche (980/1100 px), bis die Definition den
   dritten Umbruchpunkt trägt. Runde Ecken nehmen --radius-rund statt einer freien Zahl. */
const FW = require('../tools/gestaltung-freie-werte.js');
const DEF = JSON.parse(fs.readFileSync(FW.DEFINITION, 'utf8'));
/* Die Marken stehen in den Quellen des Stils; das gebaute Modul trägt keine Kommentare. */
const stilQuellen = () => B.STIL_MIT_UMBRUCH.map((p) => fs.readFileSync(p, 'utf8')).join('\n');
function studioStil(html, teile) {
  let css = (teile || ['studio-stil', 'studio-stil-spaet']).map((n) => String(STUDIO_MODUL.stil[n])).join('\n') + '\n';   // seit 23.12.2026 im Studio-Modul
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) css += m[1] + '\n';
  for (const [b, e] of [['STUDIO-ERSCHEINUNG:BEGIN', 'STUDIO-ERSCHEINUNG:END'], ['GESTALTUNG-DEFINITION:BEGIN', 'GESTALTUNG-DEFINITION:END'], ['STUDIO-FORMATE:BEGIN', 'STUDIO-FORMATE:END']]) {
    const a = css.indexOf(b), z = css.indexOf(e);
    if (a >= 0 && z > a) css = css.slice(0, a) + css.slice(z);
  }
  return css;
}
const DREISPALTIG_OFFEN = ['(max-width: 1100px)', '(max-width: 980px)'];
test('[Formatvorlagen·F5] Umbruchpunkte aus der Definition; runde Ecken über --radius-rund', () => {
  const { stellen } = FW.messen(studioStil(HTML), DEF);
  const frei = stellen.mediaFrei.map((s) => s.wert).filter((w) => !DREISPALTIG_OFFEN.includes(w));
  assert.deepEqual(frei, [], 'Umbruchpunkt außerhalb der Definition: ' + frei.join(', '));
  assert.deepEqual(stellen.radius.filter((s) => /\b99px\b/.test(s.wert)).map((s) => s.wert), [], 'runde Ecke als freie Zahl');
});
test('[Formatvorlagen·F5·Rot-Beweis] ein Umbruch bei 760 px und eine Ecke 99px fallen auf', () => {
  const { stellen } = FW.messen('@media (max-width: 760px) { .x { border-radius: 99px; } }', DEF);
  assert.equal(stellen.mediaFrei.length, 1);
  assert.equal(stellen.radius.length, 1);
});

/* F6: Die Umbruchpunkte sind gebacken, nicht abgeschrieben. Jede Breitenbedingung des Studios außerhalb der erzeugten Regionen, in
   CSS und im Skript, trägt die Marke ihrer Rolle; tools/studio-erscheinung-backen.js setzt die Zahl aus der Definition. */
test('[Formatvorlagen·F6] jede Breitenbedingung trägt ihre Umbruch-Marke, und das Backen setzt sie aus der Definition', () => {
  const stil = stilQuellen() + '\n' + studioStil(HTML.replace(/<body[\s\S]*/, ''), []);
  const ohneMarke = [...stil.matchAll(/@media [^{]*\((?:min|max)-width: \d+px\)(?! \/\* umbruch: )[^{]*\{/g)].map((m) => m[0]);
  assert.deepEqual(ohneMarke, [], 'Breitenbedingung ohne Umbruch-Marke');
  assert.doesNotMatch(HTML, /\((?:min|max)-width: ?\d+px\)/, 'keine Breitenbedingung im Studio selbst; das Skript liest die Maße (tests/ui-measures-breakpoints-qr.test.js)');
  const ALLES = HTML + '\n' + stil;   // die Breitenbedingungen des Stils liegen im Studio-Modul
  const u = B.umbruecheSetzen(ALLES, DEF);
  assert.equal(u.text, ALLES, 'ein Umbruchpunkt im Studio weicht von der Definition ab; node tools/studio-erscheinung-backen.js');
  assert.ok(u.zahl >= 13, 'Marken gefunden: ' + u.zahl);
});
test('[Formatvorlagen·F6·Rot-Beweis] ändert die Definition einen Umbruchpunkt, ändert das Backen das Studio mit', () => {
  const anders = JSON.parse(JSON.stringify(DEF));
  anders.grundwerte.umbrueche.schmal_bis_px = 799; anders.grundwerte.umbrueche.breit_ab_px = 800;
  anders.grundwerte.umbrueche.dreispaltig_ab_px = 1100;
  const u = B.umbruecheSetzen(HTML + '\n' + stilQuellen(), anders);
  assert.match(u.text, /@media \(max-width: 799px\) \/\* umbruch: schmal \*\//);
  assert.match(u.text, /@media \(max-width: 1099px\) \/\* umbruch: dreispaltig \*\//);
  assert.doesNotMatch(u.text, /767px\) \/\* umbruch/);
  assert.deepEqual(u.offen, []);
});
