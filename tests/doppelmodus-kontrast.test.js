'use strict';
/* doppelmodus-kontrast.test.js — Nacht und hoher Kontrast zugleich (22.12.2026).
   Beide Schalter lassen sich zusammen einschalten, und das Gerät kann beide Einstellungen zugleich melden. Bis dahin galt dann die
   Nacht mit einzelnen Regeln des hohen Kontrasts: schwarzer Auswahlpfeil auf dunklem Feld, helle Tinte auf dem weißen Hilfe-Blatt.
   Gehalten wird am Erscheinungsbild-Modul je Profil und an den Teilen-Seiten:
   1. der Block für beide Modi ist der letzte Stilteil und schlägt damit beide Einzelebenen;
   2. Text hält 7:1, Linien und Ränder von Bedienelementen halten 3:1, auf jeder Grundfläche;
   3. Hilfe-Blatt, Auswahlpfeil, Eingabefelder, aktiver Eintrag der Vollmacht, Fehlerlinien und der Hauptknopf haben ihre Regel;
   4. Teilen-Seiten und Formatvorlagen tragen denselben Block. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { amSchirm, doppelmodusLesen, SELEKTOR_DOPPELMODUS, TEIL_DOPPELMODUS } = require('../tools/erscheinungsbild-modul.js');

const REPO = path.join(__dirname, '..');
const PROFILE = ['dummy', 'salbei-glas', 'heute'];
// Gemessen wird die Fassung am Schirm; was auf dem Blatt gilt, prüft tests/druck-nacht.test.js.
const modul = (id) => { const m = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-' + id + '-modul.json'), 'utf8')); return { ...m, stil: amSchirm(m.stil) }; };

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const leucht = (h) => {
  const s = h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h;
  assert.match(s, /^#[0-9a-f]{6}$/i, 'Farbe als Hexwert erwartet: ' + h);
  const r = [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  return 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]);
};
const kontrast = (a, b) => { const x = leucht(a), y = leucht(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* Die Token, wie sie bei beiden Klassen gelten: basis, hoher Kontrast, Nacht, dann der Block für beide. */
function tokens(m, mitBlock = true) {
  return Object.assign({}, m.basis, m.hochkontrast, m.dunkel, mitBlock ? doppelmodusLesen(m) : {});
}
function wert(t, name) {
  let v = t[name];
  for (let i = 0; i < 9 && /^var\(/.test(v || ''); i++) v = t[/^var\(\s*(--[\w-]+)/.exec(v)[1]];
  // Durchscheinende Fläche (Feld in der Nacht allein): die Farbe, die auf der Karte daraus wird.
  const d = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(v || '');
  if (!d || name === '--white') return v;
  const g = wert(t, '--white');
  return '#' + [1, 2, 3].map((i) => Math.round(d[i] * d[4] + parseInt(g.slice(2 * i - 1, 2 * i + 1), 16) * (1 - d[4])).toString(16).padStart(2, '0')).join('');
}

const GRUND = ['--cream', '--white', '--salbei-light'];
const TEXT = ['--ink', '--ink2', '--ink3', '--link', '--warten-text', '--salbei-nacht', '--vollmacht-pause', '--verwaltet-nacht', '--dezent-nacht',
  '--feld-fehler-schrift', '--notfall-schrift'];
const BEDIENUNG = ['--line', '--feld-kante', '--salbei-mid', '--salbei-rand', '--success', '--warning', '--feld-fehler-schrift'];
const PAARE = [['--auf-akzent', '--salbei-dunkel'], ['--auf-akzent', '--error'], ['--auf-akzent', '--modus-notfall'],
  ['--feld-fehler-schrift', '--fehler-flaeche'], ['--notfall-schrift', '--notfall-flaeche'], ['--warten-text', '--flaeche-warnung'],
  ['--ink', '--feld-flaeche'], ['--ink', '--flaeche-warnung'], ['--ink', '--flaeche-hinweis'], ['--cream', '--success']];

function schwach(t) {
  const aus = [];
  const pruefe = (a, b, soll) => { const k = kontrast(wert(t, a), wert(t, b)); if (k < soll) aus.push(a + ' auf ' + b + ' ' + k.toFixed(2) + ':1 (Soll ' + soll + ')'); };
  for (const g of GRUND) { for (const n of TEXT) pruefe(n, g, 7); for (const n of BEDIENUNG) pruefe(n, g, 3); }
  for (const [a, b] of PAARE) pruefe(a, b, 7);
  return aus;
}

for (const id of PROFILE) {
  test('[Doppelmodus·' + id + '] Text hält 7:1 und Bedienelemente halten 3:1 auf jeder Grundfläche', () => {
    assert.deepEqual(schwach(tokens(modul(id))), []);
  });

  test('[Doppelmodus·' + id + '·Rot-Beweis] ohne den Block für beide Modi fallen Paare durch', () => {
    const ohne = schwach(tokens(modul(id), false));
    assert.ok(ohne.some((f) => f.startsWith('--ink3 ')), ohne.join('; '));
    assert.ok(ohne.some((f) => f.startsWith('--line ')), ohne.join('; '));
  });

  test('[Doppelmodus·' + id + '] der Block ist am Schirm der letzte Stilteil und genau eine Regel', () => {
    const m = modul(id);
    assert.equal(Object.keys(m.stil).pop(), TEIL_DOPPELMODUS);
    assert.ok(m.stil[TEIL_DOPPELMODUS].startsWith(SELEKTOR_DOPPELMODUS + ' {'));
    assert.ok(Object.keys(doppelmodusLesen(m)).length > 0);
  });
}

/* Regeln mit genau diesem Selektoranfang, Kommentare entfernt; url(…) bleibt ganz. */
function rumpf(stil, selektor) {
  const css = Object.values(stil).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const i = css.indexOf(selektor);
  if (i < 0) return null;
  const a = css.indexOf('{', i); return css.slice(a + 1, css.indexOf('}', a));
}
const DM = SELEKTOR_DOPPELMODUS + ' ';
const REGELN = [
  ['Auswahlpfeil', DM + 'select', /stroke='%23f0f3ee'/],
  ['Feldfläche', DM + ':is(input:not([type="checkbox"])', /background-color: var\(--feld-flaeche\); color: var\(--ink\); color-scheme: dark/],
  ['Platzhalter', DM + ':is(input, textarea)::placeholder', /color: color-mix\(in srgb, var\(--ink\) 60%, var\(--feld-flaeche\)\)/],
  ['gesperrtes Feld', DM + ':is(input, select, textarea):disabled', /opacity: 1/],
  ['Vollmacht, aktiver Eintrag', DM + '#app.modus-vollmacht :is(.nav-item.aktiv', /color: var\(--ink\)/],
  ['Fehlerlinie', DM + ':is(.modal-fehler, .modal input.feld-fehler)', /border-color: var\(--feld-fehler-schrift\)/],
  ['gesperrtes Feld, Rand', DM + ':is(input:not([type="checkbox"]):not([type="radio"]), select, textarea):disabled', /border-color: var\(--feld-kante\)/],
  ['Fehlerfeld, Rand', DM + ':is(input, select, textarea).feld-fehler', /border-color: var\(--feld-fehler-schrift\)/],
  ['Ränder der Kopfzeile', DM + '.topbar :is(.a11y-btn, .btn)', /border-color: var\(--auf-akzent\)/],
  ['Kartenrand', DM + '#app :is(.feldgruppen-karte, .situation-block)', /border-color: var\(--line\)/],
  ['Hauptknopf', ':where(' + SELEKTOR_DOPPELMODUS + ') :is(.btn, .vd-knopf--haupt)', /border-color: var\(--salbei-mid\)/],
];
const fehlend = (stil) => REGELN.filter(([, sel, soll]) => !soll.test(rumpf(stil, sel) || '')).map(([n]) => n);

test('[Doppelmodus·Regeln] jede Stelle mit fester Farbe hat ihre Regel für beide Modi, in jedem Profil', () => {
  for (const id of PROFILE) assert.deepEqual(fehlend(modul(id).stil), [], id);
});

test('[Doppelmodus·Regeln·Rot-Beweis] eine entfernte Regel fällt auf', () => {
  const stil = { grundlage: modul('dummy').stil.grundlage.replace(DM + 'select {', 'html.high-contrast select {') };
  assert.deepEqual(fehlend(stil), ['Auswahlpfeil']);
});

test('[Doppelmodus·Platzhalter] hält 7:1, und der eingetragene Text hat mindestens 2,5-mal so viel Kontrast wie der Platzhalter', () => {
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  for (const id of PROFILE) {
    const t = tokens(modul(id)), feld = wert(t, '--feld-flaeche'), ink = wert(t, '--ink');
    const misch = '#' + hex(ink).map((c, i) => Math.round(0.6 * c + 0.4 * hex(feld)[i]).toString(16).padStart(2, '0')).join('');
    assert.ok(kontrast(misch, feld) >= 7, id + ' ' + kontrast(misch, feld).toFixed(2));
    assert.ok(kontrast(ink, feld) >= 2.5 * kontrast(misch, feld), id + ': leeres Feld sieht ausgefüllt aus');
  }
});

/* Benannte Ausnahme vom Ziel 7:1 (22.12.2026): die Wortmarke in der Kopfzeile ist Logo. Sie hält mindestens 4,5:1; die gemessenen
   Kontraste stehen hier, damit eine Änderung an Schrift oder Fläche auffällt. Andere Schrift der Kopfzeile fällt nicht darunter. */
const WORTMARKE_KOPFZEILE = {
  dummy: { '--wortmarke-vivo': '6.07', '--wortmarke-depot': '5.48' },
  'salbei-glas': { '--wortmarke-vivo': '6.07', '--wortmarke-depot': '5.48' },
  heute: { '--wortmarke-vivo': '6.07', '--wortmarke-depot': '5.29' },
};
test('[Doppelmodus·Ausnahme Wortmarke] beide Teile in der Kopfzeile halten 4,5:1 und die eingetragenen Kontraste', () => {
  assert.deepEqual(Object.keys(WORTMARKE_KOPFZEILE), PROFILE);
  for (const id of PROFILE) {
    const m = modul(id), t = tokens(m), stil = Object.values(m.stil).join('\n');
    assert.match(stil, /\.lw-vivo \{ color: var\(--wortmarke-vivo\); \}/);
    assert.match(stil, /\.lw-depot \{ color: var\(--wortmarke-depot\); \}/);
    for (const [teil, soll] of Object.entries(WORTMARKE_KOPFZEILE[id])) {
      const k = kontrast(wert(t, teil), wert(t, '--salbei-dunkel'));
      assert.ok(k >= 4.5, id + ' ' + teil + ' ' + k.toFixed(2));
      assert.equal(k.toFixed(2), soll, id + ' ' + teil);
    }
  }
});

test('[Doppelmodus·Hilfe] das Hilfe-Blatt bleibt weißes Papier mit Papierschrift', () => {
  const m = modul('dummy'), t = tokens(m);
  const r = rumpf({ d: m.stil.dummy }, DM + '.hilfe-blatt');
  const farbe = /(?:^|;)\s*color:\s*var\((--[\w-]+)\)/.exec(r || '');
  assert.ok(farbe, 'Regel ' + DM + '.hilfe-blatt fehlt');
  const papier = wert(t, '--dok-papier');
  assert.ok(kontrast(wert(t, farbe[1]), papier) >= 7);
  assert.ok(kontrast(wert(t, '--ink'), papier) < 1.5, 'Rot-Beweis: mit --ink wäre das Blatt weiß auf weiß');
});

/* Die Teilen-Seiten bekommen ihre Gestaltung beim Fertigen aus diesem Bereich (tools/lib/seiten-fertigen.js setzt ihn vor jedes Stilblatt). */
const TEILEN = [['Bereich der Teilen-Seiten', require('../tools/teilen-erscheinung-backen.js').regionErzeugen(modul('dummy'))]];

/* Marke „fehlt“ in der Nacht, auch ohne hohen Kontrast: --error lag dort auf --fehler-flaeche bei 2,33:1. */
const NACHTMARKE = /(?:^|\n)\s*html\.dark-mode( \.vd-formate)? \.vd-marke--fehlt[^{]*\{ color: var\((--[\w-]+)\); \}/;
function nachtmarke(css, t) { const m = NACHTMARKE.exec(css); return kontrast(wert(t, m ? m[2] : '--error'), wert(t, '--fehler-flaeche')); }
test('[Nacht·Marke fehlt] die Schrift hält 4,5:1 in der Nacht und 7:1 bei beiden Modi, in App, Formatvorlagen und Teilen-Seiten', () => {
  const lies = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
  for (const id of PROFILE) {
    const m = modul(id), nacht = Object.assign({}, m.basis, m.dunkel);
    assert.ok(nachtmarke(m.stil.grundlage, nacht) >= 4.5, id + ' Nacht');
    assert.ok(nachtmarke(m.stil.grundlage, tokens(m)) >= 7, id + ' beide Modi');
    assert.ok(nachtmarke('', nacht) < 4.5, 'Rot-Beweis: ohne die Regel fällt ' + id + ' durch');
  }
  const m = modul('dummy'), nacht = Object.assign({}, m.basis, m.dunkel);
  assert.ok(nachtmarke(lies('tools/erscheinung/vd-formate.css'), nacht) >= 4.5, 'VD-FORMATE');
  for (const [f, css] of TEILEN) {
    assert.ok(css.includes('\n@media (prefers-color-scheme: dark) { .vd-formate .vd-marke--fehlt { color: var(--feld-fehler-schrift); } }'), f);
  }
});

test('[Doppelmodus·Teilen] die Teilen-Seiten tragen den Block als letzte Abfrage, mit denselben Werten', () => {
  const t = tokens(modul('dummy'));
  const kopf = '@media (prefers-color-scheme: dark) and (prefers-contrast: more) { ';
  for (const [f, css] of TEILEN) {
    for (const wurzel of [':root', '.vd-formate']) {
      const a = css.indexOf(kopf + wurzel + ' { ');
      assert.ok(a > 0, f + ': Block für ' + wurzel);
      assert.ok(a > css.indexOf('@media (prefers-contrast: more) { ' + wurzel + ' { '), f + ': steht nach der Abfrage für hohen Kontrast');
      const block = css.slice(a, css.indexOf('}', a));
      const hk = css.indexOf('@media (prefers-contrast: more) { ' + wurzel + ' { ');
      const vorher = css.slice(hk, css.indexOf('}', hk));
      const da = Object.fromEntries([...block.matchAll(/(--[a-z0-9-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
      for (const [n, v] of Object.entries(da)) assert.equal(v, t[n], f + ' ' + wurzel + ' ' + n);
      // Was die Abfrage für hohen Kontrast auf hell stellt, muss dieser Block zurückstellen.
      for (const m of vorher.matchAll(/(--[a-z0-9-]+):/g)) assert.ok(da[m[1]], f + ' ' + wurzel + ': ' + m[1] + ' fehlt im Block für beide');
    }
  }
});

test('[Doppelmodus·Formatvorlagen] VD-FORMATE trägt den Block nach der Nacht', () => {
  const css = fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'vd-formate.css'), 'utf8');
  const a = css.indexOf('\n' + DM + '.vd-formate {');
  assert.ok(a > css.indexOf('\nhtml.dark-mode .vd-formate') && a > 0);
  const t = tokens(modul('dummy'));
  for (const m of css.slice(a, css.indexOf('}', a)).matchAll(/(--[a-z0-9-]+): ([^;]+);/g)) assert.equal(m[2], t[m[1]], m[1]);
});

/* Gedrückter Schalter der Kopfzeile: helles Feld mit grünem Zeichen in jedem Modus. Eine Nachtregel, die jeden Schalter färbt, lag über
   der Regel für den gedrückten Zustand (Zeichen nachts 2,5:1, bei beiden Modi 1,3:1). */
const nachtfaerbt = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, , r]) => /(?:^|;)\s*(?:background|color)\s*:/.test(r))
  .flatMap(([, s]) => s.split(',').map((x) => x.trim())).filter((s) => /html\.dark-mode/.test(s) && /\.a11y-btn(?!:not\(\[aria-pressed="true"\]\))/.test(s));
test('[Nacht·gedrückter Schalter] helles Feld, grünes Zeichen mit 4,5:1, und keine Nachtregel liegt darüber', () => {
  for (const id of PROFILE) {
    const m = modul(id), css = Object.values(m.stil).join('\n');
    assert.match(rumpf(m.stil, '.a11y-btn[aria-pressed="true"] {') || '', /background: var\(--auf-akzent\); color: var\(--salbei-dunkel\)/, id);
    assert.deepEqual(nachtfaerbt(css), [], id);
    for (const t of [Object.assign({}, m.basis, m.dunkel), tokens(m)]) assert.ok(kontrast(wert(t, '--auf-akzent'), wert(t, '--salbei-dunkel')) >= 4.5, id);
  }
  assert.deepEqual(nachtfaerbt('html.dark-mode .a11y-btn { background: #000000; }'), ['html.dark-mode .a11y-btn'], 'Rot-Beweis');
});
