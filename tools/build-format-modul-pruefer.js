#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   build-format-modul-pruefer.js — die Format-Modul-Prüfung des Kerns, im Studio
   ────────────────────────────────────────────────────────────────────────────
   DER BEFUND. Das Studio führte eine Handkopie von `formatModulPruefen` samt
   Schlüssellisten. Sie kannte nur Einlese-Module; jedes Ausgabe-Format, das der
   Kern lernte (Schreiber, XML-Namensräume, Vorprüfung, Standard, Messreihe,
   Ausgabe-Vorlage, vct), stand im Wächter `tools/handkopien-gegen-original-pruefen.js`
   als benannte Ausnahme — und konnte im Studio nicht als Modul entstehen.

   DER WEG IST DER DES TORWÄCHTERS (tools/build-torwaechter.js): die Region trägt
   den Prüfer SELBST, wörtlich derselbe Quelltext, der beim Empfänger entscheidet.
   Neu ist nur, dass die Liste der mitgehenden Definitionen nicht von Hand geführt
   wird: der Erzeuger geht von `formatModulPruefen` (und den `kanalGrund`-Funktionen
   der Schreiber) aus und nimmt jede Top-Level-Definition des Kerns mit, die davon
   erreicht wird. Lernt der Kern eine neue Prüfung, reist sie ohne Handarbeit mit.

   DIE GRENZE — was nicht wörtlich mitgeht, sondern als DATEN aus dem geladenen Kern:
     (Formate, Leser, Schreiber und Lesarten stehen als `pruefFormate` in tools/studio-register-modul.json; in der Studio-Datei
     steht keine Liste davon, der Fertigungsschritt setzt sie ein.)
     · formatListe(richtung) und die BY_ID-Tafeln: nur `id` und
       `fruehereKennungen` (die Prüfung fragt nur „reserviert?"),
     · formatKennungenAbWerk(): alle Kennungen der mitgelieferten Format-Module, auch früherer und verworfener,
     · formatZuordnung(kennung): nur die Zuordnungen, die die Prüfung liest (heute die Papierformate `plan-blatt`),
     · FORMAT_LESER: je Kennung `fruehereKennungen` (die Prüfung fragt nur „löst auf?"),
     · FORMAT_SCHREIBER: je Kennung `fruehereKennungen`, `mime`, `endung` und
       `kanalGrund` — dieser als Verweis auf die wörtlich mitgehende Funktion; ein Schreiber aus formats/ (U2-ADR-146, Nachtrag
       23.12.2026) trägt statt der Funktion seine Regeln als Daten (`kanalRegeln`), gelesen von `_writerChannelReason`,
     · bereicheAlle(): die eingebauten Bereiche als Kennungen (die Felder stehen nicht in der Region, sondern in
       tools/studio-register-modul.json, `pruefFelder`; der Fertigungsschritt setzt sie ein, tools/lib/studio-register.js),
     · _sektorAusKatalog(): je Bereich die Felder mit `id`, `typ`, Unterfeldern, `codeListe` und den Kennungen der
       `chipAngaben` (Chipzuordnung, M6) —
       genau das, was `feldDefFuer`/`_listenFeldDef` in der Prüfung lesen,
     · _formatFunction(name): im Kern die Funktionen der Formate (heute die Abbildungen eines Codefelds beim Lesen und
       Schreiben); die Prüfung fragt nur, ob es sie gibt. Ohne diese Grenze reiste mit den Formaten der halbe Kern mit.
     · STROM_LESER (U2-ADR-530): die Lesarten der Messreihe, nur mit der Angabe, ob eine ein Behälter ist; die
       Leser selbst laufen im Kern, die Prüfung fragt nur, ob es die Lesart gibt.
     · _formatModulText: die Beschriftung in der Sprache der Anzeige gilt nur für Module ab Werk eines Produkts
       (über den Textsatz des Kerns); das Studio trägt keine, also gilt der Text des Moduls.
     · _autoritativTypDef (U2-ADR-533): die Kennungen der eingebauten Dokumenttypen, medizinisch als Paketnamen, Bildung als
       Kennung; die Typ-Tafeln des Kerns tragen Beschriftungen aus dem Textsatz, die Prüfung fragt nur „eingebaut?".
     · ANHANG_ROLLEN: die Rollen eines Anhangs; die Liste ist in der Quelle leer, steht mit ihren Marken vor der Kapsel und wird
       vom Bau gefüllt wie im Kern (tools/lib/ab-werk-listen.js).
     · ENTRY_KEYS: die Schlüssel, die ein Eintrag tragen kann, aus dem Inhalts-Modul der Arten von Einträgen (`entry-kinds`).
     · codeFieldList (24.12.2026): which fields take their value from a code list, from the content module `bereich-ablauf` (`codeFields`),
       as `pruefFormate.codeFields` in the register.
     · FORMAT_VERTRETER_FELDER (24.12.2026): the fields of a representative (name and address), in the core from the content module
       `bereich-ablauf`; here as `pruefFormate.representativeFields` in the register.
     · rechtsraumCodeliste (Nachtrag 02.12.2026, Antragsfrage mit Codeliste): im Kern die Liste aus dem Rechtsraum-Modul der
       Zusammenstellung. Das Studio trägt keinen Rechtsraum einer Zusammenstellung, also keine Liste: eine Antragsfrage mit
       `codeliste` prüft dort erst der Kern beim Einlass. Ohne diese Grenze reiste die ganze Rechtsraum-Prüfung mit.
   Eine Definition, die die Prüfung erreicht und weder mitgeht noch hier als Grenze
   steht, gibt es nicht: der Erzeuger nimmt alles Erreichte mit. Erreicht er eine
   Funktion des Kerns, die den Zustand der Anwendung liest, wächst die Region
   sichtbar — der Diff zeigt es, und die Grenze wird hier benannt erweitert.

   DIE EINE LÜCKE, wie beim Torwächter: die Region prüft gegen die Kern-Fassung,
   die beim Erzeugen galt. Angedockte Bereiche und Formate kennt sie nicht.

   Aufruf:
     node tools/build-format-modul-pruefer.js            → schreibt die Region und die Felder im Register des Studios
     node tools/build-format-modul-pruefer.js --check    → schreibt nichts, meldet Drift (Exit 1)
     node tools/build-format-modul-pruefer.js --generator <pfad>   → --check gegen EINE Kopie der Studio-Datei
   Probe: tests/format-modul-pruefer-region.test.js.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const GENERATOR = path.join(REPO, 'vivodepot-studio.html');
const SR = require('./lib/studio-register.js');
const { ORIGINALE_GESUNDHEIT_PFAD } = require('./lib/vier-produkte.js');
const { inhaltAlsDaten, registerTabellen } = require('./lib/studio-register-tables.js');

const BEGIN = '/* FORMAT-MODUL-PRUEFER:BEGIN — generierter Bereich (tools/build-format-modul-pruefer.js); Quelle: vivodepot.html formatModulPruefen */';
const ENDE = '/* FORMAT-MODUL-PRUEFER:END */';

const WURZEL = 'formatModulPruefen';
const GRENZE = Object.freeze(['formatListe', 'formatKennungenAbWerk', 'formatZuordnung', 'EXPORT_FORMAT_BY_ID', 'IMPORT_FORMAT_BY_ID',
  'FORMAT_LESER', 'FORMAT_SCHREIBER', 'bereicheAlle', '_sektorAusKatalog',
  '_formatFunction', 'STROM_LESER', '_formatModulText', '_autoritativTypDef', 'rechtsraumCodeliste', 'codeFieldList', 'ENTRY_KEYS', 'FORMAT_VERTRETER_FELDER', 'ANHANG_ROLLEN']);
// Lists that the build fills (tools/lib/ab-werk-listen.js) stand in the region with their marks, outside the capsule; without the marks the build cannot fill them.
const FILLED_LISTS = Object.freeze(['ANHANG-ROLLEN']);
function filledListsOf(kernQuelle) {
  return FILLED_LISTS.map((name) => {
    const end = '/* ' + name + ':END */';
    const a = kernQuelle.indexOf('/* ' + name + ':BEGIN'), b = kernQuelle.indexOf(end, a);
    if (a < 0 || b < 0) throw new Error('list not in the kernel: ' + name);
    return kernQuelle.slice(a, b + end.length);
  });
}

/* ── Zerleger: Zeichenketten, Vorlagen, Kommentare und reguläre Ausdrücke überspringen ──
   Gibt je Skript-Körper die Top-Level-Definitionen mit ihrem wörtlichen Text und den
   Kennungen zurück, die sie nennen (ohne Eigenschaftsnamen nach `.` und ohne Schlüssel
   in Objektliteralen). Genau genug für den Kern, der in Anweisungen mit `;` und in
   Funktionsdeklarationen auf oberster Ebene geschrieben ist; was er nicht versteht,
   wirft er laut. */
const KENNUNG_START = /[A-Za-z_$]/;
const KENNUNG_TEIL = /[\w$]/;
const VOR_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', '']);
const SCHLUESSELWORT_VOR_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

function zerlegen(code) {
  const defs = [];
  // Der Hauptblock des Kerns steht in einer sofort ausgeführten Funktion: seine Definitionen liegen eine Klammer- und
  // eine Blockstufe tiefer. Diese Stufe ist dann die „oberste Ebene“.
  const basis = /^\s*(?:["']use strict["'];\s*)?\(function\s*\(\)\s*\{/.test(code) ? 2 : 0;
  let i = 0, tiefe = 0, letztes = '', letztesWort = '';
  let aktuell = null;              // { name, art, start, kennungen:Set, kopfTiefe }
  const vorlagenStapel = [];       // Tiefe beim Eintritt in `${`
  const n = code.length;
  const kennungMerken = (wort, vorher) => {
    if (!aktuell) return;
    if (vorher === '.') return;
    aktuell.kennungen.add(wort);
  };
  const abschliessen = (ende) => {
    aktuell.text = code.slice(aktuell.start, ende);
    defs.push(aktuell);
    aktuell = null;
  };
  while (i < n) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2); if (e < 0) throw new Error('Kommentar ohne Ende'); i = e + 2; continue; }
    if (c === '\'' || c === '"') {
      i++;
      while (i < n && code[i] !== c) { if (code[i] === '\\') i++; if (code[i] === '\n') throw new Error('Zeilenende in Zeichenkette bei ' + i); i++; }
      i++; letztes = 'w'; letztesWort = ''; continue;
    }
    if (c === '`') { i = vorlageLesen(code, i + 1, vorlagenStapel, tiefe); letztes = 'w'; letztesWort = ''; continue; }
    if (c === '/') {
      const regex = VOR_REGEX.has(letztes) || SCHLUESSELWORT_VOR_REGEX.has(letztesWort);
      if (regex) {
        i++; let klasse = false;
        while (i < n) {
          const d = code[i];
          if (d === '\\') { i += 2; continue; }
          if (d === '\n') throw new Error('Zeilenende in regulärem Ausdruck bei ' + i);
          if (d === '[') klasse = true; else if (d === ']') klasse = false; else if (d === '/' && !klasse) break;
          i++;
        }
        i++; while (i < n && /[a-z]/.test(code[i])) i++;
        letztes = 'w'; letztesWort = ''; continue;
      }
    }
    if (KENNUNG_START.test(c) && !(i > 0 && KENNUNG_TEIL.test(code[i - 1]))) {
      let e = i + 1; while (e < n && KENNUNG_TEIL.test(code[e])) e++;
      const wort = code.slice(i, e);
      // Definition auf oberster Ebene?
      if (tiefe === basis && !aktuell && (letztes === '' || letztes === ';' || letztes === '}' || letztes === 'w' && letztesWort === '')) {
        const rest = code.slice(i, i + 200);
        let m = rest.match(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/);
        if (m) aktuell = { name: m[1], art: 'funktion', start: i, kennungen: new Set(), koerperGesehen: false };
        else if ((m = rest.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/))) aktuell = { name: m[1], art: 'wert', start: i, kennungen: new Set() };
      }
      // Schlüssel eines Objektliterals (`{ name:` oder `, name:`) ist keine Kennung.
      let k = e; while (k < n && (code[k] === ' ' || code[k] === '\t')) k++;
      const istSchluessel = code[k] === ':' && code[k + 1] !== ':' && (letztes === '{' || letztes === ',');
      if (!istSchluessel) kennungMerken(wort, letztes);
      letztes = 'w'; letztesWort = wort; i = e; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c)) { while (i < n && /[0-9a-zA-Z_.]/.test(code[i])) i++; letztes = 'w'; letztesWort = ''; continue; }
    if (c === '{' || c === '(' || c === '[') {
      tiefe++;
      if (c === '{' && aktuell && aktuell.art === 'funktion' && tiefe === basis + 1) aktuell.koerperGesehen = true;
    } else if (c === '}' || c === ')' || c === ']') {
      if (c === '}' && vorlagenStapel.length && vorlagenStapel[vorlagenStapel.length - 1] === tiefe) {
        vorlagenStapel.pop();
        i = vorlageLesen(code, i + 1, vorlagenStapel, tiefe);
        letztes = 'w'; letztesWort = ''; continue;
      }
      tiefe--;
      if (tiefe < 0) throw new Error('Klammer ohne Gegenstück bei ' + i);
      if (c === '}' && tiefe === basis && aktuell && aktuell.art === 'funktion' && aktuell.koerperGesehen) { abschliessen(i + 1); letztes = '}'; letztesWort = ''; i++; continue; }
    } else if (c === ';' && tiefe === basis && aktuell && aktuell.art === 'wert') { abschliessen(i + 1); letztes = ';'; letztesWort = ''; i++; continue; }
    if (c === '.' && code[i + 1] === '.' && code[i + 2] === '.') { letztes = ','; letztesWort = ''; i += 3; continue; }
    letztes = c; letztesWort = ''; i++;
  }
  if (aktuell) throw new Error('Definition ohne Ende: ' + aktuell.name);
  return defs;
}
// Liest eine Vorlage ab dem Zeichen nach dem öffnenden ` bis zu ihrem Ende oder bis `${`.
function vorlageLesen(code, i, stapel, tiefe) {
  while (i < code.length) {
    const d = code[i];
    if (d === '\\') { i += 2; continue; }
    if (d === '`') return i + 1;
    if (d === '$' && code[i + 1] === '{') { stapel.push(tiefe); return i + 2; }
    i++;
  }
  throw new Error('Vorlage ohne Ende');
}

