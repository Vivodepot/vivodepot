#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   seiten-fertigen.js — aus der Struktur einer eigenständigen Seite und ihren Modulen die auslieferbare Seite (22.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Die Quellseiten (share/anfrage.*, share/empfangen.*) tragen nur Struktur und Verhalten. Texte, Marke, Betrieb und Gestaltung
   stehen in Modulen:
     share/sprachen/verzeichnis.json, share/sprachen/<sprache>.json   Texte je Seite, dazu `gemeinsam`, `gebietsschema`, `umschrift`, `dateinamen`,
                                                                      `empfaengerAngabe` (was der fremde Host beim Abholen liest)
     share/betrieb.json                                               Rechtslinks, Anwendung je Sprache, Herkünfte
     tools/marken/vivodepot-marke.json                                der Name, für {name} in Texten und Betrieb
     tools/erscheinung/seiten-stil-modul.json                         Anordnung je Seite, Schnitte der Schrift
     das Ab-Werk-Erscheinungsbild                                     Token, Formatvorlagen, Schrift (Bereich TEILEN-ERSCHEINUNG)
   Eingesetzt wird VOR der Auslieferung, nicht beim Öffnen: anfrage.html darf nichts abrufen (connect-src 'none'), und die Seite
   bleibt damit ein festes Stück aus drei Dateien.

   Im Markup: `data-t="schluessel"` bekommt den Text der Standardsprache; `data-fertigen="titel|sprachwahl|rechtslinks"` wird aus
   allen Sprachen gebaut. In Texten stehen **fett**, `code` und __betont__; ein Schlüssel mit „-start“ gilt nur für den Anfangszustand
   der Seite. Im Skript wird der Bereich SEITEN-MODULE ersetzt; TEXT_KENNUNGEN nennt dort die Texte, die nur das Skript setzt.

   Fehlt ein Text, ein Betriebswert oder ein Baustein, bricht der Schritt ab und nennt die Lücke. Eine leere Seite entsteht nie.
   Eine neue Sprache ist eine Datei in share/sprachen/ und ihr Eintrag im Verzeichnis; Seite und Skript bleiben unverändert.

   Die Abholseite bekommt dazu Angaben aus der Zeile link-share des Moduls format-angaben (`nachrichten`, `dokumentTyp`): dieselben
   Namen der Nachrichten wie in der Anwendung und den Typ, unter dem sie ein Dokument speichert (linkAngaben unten).

   DIENSTSEITEN (Pod, Austausch, Abholen; DIENSTSEITEN unten) sind Seiten mit eigener Herkunft und mehreren Skripten. Der Bereich
   SEITEN-MODULE steht dort allein in konfiguration.js. In den Skripten unter `angabenIn` steht je Angabe aus einem Standard ein Platz
   '{{name}}'; alles Übrige bleibt Zeichen für Zeichen die Quelle:
     tools/seiten-angaben-modul.json, tools/format-module/zuordnung-format-angaben-modul.json   die Angaben für diese Plätze
     <ordner>/sprachen/           Texte; Pod und Austausch zeigen die Standardsprache, Abholen lädt seine Sprachen beim Öffnen selbst
     share/betrieb.json           die Herkünfte der Anwendung, eine Liste für Pod und Austausch
     tools/lib/feldregister-adressen.js   die feste Adresse des Feldregisters, für den Access Request der Pod-Brücke; sie steht mit den
                                  Namensräumen der Standards (podVokabulare) unter `vokabular` in pod/konfiguration.js
     tools/lib/navicon.js         das Bild favicon.png, dasselbe wie im Kopf der Anwendung
     tools/erscheinung/seiten-stil-modul.json   `dienstseiten`: Teile des Stilblatts nach dem Bereich TEILEN-ERSCHEINUNG; `symbole`: die Symbole

     node tools/lib/seiten-fertigen.js --ziel <ordner> [--ordner share|pod|abholen]
                                       fertige Seiten schreiben, dazu die übrigen Dateien des Ordners (ohne Angabe: share/)
     node tools/lib/seiten-fertigen.js --check            nur prüfen, ob jede Seite sich fertigen lässt
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { insertSourceFiles, checkServiceFiles } = require('./source-files.js');   // dieselbe Quelldatei wie in Kern und Studio (U2-ADR-146, Nachtrag 23.12.2026)

const REPO = path.join(__dirname, '..', '..');
const SEITEN_ORDNER = 'share';
/* Seiten, die ihre Texte erst beim Öffnen laden (share/sprache.js): hier bekommen sie die Standardsprache an <html> und die Stellen der
   Rechtslinks; ihre Skripte bekommen nur eingesetzte Quelldateien. */
const LADESEITEN = Object.freeze(['index', 'zuruecknehmen']);
const LADESKRIPTE = Object.freeze(['upload']);
/* Je Ordner: Seiten, Name des Stilblatts, was konfiguration.js trägt. `texte: 'beim-oeffnen'`: die Seite lädt sprachen/ selbst. */
const DIENSTSEITEN = Object.freeze({
  'share/austausch': { seiten: ['bruecke'], stil: 'bruecke', texte: 'eingesetzt', skript: 'bruecke.js', gibt: ['name', 'herkuenfte'], angabenIn: ['gegenstelle.js', 'smart-backend.js'] },
  pod: { seiten: ['bruecke'], stil: 'bruecke', texte: 'eingesetzt', skript: 'bruecke.js', gibt: ['herkuenfte', 'vokabular', 'geheimwoerter'], icon: true },
  abholen: { seiten: ['abholen', 'abholen-andere-adresse'], stil: 'abholen', texte: 'beim-oeffnen', gibt: ['name'], icon: true, angabenIn: ['abholen-daten.js'] },
});
const ORDNER = Object.freeze({ share: ['share/austausch'], pod: ['pod'], abholen: ['abholen'] });
const REGION = /\/\* SEITEN-MODULE:BEGIN[^\n]*\*\/\n[\s\S]*?\n\/\* SEITEN-MODULE:END \*\//;

