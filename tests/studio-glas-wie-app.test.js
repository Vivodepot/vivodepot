'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   Studio · Neugestaltung A+ mit Glas, Wagen S0 (08.10.2026): dasselbe Glas wie die App, und zwei Zugangsbefunde
   ─────────────────────────────────────────────────────────────────────────────
   (1) GLAS WIE IN DER APP. Das Glas des Studios steht seit K-S2 (19.12.2026) im Erscheinungsbild-Modul des Studios ab Werk
       (tools/erscheinung/erscheinungsbild-studio-modul.json, Stil-Teil studio-glas), nicht mehr als Region STUDIO-ERSCHEINUNG im
       Studio; es gleicht Zeile für Zeile dem, was der Erzeuger aus dem Modul der App bäckt (tools/studio-erscheinung-backen.js). Die Werte jeder Fläche sind die des Moduls — hier unabhängig vom
       Erzeuger gegen das Modul gelesen —, und bei „Transparenz reduzieren“ und im Hochkontrast fällt jede Glasfläche auf
       eine deckende Fläche ohne backdrop-filter zurück. Rot-Beweise: ein veränderter Wert im Modul, eine von Hand
       veränderte Region und ein Modul ohne Rückfall werden gefangen.
   (2) TEXT AUF GLAS IST --ink (Kontrast über jeder Partnerfarbe, Bericht A+ mit Glas): jede Glasfläche setzt Schrift und
       das gedämpfte Grau auf --ink.
   (3) B6 (UX-Test 06.10.2026): die Fehlerliste der Angaben zur Einrichtung ist role="alert", jedes betroffene Feld trägt
       aria-invalid, der Fokus steht im ersten fehlerhaften Feld; jede Meldung von validiereStammdaten, die ein Feld
       meint, ist einem Feld zugeordnet (Klasse: eine neue Meldung ohne Feld ist rot).
   (4) B7 (UX-Test 06.10.2026): auf schmalen Bildschirmen öffnet der Feld-Editor als Blatt von unten.
   ═════════════════════════════════════════════════════════════════════════════ */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const B = require('../tools/studio-erscheinung-backen.js');
const { studioText } = require('./studio-lesefassung.js');   // Text einer Kennung aus dem Studio-Textsatz (die Sandbox ersetzt T())

const REPO = path.join(__dirname, '..');
const HTML = fs.readFileSync(B.STUDIO, 'utf8');
const REGISTER = require('../tools/lib/studio-register.js').registerLesen();
const MIT_LISTEN = require('../tools/lib/studio-register.js').markupEinsetzen(HTML, REGISTER);   // die Felder der Anschrift setzt der Bau ein
const MODUL = JSON.parse(fs.readFileSync(B.MODUL, 'utf8'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-glas-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const STUDIO_MODUL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-studio-modul.json'), 'utf8'));
const region = () => STUDIO_MODUL.stil['studio-glas'];
const flach = (t) => String(t).replace(/\s+/g, ' ').trim();
/* Die Glas-Zeilen, die der Erzeuger aus einem Modul der App bäckt (ab den Logofarben, ohne Kommentare und Schlusszeile). */
function glasZeilen(modul) {
  const z = B.regionErzeugen(modul).split('\n');
  return z.slice(z.findIndex((l) => l.startsWith('.logo-v1')), z.length - 1).filter((l) => !/^\/\*/.test(l));
}
const fehlendeGlasZeilen = (modul, glas) => { const da = new Set(glas.split('\n').map(flach)); return glasZeilen(modul).filter((l) => !da.has(flach(l))); };
const kopie = (x) => JSON.parse(JSON.stringify(x));

/* Unabhängig vom Erzeuger: die Deklaration einer Regel im Modul-CSS außerhalb jedes @-Blocks, per Textsuche. */
function ohneAtBloecke(css) {
  let raus = '', i = 0;
  while (i < css.length) {
    const a = css.indexOf('@', i);
    if (a < 0) { raus += css.slice(i); break; }
    raus += css.slice(i, a);
    let k = css.indexOf('{', a) + 1, tiefe = 1;
    while (tiefe && k < css.length) { if (css[k] === '{') tiefe++; else if (css[k] === '}') tiefe--; k++; }
    i = k;
  }
  return raus;
}
function modulDeklaration(appSelektor, eigenschaft) {
  const css = ohneAtBloecke(Object.values(MODUL.stil).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''));
  const gesucht = 'html:not(.dark-mode):not(.high-contrast) ' + appSelektor;
  let wert = null;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].split(',').map((x) => x.trim().replace(/\s+/g, ' '));
    if (!sel.includes(gesucht)) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0 && d.slice(0, i).trim() === eigenschaft) wert = d.slice(i + 1).trim().replace(/\s+/g, ' ');
    }
  }
  return wert;
}

