/* Eine Angabe des Ausgabe-Kanals eines Registers (MIME-Typ, Endung), ohne Kanal die Vorgabe. */
function _ausgabeAngabe(register, name, vorgabe) {
  const k = ausgabeKanal(register);
  return k ? k[name] : vorgabe;
}
/* Der Kanal mit Teil `ausgabe` für ein Register: zuerst ein Format-Modul des Depots, dann eines ab Werk (wie messreiheKanaele). */
function ausgabeKanal(register, ziel) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksam((d && Array.isArray(d.formatModule)) ? d.formatModule : [], 'formatModule');
  const abWerk = Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : [];
  for (const m of liste.concat(abWerk)) {
    const g = formatModulPruefen(m);
    if (g.gueltig && g.kanal && g.kanal.art === 'ausgabe' && g.kanal.register === register) return g.kanal;
  }
  return null;
}
/* DER MOTOR DER AUSGABE-VORLAGEN (09.12.2026). Eine Vorlage ist reines JSON, keine Funktion und kein Ausdruck. Er kennt fünf Steuerschlüssel:
     · `@je` + `@als` an einem Listenelement: wiederholt das Element je Eintrag der genannten Liste, der Eintrag heißt `@als`;
     · `@mit` + `@als`: bindet einen Wert unter einem Namen (fehlt er, entfällt das Element);
     · `@wenn`: das Element steht nur, wenn der genannte Wert da ist, sonst `@sonst` (ein Teil) oder nichts;
     · `@teil`: setzt den benannten Teil aus `teile` ein.
   Ein Text, der nur aus `{{pfad}}` besteht, wird der Wert selbst (Zahl bleibt Zahl); in einem längeren Text wird eingesetzt, mit `|xml`
   maskiert. Fehlt ein Wert, entfällt das Element; eine Liste, die dadurch leer wird, entfällt ebenso. Tiefe begrenzt (Zyklus-Schutz). */
const _VORLAGE_AUSLASSEN = Object.freeze({});
/* Obergrenze der Knoten einer Ausgabe (Bedingung Krypto 09.12.2026): je Messwert reichlich, für das ganze Register (MESSWERTE_MAX) fest. */
const _VORLAGE_AUSGABE_HOECHSTENS = 64 * 2 * 1000 * 1000;
const _VORLAGE_SCHLUESSEL_VERBOTEN = Object.freeze(['__proto__', 'constructor', 'prototype']);
const _VORLAGE_STEUER = Object.freeze(['@je', '@als', '@mit', '@wenn', '@sonst', '@teil']);
/* Die Rolle einer Kennung und der Name ihrer Art (15.12.2026, Bau-Wort PMO mit Kennung): nur eine Form, keine Liste. Template und
   Format-Modul nennen nur die Rolle (`kennung`); welche Art mit welchem System zu einer Rolle gehört, legt das Rechtsraum-Modul fest
   (`kennungsarten`), nie der Kern. */
const _KENNUNGSART_NAME = /^[a-z][a-z0-9-]{0,40}$/;
const _VORLAGE_PFAD = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/;
/* Ein Platzhalter `{{pfad}}` trägt höchstens drei Filter (15.12.2026, Wort der Abstimmung: tabellen, beschriftung, leer):
     · `|xml`            maskiert für XML;
     · `|beschriftung`   statt des Optionswerts die Beschriftung in der Sprache des Textsatzes (der Pfad nennt `felder`; gelesen wird
                         daneben unter `beschriftung`, die der Kern aus demselben Wert über dieselben Tore legt);
     · `|leer`           fehlt der Wert mitten in einem Text, steht dort nichts, statt dass das Element entfällt (nur mitten im Text);
     · `|tabelle:<name>` eine Tabelle des Moduls bildet den Wert ab; ohne Eintrag entfällt das Element (nur als ganzer Text, allein).
   Ohne Filter gilt wie seit dem 09.12.: der ganze Text als Platzhalter wird der Wert selbst, fehlt ein Wert, entfällt das Element. */
