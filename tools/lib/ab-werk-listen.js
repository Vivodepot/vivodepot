'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   ab-werk-listen.js — die erzeugten Ab-Werk-Listen stehen in einem Modul, nicht im Kern
   ───────────────────────────────────────────────────────────────────────────────
   Kern, Lese-App und Studio tragen erzeugte Regionen, an denen sie eigene Inhalte und geschützte Texte erkennen: Rezept-Abdrücke,
   frühere Fassungen, Bereichsstrukturen, Bereichstexte, Rücknahmen, Schutz-Schlüssel, Zusicherungs-Schlüssel; dazu die Schutzregeln der
   Gestaltung, die Form der Token, die gesperrten Token und zwei Listen von Textkennungen. In den Quelldateien
   sind diese Regionen LEER. Ihr Inhalt steht in tools/ab-werk-listen-modul.json, nur Abdrücke, Kennungen und Regeln, kein Wortlaut.
   Dieser Schritt setzt ihn beim Bau ins Skript ein, unter den Prüfwert der Inhaltsrichtlinie. Zur Laufzeit füllt niemand etwas.

   EIN Fertiger für alle Wege: Produktbau, Auslieferung, Pages, Release-Halt und Proben rufen `listenFuellen`.

   Regeln (Sperre/Selbst-Einlass, U2-ADR-398):
   - Die Quelle ist immer der feste Pfad im Repo (oder derselbe Pfad eines Commits), nie ein Rezept, eine Modulauswahl oder ein Depot.
   - Alle Listen kommen gemeinsam. Eine Datei, in der ein Teil gefüllt und ein Teil leer ist, wirft: Frühere Fassungen ohne ihre
     Rücknahmen ließen zurückgezogene Texte wieder gelten.
   - Eine fehlende, leere, unsortierte, doppelte oder von ihrer Prüfsumme abweichende Liste wirft. Ein solcher Bau entsteht nicht.
   - Eine schon gefüllte Datei (ältere Fassung, fertiger Kern) geht byte-gleich durch.
   - Die App verhält sich ohne Listen streng: nichts gilt als ab Werk, jede Kennung gilt als geschützt, kein Erscheinungsbild und kein
     Token-Profil wird angenommen, kein Satz darf Auszeichnung tragen.

   Die Erzeuger der Listen lesen über `gefuelltLesen` und schreiben über `geleertSchreiben`; sie arbeiten weiter auf dem gefüllten
   Text und merken von der Trennung nichts.
   Probe: tests/ab-werk-listen-modul.test.js.
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');

const REPO = path.join(__dirname, '..', '..');
const MODUL_REL = 'tools/ab-werk-listen-modul.json';
const MODUL_TYP = 'abWerkListen';

/* Je Liste: Name im Modul, Regionen in Kern und Lese-App; `ohneSchlusskomma`: so schreibt ihr Erzeuger die letzte Zeile. Die Zusicherungs-Schlüssel sind je App andere, darum zwei Listen. */
const LISTEN = Object.freeze([
  { name: 'rezeptAbdruecke', art: 'abdruck', ohneSchlusskomma: true, regionen: ['REZEPT-FINGERABDRUECKE-KERN', 'REZEPT-FINGERABDRUECKE-LESEN'] },
  { name: 'fruehereFassungen', art: 'abdruck', ohneSchlusskomma: true, regionen: ['ABWERK-FRUEHERE-FASSUNGEN-KERN', 'ABWERK-FRUEHERE-FASSUNGEN-LESEN'] },
  { name: 'bereichsstrukturen', art: 'abdruck', ohneSchlusskomma: true, regionen: ['BEREICHSSTRUKTUREN-AUSGELIEFERT-KERN', 'BEREICHSSTRUKTUREN-AUSGELIEFERT-LESEN'] },
  { name: 'bereichstexte', art: 'abdruck', ohneSchlusskomma: true, regionen: ['BEREICHSTEXTE-AUSGELIEFERT-KERN', 'BEREICHSTEXTE-AUSGELIEFERT-LESEN'] },
  { name: 'schutzZurueckgezogen', art: 'ruecknahme', ohneSchlusskomma: true, regionen: ['ABWERK-SCHUTZ-ZURUECKGEZOGEN-KERN', 'ABWERK-SCHUTZ-ZURUECKGEZOGEN-LESEN'] },
  { name: 'schutzSchluessel', art: 'kennung', ohneSchlusskomma: true, regionen: ['SCHUTZ-SCHLUESSEL-KERN', 'SCHUTZ-SCHLUESSEL-LESEN'] },
  { name: 'zusicherungsSchluesselKern', art: 'schluessel', regionen: ['ZUSICHERUNGS-SCHLUESSEL-KERN'] },
  { name: 'zusicherungsSchluesselLesen', art: 'schluessel', regionen: ['ZUSICHERUNGS-SCHLUESSEL'] },
  // Schutzregeln der Gestaltung (Kern und Studio dieselben), die Form jedes Tokens und die Token, die nur das Haus setzt (Kern und Lese-App).
  { name: 'erscheinungsbildRegeln', art: 'regel', ohneSchlusskomma: true, regionen: ['ERSCHEINUNGSBILD-REGELN'] },
  { name: 'tokenKategorien', art: 'regel', ohneSchlusskomma: true, regionen: ['TOKEN-KATEGORIEN-KERN'] },
  { name: 'erscheinungGesperrt', art: 'kennung', ohneSchlusskomma: true, regionen: ['ERSCHEINUNG-GESPERRT-KERN', 'ERSCHEINUNG-GESPERRT-LESEN'] },
  // Feldmerkmale: Rollen eines Anhangs (Kern und Studio dieselben), Felder je Verweiszweck.
  { name: 'anhangRollen', art: 'regel', ohneSchlusskomma: true, regionen: ['ANHANG-ROLLEN'] },
  { name: 'verweisZwecke', art: 'regel', ohneSchlusskomma: true, regionen: ['VERWEIS-ZWECKE-KERN'] },
  // Textlisten: die Kennungen, deren Satz die feste Absatzform tragen darf, und der Kennungsraum der Lese-App.
  { name: 'textsatzAbsatzform', art: 'kennung', ohneSchlusskomma: true, regionen: ['TEXTSATZ-ABSATZFORM-KERN'] },
  { name: 'leseTextSchluessel', art: 'schluessel', regionen: ['LESE-TEXT-SCHLUESSEL'] },
]);
const REGIONEN = Object.freeze(LISTEN.flatMap((l) => l.regionen.map((r) => Object.freeze({ region: r, liste: l }))));

