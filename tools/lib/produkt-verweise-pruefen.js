'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   produkt-verweise-pruefen — jeder Verweis eines gebauten Produkts löst auf (07.10.2026)
   ─────────────────────────────────────────────────────────────────────────────
   Befund PRO-ASSISTENT-ZIEL-OHNE-BEREICH: der Konfektionierer setzte Module zusammen, ohne zu prüfen, ob sie zueinander
   passen. Pro trug zwei Assistenten (pvwiz/kiwiz), deren Zielbereich `advanceCare` es nicht führt; „Fertig“ führte auf eine
   leere Seite ohne Markierung. Diese Wache prüft die KLASSE: jeder Verweis jedes Moduls im fertigen Produkt — Assistenten-Ziel,
   `sektor` eines Auszugs, Dokuments oder einer Vorlage, Listen- und Feld-Kennung darin — zeigt auf etwas, das das Produkt
   trägt. Gilt für jedes Produkt, auch White Label und künftige.

   Die Bereiche des Produkts sind die der gebackenen `bereich`-Module (seit dem Schnitt kommen auch die dreizehn nativen über
   die Ab-Werk-Region). Eine Vorlage (`logikModul`) LIEST nur; ihre Verweise lösen auch über den Katalog der nativen Bereiche
   auf (Modul `bereicheNativ`), den ein Produkt ruhend trägt, ohne ihn anzuzeigen — so prüft auch der Kern ihr datenSchema
   (Katalog, nicht Anzeige). Wer schreibt (ein Assistent), braucht einen angezeigten Bereich (26.10.2026). Was heute schon ins Leere zeigt, steht einzeln in tools/produkt-verweise-grundlinie.json („Ziel fehlt,
   Entscheidung offen“); die Liste darf nur sinken. Ein neuer Verweis ins Leere ist rot.

   Aufrufer: der Auslieferungsweg und tools/vier-produkte-erzeugen.js (bricht den Bau ab), Probe
   eine nicht öffentliche Probe (am geladenen Kern, mit den Verweisen, die nur der Kern kennt).
   ═════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const GRUNDLINIE_PFAD = path.join(__dirname, '..', 'produkt-verweise-grundlinie.json');

/* Die Bereiche eines Produkts aus seinen gebackenen Modulen: Kennung → Definition. */
function bereicheAusModulen(roheModule) {
  const bereiche = new Map();
  for (const m of roheModule || []) {
    if (m && m.modulTyp === 'bereich' && m.bereiche && typeof m.bereiche === 'object') {
      for (const [id, def] of Object.entries(m.bereiche)) if (!bereiche.has(id)) bereiche.set(id, def);
    }
  }
  return bereiche;
}

/* Der Katalog der nativen Bereiche, den ein Produkt ruhend trägt: Kennung → Definition. */
function katalogAusModulen(roheModule) {
  const katalog = new Map();
  for (const m of roheModule || []) {
    if (m && m.modulTyp === 'bereicheNativ' && m.bereiche && typeof m.bereiche === 'object') {
      for (const [id, def] of Object.entries(m.bereiche)) if (!katalog.has(id)) katalog.set(id, def);
    }
  }
  return katalog;
}
/* Über den Katalog lösen auf: die Vorlage (liest nur) und die Formate mit ihren Zuordnungstabellen (22.12.2026, Kern leeren W02: vorher im
   Kern und hier ungeprüft). Jedes Produkt trägt alle Formate; zeigt es deren Bereich nicht an, ist der Weg zu ihm der ruhende Bereich, den
   das Schreiben weckt (U2-ADR-348, tests/datensatz-tor-pro-ruhend.test.js). Alles andere (Assistent, Dokument, Auszug mit Ziel) braucht den
   angezeigten Bereich. Ein Ziel, das auch der Katalog nicht kennt, ist bei jeder Art rot. */
/* Inhalts-Module (`inhalt`, 22.12.2026) lesen ebenfalls nur: der Kern wendet eine Zeile an, wenn das Produkt den Bereich führt. */
const LESENDE_MODULTYPEN = Object.freeze(['logikModul', 'formatEintrag', 'formatZuordnung', 'inhalt']);

/* Jeder Verweis in einem Modul: ein Objekt mit `sektor` (Zeichenkette), dazu `liste`/`listeId`/`feld`, falls genannt. */
function verweiseSammeln(roh, modulName) {
  const raus = [];
  const gehe = (o, pfad) => {
    if (Array.isArray(o)) { o.forEach((x, i) => gehe(x, pfad + '[' + i + ']')); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.sektor === 'string') {
      raus.push({ modul: modulName, pfad: pfad || '.', sektor: o.sektor, liest: LESENDE_MODULTYPEN.includes(roh.modulTyp),
        liste: typeof o.liste === 'string' ? o.liste : (typeof o.listeId === 'string' ? o.listeId : null),
        feld: typeof o.feld === 'string' ? o.feld : null });
    }
    for (const [k, v] of Object.entries(o)) gehe(v, pfad + '.' + k);
  };
  if (roh && roh.modulTyp !== 'bereich') gehe(roh, '');
  return raus;
}

