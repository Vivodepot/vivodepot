'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   Entwurfsmarken im Template-Generator — nichts mit Marke geht hinaus
   ──────────────────────────────────────────────────────────────────────────
   Die Rechtstexte des Studios (tools/studio-rechtstexte-modul.json, bis 24.12.2026 RECHTSTEXTE in vivodepot-studio.html) stehen als Entwürfe da: jeder trägt
   `entwurf: true`, eine Kennung und einen Stand, und der Dialog zeigt die Marke sichtbar über dem Text. Ein Text mit
   Marke ist nicht geprüft und gehört in keine Auslieferung (Register, Produkt, Signatur). Freigegeben ist ein Text erst,
   wenn `entwurf` auf false steht UND die Marke auch aus dem Wortlaut verschwunden ist.

   Diese Funktion misst am Modul oder, bei einem älteren Studio, am Quelltext, was noch nicht freigegeben ist. Sie liefert leer, wenn alles freigegeben ist.
   Gefunden wird:
     · `entwurf: true` an einem Text                                            → grund 'entwurf'
     · ein Text ohne `entwurf`-Angabe (Status unbekannt)                        → grund 'ohne-status'
     · das Wort ENTWURF/DRAFT im Wortlaut eines als frei geführten Textes       → grund 'marke-im-text'
   Der Wortlaut steht als Kennung `studio:recht.*` im Quelltext; geprüft wird er in jeder Sprache der Studio-Textsatz-Module
   (tools/textsatz-<sprache>-studio-modul.json, gesammelt von tools/build-studio-textsatz.js). Seit 19.12.2026 trägt das
   Studio selbst keinen Text mehr; `optionen.modulOrdner` nennt den Ordner der Module des Stands (Vorgabe: tools/ dieses Repos),
   `optionen.texte` gibt die Texte je Sprache direkt.
   Verweist das Studio auf das Modul der Rechtstexte, wird das Modul aus demselben Ordner gelesen (oder `optionen.rechtstexte`); fehlt es,
   bricht die Prüfung ab, denn ohne die Texte wäre keine Marke zu sehen.
   Aufgerufen von tools/register-ausliefern.js (bevor irgendetwas erzeugt wird) und von
   tests/rechtstexte-entwurf.test.js (mit Rot-Beweis).
   ══════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const ANFANG = 'const RECHTSTEXTE = Object.freeze({';
const ENDE = 'const RECHT_REIHENFOLGE';

function regionAusQuelle(html) {
  const a = html.indexOf(ANFANG);
  const b = html.indexOf(ENDE, a);
  if (a < 0 || b < 0) return null;
  return html.slice(a + ANFANG.length, b);
}

// Die Studio-Texte je Sprache aus den Studio-Textsatz-Modulen eines Ordners (Rezept-Hilfe tools/build-studio-textsatz.js).
function studioTexteAusModulen(modulOrdner) {
  const { studioModule } = require('../build-studio-textsatz.js');
  const texte = {};
  for (const m of studioModule(modulOrdner || undefined)) texte[m.sprache] = m.texte;
  return texte;
}

// Der Wortlaut eines Textblocks in allen Sprachen: Kennungen aufgelöst, Literale bleiben, wie sie stehen.
function wortlautAllerSprachen(block, texte) {
  const teile = [block];
  const kennungen = block.match(/studio:[A-Za-z0-9_.-]+/g) || [];
  for (const sprache of Object.keys(texte)) for (const k of kennungen) {
    if (typeof texte[sprache][k] === 'string') teile.push(texte[sprache][k]);
  }
  return teile.join('\n');
}

const VERWEIS = 'STUDIO_REGISTER.rechtstexte';
// Die Marken im Modul der Rechtstexte; dieselben Gründe wie am Quelltext.
function entwurfsmarkenImModul(rechtstexte, texte) {
  const funde = [];
  for (const [schluessel, r] of Object.entries(rechtstexte)) {
    const kennung = r.kennung || schluessel;
    if (typeof r.entwurf !== 'boolean') funde.push({ kennung, grund: 'ohne-status' });
    else if (r.entwurf) funde.push({ kennung, grund: 'entwurf' });
    else if (/\b(ENTWURF|DRAFT)\b/.test(wortlautAllerSprachen(JSON.stringify(r.text), texte))) funde.push({ kennung, grund: 'marke-im-text' });
  }
  return funde;
}
function rechtstexteLesen(modulOrdner) {
  const pfad = path.join(modulOrdner || path.join(__dirname, '..'), 'studio-rechtstexte-modul.json');
  const texte = fs.existsSync(pfad) ? JSON.parse(fs.readFileSync(pfad, 'utf8')).texte : null;
  if (!texte || !Object.keys(texte).length) throw new Error('entwurfsmarke: ' + pfad + ' fehlt oder trägt keine Rechtstexte — die Entwurfsmarken sind nicht zu prüfen.');
  return texte;
}

function entwurfsmarkenIn(html, optionen) {
  if (html.includes(VERWEIS)) {
    const o = optionen || {};
    return entwurfsmarkenImModul(o.rechtstexte || rechtstexteLesen(o.modulOrdner), o.texte || studioTexteAusModulen(o.modulOrdner));
  }
  const region = regionAusQuelle(html);
  if (region === null) return [];   // ein Generator ohne Rechtstexte (ältere Fassung) trägt keine Entwurfsmarke
  const funde = [];
  const texte = (optionen && optionen.texte) || studioTexteAusModulen(optionen && optionen.modulOrdner);
  // Jeder Text beginnt mit `<schluessel>: { titel: [`; sein Rumpf reicht bis zum nächsten.
  const kopf = /^\s{2}([a-z]+): \{ titel:/gm;
  const starts = []; let m;
  while ((m = kopf.exec(region))) starts.push({ schluessel: m[1], von: m.index });
  starts.forEach((s, i) => {
    const rumpf = region.slice(s.von, i + 1 < starts.length ? starts[i + 1].von : region.length);
    const kennung = (/kennung:\s*'([^']+)'/.exec(rumpf) || [])[1] || s.schluessel;
    const flag = /entwurf:\s*(true|false)/.exec(rumpf);
    if (!flag) { funde.push({ kennung, grund: 'ohne-status' }); return; }
    if (flag[1] === 'true') { funde.push({ kennung, grund: 'entwurf' }); return; }
    // als frei geführt: dann darf im Wortlaut keine Marke mehr stehen
    const text = wortlautAllerSprachen(rumpf.slice(rumpf.indexOf('text: [')), texte);
    if (/\b(ENTWURF|DRAFT)\b/.test(text)) funde.push({ kennung, grund: 'marke-im-text' });
  });
  return funde;
}

module.exports = { entwurfsmarkenIn, regionAusQuelle, studioTexteAusModulen };
