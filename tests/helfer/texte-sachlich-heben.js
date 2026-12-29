'use strict';
/* Wortlaut-Pflege „Texte sachlich“ (28.11.2026): Belege, die einen früheren Stand als Schnappschuss festhalten,
   bleiben unangetastet; die Anpassung steht HIER, sichtbar neben dem Vergleich (Muster: mitTodesfallHinweisenGehoben).
   Gehoben wird NUR über die Paare in tests/helfer/texte-sachlich-paare.js (alter Wortlaut → neuer Wortlaut, je Sprache,
   gebildet aus dem Unterschied der Sprachmodule vor und nach der Pflege). Jede andere Abweichung bleibt rot. */
const fs = require('node:fs');
const path = require('node:path');

/* Grundteil (Oberflächenwortlaut) und jede Schwesterdatei texte-sachlich-paare-*.js, die im Ordner liegt (12.12.2026):
   die Paare mit Wortlaut von Vorlagen, Bereichen und Assistenten bleiben drinnen; öffentlich fehlt die Schwesterdatei. */
const PAARE = (() => {
  const teile = [require('./texte-sachlich-paare.js')];
  for (const n of fs.readdirSync(__dirname).filter((d) => /^texte-sachlich-paare-.+\.js$/.test(d)).sort()) teile.push(require(path.join(__dirname, n)));
  const ganz = { schluessel: {} };
  for (const t of teile) {
    for (const [s, liste] of Object.entries(t)) if (s !== 'schluessel') ganz[s] = (ganz[s] || []).concat(liste);
    for (const [s, karte] of Object.entries(t.schluessel || {})) ganz.schluessel[s] = Object.assign(ganz.schluessel[s] || {}, karte);
  }
  return ganz;
})();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function paare(sprache) { return PAARE[sprache || 'de']; }

/* Ein ganzer Textwert (Liste der Werte aus einem Beleg): genau der alte Wortlaut wird zum neuen. */
function hebeWert(wert, sprache) {
  const treffer = paare(sprache).find((p) => p[0] === wert);
  return treffer ? treffer[1] : wert;
}

/* Rohes HTML eines Belegs: der alte Wortlaut wird nur gehoben, wenn er als ganzer Textknoten oder als ganzer
   Attributwert dasteht (zwischen > und <, oder zwischen " und "), sonst bleibt er rot. */
function hebeHtml(html, sprache) {
  let h = String(html);
  /* Ein gerendertes HTML trägt den Namen der Marke, das Paar den Platzhalter: beide Formen werden gehoben, sonst nichts. */
  const mitMarke = (s) => s.split('{marke}').join('Vivodepot');
  const alle = paare(sprache).flatMap(([a, n]) => (a.includes('{marke}') || n.includes('{marke}') ? [[a, n], [mitMarke(a), mitMarke(n)]] : [[a, n]]));
  for (const [alt, neu] of alle) {
    for (const form of [alt, esc(alt)]) {
      for (const [vor, nach] of [['>', '<'], ['"', '"'], ['„', '“'], ['„', '"'], ['>', ':<'], ['>', '?<'], ['>', ' <span class="quelle-tag">']]) {
        const a = vor + form + nach;
        if (h.includes(a)) {
          const n = vor + (form === alt ? neu : esc(neu)) + nach;
          h = h.split(a).join(n);
        }
      }
    }
  }
  return h;
}

/* Umgekehrt: heutiger (neuer) Wortlaut → Wortlaut vor der Pflege, für Prüfungen, die den heutigen Text auf einen eingefrorenen Stand
   zurückführen und erst danach mit dem Beleg vergleichen. Nur Paare, deren neuer Wortlaut eindeutig auf einen alten zurückgeht. */
function senkeHtml(html, sprache) {
  const zaehl = new Map();
  for (const [alt, neu] of paare(sprache)) zaehl.set(neu, (zaehl.get(neu) || new Set()).add(alt));
  let h = String(html);
  for (const [alt, neu] of paare(sprache)) {
    if (zaehl.get(neu).size !== 1 || neu === alt) continue;
    for (const form of [neu, esc(neu)]) {
      for (const [vor, nach] of [['>', '<'], ['"', '"'], ['„', '“'], ['„', '"'], ['>', ':<'], ['>', '?<'], ['>', ' <span class="quelle-tag">']]) {
        const a = vor + form + nach;
        if (h.includes(a)) h = h.split(a).join(vor + (form === neu ? alt : esc(alt)) + nach);
      }
    }
  }
  return h;
}

function senkeWert(wert, sprache) {
  const alte = paare(sprache).filter((p) => p[1] === wert && p[0] !== wert);
  return alte.length === 1 ? alte[0][0] : wert;
}
/* Tief durch ein Objekt: jeder Textwert, der genau einem neuen Wortlaut der Paare entspricht, geht auf den alten zurück. */
function senkeTief(o, sprache) {
  if (typeof o === 'string') return senkeWert(o, sprache);
  if (Array.isArray(o)) return o.map((x) => senkeTief(x, sprache));
  if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = senkeTief(v, sprache); return r; }
  return o;
}

function hebeTief(o, sprache) {
  if (typeof o === 'string') return hebeWert(o, sprache);
  if (Array.isArray(o)) return o.map((x) => hebeTief(x, sprache));
  if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = hebeTief(v, sprache); return r; }
  return o;
}
/* Ein Dokument-HTML, in dem Text auch fortlaufend steht (nicht als eigener Knoten): heutiger Wortlaut der Schlüssel mit dem Präfix → Wortlaut vor der Pflege, als Teilzeichenkette. */
function senkeSchluessel(html, praefix, sprache) {
  let h = String(html);
  const eintraege = Object.entries(PAARE.schluessel[sprache || 'de']).filter(([k]) => k.startsWith(praefix)).map(([, v]) => v).sort((a, b) => b[1].length - a[1].length);
  for (const [alt, neu] of eintraege) {
    /* Die Anzeige hängt an eine Frage ohne Fragezeichen eines an; endet der alte Wortlaut auf „?“, würde daraus „??“ */
    for (const f of esc(neu) === neu ? [(x) => x] : [(x) => x, esc]) {
      const re = new RegExp(f(neu).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\??', 'g');
      h = h.replace(re, () => f(alt));
    }
  }
  return h;
}

module.exports = { hebeTief, senkeSchluessel, hebeWert, hebeHtml, senkeHtml, senkeWert, senkeTief, PAARE };