function _feldIds(def) {
  const ids = new Set();
  for (const s of (def && Array.isArray(def.sektionen)) ? def.sektionen : []) {
    for (const f of (s && Array.isArray(s.felder)) ? s.felder : []) if (f && typeof f.id === 'string') ids.add(f.id);
  }
  return ids;
}

/* Löst eine Feld-Kennung so auf wie der Kern (23.12.2026: die Zeilen der Notfallkarte stehen seither in Modulen):
   „liste:<Liste>:<Art>:<Unterfeld>“ nennt ein Unterfeld einer Listenzeile (_listenSelektorZerlegen) — Liste, Art und Unterfeld müssen
   im Bereich stehen; das Personenregister steht nicht als Feld im Bereich, er nennt es in `rollen.personenListe`. */
function _feldLoestAuf(def, feld) {
  if (_feldIds(def).has(feld)) return true;
  if (feld.startsWith('liste:')) {
    const t = feld.slice('liste:'.length).split(':');
    if (t.length !== 3 || t.some((x) => !x)) return false;
    const liste = (def.sektionen || []).flatMap((s) => (s && s.felder) || []).find((f) => f && f.id === t[0]);
    const unter = (liste && liste.unterFelder) || [];
    return unter.some((u) => u.id === t[2]) && unter.some((u) => (u.optionen || []).some((o) => o && o.wert === t[1]));
  }
  return (def.merkmale || []).includes('personenRegister') && !!def.rollen && def.rollen.personenListe === feld;
}

/* Prüft Verweise gegen die Bereiche. Liefert je Verstoß einen stabilen Schlüssel „produkt|modul|pfad|art:ziel“. */
function verweisePruefen({ produkt, verweise, bereiche, katalog }) {
  const verstoesse = [];
  for (const v of verweise) {
    const def = bereiche.get(v.sektor) || (v.liest && katalog ? katalog.get(v.sektor) : undefined);
    if (!def) { verstoesse.push({ produkt, modul: v.modul, pfad: v.pfad, art: 'bereich-fehlt', ziel: v.sektor }); continue; }
    const felder = _feldIds(def);
    if (v.liste && felder.size && !felder.has(v.liste)) verstoesse.push({ produkt, modul: v.modul, pfad: v.pfad, art: 'liste-fehlt', ziel: v.sektor + '.' + v.liste });
    if (v.feld && felder.size && !_feldLoestAuf(def, v.feld)) verstoesse.push({ produkt, modul: v.modul, pfad: v.pfad, art: 'feld-fehlt', ziel: v.sektor + '.' + v.feld });
  }
  return verstoesse;
}

const schluessel = (v) => [v.produkt, v.modul, v.pfad, v.art + ':' + v.ziel].join('|');

function grundlinieLesen(pfad) {
  const g = JSON.parse(fs.readFileSync(pfad || GRUNDLINIE_PFAD, 'utf8'));
  return new Set((g.eintraege || []).map(schluessel));
}

/* Für den Bau: Verweise der gebackenen Module eines Produkts prüfen; jeder Verstoß, der nicht in der Grundlinie steht, wirft. */
/* `module`: die gebackenen Module als { roh, basisname } (dieselbe Form wie in produktTextErzeugen). */
function produktVerweiseMessen(produkt, module) {
  const roh = (module || []).map((m) => m.roh);
  const verweise = [];
  for (const m of module || []) verweise.push(...verweiseSammeln(m.roh, m.basisname));
  return verweisePruefen({ produkt, verweise, bereiche: bereicheAusModulen(roh), katalog: katalogAusModulen(roh) });
}
function produktVerweiseSichern(produkt, module, opts = {}) {
  const verstoesse = produktVerweiseMessen(produkt, module);
  const erlaubt = opts.grundlinie || grundlinieLesen(opts.grundlinienPfad);
  // Ein Zuschnitt (Pro mit Berufsmodul, U2-ADR-489) erbt genau die bekannten Verweise seines Grundprodukts und keinen
  // weiteren: verglichen wird unter dem Namen des Grundprodukts. Was das Berufsmodul neu ins Leere zeigen ließe, bricht den Bau.
  const alsGrundprodukt = (v) => (opts.grundprodukt ? Object.assign({}, v, { produkt: opts.grundprodukt }) : v);
  const neu = verstoesse.filter((v) => !erlaubt.has(schluessel(alsGrundprodukt(v))));
  if (neu.length) {
    throw new Error('Produkt „' + produkt + '“: ' + neu.length + ' Verweis(e) ins Leere — der Bau bricht ab (tools/lib/produkt-verweise-pruefen.js):\n  '
      + neu.map(schluessel).join('\n  '));
  }
  return verstoesse;
}

module.exports = { bereicheAusModulen, katalogAusModulen, verweiseSammeln, verweisePruefen, schluessel, grundlinieLesen, produktVerweiseMessen, produktVerweiseSichern, GRUNDLINIE_PFAD };