function skriptKoerper(html) {
  const koerper = [];
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    if (/type=["']?(application\/(ld\+)?json|importmap|text\/plain)/i.test(m[1])) continue;
    koerper.push(m[2]);
  }
  return koerper;
}

function definitionenDesKerns(kernQuelle) {
  const alle = new Map();
  const reihe = [];
  for (const k of skriptKoerper(kernQuelle)) {
    for (const d of zerlegen(k)) {
      if (alle.has(d.name)) continue;   // die erste Definition gilt (wie im gemeinsamen Geltungsbereich)
      // Eine Tabelle aus einem Inhalts-Modul geht als Daten mit, nicht als Zugriff auf den Steckplatz des Kerns.
      const daten = inhaltAlsDaten(d.text, true);
      if (daten !== d.text) { d.text = daten; d.kennungen = new Set(); }
      alle.set(d.name, d);
      reihe.push(d.name);
    }
  }
  return { alle, reihe };
}

/* Die Schreiber, die beim Andocken eine eigene Prüfung fahren: `kanalGrund: (k) => NAME(k)`.
   Eine andere Form wirft — dann ist der Erzeuger zu erweitern, nicht still zu überspringen. */
function kanalGrundNamen(def) {
  const namen = [];
  const re = /kanalGrund\s*:\s*([^,\n]+)/g;
  let m;
  while ((m = re.exec(def.text))) {
    const f = m[1].trim().match(/^\(k\)\s*=>\s*([A-Za-z_$][\w$]*)\(k\)$/);
    if (!f) throw new Error('FORMAT_SCHREIBER: kanalGrund in unbekannter Form: ' + m[1].trim());
    namen.push(f[1]);
  }
  return namen;
}

function huelle(alle, wurzeln) {
  const grenze = new Set(GRENZE);
  const drin = new Set();
  const stapel = wurzeln.slice();
  while (stapel.length) {
    const n = stapel.pop();
    if (drin.has(n) || grenze.has(n)) continue;
    const d = alle.get(n);
    if (!d) throw new Error('Definition nicht im Kern: ' + n);
    drin.add(n);
    for (const k of d.kennungen) if (k !== n && alle.has(k) && !drin.has(k)) stapel.push(k);
  }
  return drin;
}

function pruefungAusKern(kernQuelle) {
  const { alle, reihe } = definitionenDesKerns(kernQuelle);
  for (const g of GRENZE) if (!alle.has(g)) throw new Error('Grenze nicht im Kern: ' + g);
  const schreiber = kanalGrundNamen(alle.get('FORMAT_SCHREIBER'));
  const drin = huelle(alle, [WURZEL, '_writerChannelReason'].concat(schreiber));
  const texte = reihe.filter((n) => drin.has(n)).map((n) => inhaltAlsDaten(alle.get(n).text));   // was mitgeht, braucht seinen Schlüssel im Register
  return { texte, namen: reihe.filter((n) => drin.has(n)), schreiber };
}

/* Die Daten der Grenze, aus dem GELADENEN Kern — dieselbe Quelle, nur ohne die Laufzeit. */
// Die Zuordnungen, die der mitgehende Quelltext nennt; eine neue reist ohne Handarbeit mit.
function zuordnungenIn(texte) {
  return Array.from(new Set(texte.flatMap((t) => [...t.matchAll(/formatZuordnung\('([^']+)'\)/g)].map((m) => m[1])))).sort();
}
// Of `format-angaben` only the lines that the travelling source names (`formatAngaben('…')`): the studio gets nothing it does not need.
function tableIn(texte, name, table) {
  if (name !== 'format-angaben') return table;
  const used = [...new Set(texte.flatMap((t) => [...t.matchAll(/formatAngaben\('([^']+)'\)/g)].map((m) => m[1])))].sort();
  for (const k of used) if (!table[k]) throw new Error('format-angaben: the line ' + k + ' is missing');
  return Object.fromEntries(used.map((k) => [k, table[k]]));
}
function grenzDaten(texte) {
  const { ladeKern } = require('../tests/load-kern.js');
  const { V } = ladeKern();
  const kurz = (liste) => liste.map((f) => ({ id: f.id, fruehereKennungen: (f.fruehereKennungen || []).slice() }));
  const tafel = (o) => Object.keys(o).sort().map((k) => [k, { fruehereKennungen: (o[k].fruehereKennungen || []).slice() }]);
  const schreiber = Object.keys(V.FORMAT_SCHREIBER).sort().map((k) => {
    const e = V.FORMAT_SCHREIBER[k];
    return [k, { fruehereKennungen: (e.fruehereKennungen || []).slice(), mime: e.mime || null, endung: e.endung || null,
      ...(e.kompakt ? { kompakt: true } : {}), ...(e.kanalRegeln ? { kanalRegeln: e.kanalRegeln } : {}) }];
  });
  const sektoren = V.bereicheAlle().map((s) => {
    const sek = V._sektorAusKatalog(s.id) || { sektionen: [] };
    const felder = (sek.sektionen || []).flatMap((x) => x.felder || []).map((f) => {
      const o = { id: f.id, typ: f.typ };
      if (Array.isArray(f.unterFelder)) o.unterFelder = f.unterFelder.map((u) => ({ id: u.id, typ: u.typ }));
      /* Chipzuordnung (M6): die Prüfung fragt, ob das Feld eine Codeliste trägt und welche Chip-Angaben es kennt. */
      if (typeof f.codeListe === 'string' && f.codeListe) o.codeListe = f.codeListe;
      if (Array.isArray(f.chipAngaben)) o.chipAngaben = f.chipAngaben.filter((x) => x && x.id).map((x) => ({ id: x.id }));
      return o;
    });
    return { id: s.id, felder };
  });
  // Die Strom-Leser der Messreihe (U2-ADR-530): geprüft wird nur, ob es die Lesart gibt, ob sie ein Behälter ist und ob das Modul ihre Einheiten nennt (`units`); gelesen wird im Kern.
  const strom = Object.keys(V.STROM_LESER).sort().map((k) => [k, { behaelter: !!V.STROM_LESER[k].behaelter, ...(V.STROM_LESER[k].units ? { units: true } : {}) }]);
  // Die Dokumenttypen ab Werk (U2-ADR-533): medizinisch je Paket aus dem Modul der Originale, Bildung je Kennung, wie _autoritativTypDef im Kern vergleicht.
  const paket = (ig) => String(ig).split('#')[0];
  const originalsBuiltIn = {
    pakete: Array.from(new Set(JSON.parse(fs.readFileSync(ORIGINALE_GESUNDHEIT_PFAD, 'utf8')).dokumenttypen.map((d) => paket(d.paket)))).sort(),
    kennungen: Array.from(new Set(V.HELD_ORIGINALS.map((d) => d.package))).sort(),
  };
  // The lists must be whole: a format that the kernel drops (a missing detail or function) would vanish from the check without a word.
  for (const direction of ['export', 'import']) V.formatListe(direction);
  if (V.FORMAT_MODUL_VERWORFEN.length) throw new Error('formats dropped, not built: ' + V.FORMAT_MODUL_VERWORFEN.map((v) => (v.format || v.zuordnung) + ' (' + (v.fehlt || [v.grund]).join(', ') + ')').join('; '));
  return { abWerkKennungen: V.formatKennungenAbWerk().slice().sort(), exportFormate: kurz(V.formatListe('export')), importFormate: kurz(V.formatListe('import')), representativeFields: V.FORMAT_VERTRETER_FELDER.slice(), leser: tafel(V.FORMAT_LESER), schreiber, sektoren, strom, originalsBuiltIn, entryKeys: V.ENTRY_KEYS.slice(),
    zuordnungen: Object.fromEntries(zuordnungenIn(texte).map((k) => [k, tableIn(texte, k, V.formatZuordnung(k))])) };
}

function codeFieldsOfModule() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege.codeFields || {};
}
/* Was die Region über die Formate braucht, für das Register des Studios. */
function formatRegister(daten) {
  return { export: daten.exportFormate, import: daten.importFormate, abWerk: daten.abWerkKennungen, zuordnungen: daten.zuordnungen,
    leser: daten.leser, schreiber: daten.schreiber, strom: daten.strom, entryKeys: daten.entryKeys, codeFields: codeFieldsOfModule(), representativeFields: daten.representativeFields };
}
function generatorRegion(teile) {
  const json = (x) => JSON.stringify(x);
  return [
    BEGIN,
    ...teile.filledLists,
    '/* WÖRTLICH aus vivodepot.html erzeugt — nicht von Hand bearbeiten. Der Kern ist der Empfänger; dies ist seine',
    '   Prüfung für Format-Module, damit das Studio jedes Modul so prüft, wie der Kern es beim Einlass prüft. Gekapselt:',
    '   erreichbar allein über `KERN_FORMATPRUEFER`. Die Grenze (Daten statt Laufzeit) steht im Kopf des Erzeugers. */',
    'const KERN_FORMATPRUEFER = (function () {',
    '  // Welche Formate, Leser und Schreiber es gibt, steht im Register des Studios (Schlüssel `pruefFormate`), nicht in dieser Datei.',
    '  const _FORMATE = STUDIO_REGISTER.pruefFormate || { export: [], import: [], abWerk: [], zuordnungen: {}, leser: [], schreiber: [], strom: [], entryKeys: [] };',
    '  const _FORMAT_LISTEN = Object.freeze({ export: _FORMATE.export, import: _FORMATE.import });',
    '  function formatListe(richtung) { return _FORMAT_LISTEN[richtung]; }',
    '  const _FORMAT_KENNUNGEN_AB_WERK = Object.freeze(_FORMATE.abWerk);',
    '  function formatKennungenAbWerk() { return _FORMAT_KENNUNGEN_AB_WERK; }',
    '  const _FORMAT_ZUORDNUNGEN = Object.freeze(_FORMATE.zuordnungen);',
    '  function formatZuordnung(kennung) { return _FORMAT_ZUORDNUNGEN[kennung] || []; }',
    '  const EXPORT_FORMAT_BY_ID = Object.freeze(Object.fromEntries(formatListe(\'export\').map((f) => [f.id, f])));',
    '  const IMPORT_FORMAT_BY_ID = Object.freeze(Object.fromEntries(formatListe(\'import\').map((f) => [f.id, f])));',
    '  const FORMAT_LESER = Object.freeze(Object.fromEntries(_FORMATE.leser));',
    '  // Die eigene Prüfung eines Schreibers: aus dem Kern mitgereist oder, für einen Schreiber aus formats/, nach seinen Regeln im Register.',
    '  const _KANAL_GRUND = Object.freeze({ ' + Object.keys(teile.schreiberKanal).sort().map((k) => json(k) + ': (k) => ' + teile.schreiberKanal[k] + '(k)').join(', ') + ' });',
    '  const FORMAT_SCHREIBER = Object.freeze(Object.fromEntries(_FORMATE.schreiber.map(([id, { kanalRegeln, ...e }]) => {',
    '    const grund = kanalRegeln ? (k) => _writerChannelReason(k, kanalRegeln) : _KANAL_GRUND[id];',
    '    return [id, Object.freeze(grund ? { ...e, kanalGrund: grund } : e)];',
    '  })));',
    '  const _SEKTOREN_FELDER = Object.freeze(STUDIO_REGISTER.pruefFelder || []);   // aus dem Register des Studios',
    '  function bereicheAlle() { return _SEKTOREN_FELDER.map((s) => ({ id: s.id })); }',
    '  function _sektorAusKatalog(id) { const s = _SEKTOREN_FELDER.find((x) => x.id === id); return s ? { id: s.id, sektionen: [{ felder: s.felder }] } : null; }',
    '  function _formatFunction() { return () => { throw new Error(\'format-pruefer:grenze\'); }; }',
    '  const STROM_LESER = Object.freeze(Object.fromEntries(_FORMATE.strom));',
    '  const ENTRY_KEYS = Object.freeze(_FORMATE.entryKeys || []);',
    '  function codeFieldList(kennung) { return new Map(Object.entries(_FORMATE.codeFields || {})).get(kennung) || null; }   // aus dem Register des Studios',
    '  const FORMAT_VERTRETER_FELDER = Object.freeze(_FORMATE.representativeFields || []);   // aus dem Register des Studios',
    '  // Die Beschriftung in der Sprache der Anzeige gilt nur für Module ab Werk eines Produkts; das Studio trägt keine, also gilt der Text des Moduls.',
    '  function _formatModulText(modul, stelle, text) { return text; }',
    '  const _ORIGINALS_BUILT_IN = Object.freeze(STUDIO_REGISTER.pruefOriginals || { pakete: [], kennungen: [] });   // aus dem Register des Studios',
    '  // Das Studio trägt keinen Rechtsraum einer Zusammenstellung, also keine Codeliste daraus (Grenze im Kopf des Erzeugers).',
    '  function rechtsraumCodeliste() { return null; }',
    '  function _autoritativTypDef(kind) { const p = typeof kind === \'string\' ? kind.split(\'#\')[0] : \'\'; return (p !== \'\' && _ORIGINALS_BUILT_IN.pakete.indexOf(p) >= 0) || _ORIGINALS_BUILT_IN.kennungen.indexOf(kind) >= 0; }',
    teile.texte.map((t) => t.split('\n').map((z) => '  ' + z).join('\n')).join('\n'),
    '  return Object.freeze({ formatModulPruefen, FORMAT_MODUL_SCHLUESSEL, FORMAT_ERKENNER_SCHLUESSEL, FORMAT_ZUORDNUNG_SCHLUESSEL,',
    '    LESER: Object.freeze(Object.keys(FORMAT_LESER)), SCHREIBER: Object.freeze(Object.keys(FORMAT_SCHREIBER)) });',
    '})();',
    ENDE,
  ].join('\n');
}

function teileAusKern(kernQuelle) {
  const p = pruefungAusKern(kernQuelle);
  const { alle } = definitionenDesKerns(kernQuelle);
  // Je Schreiber-Kennung der Name ihrer kanalGrund-Funktion, aus dem Quelltext von FORMAT_SCHREIBER.
  const schreiberKanal = {};
  const text = alle.get('FORMAT_SCHREIBER').text;
  const re = /'([^']+)'\s*:\s*Object\.freeze\(\{[\s\S]*?\}\),/g;
  let m;
  while ((m = re.exec(text))) {
    const k = m[0].match(/kanalGrund\s*:\s*\(k\)\s*=>\s*([A-Za-z_$][\w$]*)\(k\)/);
    if (k) schreiberKanal[m[1]] = k[1];
  }
  if (Object.keys(schreiberKanal).length !== p.schreiber.length) throw new Error('FORMAT_SCHREIBER: kanalGrund nicht je Kennung zuzuordnen');
  return { texte: p.texte, namen: p.namen, schreiberKanal, filledLists: filledListsOf(kernQuelle) };
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('FORMAT-MODUL-PRUEFER-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function main() {
  const check = process.argv.includes('--check');
  const iG = process.argv.indexOf('--generator');
  const nurGenerator = iG >= 0 && process.argv[iG + 1] ? path.resolve(process.argv[iG + 1]) : null;
  const teile = teileAusKern(fs.readFileSync(KERN, 'utf8'));
  const daten = grenzDaten(teile.texte);
  const region = generatorRegion(teile);
  const reg = SR.teileSetzen({ pruefFormate: formatRegister(daten), pruefFelder: daten.sektoren, pruefOriginals: daten.originalsBuiltIn, ...registerTabellen() }, { check: check || !!nurGenerator });
  const ziel = nurGenerator || GENERATOR;
  const q = fs.readFileSync(ziel, 'utf8');
  const neu = regionErsetzen(q, region, path.basename(ziel));
  if (reg.drift.length && (check || nurGenerator)) {
    console.error('build-format-modul-pruefer: DRIFT — tools/' + SR.DATEI + ' (' + reg.drift.join(', ') + ')');
    console.error('  Abhilfe: node tools/build-format-modul-pruefer.js');
    process.exit(1);
  }
  if (neu === q) {
    console.log('build-format-modul-pruefer: kein Drift in ' + path.basename(ziel) + ' — die Prüfung ist dieselbe.');
    return;
  }
  if (check || nurGenerator) {
    console.error('build-format-modul-pruefer: DRIFT — ' + path.basename(ziel) + ' (FORMAT-MODUL-PRUEFER-Region)');
    console.error('  Abhilfe: node tools/build-format-modul-pruefer.js');
    process.exit(1);
  }
  fs.writeFileSync(ziel, neu);
  console.log('build-format-modul-pruefer: Region geschrieben (' + region.split('\n').length + ' Zeilen).');
}

if (require.main === module) main();
module.exports = { FILLED_LISTS, zerlegen, pruefungAusKern, teileAusKern, formatRegister, generatorRegion, regionErsetzen, grenzDaten, GRENZE, WURZEL, BEGIN, ENDE, GENERATOR, KERN };