/* ── (1) Glas wie in der App ─────────────────────────────────────────────── */
test('[Glas] das Studio-Modul ab Werk trägt das Glas, genau so, wie der Erzeuger es aus dem Modul der App bäckt; das Studio trägt keine Region', () => {
  assert.equal(B.regionLesen(HTML), null, 'die Region STUDIO-ERSCHEINUNG gehört nicht ins Studio');
  assert.ok(region(), 'das Studio-Modul trägt keinen Stil-Teil studio-glas');
  assert.ok(glasZeilen(MODUL).length > 5);
  assert.deepEqual(fehlendeGlasZeilen(MODUL, region()), []);
});

/* Seit 24.11.2026 bäckt der Erzeuger aus dem Ab-Werk-Modul der vier Produkte (ERSCHEINUNGSBILD_AB_WERK_PFAD); trägt es kein Glas
   (backdrop-filter: none, wie das Profil des Dummys), übernimmt das Studio genau das. Verglichen wird Wert für Wert mit dem Modul. */
test('[Glas] Kopf, Karten, Dialog und Vorschau tragen Unschärfe und Hintergrund ihrer App-Fläche aus dem Modul, Wert für Wert', () => {
  const r = region();
  for (const rolle of B.ROLLEN.filter((x) => x.name !== 'grundflaeche')) {
    const filter = modulDeklaration(rolle.app, 'backdrop-filter');
    const grund = modulDeklaration(rolle.app, 'background');
    assert.ok(filter, rolle.name + ': das Modul setzt für ' + rolle.app + ' keinen backdrop-filter');
    const block = r.split('\n').find((z) => z.startsWith(rolle.studio + ' {'));
    assert.ok(block, rolle.name + ': keine Regel für ' + rolle.studio);
    assert.ok(block.includes('backdrop-filter: ' + filter + ';'), rolle.name + ': Unschärfe weicht vom Modul ab — ' + block);
    assert.ok(block.includes('background: ' + grund + ';'), rolle.name + ': Hintergrund weicht vom Modul ab — ' + block);
  }
});

test('[Glas] bei „Transparenz reduzieren“ und im Hochkontrast fällt jede Glasfläche deckend und ohne backdrop-filter zurück', () => {
  const r = region();
  const a = r.indexOf('@media (prefers-reduced-transparency: reduce), (forced-colors: active) {');
  assert.ok(a > 0, 'kein Rückfall für reduced-transparency und forced-colors');
  const rumpf = r.slice(a, r.indexOf('\n}', a));
  for (const rolle of B.ROLLEN.filter((x) => x.name !== 'grundflaeche')) {
    const z = rumpf.split('\n').find((x) => x.trim().startsWith(rolle.studio + ' {'));
    assert.ok(z, rolle.name + ': fehlt im Rückfall');
    assert.match(z, /backdrop-filter: none;/, rolle.name);
    const hg = (z.match(/background: ([^;]+);/) || [])[1] || '';
    assert.ok(hg && !/rgba\([^)]*,\s*(0?\.\d+)\)/.test(hg) && hg !== 'transparent', rolle.name + ': Rückfall nicht deckend — ' + hg);
  }
});

test('[Glas · Rot-Beweis] ein veränderter Wert im Modul passt nicht mehr zur Region im Studio', () => {
  const m = kopie(MODUL);
  assert.ok(m.basis['--ink'], 'Vorbedingung: das Modul trägt --ink');
  m.basis['--ink'] = '#000001';
  assert.notEqual(B.regionErzeugen(m), B.regionErzeugen(MODUL));
  const vorher = kopie(MODUL);
  for (const k of Object.keys(vorher.stil)) vorher.stil[k] = vorher.stil[k].replace(/blur\(\d+px\)/, 'blur(1px)');
  assert.ok(fehlendeGlasZeilen(vorher, region()).length > 0, 'ein veränderter Glaswert fällt gegen das Studio-Modul auf');
});

