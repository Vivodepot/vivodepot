'use strict';
/* wortmarke-notfall-token.test.js — zwei Farbstellen hängen an Token, nicht an freien Werten (Designhandbuch §2, §7, §11).
   1. Wortmarke: Das "DEPOT" der Wortmarke im Willkommensschirm (.lw-depot-d) gehört zum Logo. Es nimmt das Gold des Logo-Verlaufs
      (--logo-gold-*), nicht das Oberflächen-Gold (--gold), hell und nachts. Gelesen wird über das gebaute Erscheinungsbild-Modul.
   2. Notfall-Etikett: .quick-tag--urgent steht im Schutz-CSS des Gerüsts (der Selektor fällt unter das geschützte Muster)
      und trägt nur var(--notfall-flaeche) / var(--notfall-schrift). Die Werte hell, nachts und im hohen Kontrast setzt allein das Erscheinungsbild-Modul
      ab Werk; ein fremdes Profil darf sie nie setzen (ERSCHEINUNG_PROFIL_GESPERRT). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const modul = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-dummy-modul.json'), 'utf8'));
// Der Stil steht seit dem 23.12.2026 im Modul; gelesen wird der Kern mit eingesetztem Grundstil, wie ihn der Bau erzeugt.
const kern = require('../tools/lib/grundstil.js').mitGrundstil(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html')));
const HEX = /#[0-9a-f]{3,8}\b/i;
function leuchte(h) {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function kontrast(a, b) { const x = leuchte(a), y = leuchte(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

function regeln(css, selektorTest) {
  const aus = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) { const sel = m[1].trim().replace(/\s+/g, ' '); if (selektorTest(sel)) aus.push({ sel, decl: m[2] }); }
  return aus;
}

function pruefeWortmarke(stil) {
  assert.equal(typeof stil, 'string', 'Stilteil dummy im gebauten Modul');
  const hell = regeln(stil, (s) => s === 'html:not(.high-contrast) .lw-depot-d');
  const nacht = regeln(stil, (s) => s === 'html.dark-mode:not(.high-contrast) .lw-depot-d');
  assert.equal(hell.length, 1, 'eine Regel für die helle Wortmarke');
  assert.equal(nacht.length, 1, 'eine Regel für die Wortmarke nachts');
  for (const r of [...hell, ...nacht]) {
    assert.match(r.decl, /color:\s*var\(--logo-gold-[123]\)/, r.sel + ' nutzt ein --logo-gold-*-Token');
    assert.doesNotMatch(r.decl, /var\(--gold\)/, r.sel + ' nutzt nicht das Oberflächen-Gold');
    assert.doesNotMatch(r.decl, HEX, r.sel + ' ohne freien Farbwert');
  }
  for (const t of ['--logo-gold-1', '--logo-gold-3']) assert.match(String(modul.basis[t] || ''), HEX, t + ' ist im Modul gesetzt');
}

test('Wortmarke: .lw-depot-d nimmt das Logo-Gold, hell und nachts, ohne freien Wert', () => {
  pruefeWortmarke(modul.stil.dummy);
});

test('[Rot-Beleg] Wortmarke: Oberflächen-Gold oder freier Farbwert an .lw-depot-d wird gefunden', () => {
  const stil = modul.stil.dummy;
  assert.throws(() => pruefeWortmarke(stil.replace(/(html:not\(\.high-contrast\) \.lw-depot-d\s*\{[^}]*?)color:\s*var\(--logo-gold-[123]\)/, '$1color: var(--gold)')), /Logo-Gold|--logo-gold|Oberflächen-Gold|nutzt/);
  assert.throws(() => pruefeWortmarke(stil.replace(/(html:not\(\.high-contrast\) \.lw-depot-d\s*\{[^}]*?)color:\s*var\(--logo-gold-[123]\)/, '$1color: #c9a44c')), /Logo-Gold|--logo-gold|nutzt/);
});

/* Hoher Kontrast: Die Logo-Ausnahme (WCAG 1.4.3) gilt nur hell. Hier trägt „DEPOT“ die Farbe von „VIVO“ und hält 4,5:1 gegen jede Fläche,
   auf der die Startsicht steht. Kein anderer Teil des Moduls setzt im hohen Kontrast wieder Logo-Gold. */