function luecke(satz) { const e = new Error('seiten-fertigen: ' + satz); e.name = 'SeitenLuecke'; return e; }
function istObjekt(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

function moduleLesen(wurzel = REPO) {
  const lesen = (p) => { try { return fs.readFileSync(path.join(wurzel, p), 'utf8'); } catch (e) { throw luecke(p + ': Datei fehlt'); } };
  const json = (p) => { const t = lesen(p); try { return JSON.parse(t); } catch (e) { throw luecke(p + ': kein gültiges JSON'); } };
  const { ERSCHEINUNGSBILD_AB_WERK_PFAD, MARKE_VIVODEPOT_PFAD } = require('./vier-produkte.js');
  checkServiceFiles(lesen);
  const verzeichnis = json(SEITEN_ORDNER + '/sprachen/verzeichnis.json');
  const stil = json('tools/erscheinung/seiten-stil-modul.json');
  const sprachen = {}, anordnung = {}, quellen = {};
  for (const s of verzeichnis.sprachen) sprachen[s] = json(SEITEN_ORDNER + '/sprachen/' + s + '.json');
  for (const [seite, e] of Object.entries(stil.seiten)) {
    anordnung[seite] = lesen('tools/erscheinung/' + e.stil);
    quellen[seite] = { html: lesen(SEITEN_ORDNER + '/' + seite + '.html'), js: insertSourceFiles(lesen(SEITEN_ORDNER + '/' + seite + '.js'), lesen) };
  }
  // Ein Stilblatt für sich (`stilblaetter`) gehört zu Seiten, die ihre Texte erst beim Öffnen laden; hier entsteht nur seine Gestaltung.
  for (const [name, e] of Object.entries(stil.stilblaetter || {})) anordnung[name] = lesen('tools/erscheinung/' + e.stil);
  const dienst = {};
  for (const [ordner, e] of Object.entries(DIENSTSEITEN)) {
    const teile = (stil.dienstseiten || {})[ordner + '/' + e.stil];
    if (!Array.isArray(teile) || !teile.length) throw luecke('tools/erscheinung/seiten-stil-modul.json: dienstseiten fehlt: ' + ordner + '/' + e.stil);
    const vz = json(ordner + '/sprachen/verzeichnis.json');
    dienst[ordner] = { verzeichnis: vz, sprachen: Object.fromEntries(vz.sprachen.map((s) => [s, json(ordner + '/sprachen/' + s + '.json')])),
      html: Object.fromEntries(e.seiten.map((s) => [s, lesen(ordner + '/' + s + '.html')])), konfiguration: lesen(ordner + '/konfiguration.js'),
      angabenSkripte: Object.fromEntries((e.angabenIn || []).map((s) => [s, lesen(ordner + '/' + s)])),
      skript: e.skript ? insertSourceFiles(lesen(ordner + '/' + e.skript), lesen) : null, stil: teile.map((t) => lesen('tools/erscheinung/' + t)) };
  }
  const ladeseiten = Object.fromEntries(LADESEITEN.map((s) => [s, lesen(SEITEN_ORDNER + '/' + s + '.html')]));
  const ladeskripte = Object.fromEntries(LADESKRIPTE.map((s) => [s, insertSourceFiles(lesen(SEITEN_ORDNER + '/' + s + '.js'), lesen)]));
  const angaben = json('tools/seiten-angaben-modul.json'), formate = json('tools/format-module/zuordnung-format-angaben-modul.json');
  return { verzeichnis, sprachen, ladeseiten, ladeskripte, angaben, formate, stil, anordnung, quellen, dienst, betrieb: json(SEITEN_ORDNER + '/betrieb.json'),
    marke: JSON.parse(fs.readFileSync(MARKE_VIVODEPOT_PFAD, 'utf8')), erscheinung: JSON.parse(fs.readFileSync(ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8')) };
}

function kennungen(o, vor = '') {
  return Object.entries(o).flatMap(([k, v]) => (istObjekt(v) ? kennungen(v, vor + k + '.') : [vor + k]));
}
function ausSkript(js, seite) {
  const m = /const TEXT_KENNUNGEN = Object\.freeze\((\[[\s\S]*?\])\);/.exec(js);
  if (!m) throw luecke(seite + '.js: TEXT_KENNUNGEN fehlt');
  return JSON.parse(m[1].replace(/'/g, '"').replace(/,\s*\]$/, ']'));
}
function ausMarkup(html) { return [...html.matchAll(/ data-t="([^"]+)"/g)].map((m) => m[1]); }

/* Jede Sprache trägt genau die Texte, die Seite und Skript nennen: keiner fehlt, keiner ist übrig. */
function textePruefen(m, seite, { html, js } = m.quellen[seite], ordner = SEITEN_ORDNER, gemeinsam = ['eigenname', 'sprachwahl', 'link-impressum', 'link-datenschutz']) {
  const soll = new Set(['fenstertitel', ...ausMarkup(html), ...ausSkript(js, seite)]);
  for (const s of m.verzeichnis.sprachen) {
    const datei = ordner + '/sprachen/' + s + '.json';
    const modul = m.sprachen[s];
    if (!istObjekt(modul) || modul.sprache !== s) throw luecke(datei + ': das Modul nennt nicht die Sprache „' + s + '“');
    richtungAus(modul, datei);
    if (typeof modul.gebietsschema !== 'string' || !modul.gebietsschema) throw luecke(datei + ': gebietsschema fehlt');
    if (ordner === SEITEN_ORDNER && (typeof modul.empfaengerAngabe !== 'string' || !modul.empfaengerAngabe.trim())) throw luecke(datei + ': empfaengerAngabe fehlt');
    if (ordner === SEITEN_ORDNER && !(istObjekt(modul.umschrift) && Object.entries(modul.umschrift).every(([z, u]) => Array.from(z).length === 1 && /^[a-z0-9]*$/.test(u)))) throw luecke(datei + ': umschrift fehlt oder nennt etwas anderes als je ein Zeichen und seine Buchstaben a bis z');
    for (const k of gemeinsam) if (typeof (modul.gemeinsam || {})[k] !== 'string' || !modul.gemeinsam[k]) throw luecke(datei + ': Text fehlt: gemeinsam.' + k);
    const flach = flachMachen(modul[seite] || {});
    for (const k of soll) if (typeof flach[k] !== 'string' || !flach[k].trim()) throw luecke(datei + ': Text fehlt: ' + seite + '.' + k);
    for (const k of Object.keys(flach)) if (!soll.has(k) && !soll.has(k.replace(/-start$/, ''))) throw luecke(datei + ': Text ohne Stelle in Seite und Skript: ' + seite + '.' + k);
  }
}
function flachMachen(o) {
  return Object.fromEntries(kennungen(o).map((k) => [k, k.split('.').reduce((x, t) => x[t], o)]));
}

const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const alsMarkup = (t) => html(t).replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/__([\s\S]+?)__/g, '<em>$1</em>');
const alsText = (t) => t.replace(/\*\*([\s\S]+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/__([\s\S]+?)__/g, '$1');

function einsetzer(marke) {
  if (!istObjekt(marke) || typeof marke.name !== 'string' || !marke.name.trim()) throw luecke('Marken-Modul: name fehlt');
  return (t) => t.replace(/\{name\}/g, () => marke.name);
}
const alsDateiteil = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function betriebPruefen(b, standard) {
  const datei = SEITEN_ORDNER + '/betrieb.json';
  if (!istObjekt(b) || b.modulTyp !== 'ablageBetrieb' || b.moduleVersion !== 1) throw luecke(datei + ': kein Betriebs-Modul');
  const adressen = [['adressen.impressum', (b.adressen || {}).impressum], ['adressen.datenschutz', (b.adressen || {}).datenschutz],
    ...Object.entries(b.adressen || {}).map(([k, v]) => ['adressen.' + k, v]),
    ['anwendung.' + standard, (b.anwendung || {})[standard]], ...Object.entries(b.anwendung || {}).map(([k, v]) => ['anwendung.' + k, v])];
  for (const [k, v] of adressen) if (typeof v !== 'string' || !/^https:\/\/[^\s"<>]+$/.test(v)) throw luecke(datei + ': https-Adresse fehlt: ' + k);
  for (const k of ['dateinamen', 'empfaengerAngabe']) if (b[k] !== undefined) throw luecke(datei + ': ' + k + ' gehört in ' + SEITEN_ORDNER + '/sprachen/, je Sprache');
}

/* Die Rechtslinks einer Seite: jede Adresse des Betriebs-Moduls in dessen Reihenfolge, mit ihrem Text aus jeder Sprache. `vor` ist der
   Anfang der Textkennung: „link-“ auf den Seiten mit eingesetzten Texten, leer auf denen, die ihre Texte beim Öffnen laden. */
function rechtslinksBauen(m, vor, bau) {
  return Object.keys(m.betrieb.adressen).map((k) => {
    if (!/^[a-z][a-z0-9-]*$/.test(k)) throw luecke(SEITEN_ORDNER + '/betrieb.json: ungültiger Name einer Adresse: ' + k);
    for (const s of m.verzeichnis.sprachen) {
      const t = ((m.sprachen[s] || {}).gemeinsam || {})[vor + k];
      if (typeof t !== 'string' || !t.trim()) throw luecke(SEITEN_ORDNER + '/sprachen/' + s + '.json: Text fehlt: gemeinsam.' + vor + k);
    }
    return bau(k);
  }).join(' · ');
}

/* Die Namen der Dateien, die eine Seite speichert, in der Sprache s: Marke eingesetzt, Zeichen nach der Umschrift dieser Sprache. Bleibt
   kein Zeichen übrig, bricht der Schritt ab. */
const DATEINAMEN = Object.freeze(['vorlage', 'vorlageOhneNamen', 'modul', 'freigabe', 'manifest']);
function dateinamenFertigen(m, s) {
  const datei = SEITEN_ORDNER + '/sprachen/' + s + '.json: dateinamen.', name = einsetzer(m.marke);
  const { dateinamen, umschrift } = m.sprachen[s];
  for (const k of Object.keys(istObjekt(dateinamen) ? dateinamen : {})) if (!DATEINAMEN.includes(k)) throw luecke(datei + k + ' kennt keine Seite');
  return Object.fromEntries(DATEINAMEN.map((k) => {
    const v = (istObjekt(dateinamen) ? dateinamen : {})[k];
    if (typeof v !== 'string' || !v) throw luecke(datei + k + ' fehlt');
    const teil = alsDateiteil(Array.from(name(v).toLowerCase(), (z) => (Object.prototype.hasOwnProperty.call(umschrift, z) ? umschrift[z] : z)).join(''));
    if (!teil) throw luecke(datei + k + ' ergibt keinen Dateinamen; die Umschrift nennt die Zeichen nicht');
    return [k, teil];
  }));
}

function markupFertigen(m, seite) {
  const { sprachen: liste, standard } = m.verzeichnis;
  const name = einsetzer(m.marke);
  const text = (s) => flachMachen(m.sprachen[s][seite]);
  const std = text(standard);
  const andere = liste.filter((s) => s !== standard);
  const reihe = [standard, ...andere];
  const verweis = (k) => {
    const rest = andere.map((s) => html(m.sprachen[s].gemeinsam['link-' + k]));
    return '<a href="' + html(m.betrieb.adressen[k]) + '" rel="noreferrer noopener">' + html(m.sprachen[standard].gemeinsam['link-' + k]) + '</a>' + (rest.length ? ' (' + rest.join(' / ') + ')' : '');
  };
  const bau = {
    titel: () => html(name('{name} — ' + reihe.map((s) => text(s).fenstertitel).join(' / '))),
    sprachwahl: () => '\n' + liste.map((s) => '  <button type="button" class="' + (s === standard ? 'vd-knopf--haupt' : 'vd-knopf--neben') + '" id="sprache-' + s + '" aria-pressed="' + (s === standard) + '">' + html(m.sprachen[s].gemeinsam.eigenname) + '</button>\n').join(''),
    rechtslinks: () => rechtslinksBauen(m, 'link-', verweis),
  };
  return markupFuellen(m.quellen[seite].html, seite, m.sprachen[standard], bau, (k) => name(std[k + '-start'] || std[k]),
    { sprachwahl: ' aria-label="' + html(reihe.map((s) => m.sprachen[s].gemeinsam.sprachwahl).join(' / ')) + '"' });
}

/* Eine Seite, die ihre Texte beim Öffnen lädt: share/sprache.js füllt Text und Ziel jedes Rechtslinks nach data-t und data-adresse. */
function ladeseiteFertigen(m, seite) {
  const platz = ' data-fertigen="rechtslinks"></p>', quelle = m.ladeseiten[seite];
  if (quelle.split(' data-fertigen=').length !== 2 || !quelle.includes(platz)) throw luecke(seite + '.html: Platz der Rechtslinks steht nicht genau einmal');
  const links = rechtslinksBauen(m, '', (k) => '<a data-adresse="' + k + '" data-t="' + k + '"></a>');
  return spracheEinsetzen(quelle, seite, m.sprachen[m.verzeichnis.standard]).replace(platz, () => '>' + links + '</p>');
}

/* Sprache und Schreibrichtung am Dokument, beide aus dem Sprachmodul. Die Richtung nennt jedes Modul selbst, geraten wird sie nicht. */
function richtungAus(modul, datei) {
  if (!/^(?:ltr|rtl)$/.test((modul || {}).schreibrichtung || '')) throw luecke(datei + ': schreibrichtung fehlt oder ist weder ltr noch rtl');
  return modul.schreibrichtung;
}
function spracheEinsetzen(aus, seite, modul) {
  if (!aus.includes('<html lang="und">')) throw luecke(seite + '.html: <html lang="und"> fehlt');
  return aus.replace('<html lang="und">', '<html lang="' + modul.sprache + '" dir="' + richtungAus(modul, 'sprachen/' + modul.sprache + '.json') + '">');
}

/* Setzt in ein Markup Sprache, Bausteine und Texte ein; keine Stelle bleibt leer. */
function markupFuellen(aus, seite, modul, bau, text, zusatz = {}) {
  aus = spracheEinsetzen(aus, seite, modul);
  aus = aus.replace(/<([a-z0-9]+)((?: [^<>]*)?) data-fertigen="([a-z]+)"([^<>]*)><\/\1>/g, (_, tag, vor, was, nach) => {
    if (!bau[was]) throw luecke(seite + '.html: unbekannter Baustein „' + was + '“');
    return '<' + tag + vor + (zusatz[was] || '') + nach + '>' + bau[was]() + '</' + tag + '>';
  });
  aus = aus.replace(/<([a-z0-9]+)(\b[^<>]* data-t="([^"]+)"[^<>]*)><\/\1>/g, (_, tag, attr, k) => '<' + tag + attr + '>' + alsMarkup(text(k)) + '</' + tag + '>');
  const leer = / data-fertigen=/.exec(aus) || /<([a-z0-9]+)\b[^<>]* data-t="[^"]+"[^<>]*><\/\1>/.exec(aus);
  if (leer) throw luecke(seite + '.html: Stelle blieb leer: ' + leer[0]);
  return aus;
}

/* Die Symbole einer Seite (`<svg … data-symbol="<name>"></svg>`): Form, Größe und Strichstärke aus dem Gestaltungsmodul der Seiten (`symbole`), Raster und
   Linienenden aus dem Ab-Werk-Erscheinungsbild. Eine Form ist nur Zeichnung, kein Skript. Probe: tests/dienstseiten-aus-modulen.test.js. */
const SYMBOL_FORM = /^(?:<(?:path|circle|rect|line|polyline|polygon|ellipse)(?: (?:d|cx|cy|r|rx|ry|x|y|x1|y1|x2|y2|width|height|points|fill)="[A-Za-z0-9 .,-]*")*\/>)+$/;
function symboleEinsetzen(aus, seite, m) {
  const rahmen = ((m.erscheinung || {}).symbols || {}).frame || {}, s = m.stil.symbole || {}, positiv = (x) => typeof x === 'number' && x > 0;
  aus = aus.replace(/<svg((?: [^<>]*)?) data-symbol="([^"]*)"><\/svg>/g, (_, vor, name) => {
    const form = Object.prototype.hasOwnProperty.call(s.shapes || {}, name) ? s.shapes[name] : null;
    if (typeof form !== 'string' || !SYMBOL_FORM.test(form)) throw luecke('tools/erscheinung/seiten-stil-modul.json: symbole.shapes fehlt oder ist ungültig: ' + name);
    if (![s.size, s.stroke, rahmen.grid].every(positiv) || ![rahmen.cap, rahmen.join].every((x) => /^[a-z]+$/.test(x || ''))) throw luecke(seite + '.html: Maße der Symbole fehlen (symbole, symbols.frame)');
    return '<svg' + vor + ' width="' + s.size + '" height="' + s.size + '" viewBox="0 0 ' + rahmen.grid + ' ' + rahmen.grid + '" fill="none" stroke="currentColor" stroke-width="' + s.stroke
      + '" stroke-linecap="' + rahmen.cap + '" stroke-linejoin="' + rahmen.join + '" aria-hidden="true">' + form + '</svg>';
  });
  if (aus.includes('data-symbol=')) throw luecke(seite + '.html: Symbol blieb leer');
  return aus;
}

/* Was die Abholseite über Links weiß, aus der Zeile link-share. Die Namen der Nachrichten entscheiden, welchen Auftrag die Seite annimmt:
   alle drei müssen da und verschieden sein. Welches Format den Link liest, sagt called-formats.keyedLink, dieselbe Rolle wie im Kern; jede Aufgabe,
   die die Seite aufruft, muss es dort geben. Der Typ des gespeicherten Dokuments ist immer eine Form von JSON, nie etwas, das ein
   Browser ausführt. */
const LINK_SEITE = 'empfangen';
const LINK_NACHRICHTEN = Object.freeze(['ready', 'fetch', 'fetched']);
function linkFormat(m, js) {
  const format = (((m.formate || {}).zeilen || {})['called-formats'] || {}).keyedLink;
  const datei = 'tools/format-module/zuordnung-format-angaben-modul.json: called-formats.keyedLink ';
  if (typeof format !== 'string' || !/^[a-z0-9-]+$/.test(format)) throw luecke(datei + 'fehlt oder ist kein Name eines Formats');
  const fehlt = [...js.matchAll(/linkFunction\('([a-z-]+)'\)/g)].map((x) => format + '.' + x[1]).filter((n) => !js.includes("'" + n + "':"));
  if (fehlt.length) throw luecke(datei + 'nennt ein Format ohne die Funktion ' + [...new Set(fehlt)].sort().join(', '));
  return format;
}
function linkAngaben(m, js) {
  const datei = 'tools/format-module/zuordnung-format-angaben-modul.json: link-share.';
  const zeile = ((m.formate || {}).zeilen || {})['link-share'];
  const nachrichten = istObjekt(zeile) && istObjekt(zeile.messages) ? zeile.messages : {};
  for (const k of LINK_NACHRICHTEN) if (typeof nachrichten[k] !== 'string' || !/^[a-z][a-z0-9-]*$/.test(nachrichten[k])) throw luecke(datei + 'messages fehlt oder ist ungültig: ' + k);
  if (new Set(LINK_NACHRICHTEN.map((k) => nachrichten[k])).size !== LINK_NACHRICHTEN.length) throw luecke(datei + 'messages: zwei Nachrichten tragen denselben Namen');
  if (typeof zeile.documentType !== 'string' || !/^application\/(?:[a-z0-9.-]+\+)?json$/.test(zeile.documentType)) throw luecke(datei + 'documentType fehlt oder ist keine Form von JSON');
  return { nachrichten: Object.fromEntries(LINK_NACHRICHTEN.map((k) => [k, nachrichten[k]])), dokumentTyp: zeile.documentType, linkFormat: linkFormat(m, js) };
}

function skriptFertigen(m, seite) {
  const js = m.quellen[seite].js;
  if ((js.match(new RegExp(REGION.source, 'g')) || []).length !== 1) throw luecke(seite + '.js: Bereich SEITEN-MODULE steht nicht genau einmal');
  const name = einsetzer(m.marke);
  const durch = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !/-start$/.test(k)).map(([k, v]) => [k, istObjekt(v) ? durch(v) : alsText(name(v))]));
  const { sprachen: liste, standard } = m.verzeichnis;
  const b = m.betrieb;
  const wert = {
    standard, sprachen: liste,
    gebietsschema: Object.fromEntries(liste.map((s) => [s, m.sprachen[s].gebietsschema])),
    schreibrichtung: Object.fromEntries(liste.map((s) => [s, m.sprachen[s].schreibrichtung])),
    texte: Object.fromEntries(liste.map((s) => { const { fenstertitel, ...rest } = m.sprachen[s][seite]; return [s, durch(rest)]; })),
    // Eine Sprache ohne eigene Anwendung führt zur Anwendung der Standardsprache.
    anwendung: Object.fromEntries(liste.map((s) => [s, b.anwendung[s] || b.anwendung[standard]])),
    // Geht an den fremden Host: immer die der Standardsprache, damit er nicht erfährt, welche Sprache die Person gewählt hat.
    empfaengerAngabe: name(m.sprachen[standard].empfaengerAngabe),
    // Die Zeichen, die ein Dateiname anders schreibt: aus allen Sprachen, denn der Name einer Vorlage folgt nicht der Sprache der Seite.
    umschrift: Object.assign({}, ...liste.map((s) => m.sprachen[s].umschrift)),
    dateinamen: Object.fromEntries(liste.map((s) => [s, dateinamenFertigen(m, s)])),
    ...(seite === LINK_SEITE ? linkAngaben(m, js) : {}),
  };
  return regionFuellen(js, wert);
}
function regionFuellen(js, wert) {
  return js.replace(REGION, () => '/* SEITEN-MODULE:BEGIN — eingesetzt von tools/lib/seiten-fertigen.js */\nconst SEITEN_MODULE = ' + JSON.stringify(wert, null, 2) + ';\n/* SEITEN-MODULE:END */');
}

function herkuenftePruefen(liste) {
  // Eine Herkunft ist https, Host, ohne Pfad: an ihr hängt, welcher Anwendung Pod- und Austausch-Brücke einen Auftrag abnehmen.
  const gilt = (x) => { try { return typeof x === 'string' && x.startsWith('https://') && new URL(x).origin === x; } catch (_) { return false; } };
  if (!Array.isArray(liste) || !liste.length || !liste.every(gilt)) throw luecke(SEITEN_ORDNER + '/betrieb.json: herkuenfte fehlt oder nennt keine reine https-Herkunft');
  return liste;
}

/* Die Namensräume der Standards, die die Pod-Brücke in Access Request und Grant schreibt (die der Zugriffsregeln und Ordner stehen
   fest in pod/solid-speicher.js). Sie stehen in JSON-LD; darum nur Zeichen einer Adresse, und ein Namensraum endet auf # oder /. */
const POD_VOKABULARE = Object.freeze(['lws', 'lwsKontext', 'dpv']);
function podVokabularePruefen(a) {
  const v = istObjekt(a) && a.modulTyp === 'seitenAngaben' && a.moduleVersion === 1 && istObjekt(a.podVokabulare) ? a.podVokabulare : {};
  for (const k of POD_VOKABULARE) {
    if (typeof v[k] !== 'string' || !/^https?:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9.\/_-]*#?$/.test(v[k]) || (k !== 'lwsKontext' && !/[#/]$/.test(v[k]))) throw luecke('tools/seiten-angaben-modul.json: podVokabulare fehlt oder ist ungültig: ' + k);
  }
  return Object.fromEntries(POD_VOKABULARE.map((k) => [k, v[k]]));
}

/* Wie Schlüssel und Passwort in den Sprachen der Pod-Brücke heißen. Es gelten die Wörter aller Sprachen im Verzeichnis, gleich welche angezeigt
   wird; ein Sprachmodul ohne Wörter bricht ab. Nur Buchstaben, weil die Wörter in einem Muster stehen (pod/lws.js). */
function geheimwoerterSammeln(d, ordner) {
  const alle = new Set();
  for (const s of d.verzeichnis.sprachen) {
    const w = (d.sprachen[s] || {}).geheimwoerter;
    if (!Array.isArray(w) || !w.length || !w.every((x) => typeof x === 'string' && /^\p{L}+$/u.test(x))) throw luecke(ordner + '/sprachen/' + s + '.json: geheimwoerter fehlt oder ist ungültig');
    for (const x of w) alle.add(x);
  }
  return [...alle];
}

/* Setzt die Angaben aus Standards in ein Skript ein. Ein Platz ohne Angabe, eine Angabe mit fremden Zeichen und ein Skript ohne Platz
   brechen ab. Ein Signaturverfahren gilt nur, wenn das Skript es selbst beschreibt (Kurve, Hash, Länge). */
const PLATZ = /'\{\{([A-Za-z]+)\}\}'/g;
function angabenEinsetzen(js, datei, m) {
  const a = m.angaben, f = ((m.formate || {}).zeilen || {}).fhir || {};
  if (!istObjekt(a) || a.modulTyp !== 'seitenAngaben' || a.moduleVersion !== 1) throw luecke('tools/seiten-angaben-modul.json: kein Modul seitenAngaben');
  const quelle = {
    dokumentTypSystem: () => (f.systeme || {}).loinc,
    beteiligungAusfuehrend: () => [((f.codes || {}).eintragend || {}).system, a.beteiligungAusfuehrend],   // System und Code, eingesetzt als ein Coding
    assertionTyp: () => a.assertionTyp,
    signaturVorrang: () => a.signaturVorrang,
  };
  let plaetze = 0;
  const aus = js.replace(PLATZ, (_, k) => {
    plaetze++;
    const wert = Object.prototype.hasOwnProperty.call(quelle, k) ? quelle[k]() : undefined;
    const liste = k === 'signaturVorrang' || k === 'beteiligungAusfuehrend' ? wert : [wert];
    if (!Array.isArray(liste) || !liste.length || !liste.every((x) => typeof x === 'string' && /^[A-Za-z0-9:/._-]+$/.test(x))) throw luecke(datei + ': Angabe fehlt oder ist ungültig: ' + k);
    if (k === 'signaturVorrang') for (const x of liste) if (!js.includes('\n    ' + x + ': Object.freeze({ kurve: ')) throw luecke(datei + ': Signaturverfahren ohne Beschreibung im Skript: ' + x);
    if (k === 'beteiligungAusfuehrend') return "{ system: '" + liste[0] + "', code: '" + liste[1] + "' }";
    return liste.map((x) => "'" + x + "'").join(', ');
  });
  if (!plaetze) throw luecke(datei + ': kein Platz für eine Angabe');
  if (aus.includes('{{')) throw luecke(datei + ': ein Platz blieb offen');
  return aus;
}

/* Die fertigen Dateien einer Dienstseite: { 'bruecke.html': '…', 'konfiguration.js': '…', … }, ein Icon als Buffer. */
function dienstseiteFertigen(m, ordner) {
  const e = DIENSTSEITEN[ordner], d = m.dienst[ordner];
  const { standard, sprachen: liste } = d.verzeichnis;
  if (!liste.includes(standard)) throw luecke(ordner + '/sprachen/verzeichnis.json: Standardsprache fehlt in der Liste');
  if ((d.konfiguration.match(new RegExp(REGION.source, 'g')) || []).length !== 1) throw luecke(ordner + '/konfiguration.js: Bereich SEITEN-MODULE steht nicht genau einmal');
  const name = einsetzer(m.marke);
  const quelle = {
    name: () => m.marke.name,
    herkuenfte: () => herkuenftePruefen(m.betrieb.herkuenfte),
    vokabular: () => { const { ADRESS_BASIS } = require('./feldregister-adressen.js'); return { namensraum: new URL('/ns#', ADRESS_BASIS).href, feld: ADRESS_BASIS, ...podVokabularePruefen(m.angaben) }; },
    geheimwoerter: () => geheimwoerterSammeln(d, ordner),
  };
  const wert = Object.fromEntries(e.gibt.map((k) => [k, quelle[k]()]));
  const aus = {};
  let bau, text = (k) => { throw luecke(ordner + ': Text ohne Modul: ' + k); };
  if (e.texte === 'eingesetzt') {
    const [seite] = e.seiten;
    textePruefen(d, seite, { html: d.html[seite], js: d.skript }, ordner, []);
    const { fenstertitel, ...rest } = flachMachen(d.sprachen[standard][seite]);
    Object.assign(wert, { sprache: standard, gebietsschema: d.sprachen[standard].gebietsschema,
      texte: Object.fromEntries(ausSkript(d.skript, seite).map((k) => [k, alsText(name(rest[k]))])) });
    bau = { titel: () => html(name('{name} — ' + fenstertitel)) };
    text = (k) => name(rest[k]);
  } else {
    // Die Seite lädt sprachen/<sprache>.json selbst: jede Sprache trägt dieselben Kennungen, der Name der Marke wird hier eingesetzt.
    const soll = kennungen(d.sprachen[standard]);
    for (const s of liste) {
      const datei = ordner + '/sprachen/' + s + '.json', flach = flachMachen(d.sprachen[s]);
      if (d.sprachen[s].sprache !== s) throw luecke(datei + ': das Modul nennt nicht die Sprache „' + s + '“');
      richtungAus(d.sprachen[s], datei);
      for (const k of soll) if (typeof flach[k] !== 'string' || !flach[k].trim()) throw luecke(datei + ': Text fehlt: ' + k);
      for (const k of Object.keys(flach)) if (!soll.includes(k)) throw luecke(datei + ': Text ohne Stelle: ' + k);
      const durch = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, istObjekt(v) ? durch(v) : name(v)]));
      aus['sprachen/' + s + '.json'] = JSON.stringify(durch(d.sprachen[s]), null, 2) + '\n';
    }
    bau = { name: () => html(m.marke.name) };
  }
  for (const seite of e.seiten) aus[seite + '.html'] = symboleEinsetzen(markupFuellen(d.html[seite], ordner + '/' + seite, d.sprachen[standard], bau, text), ordner + '/' + seite, m);
  aus['konfiguration.js'] = regionFuellen(d.konfiguration, wert);
  for (const [datei, js] of Object.entries(d.angabenSkripte)) aus[datei] = angabenEinsetzen(js, ordner + '/' + datei, m);
  if (d.skript && d.skript.includes('SOURCE-FILE:BEGIN')) aus[e.skript] = d.skript;   // the script with its source files; the others go out as they are
  aus[e.stil + '.css'] = require('../teilen-erscheinung-backen.js').regionErzeugen(m.erscheinung) + '\n' + d.stil.join('');
  if (e.icon) aus['favicon.png'] = require('./navicon.js').faviconPng();
  return aus;
}