const _VORLAGE_PLATZ = /\{\{([^{}|]*)((?:\|[a-z]+(?::[A-Za-z][A-Za-z0-9]{0,40})?){0,3})\}\}/g;
const _VORLAGE_GANZ = /^\{\{([^{}|]*)((?:\|[a-z]+(?::[A-Za-z][A-Za-z0-9]{0,40})?){0,3})\}\}$/;
/* Die Filter eines Platzhalters als Satz; null bei einem unbekannten oder doppelten Filter. */
/* Plan-Ausgabe (18.12.2026): `|passt:<grenze>` liefert den Wert nur, wenn er in die Grenze aus `ausgabewerte.grenzen` passt (gemessen nach
   dem Zeichenersatz), `|ueber:<grenze>` nur, wenn er sie überschreitet. So legt ein Modul ein Ausweichfeld fest, ohne dass gekürzt wird.
   Die Grenze muss das Modul führen (Einlass: _vorlageGrenzenGeführt); fehlt sie zur Laufzeit doch, entsteht keine Datei. */
/* Plan-Ausgabe, Nachtrag W2b (18.12.2026): zwei Formfilter, beide vor `|passt`/`|ueber` angewandt:
     · `|datum:<name>` schreibt ein Datum nach dem Muster unter `ausgabewerte.werte.<name>` (Bausteine JJJJ MM TT hh mm ss, dazwischen
       nur - . : T / und Leerzeichen). Ein Tag JJJJ, JJJJ-MM oder JJJJ-MM-TT wird wörtlich gelesen, fehlende Teile werden 00; ein Zeitpunkt
       mit Uhrzeit in Ortszeit. Ein anderer Wert ergibt keinen Wert (das Element entfällt). Der Einlass verlangt das Muster (_vorlageDatumGefuehrt).
     · `|kompakt` schreibt eine Kennung in der Form einer uuid ohne Trennstriche in Großbuchstaben; ein anderer Wert ergibt keinen Wert.
   Probe: tests/plan-ausgabe-datum-kompakt.test.js. */
function _vorlageFilter(roh) {
  const f = { xml: false, beschriftung: false, leer: false, tabelle: null, passt: null, ueber: null, datum: null, kompakt: false };
  for (const t of String(roh || '').split('|').slice(1)) {
    const m = /^tabelle:([A-Za-z][A-Za-z0-9]{0,40})$/.exec(t);
    if (m) { if (f.tabelle) return null; f.tabelle = m[1]; continue; }
    const d = /^datum:([A-Za-z][A-Za-z0-9]{0,40})$/.exec(t);
    if (d) { if (f.datum) return null; f.datum = d[1]; continue; }
    if (t === 'kompakt') { if (f.kompakt) return null; f.kompakt = true; continue; }
    const g = /^(passt|ueber):([A-Za-z][A-Za-z0-9]{0,40})$/.exec(t);
    if (g) { if (f.passt || f.ueber) return null; f[g[1]] = g[2]; continue; }
    if (t !== 'xml' && t !== 'beschriftung' && t !== 'leer') return null;
    if (f[t]) return null;
    f[t] = true;
  }
  return f;
}
/* `|beschriftung`: derselbe Pfad, das letzte `felder` durch `beschriftung` ersetzt. Ohne `felder` im Pfad gibt es keine Beschriftung. */
function _vorlageBeschriftungPfad(pfad) {
  const t = String(pfad).split('.');
  const i = t.lastIndexOf('felder');
  if (i < 0) return null;
  t[i] = 'beschriftung';
  return t.join('.');
}
function _vorlagePlatzWert(kontext, pfad, f) {
  if (!f.beschriftung) return _vorlageWert(kontext, pfad);
  const b = _vorlageBeschriftungPfad(pfad);
  return b ? _vorlageWert(kontext, b) : undefined;
}
const _VORLAGE_TABELLE_HOECHSTENS = 2000;
function _vorlageWert(kontext, pfad) {
  let w = kontext;
  for (const s of String(pfad).split('.')) {
    if (w == null || typeof w !== 'object' || !Object.prototype.hasOwnProperty.call(w, s)) return undefined;
    w = w[s];
  }
  return w;
}
const _VORLAGE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* The letters for the parts of a date in a pattern of a module, from the module of the formats (format-angaben, `module-form`, `dateParts`: letters to
   year, month, day, hour, minute, second). Without them no pattern is valid. */