test('[Glas · Rot-Beweis] ein Modul ohne Rückfall für „Transparenz reduzieren“ bricht den Erzeuger ab', () => {
  const m = kopie(MODUL);
  for (const k of Object.keys(m.stil)) m.stil[k] = m.stil[k].replace(/@media \(prefers-reduced-transparency: reduce\)/g, '@media (min-width: 99999px)');
  assert.throws(() => B.regionErzeugen(m), /Rückfall/);
});

test('[Glas · Rot-Beweis] eine Region STUDIO-ERSCHEINUNG im Studio macht --check rot', () => {
  const datei = path.join(TMP, 'studio-verfaelscht.html');
  const mitRegion = HTML.replace('</head>', '<style>\n' + B.regionErzeugen(MODUL) + '\n</style>\n</head>');
  assert.notEqual(mitRegion, HTML, 'Vorbedingung: die Pflanzung greift');
  fs.writeFileSync(datei, mitRegion);
  assert.throws(() => execFileSync(process.execPath, [path.join(REPO, 'tools', 'studio-erscheinung-backen.js'), '--check', '--studio', datei], { stdio: 'pipe' }));
  assert.doesNotThrow(() => execFileSync(process.execPath, [path.join(REPO, 'tools', 'studio-erscheinung-backen.js'), '--check'], { stdio: 'pipe' }));
});

/* ── (2) Text auf Glas ───────────────────────────────────────────────────── */
function stilBlock() {
  return ['studio-stil', 'studio-stil-spaet'].map((n) => String(STUDIO_MODUL.stil[n])).join('\n');   // seit 23.12.2026 im Studio-Modul
}
test('[Text auf Glas] jede Glasfläche setzt Schrift und das gedämpfte Grau auf --ink', () => {
  const zeile = stilBlock().split('\n').find((z) => /\{ --grau: var\(--ink\); color: var\(--ink\); \}/.test(z));
  assert.ok(zeile, 'keine Regel „--grau: var(--ink); color: var(--ink)“ für die Glasflächen');
  const flaechen = zeile.slice(0, zeile.indexOf('{')).split(',').map((x) => x.trim());
  for (const rolle of B.ROLLEN.filter((x) => x.name !== 'grundflaeche')) {
    for (const s of rolle.studio.split(',').map((x) => x.trim())) assert.ok(flaechen.includes(s), s + ' trägt Glas, aber nicht --ink');
  }
});

