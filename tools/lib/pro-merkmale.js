'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   pro-merkmale.js — woran ein Text der Pro-Inhalte zu erkennen ist (22.12.2026, Open Core: „Es kommen keine Inhalte an die
   Öffentlichkeit.“)
   ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Die Merkmale kommen zur Laufzeit aus den Pro-Sprachmodulen (`textsatz-<sprache>-pro-modul.json` neben dieser Datei unter tools/);
   diese Datei selbst trägt keinen Text. Jede Sprache, für die ein Pro-Modul liegt, zählt mit, ohne Eingriff hier.
     · Pro-Vorlagen: die Kennungen `dok:pro-vorlage-…`, jeder Titel in Anführung („…“) und jeder Satz (mit Leerzeichen, mindestens
       20 Zeichen), der nur den Pro-Vorlagen gehört.
     · Pro-Bereiche (mit `bereiche: true`): jeder Satz eines Schlüssels `pro-…`. Nicht dazu zählen die Beschriftungen (`….label`: Name
       eines Bereichs, einer Sektion oder eines Feldes; sie stehen auch im Studio als zulässige Ziele eines Feldes).
   Ein Satz, der auch im öffentlichen Textsatz steht (die gemeinsame Fußzeile, eine Feldbeschriftung), zählt nie.
   Liegt kein Pro-Modul vor, ist nichts gemessen: `pruefen` meldet `gemessen: false`, und der Aufrufer hält an.
   Aufrufer: die Release-Vorbereitung (tools/opencode-release-vorbereiten.js), die Auslieferung des Registers, der Bau der Demos
   (tools/demo-bauen.js) und die Probe des öffentlichen Zuschnitts.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const TOOLS = path.join(__dirname, '..');
const PRAEFIX = 'dok:pro-vorlage-';

/* Die Sprachmodule eines Ordners: Pro (`textsatz-<sprache>-pro-modul.json`) und öffentlich (`textsatz-<sprache>-modul.json`). */
function sprachmodule(ordner = TOOLS) {
  let namen = [];
  try { namen = fs.readdirSync(ordner); } catch (_) { namen = []; }
  const voll = (re) => namen.filter((n) => re.test(n)).sort().map((n) => path.join(ordner, n));
  return { pro: voll(/^textsatz-[a-z]+-pro-modul\.json$/), oeffentlich: voll(/^textsatz-[a-z]+-modul\.json$/) };
}

const texteVon = (o, aus = []) => {
  if (typeof o === 'string') aus.push(o);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) texteVon(v, aus);
  return aus;
};
const lies = (datei) => JSON.parse(fs.readFileSync(datei, 'utf8')).texte || {};
const istSatz = (w) => /\s/.test(w) && w.length >= 20;

/* Die Merkmale. `module`: { pro: [Pfade], oeffentlich: [Pfade] } (Vorgabe: die Module unter tools/). */
function merkmale({ bereiche = false, module = sprachmodule() } = {}) {
  const kennungen = new Set(), titel = new Set(), saetze = new Set(), andere = [];
  for (const datei of module.pro) {
    for (const [k, v] of Object.entries(lies(datei))) {
      if (!k.startsWith(PRAEFIX)) {
        if (typeof v !== 'string') continue;
        if (bereiche && /^pro-/.test(k) && !/\.label$/.test(k) && istSatz(v.trim())) saetze.add(v.trim());
        else andere.push(v);
        continue;
      }
      kennungen.add(k);
      if (typeof v !== 'string') continue;
      const w = v.trim();
      if (/\.(titel|h1)$/.test(k) && w) titel.add('„' + w + '“');
      if (istSatz(w)) saetze.add(w);
    }
  }
  // Gemeinsame Sätze stehen im öffentlichen Textsatz unter ihren eigenen Kennungen; ein Pro-Vorlagentext dort stünde unter
  // `dok:pro-vorlage-…` und fiele über die Kennung auf.
  for (const datei of module.oeffentlich) {
    for (const [k, v] of Object.entries(lies(datei))) if (!k.startsWith(PRAEFIX)) texteVon(v, andere);
  }
  for (const s of [...saetze]) if (andere.some((a) => a.includes(s))) saetze.delete(s);
  return [...kennungen, ...titel, ...saetze];
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function finder(liste) {
  if (!liste.length) return () => [];
  const re = new RegExp(liste.slice().sort((a, b) => b.length - a.length).map(esc).join('|'), 'g');
  return (text) => [...new Set(String(text).match(re) || [])];
}

/* Ein Text gegen die Merkmale: { gemessen, funde }. Ohne Pro-Modul `gemessen: false` (nie still „sauber“). */
function pruefen(text, { bereiche = false, module = sprachmodule() } = {}) {
  if (!module.pro.length) return { gemessen: false, funde: [] };
  return { gemessen: true, funde: finder(merkmale({ bereiche, module }))(text) };
}

/* Für die Auslieferungswege: eine Zeile je Datei mit Fund, oder eine Zeile „nicht gemessen“. Leer heißt: gemessen, kein Fund. */
function auslieferungPruefen(dateien, { module = sprachmodule() } = {}) {
  if (!module.pro.length) return ['Pro-Texte nicht gemessen: kein Pro-Sprachmodul (textsatz-<sprache>-pro-modul.json) gefunden'];
  const je = { false: finder(merkmale({ bereiche: false, module })), true: finder(merkmale({ bereiche: true, module })) };
  const fehler = [];
  for (const { name, text, bereiche } of dateien) {
    const f = je[!!bereiche](text);
    if (f.length) fehler.push('Pro-Text in ' + name + ': ' + f.slice(0, 3).map((x) => x.length > 60 ? x.slice(0, 57) + '…' : x).join(' | '));
  }
  return fehler;
}

module.exports = { PRAEFIX, sprachmodule, merkmale, finder, pruefen, auslieferungPruefen };