function _datePatternLetters() { const given = formatAngaben('module-form').dateParts; return given && typeof given === 'object' ? Object.keys(given).filter((w) => /^[A-Za-z]{1,6}$/.test(w)) : []; }
function _vorlageDatumMusterOk(m) {
  const letters = _datePatternLetters();
  return letters.length > 0 && typeof m === 'string' && m.length <= 40 && new RegExp('^(?:' + letters.join('|') + '|[-.:T /])+$').test(m);
}
function _vorlageDatumSchreiben(w, muster) {
  const letters = _datePatternLetters();
  if (typeof w !== 'string' || !letters.length) return undefined;
  const zwei = (n) => String(n).padStart(2, '0');
  let t;
  const tag = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(w);
  if (tag) t = { year: tag[1], month: tag[2] || '00', day: tag[3] || '00', hour: '00', minute: '00', second: '00' };
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(w)) {
    const d = new Date(w);
    if (isNaN(d.getTime())) return undefined;
    t = { year: String(d.getFullYear()).padStart(4, '0'), month: zwei(d.getMonth() + 1), day: zwei(d.getDate()), hour: zwei(d.getHours()), minute: zwei(d.getMinutes()), second: zwei(d.getSeconds()) };
  } else return undefined;
  const parts = formatAngaben('module-form').dateParts;
  return muster.replace(new RegExp(letters.join('|'), 'g'), (b) => t[_eigenerWert(parts, b)]);
}
function _vorlageFormFiltern(w, f, zaehler) {
  if (!_vorlageDa(w) || typeof w === 'object') return w;
  if (f.kompakt) w = (typeof w === 'string' && _VORLAGE_UUID.test(w)) ? w.replace(/-/g, '').toUpperCase() : undefined;
  if (f.datum && w !== undefined) {
    const aw = zaehler && zaehler.ausgabewerte;
    const muster = aw && aw.werte && Object.prototype.hasOwnProperty.call(aw.werte, f.datum) ? aw.werte[f.datum] : null;
    if (!_vorlageDatumMusterOk(muster)) throw new Error('ausgabe-datum-fehlt');
    w = _vorlageDatumSchreiben(w, muster);
  }
  return w;
}
function _vorlageGrenzeFiltern(w, f, zaehler) {
  w = _vorlageFormFiltern(w, f, zaehler);
  const name = f.passt || f.ueber;
  if (!name || !_vorlageDa(w) || typeof w === 'object') return w;
  const aw = zaehler && zaehler.ausgabewerte;
  if (!aw || !Object.prototype.hasOwnProperty.call(aw.grenzen, name)) throw new Error('ausgabe-grenze-fehlt');
  const r = ausgabeformatZeichenErsetzen(aw, String(w));
  const laenge = Array.from(r.ok ? r.text : String(w)).length;
  const passt = laenge <= aw.grenzen[name];
  return (f.passt ? passt : !passt) ? w : undefined;
}
function _vorlageDa(w) { return w !== undefined && w !== null && w !== '' && !(Array.isArray(w) && !w.length); }
function _vorlageFuellen(knoten, teile, kontext, tiefe, zaehler) {
  if (tiefe > 40 || (zaehler && ++zaehler.n > zaehler.grenze)) return _VORLAGE_AUSLASSEN;
  if (typeof knoten === 'string') {
    const ganz = _VORLAGE_GANZ.exec(knoten);
    const gf = ganz && _vorlageFilter(ganz[2]);
    if (ganz && gf) {
      const w = _vorlageGrenzeFiltern(_vorlagePlatzWert(kontext, ganz[1], gf), gf, zaehler);
      if (!_vorlageDa(w)) return _VORLAGE_AUSLASSEN;
      if (gf.tabelle) return _vorlageTabelle(zaehler, gf.tabelle, w);
      return gf.xml ? escapeHTML(String(w)) : w;
    }
    let fehlt = false;
    const s = knoten.replace(_VORLAGE_PLATZ, (_, pfad, roh) => {
      const f = _vorlageFilter(roh) || {};
      const w = _vorlageGrenzeFiltern(_vorlagePlatzWert(kontext, pfad, f), f, zaehler);
      if (!_vorlageDa(w) || typeof w === 'object') { if (!f.leer) fehlt = true; return ''; }
      return f.xml ? escapeHTML(String(w)) : String(w);
    });
    return fehlt ? _VORLAGE_AUSLASSEN : s;
  }
  if (Array.isArray(knoten)) {
    const aus = [];
    for (const el of knoten) {
      if (el && typeof el === 'object' && !Array.isArray(el) && el['@je'] != null) {
        const liste = _vorlageWert(kontext, el['@je']);
        if (!Array.isArray(liste)) continue;
        for (const x of liste) {
          const v = _vorlageObjekt(el, teile, Object.assign({}, kontext, { [el['@als']]: x }), tiefe + 1, zaehler);
          if (v !== _VORLAGE_AUSLASSEN) aus.push(v);
        }
        continue;
      }
      const v = _vorlageFuellen(el, teile, kontext, tiefe + 1, zaehler);
      if (v !== _VORLAGE_AUSLASSEN) aus.push(v);
    }
    return (knoten.length && !aus.length) ? _VORLAGE_AUSLASSEN : aus;
  }
  if (knoten && typeof knoten === 'object') return _vorlageObjekt(knoten, teile, kontext, tiefe, zaehler);
  return knoten;
}
/* Der Eintrag einer Tabelle für einen Wert, als Kopie; eine Liste von Werten wird je Eintrag abgebildet. Ohne Eintrag: weglassen. */
function _vorlageTabelle(zaehler, name, w) {
  const t = (zaehler && zaehler.tabellen && Object.prototype.hasOwnProperty.call(zaehler.tabellen, name)) ? zaehler.tabellen[name] : null;
  if (!t) return _VORLAGE_AUSLASSEN;
  // Jeder Knoten der Kopie zählt auf die Grenze der Ausgabe (Bedingung Krypto 15.12.2026): ein großer Eintrag, je Zeile kopiert, umginge sie sonst.
  const eins = (x) => {
    if (!((typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean') && Object.prototype.hasOwnProperty.call(t, String(x)))) return undefined;
    if (zaehler) zaehler.n += _vorlageKnoten(t[String(x)]);
    return JSON.parse(JSON.stringify(t[String(x)]));
  };
  if (Array.isArray(w)) { const l = w.map(eins).filter((x) => x !== undefined); return l.length ? l : _VORLAGE_AUSLASSEN; }
  const v = eins(w);
  return v === undefined ? _VORLAGE_AUSLASSEN : v;
}
/* Die Zahl der Knoten eines JSON-Werts (ein Wert zählt eins, ein Objekt oder eine Liste eins plus ihre Glieder). */
function _vorlageKnoten(x) {
  if (Array.isArray(x)) return x.reduce((n, y) => n + _vorlageKnoten(y), 1);
  if (x && typeof x === 'object') return Object.keys(x).reduce((n, k) => n + _vorlageKnoten(x[k]), 1);
  return 1;
}
/* Prüft die Tabellen eines Moduls beim Einlass: Namen in fester Form, Schlüssel ohne __proto__/constructor/prototype, Einträge reines
   JSON ohne Steuerschlüssel und ohne Platzhalter, Zahl begrenzt. */
function _vorlageTabellenPruefen(tabellen) {
  if (tabellen == null) return {};
  if (typeof tabellen !== 'object' || Array.isArray(tabellen)) return null;
  const rein = (x, tiefe) => {
    if (tiefe > 12) return false;
    if (typeof x === 'string') return x.length <= 2000 && x.indexOf('{{') < 0;
    if (x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) return true;
    if (Array.isArray(x)) return x.length <= 100 && x.every((y) => rein(y, tiefe + 1));
    if (typeof x !== 'object') return false;
    return Object.keys(x).every((k) => k.charAt(0) !== '@' && _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(k) < 0 && rein(x[k], tiefe + 1));
  };
  const aus = {};
  let n = 0;
  for (const name of Object.keys(tabellen)) {
    if (!/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(name) || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(name) >= 0) return null;
    const t = tabellen[name];
    if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
    for (const k of Object.keys(t)) {
      if (++n > _VORLAGE_TABELLE_HOECHSTENS || k.length > 200 || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(k) >= 0 || !rein(t[k], 0)) return null;
    }
    aus[name] = t;
  }
  return aus;
}
function _vorlageObjekt(o, teile, kontext, tiefe, zaehler) {
  let k = kontext;
  if (o['@mit'] != null) {
    const w = _vorlageWert(kontext, o['@mit']);
    if (!_vorlageDa(w)) return _VORLAGE_AUSLASSEN;
    k = Object.assign({}, kontext, { [o['@als']]: w });
  }
  if (o['@wenn'] != null && !_vorlageDa(_vorlageWert(k, o['@wenn']))) {
    return (o['@sonst'] != null) ? _vorlageFuellen(_eigenerWert(teile, o['@sonst']), teile, k, tiefe + 1, zaehler) : _VORLAGE_AUSLASSEN;
  }
  if (o['@teil'] != null) return _vorlageFuellen(_eigenerWert(teile, o['@teil']), teile, k, tiefe + 1, zaehler);
  const aus = {};
  // `@attr` (18.12.2026): je Name ein Attribut `@<name>` im Baum, das die eine XML-Schreibstelle maskiert (_xmlElementSchreiben).
  // Nur ein einzelner Wert; was entfällt oder kein Wert ist, steht nicht. Jeder Wert zählt auf die Grenze der Ausgabe.
  if (o['@attr'] != null) for (const n of Object.keys(o['@attr'])) {
    const v = _vorlageFuellen(o['@attr'][n], teile, k, tiefe + 1, zaehler);
    if (v === _VORLAGE_AUSLASSEN || v == null || typeof v === 'object') continue;
    aus['@' + n] = String(v);
  }
  for (const s of Object.keys(o)) {
    if (s.charAt(0) === '@') continue;
    const v = _vorlageFuellen(o[s], teile, k, tiefe + 1, zaehler);
    if (v !== _VORLAGE_AUSLASSEN) aus[s] = v;
  }
  return aus;
}
/* Die Teile, die ein Knoten über `@teil` oder `@sonst` einsetzt. */
function _vorlageTeilVerweise(knoten, aus) {
  if (Array.isArray(knoten)) { for (const x of knoten) _vorlageTeilVerweise(x, aus); return aus; }
  if (!knoten || typeof knoten !== 'object') return aus;
  for (const s of Object.keys(knoten)) {
    if ((s === '@teil' || s === '@sonst') && typeof knoten[s] === 'string') aus.push(knoten[s]);
    else _vorlageTeilVerweise(knoten[s], aus);
  }
  return aus;
}
/* Enthält ein Teil sich selbst, auch über Umwege (Bedingung Krypto 09.12.2026)? Dann wüchse die Ausgabe ohne Grenze. */
function _vorlageTeileZyklisch(teile) {
  const zustand = Object.create(null);   // 1 = auf dem Weg, 2 = fertig
  const besuchen = (n) => {
    if (zustand[n] === 1) return true;
    if (zustand[n] === 2 || !Object.prototype.hasOwnProperty.call(teile, n)) return false;
    zustand[n] = 1;
    for (const z of _vorlageTeilVerweise(teile[n], [])) if (besuchen(z)) return true;
    zustand[n] = 2;
    return false;
  };
  return Object.keys(teile).some(besuchen);
}
/* `@attr` beim Einlass (18.12.2026, Bedingungen Krypto K3, K5): ein Objekt mit höchstens 50 Namen. Ein Name hat die XML-Form ohne
   Doppelpunkt, beginnt nicht mit `xml` (auch nicht `xmlns`), ist kein __proto__/constructor/prototype. Ein Wert ist ein einzelner Wert
   oder Text (mit Platzhaltern), nie ein Objekt, und trägt nie `|xml`: maskiert wird an der einen Schreibstelle. */
const _VORLAGE_ATTR_HOECHSTENS = 50;
const _VORLAGE_ATTR_NAME = /^[A-Za-z_][A-Za-z0-9._-]{0,40}$/;
function _vorlageAttrPruefen(a, teile, zaehler) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  const namen = Object.keys(a);
  if (!namen.length || namen.length > _VORLAGE_ATTR_HOECHSTENS) return false;
  for (const n of namen) {
    if (!_VORLAGE_ATTR_NAME.test(n) || /^xml/i.test(n) || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(n) >= 0) return false;
    const v = a[n];
    if (v === null || typeof v === 'object') return false;
    if (typeof v === 'string' && /\|xml\b/.test(v)) return false;
    if (!_vorlageFormPruefen(v, teile, zaehler)) return false;
  }
  return true;
}
/* Die Grenzen, die eine Vorlage über `|passt:`/`|ueber:` nennt (Bedingung Krypto K7): jede muss in `ausgabewerte.grenzen` stehen. */
function _vorlageGrenzenGefuehrt(knoten, grenzen) {
  let ok = true;
  const lauf = (x) => {
    if (!ok) return;
    if (typeof x === 'string') {
      for (const m of x.matchAll(/\|(?:passt|ueber):([A-Za-z][A-Za-z0-9]{0,40})/g)) if (!grenzen || !Object.prototype.hasOwnProperty.call(grenzen, m[1])) ok = false;
    } else if (Array.isArray(x)) x.forEach(lauf);
    else if (x && typeof x === 'object') Object.keys(x).forEach((k) => lauf(x[k]));
  };
  lauf(knoten);
  return ok;
}
/* Die Datumsmuster, die eine Vorlage über `|datum:` nennt (W2b, 18.12.2026): jedes muss unter `ausgabewerte.werte` als Muster stehen. */
function _vorlageDatumGefuehrt(knoten, werte) {
  let ok = true;
  const lauf = (x) => {
    if (!ok) return;
    if (typeof x === 'string') {
      for (const m of x.matchAll(/\|datum:([A-Za-z][A-Za-z0-9]{0,40})/g)) {
        if (!werte || !Object.prototype.hasOwnProperty.call(werte, m[1]) || !_vorlageDatumMusterOk(werte[m[1]])) ok = false;
      }
    } else if (Array.isArray(x)) x.forEach(lauf);
    else if (x && typeof x === 'object') Object.keys(x).forEach((k) => lauf(x[k]));
  };
  lauf(knoten);
  return ok;
}
/* Prüft eine Vorlage beim Einlass: reines JSON, nur die fünf Steuerschlüssel, Pfade in fester Form, jeder Teil vorhanden, Größe begrenzt. */
function _vorlageFormPruefen(knoten, teile, zaehler) {
  if (++zaehler.n > 20000) return false;
  if (typeof knoten === 'string') {
    if (knoten.length > 2000) return false;
    const ganz = _VORLAGE_GANZ.exec(knoten);
    const platzOk = (pfad, f, alsGanzes) => !!f && _VORLAGE_PFAD.test(pfad)
      && (!f.beschriftung || !!_vorlageBeschriftungPfad(pfad))
      && (!f.tabelle || (alsGanzes && !f.xml && !f.beschriftung && !f.leer
        && !!(zaehler.tabellen && Object.prototype.hasOwnProperty.call(zaehler.tabellen, f.tabelle))))
      && (!f.leer || !alsGanzes);
    if (ganz) return platzOk(ganz[1], _vorlageFilter(ganz[2]), true);
    for (const m of knoten.matchAll(_VORLAGE_PLATZ)) if (!platzOk(m[1], _vorlageFilter(m[2]), false)) return false;
    return true;
  }
  if (knoten === null || typeof knoten === 'boolean' || (typeof knoten === 'number' && Number.isFinite(knoten))) return true;
  if (Array.isArray(knoten)) return knoten.every((x) => _vorlageFormPruefen(x, teile, zaehler));
  if (!knoten || typeof knoten !== 'object') return false;
  for (const s of Object.keys(knoten)) {
    if (_VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(s) >= 0) return false;
    if (s === '@attr') { if (!_vorlageAttrPruefen(knoten[s], teile, zaehler)) return false; continue; }
    if (s.charAt(0) === '@') {
      if (_VORLAGE_STEUER.indexOf(s) < 0 || typeof knoten[s] !== 'string') return false;
      if ((s === '@teil' || s === '@sonst') && !Object.prototype.hasOwnProperty.call(teile, knoten[s])) return false;
      if ((s === '@je' || s === '@mit' || s === '@wenn') && !_VORLAGE_PFAD.test(knoten[s])) return false;
      if (s === '@als' && (!/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(knoten[s]) || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(knoten[s]) >= 0)) return false;
    } else if (!_vorlageFormPruefen(knoten[s], teile, zaehler)) return false;
  }
  if ((knoten['@je'] != null || knoten['@mit'] != null) !== (knoten['@als'] != null)) return false;
  if (knoten['@je'] != null && knoten['@mit'] != null) return false;
  return true;
}