/* ── (3) B6: Fehlerliste ─────────────────────────────────────────────────── */
function quelleVon(name) {
  const a = HTML.indexOf(name);
  assert.ok(a > 0, name + ' fehlt');
  const start = HTML.lastIndexOf('\n', a) + 1;
  let tiefe = 0, i = HTML.indexOf('{', a);
  for (; i < HTML.length; i++) { if (HTML[i] === '{') tiefe++; else if (HTML[i] === '}' && --tiefe === 0) break; }
  return HTML.slice(start, i + 1) + (HTML[i + 1] === ')' ? ');' : '');
}
function fehlerSandbox() {
  const elemente = new Map();
  let fokus = null;
  const neu = (id) => {
    const attr = new Map(); const kinder = [];
    return { id, hidden: true, attr, kinder, setAttribute: (k, v) => attr.set(k, v), removeAttribute: (k) => attr.delete(k),
      getAttribute: (k) => attr.get(k), appendChild: (c) => { kinder.push(c); return c; }, focus() { fokus = id; } };
  };
  const $ = (id) => { if (!id) return null; if (!elemente.has(id)) elemente.set(id, neu(id)); return elemente.get(id); };
  const ctx = { $, ADDRESS_FIELDS: REGISTER.addressFields, LEGAL_FIELDS: REGISTER.legalFields, L: (de) => de, T: (k) => studioText(k, 'de'), TQ: (k) => studioText(k, 'de'), meldungL: (x) => x, leeren: (e) => { e.kinder.length = 0; }, el: (tag, o) => ({ tag, o, appendChild() {} }), Object };
  vm.createContext(ctx);
  vm.runInContext(quelleVon('const STAMMDATEN_FEHLER_FELD') + '\n' + quelleVon('function stammdatenFehlerFeld(') + '\n' + quelleVon('function stammdatenFehlerZeigen') + '\nthis.zeigen = stammdatenFehlerZeigen; this.KARTE = STAMMDATEN_FEHLER_FELD;', ctx);
  return { ctx, $, fokus: () => fokus };
}
test('[B6] die Fehlerliste ist role="alert"; betroffene Felder tragen aria-invalid, der Fokus steht im ersten', () => {
  assert.match(HTML, /<div id="sd-fehler" class="meldung" role="alert" tabindex="-1" hidden><\/div>/);
  const s = fehlerSandbox();
  s.ctx.zeigen(['Bitte geben Sie die Straße an.', 'Bitte geben Sie den Ort an.']);
  assert.equal(s.$('sd-fehler').hidden, false);
  assert.equal(s.$('sd-strasse').getAttribute('aria-invalid'), 'true');
  assert.equal(s.$('sd-ort').getAttribute('aria-invalid'), 'true');
  assert.equal(s.fokus(), 'sd-strasse');
  s.ctx.zeigen([]);
  assert.equal(s.$('sd-strasse').getAttribute('aria-invalid'), undefined, 'nach der Korrektur bleibt kein Feld als fehlerhaft markiert');
  assert.equal(s.$('sd-fehler').hidden, true);
});

test('[B6 · Rot-Beweis] eine Meldung ohne Feld setzt den Fokus auf die Liste, nicht ins Leere', () => {
  const s = fehlerSandbox();
  s.ctx.zeigen(['Der Bereich aus dem Entwurf ist unbekannt.']);
  assert.equal(s.fokus(), 'sd-fehler');
});

test('[B6 · Klasse] jede Meldung von validiereStammdaten, die ein Feld der Maske meint, ist einem Feld zugeordnet, und das Feld existiert', () => {
  const quelle = quelleVon('function validiereStammdaten');
  const meldungen = [...quelle.matchAll(/fehler\.push\(TQ\('([^']+)'\)\)/g)].map((m) => m[1]).concat(REGISTER.addressFields.map((f) => f.missing), REGISTER.legalFields.map((f) => f.invalid).filter(Boolean)).filter((k) => !/Entwurf/.test(studioText(k, 'de')));
  assert.ok(meldungen.length >= 7, 'zu wenige Meldungen gelesen: ' + meldungen.length);   // 8 bis S-C (10.11.2026): die Namens-Meldung der Ansprechperson entfiel, der Name ist freiwillig
  const s = fehlerSandbox();
  const karte = s.ctx.KARTE;
  assert.deepEqual(meldungen.filter((m) => !karte[m]), [], 'Meldung ohne Feld');
  for (const id of Object.values(karte)) assert.ok(MIT_LISTEN.includes('id="' + id + '"'), id + ' fehlt in der Maske');
  // Rot-Beweis: eine neue Meldung ohne Zuordnung fiele hier auf.
  const mitNeuer = meldungen.concat(['studio:pruef.neueMeldungOhneFeld']);
  assert.equal(mitNeuer.filter((m) => !karte[m]).length, 1);
});

/* ── (4) B7: Editor als Blatt ────────────────────────────────────────────── */
test('[B7] schmal öffnet der Feld-Editor als Blatt von unten; Öffnen setzt, Schließen und Ausprobieren nehmen die Klasse', () => {
  const css = stilBlock();
  const m = css.match(/@media \(max-width: 767px\)\s*\{\s*\.eigenschaften\.editor-offen \{([^}]*)\}/);
  assert.ok(m, 'keine Blatt-Regel für schmale Bildschirme');
  assert.match(m[1], /position: fixed;/);
  assert.match(m[1], /bottom: 0;/);
  assert.match(HTML, /\$\('eigenschaften'\)\.classList\.add\('editor-offen'\)/);
  assert.match(quelleVon('function schliesseEditor'), /classList\.remove\('editor-offen'\)/);
});