function stilFertigen(m, seite) {
  const { regionErzeugen } = require('../teilen-erscheinung-backen.js');
  const schrift = (m.stil.seiten[seite] || m.stil.stilblaetter[seite]).schnitte.map((gewicht) => {
    const s = (m.erscheinung.schriften || []).find((x) => x.gewicht === gewicht && x.stil === 'normal' && typeof x.woff2 === 'string');
    if (!s) throw luecke('Erscheinungsbild „' + m.erscheinung.id + '“: Schnitt ' + gewicht + ' (woff2) fehlt für ' + seite);
    return '/* ' + s.familie + ' ' + gewicht + ', ' + s.lizenz + ', ' + s.quelle + ' */\n@font-face {\n  font-family: "' + s.familie + '"; font-style: normal; font-weight: ' + gewicht
      + '; font-display: swap;\n  src: url("data:font/woff2;base64,' + s.woff2 + '") format("woff2");\n}\n';
  });
  return schrift.join('') + regionErzeugen(m.erscheinung) + '\n' + m.anordnung[seite];
}

/* Alle fertigen Dateien: { 'anfrage.html': '…', … }. */
function seitenFertigen(m = moduleLesen()) {
  if (!m.verzeichnis.sprachen.includes(m.verzeichnis.standard)) throw luecke(SEITEN_ORDNER + '/sprachen/verzeichnis.json: Standardsprache fehlt in der Liste');
  betriebPruefen(m.betrieb, m.verzeichnis.standard);
  const aus = {};
  for (const seite of Object.keys(m.stil.seiten)) {
    textePruefen(m, seite);
    aus[seite + '.html'] = markupFertigen(m, seite);
    aus[seite + '.js'] = skriptFertigen(m, seite);
    aus[seite + '.css'] = stilFertigen(m, seite);
  }
  for (const seite of LADESEITEN) aus[seite + '.html'] = ladeseiteFertigen(m, seite);
  for (const s of LADESKRIPTE) aus[s + '.js'] = m.ladeskripte[s];
  for (const name of Object.keys(m.stil.stilblaetter || {})) aus[name + '.css'] = stilFertigen(m, name);
  return aus;
}