const _zeile = {
  abdruck: (e) => '  ' + JSON.stringify(e) + ',\n',
  kennung: (e) => '  ' + JSON.stringify(e) + ',\n',
  ruecknahme: (e) => '  ' + JSON.stringify(e) + ',\n',
  schluessel: (e) => "  '" + e + "',\n",
  // Eine Zeile eines Objekts, reines JSON; Zeichen außerhalb von ASCII als \uXXXX, wie sie vorher im Kern standen.
  regel: (e) => ('  ' + JSON.stringify(e[0]) + ': ' + JSON.stringify(e[1]) + ',\n').replace(/[^\x00-\x7f]/g, (z) => '\\u' + z.charCodeAt(0).toString(16).padStart(4, '0')),
};
const _form = {
  abdruck: (e) => typeof e === 'string' && /^sha256:[0-9a-f]{64}$/.test(e),
  kennung: (e) => typeof e === 'string' && e.length > 0,
  ruecknahme: (e) => Array.isArray(e) && e.length === 2 && _form.abdruck(e[0]) && Array.isArray(e[1]) && e[1].length > 0 && e[1].every(_form.kennung),
  schluessel: (e) => typeof e === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(e),
  regel: (e) => Array.isArray(e) && e.length === 2 && _form.kennung(e[0]) && e[1] !== undefined && e[1] !== null,
};
const _schluesselVon = (e) => (Array.isArray(e) ? e[0] : e);

/* Die Einträge einer Region: der Text zwischen der öffnenden Zeile „… = …([“ und der schließenden Zeile „]);“. null, wenn die Region
   in dieser Datei nicht steht (ältere Fassung oder die andere App). */