const PROFILE = ['dummy', 'heute', 'salbei-glas'];
function pruefeWortmarkeHochkontrast(m, id) {
  const stil = Object.values(m.stil).join('\n');
  const hoch = regeln(stil, (s) => s.split(',').some((t) => /^html\.high-contrast\b.*\.lw-depot-d$/.test(t.trim())));
  assert.equal(hoch.length, 1, id + ': eine Regel für die Wortmarke im hohen Kontrast');
  const token = /^\s*color:\s*var\((--[a-z0-9-]+)\);?\s*$/.exec(hoch[0].decl);
  assert.ok(token, id + ': Farbe als Token, ohne freien Wert');
  assert.equal(token[1], '--salbei-dunkel', id + ': dieselbe Farbe wie „VIVO“ daneben');
  const wert = (t) => (m.hochkontrast || {})[t] || m.basis[t];
  for (const f of ['--white', '--cream']) {
    const k = kontrast(wert(token[1]), wert(f));
    assert.ok(k >= 4.5, id + ': „DEPOT“ auf ' + f + ' im hohen Kontrast ' + k.toFixed(2) + ':1, Soll 4,5:1');
  }
}

test('Wortmarke: im hohen Kontrast trägt .lw-depot-d die Farbe von „VIVO“, in jedem Profil mindestens 4,5:1', () => {
  for (const id of PROFILE) pruefeWortmarkeHochkontrast(JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-' + id + '-modul.json'), 'utf8')), id);
});

test('[Rot-Beleg] Wortmarke im hohen Kontrast: fehlende Regel, Logo-Gold und zu heller Token-Wert werden gefunden', () => {
  const mit = (f) => { const m = JSON.parse(JSON.stringify(modul)); f(m); return m; };
  const regel = 'html.high-contrast .lw-depot-d { color: var(--salbei-dunkel); }';
  assert.ok(modul.stil.grundlage.includes(regel), 'Vorbedingung: die Regel steht im Stilteil grundlage');
  assert.throws(() => pruefeWortmarkeHochkontrast(mit((m) => { m.stil.grundlage = m.stil.grundlage.replace(regel, ''); }), 'ohne'), /eine Regel/);
  assert.throws(() => pruefeWortmarkeHochkontrast(mit((m) => { m.stil.grundlage = m.stil.grundlage.replace(regel, regel.replace('--salbei-dunkel', '--logo-gold-3')); }), 'gold'), /dieselbe Farbe/);
  assert.throws(() => pruefeWortmarkeHochkontrast(mit((m) => { m.hochkontrast['--salbei-dunkel'] = m.basis['--logo-gold-3']; }), 'hell'), /Soll 4,5:1/);
});

/* Nacht und hoher Kontrast zugleich: Das Gerät kann beides wünschen, dann trägt html beide Klassen. Die Werte der Nacht stehen nach denen des
   hohen Kontrasts und gewinnen; die Fläche ist dunkel, „DEPOT“ braucht dort die Nachtfarbe von „VIVO“. */
function pruefeWortmarkeDoppelmodus(m, id) {
  const stil = Object.values(m.stil).join('\n');
  const farbe = (sel) => regeln(stil, (s) => s.split(',').some((t) => t.trim() === sel)).map((r) => (/color:\s*var\((--[a-z0-9-]+)\)/.exec(r.decl) || [])[1]);
  const doppelt = farbe('html.dark-mode.high-contrast .lw-depot-d');
  const einfach = farbe('html.high-contrast .lw-depot-d');
  const token = doppelt.length ? doppelt[doppelt.length - 1] : einfach[einfach.length - 1];
  assert.ok(token, id + ': Farbe der Wortmarke im Doppelmodus als Token');
  const wert = (t) => m.dunkel[t] || (m.hochkontrast || {})[t] || m.basis[t];
  for (const f of ['--white', '--cream']) {
    const k = kontrast(wert(token), wert(f));
    assert.ok(k >= 4.5, id + ': „DEPOT“ auf ' + f + ' bei Nacht und hohem Kontrast ' + k.toFixed(2) + ':1, Soll 4,5:1');
  }
  assert.equal(doppelt.length, 1, id + ': eine Regel für Nacht und hohen Kontrast zugleich');
}

test('Wortmarke: Nacht und hoher Kontrast zugleich, in jedem Profil mindestens 4,5:1', () => {
  for (const id of PROFILE) pruefeWortmarkeDoppelmodus(JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-' + id + '-modul.json'), 'utf8')), id);
});

test('[Rot-Beleg] Wortmarke im Doppelmodus: ohne die zweite Regel fällt „DEPOT“ in jedem Profil unter 4,5:1', () => {
  const regel = 'html.dark-mode.high-contrast .lw-depot-d { color: var(--salbei-nacht); }';
  for (const id of PROFILE) {
    const m = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-' + id + '-modul.json'), 'utf8'));
    assert.ok(m.stil.grundlage.includes(regel), id + ': Vorbedingung, die Regel steht im Stilteil grundlage');
    m.stil.grundlage = m.stil.grundlage.replace(regel, '');
    assert.throws(() => pruefeWortmarkeDoppelmodus(m, id), /Nacht und hohem Kontrast [0-3]\.\d+:1, Soll 4,5:1/);
  }
});

test('Notfall-Etikett: Gerüst trägt nur die Token, das Ab-Werk-Modul die Werte', () => {
  const zeilen = kern.split('\n').filter((z) => z.startsWith('.quick-tag--urgent {')).join('\n');
  const r = regeln(zeilen, (s) => s === '.quick-tag--urgent');
  assert.equal(r.length, 1, 'eine Regel .quick-tag--urgent im Schutz-CSS');
  assert.match(r[0].decl, /background:\s*var\(--notfall-flaeche\)/);
  assert.match(r[0].decl, /color:\s*var\(--notfall-schrift\)/);
  assert.doesNotMatch(r[0].decl, HEX, 'kein freier Farbwert im Gerüst');
  assert.doesNotMatch(r[0].decl, /var\(--error\)/, 'eigene Notfall-Token, nicht die Fehlerfarbe');
  assert.equal(modul.basis['--notfall-flaeche'], '#fbf3f0');
  assert.equal(modul.basis['--notfall-schrift'], '#a82a1c');
  assert.equal(modul.dunkel['--notfall-flaeche'], '#2b1a17');
  assert.equal(modul.dunkel['--notfall-schrift'], '#ff9d8f');
  for (const id of ['dummy', 'heute', 'salbei-glas']) {
    const m = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/erscheinung/erscheinungsbild-' + id + '-modul.json'), 'utf8'));
    const hc = m.hochkontrast || {};
    assert.equal(hc['--notfall-flaeche'], '#f9ebe7', id + ': Notfall-Fläche im hohen Kontrast');
    assert.equal(hc['--notfall-schrift'], '#8a1f12', id + ': Notfall-Schrift im hohen Kontrast');
    assert.ok(kontrast(hc['--notfall-schrift'], hc['--notfall-flaeche']) >= 7, id + ': Notfall im hohen Kontrast ≥ 7:1');
  }
  const muster = /"geschuetztMuster":\s*"([^"]*)"/.exec(kern);
  assert.ok(muster && new RegExp(muster[1].replace(/\\\\/g, '\\'), 'i').test('.quick-tag--urgent'),
    'der Selektor fällt unter das geschützte Muster und darf darum in keinem Modul stehen');
  const gesperrt = /const ERSCHEINUNG_PROFIL_GESPERRT = Object\.freeze\(\[([\s\S]*?)\]\)/.exec(kern);
  assert.ok(gesperrt, 'Sperrliste für fremde Profile');
  for (const t of ['--notfall-flaeche', '--notfall-schrift']) assert.ok(gesperrt[1].includes('"' + t + '"'), t + ' darf kein fremdes Profil setzen');
});