/* Ein Ordner (share, pod, abholen), wie er ausgeliefert wird: die fertigen Seiten und unverändert alles Übrige. Textmodule, die schon in
   der Seite stehen, gehen bei den Dienstseiten nicht mit. */
function ordnerSchreiben(ziel, m = moduleLesen(), wurzel = REPO, ordner = SEITEN_ORDNER) {
  if (!Object.prototype.hasOwnProperty.call(ORDNER, ordner)) throw luecke('unbekannter Ordner: ' + ordner);
  const fertig = ordner === SEITEN_ORDNER ? seitenFertigen(m) : {};
  const weg = [];
  for (const d of ORDNER[ordner]) {
    const vor = d === ordner ? '' : path.relative(ordner, d) + '/';
    for (const [datei, inhalt] of Object.entries(dienstseiteFertigen(m, d))) fertig[vor + datei] = inhalt;
    if (DIENSTSEITEN[d].texte === 'eingesetzt') weg.push(vor + 'sprachen');
  }
  fs.cpSync(path.join(wurzel, ordner), ziel, { recursive: true });
  for (const d of weg) fs.rmSync(path.join(ziel, d), { recursive: true });
  for (const [datei, inhalt] of Object.entries(fertig)) fs.writeFileSync(path.join(ziel, datei), inhalt);
  return Object.keys(fertig);
}