function _eintragsSpanne(text, region) {
  const a = text.indexOf('/* ' + region + ':BEGIN');
  if (a < 0) return null;
  const e = text.indexOf('/* ' + region + ':END */', a);
  if (e < 0) throw new Error('ab-werk-listen: Region ' + region + ' ist beschädigt (END fehlt).');
  if (text.indexOf('/* ' + region + ':BEGIN', a + 1) >= 0) throw new Error('ab-werk-listen: Region ' + region + ' steht doppelt.');
  const block = text.slice(a, e);
  const m = /\nconst [A-Z_]+ = (?:new (?:Set|Map)|Object\.freeze)\(([[{])\n/.exec(block);   // eine Liste oder ein Objekt
  const ende = block.lastIndexOf(m && m[1] === '{' ? '\n});\n' : '\n]);\n');
  if (!m || ende < m.index) throw new Error('ab-werk-listen: Region ' + region + ' trägt keine Liste in der erwarteten Form.');
  const von = a + m.index + m[0].length;
  return { von, bis: Math.max(von, a + ende + 1) };
}
function _zeilenLesen(zeilen, art, region) {
  return zeilen.split('\n').filter((z) => z.trim()).map((z) => {
    const roh = z.trim().replace(/,$/, '');
    try { if (art === 'regel') return Object.entries(JSON.parse('{' + roh + '}'))[0]; return art === 'schluessel' ? roh.replace(/^'([^']*)'$/, (_, x) => x) : JSON.parse(roh); } catch (_) {
      throw new Error('ab-werk-listen: Region ' + region + ' trägt eine unlesbare Zeile: ' + z.slice(0, 80));
    }
  });
}

const listenSumme = (eintraege) => crypto.createHash('sha256').update(JSON.stringify(eintraege), 'utf8').digest('hex');

/** Form, Reihenfolge, Doppel und Prüfsumme jeder Liste; wirft mit Nennung, sonst das Modul. `brauchtNur` (Namen): das Modul eines
    älteren Commits muss nur die Listen tragen, deren Region der Text desselben Commits hat. */
function modulPruefen(modul, brauchtNur) {
  if (!modul || modul.modulTyp !== MODUL_TYP || !modul.listen || typeof modul.listen !== 'object') throw new Error('ab-werk-listen: ' + MODUL_REL + ' ist kein Modul vom Typ ' + MODUL_TYP + '.');
  const namen = LISTEN.map((l) => l.name);
  const fremd = Object.keys(modul.listen).filter((n) => !namen.includes(n));
  if (fremd.length) throw new Error('ab-werk-listen: unbekannte Liste ' + fremd.join(', ') + '.');
  for (const l of LISTEN) {
    const x = modul.listen[l.name];
    if (!x && brauchtNur && !brauchtNur.includes(l.name)) continue;
    if (!x || !Array.isArray(x.eintraege) || !x.eintraege.length) throw new Error('ab-werk-listen: die Liste ' + l.name + ' fehlt oder ist leer.');
    const falsch = x.eintraege.find((e) => !_form[l.art](e));
    if (falsch !== undefined) throw new Error('ab-werk-listen: die Liste ' + l.name + ' trägt einen Eintrag in falscher Form: ' + JSON.stringify(falsch).slice(0, 80));
    const s = x.eintraege.map(_schluesselVon);
    if (new Set(s).size !== s.length) throw new Error('ab-werk-listen: die Liste ' + l.name + ' trägt einen Eintrag doppelt.');
    if (x.anzahl !== s.length || x.sha256 !== listenSumme(x.eintraege)) throw new Error('ab-werk-listen: die Liste ' + l.name + ' passt nicht zu ihrer Anzahl und Prüfsumme (gekürzt oder von Hand geändert?).');
  }
  return modul;
}
/** Das Modul am festen Pfad eines Repos. */
function modulLesen(repo = REPO) {
  const p = path.join(repo, MODUL_REL);
  if (!fs.existsSync(p)) throw new Error('ab-werk-listen: ' + MODUL_REL + ' fehlt; ohne die Listen entsteht kein Produkt.');
  return modulPruefen(JSON.parse(fs.readFileSync(p, 'utf8')));
}

/** Zustand einer Datei: { vorhanden, leer, gefuellt } — die Regionsnamen je Zustand. */
function zustand(text) {
  const z = { vorhanden: [], leer: [], gefuellt: [] };
  for (const { region } of REGIONEN) {
    const s = _eintragsSpanne(text, region);
    if (!s) continue;
    z.vorhanden.push(region);
    (text.slice(s.von, s.bis).trim() ? z.gefuellt : z.leer).push(region);
  }
  return z;
}

/** Leere Regionen aus dem Modul füllen und die Inhaltsrichtlinie nachrechnen. `opt.modul` nur für Proben und Commits. */
function listenFuellen(text, opt = {}) {
  const z = zustand(text);
  if (!z.leer.length) return text;
  if (z.gefuellt.length) throw new Error('ab-werk-listen: teils gefüllt, teils leer (' + z.leer.join(', ') + ' leer) — die Listen kommen nur gemeinsam.');
  const braucht = REGIONEN.filter((r) => z.leer.includes(r.region)).map((r) => r.liste.name);
  const modul = opt.modul ? modulPruefen(opt.modul, braucht) : modulLesen(opt.repo || REPO);
  let raus = text;
  for (const { region, liste } of REGIONEN) {
    const s = _eintragsSpanne(raus, region);
    if (!s) continue;
    const zeilen = modul.listen[liste.name].eintraege.map(_zeile[liste.art]).join('');
    raus = raus.slice(0, s.von) + (liste.ohneSchlusskomma ? zeilen.replace(/,\n$/, '\n') : zeilen) + raus.slice(s.bis);
  }
  return cspNachBau(raus);
}
/** Die Umkehrung: Regionen leeren. Ergebnis { text, listen: { name: eintraege } }. */
function listenLeeren(text) {
  const listen = {};
  let raus = text;
  for (const { region, liste } of REGIONEN) {
    const s = _eintragsSpanne(raus, region);
    if (!s) continue;
    listen[liste.name] = _zeilenLesen(raus.slice(s.von, s.bis), liste.art, region);
    raus = raus.slice(0, s.von) + raus.slice(s.bis);
  }
  return { text: cspNachBau(raus), listen };
}
/** Die Einträge je Liste, wie eine gefüllte Datei sie trägt (für Vergleiche mit einer ausgelieferten Fassung). */
function listenAus(text) { return listenLeeren(text).listen; }

/** Eine Quelldatei mit gefüllten Listen lesen (Erzeuger, Produktbau, Auslieferung, Proben). */
function gefuelltLesen(datei, repo = REPO) { return listenFuellen(fs.readFileSync(datei, 'utf8'), { repo }); }
/** Dieselbe Datei aus einem Commit: `zeige(pfad)` liefert Text oder Bytes. Die Listen kommen aus demselben Commit, nie aus dem Baum. */
function gefuelltAus(zeige, datei) {
  const text = String(zeige(datei));
  return zustand(text).leer.length ? listenFuellen(text, { modul: JSON.parse(String(zeige(MODUL_REL))) }) : text;
}
/** Für die Erzeuger: den gefüllten Text zurücklegen — die Quelldatei leer, die Listen ins Modul. Ergebnis: was sich geändert hat. */
function geleertSchreiben(datei, text, repo = REPO) {
  const p = path.join(repo, MODUL_REL);
  const modul = JSON.parse(fs.readFileSync(p, 'utf8'));
  const { text: leer, listen } = listenLeeren(text);
  for (const [n, eintraege] of Object.entries(listen)) modul.listen[n] = { anzahl: eintraege.length, sha256: listenSumme(eintraege), eintraege };
  modulPruefen(modul);
  const neu = modulText(modul);
  const geaendert = [];
  if (fs.readFileSync(p, 'utf8') !== neu) { fs.writeFileSync(p, neu, 'utf8'); geaendert.push(MODUL_REL); }
  if (fs.readFileSync(datei, 'utf8') !== leer) { fs.writeFileSync(datei, leer, 'utf8'); geaendert.push(path.basename(datei)); }
  return geaendert;
}
/* Eine Zeile je Eintrag, damit zwei Wagen mit verschiedenen Einträgen selten zusammenstoßen. */
function modulText(modul) {
  const kopf = Object.keys(modul).filter((k) => k !== 'listen').map((k) => ' ' + JSON.stringify(k) + ': ' + JSON.stringify(modul[k]) + ',\n').join('');
  const listen = LISTEN.map((l) => {
    const x = modul.listen[l.name];
    return '  ' + JSON.stringify(l.name) + ': {\n   "anzahl": ' + x.anzahl + ',\n   "sha256": "' + x.sha256 + '",\n   "eintraege": [\n'
      + x.eintraege.map((e) => '    ' + JSON.stringify(e)).join(',\n') + '\n   ]\n  }';
  }).join(',\n');
  return '{\n' + kopf + ' "listen": {\n' + listen + '\n }\n}\n';
}

/* Vor dem Signieren: keine Liste ist kürzer als in der zuletzt ausgelieferten Fassung. Ein Abdruck der Rezept-Liste darf nach
   `fruehereFassungen` gewandert sein; eine Rücknahme darf keine Kennung verlieren. Schutz- und Zusicherungs-Schlüssel folgen den
   Satzbauern des Kerns, dort ist jeder Wegfall ebenfalls rot; `erlaubtWeg` nennt geklärte Fälle. */
function gegenAusgeliefert(neu, alt, erlaubtWeg = []) {
  const funde = [];
  for (const l of LISTEN) {
    if (!alt[l.name]) continue;
    const da = new Map((neu[l.name] || []).map((e) => [_schluesselVon(e), e]));
    const frueher = new Set(neu.fruehereFassungen || []);
    for (const e of alt[l.name]) {
      const k = _schluesselVon(e);
      if (erlaubtWeg.includes(k)) continue;
      if (!da.has(k)) { if (!(l.name === 'rezeptAbdruecke' && frueher.has(k))) funde.push(l.name + ': ' + k); continue; }
      if (l.art === 'ruecknahme') for (const x of e[1]) if (!da.get(k)[1].includes(x)) funde.push(l.name + ': ' + k + ' ohne ' + x);
    }
  }
  return funde;
}

module.exports = {
  MODUL_REL, MODUL_TYP, LISTEN, REGIONEN, modulPruefen, modulLesen, modulText, listenSumme, zustand,
  listenFuellen, listenLeeren, listenAus, gefuelltLesen, gefuelltAus, geleertSchreiben, gegenAusgeliefert,
};
