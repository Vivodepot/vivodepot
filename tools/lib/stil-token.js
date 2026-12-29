'use strict';
/* stil-token.js — liest CSS-Regeln und Token eines Erscheinungsbild-Moduls: Regeln und Deklarationen zerlegen, die Token je Modus
   (hell, Nacht, hoher Kontrast) zusammenstellen und var()-Verweise auflösen. Rein, ohne Dateizugriff.
   Probe: tests/branding-palette-folgt-marke.test.js, tests/subdepot-band-personenfarbe.test.js. */

const { amSchirm } = require('../erscheinungsbild-modul.js');

function teilen(s, zeichen) {   // an `zeichen` teilen, nicht in Klammern oder Anführung
  const aus = []; let tiefe = 0; let q = null; let a = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '(') tiefe++;
    else if (c === ')') tiefe--;
    else if (c === zeichen && tiefe === 0) { aus.push(s.slice(a, i)); a = i + 1; }
  }
  aus.push(s.slice(a));
  return aus;
}
function deklarationen(rumpf) {
  const aus = [];
  for (const d of teilen(rumpf, ';')) {
    const t = d.trim(); if (!t) continue;
    const i = t.indexOf(':');
    aus.push([t.slice(0, i).trim(), t.slice(i + 1).trim()]);
  }
  return aus;
}
/* Regeln „Selektor { Rumpf }“ eines CSS-Texts; @media-Blöcke tragen ihre Bedingung mit. Kommentare fallen weg. */
function regeln(css) {
  const ohne = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const aus = [];
  const lauf = (s, media) => {
    let i = 0;
    while (i < s.length) {
      const auf = s.indexOf('{', i); if (auf < 0) break;
      const kopf = s.slice(i, auf).trim();
      let tiefe = 1; let j = auf + 1;
      while (j < s.length && tiefe) { if (s[j] === '{') tiefe++; else if (s[j] === '}') tiefe--; j++; }
      const rumpf = s.slice(auf + 1, j - 1);
      if (kopf.startsWith('@font-face') || kopf.startsWith('@keyframes')) { /* keine Regeln mit Selektor */ }
      else if (kopf.startsWith('@')) lauf(rumpf, kopf.replace(/^@media\s*/, ''));
      else aus.push({ selektor: kopf, media: media || null, rumpf });
      i = j;
    }
  };
  lauf(ohne, null);
  return aus;
}

/* var(--x[, rückfall]) in einer Sicht (Token → Wert) auflösen, bis nichts mehr aufzulösen ist. */
function aufloesen(wert, sicht, tiefe = 0) {
  if (tiefe > 12) return wert;
  let s = String(wert); let i;
  while ((i = s.indexOf('var(')) >= 0) {
    let t = 1; let j = i + 4;
    while (j < s.length && t) { if (s[j] === '(') t++; else if (s[j] === ')') t--; j++; }
    const innen = s.slice(i + 4, j - 1);
    const [name, ...rest] = teilen(innen, ',');
    const n = name.trim();
    const ersatz = Object.prototype.hasOwnProperty.call(sicht, n) ? aufloesen(sicht[n], sicht, tiefe + 1)
      : rest.length ? aufloesen(rest.join(',').trim(), sicht, tiefe + 1) : 'var(' + n + ')';
    if (ersatz === 'var(' + n + ')') { s = s.slice(0, i) + '\u0000' + n + '\u0001' + s.slice(j); continue; }
    s = s.slice(0, i) + ersatz + s.slice(j);
  }
  return s.replace(/\u0000([^\u0001]*)\u0001/g, 'var($1)');
}
const sicht = (modul, modus) => Object.assign({}, modul.basis, modus === 'basis' ? {} : modul[modus] || {});


/* Die Sicht der App aus einem Erscheinungsbild-Modul: die :root-Werte seines Stils in Kaskadenfolge (ohne @media → basis,
   :root.dark-mode → dunkel, @media → handy), darüber die Abschnitte basis, dunkel, hochkontrast des Moduls. Gelesen wird die Fassung am
   Schirm: Der Bau stellt Nachtregeln unter „@media not print“, was nur gedruckt gilt, zählt hier nicht. */
function appModul(app) {
  const aus = { basis: {}, dunkel: {}, hochkontrast: {}, handy: {} };
  for (const css of Object.values(amSchirm(app.stil || {}))) {
    for (const r of regeln(css)) {
      const modus = r.selektor === ':root' ? (r.media ? 'handy' : 'basis') : r.selektor === ':root.dark-mode' && !r.media ? 'dunkel' : null;
      if (!modus) continue;
      for (const [k, v] of deklarationen(r.rumpf)) if (k.startsWith('--')) aus[modus][k] = v;
    }
  }
  for (const modus of ['basis', 'dunkel', 'hochkontrast']) Object.assign(aus[modus], app[modus] || {});
  return aus;
}


module.exports = { amSchirm, teilen, deklarationen, regeln, aufloesen, sicht, appModul };