/* Für Proben: je Prozess ein fertiger Ordner share, pod oder abholen; er wird beim Ende des Prozesses entfernt. */
const _fertig = new Map();
function fertigerOrdner(ordner = SEITEN_ORDNER) {
  if (!_fertig.has(ordner)) {
    const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'seiten-fertig-'));
    process.on('exit', () => fs.rmSync(ziel, { recursive: true, force: true }));
    ordnerSchreiben(ziel, undefined, undefined, ordner);
    _fertig.set(ordner, ziel);
  }
  return _fertig.get(ordner);
}

function main(argv) {
  const angabe = (n) => { const i = argv.indexOf(n); if (i >= 0 && !argv[i + 1]) throw luecke(n + ' ohne Ordner'); return i < 0 ? null : argv[i + 1]; };
  const zielAngabe = angabe('--ziel'), ordner = angabe('--ordner') || SEITEN_ORDNER;
  if (!zielAngabe) {
    const m = moduleLesen();
    const alle = Object.keys(seitenFertigen(m)).map((d) => SEITEN_ORDNER + '/' + d).concat(Object.keys(DIENSTSEITEN).flatMap((o) => Object.keys(dienstseiteFertigen(m, o)).map((d) => o + '/' + d)));
    console.log('seiten-fertigen: vollständig: ' + alle.join(', ')); return;
  }
  const ziel = path.resolve(zielAngabe);
  if (Object.keys(ORDNER).includes(path.relative(REPO, ziel).split(path.sep)[0])) throw luecke('--ziel darf nicht der Quellordner sein');
  console.log('seiten-fertigen: geschrieben: ' + ordnerSchreiben(ziel, undefined, undefined, ordner).join(', '));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
/* The script of the Pod bridge with its source file set in, as it goes out. The probes run this text, never the empty place. */
const bridgeAsDelivered = (wurzel = path.join(__dirname, '..', '..')) => {
  const lesen = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
  return insertSourceFiles(lesen('pod/bruecke.js'), lesen);
};
module.exports = { bridgeAsDelivered, moduleLesen, seitenFertigen, dienstseiteFertigen, ordnerSchreiben, fertigerOrdner, kennungen, ausMarkup, ausSkript, alsText, REGION, SEITEN_ORDNER, DIENSTSEITEN };
