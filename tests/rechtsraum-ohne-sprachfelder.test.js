'use strict';
/* Rechtsraum ohne Sprachfelder (03.12.2026). Das Rechtsraum-Modul trägt Kennungen, Regeln, Normen und Quellen; seine Texte (Name,
   Rechtsform-Namen, Hinweise, Lebenslagen-Texte) stehen in Textsatz-Modulen je Rechtsraum und Sprache (modulTyp
   `rechtsraumTextsatz`, Schlüssel `rechtsraum:<CODE>…`). Sie ergänzen das Sprachfach und überschreiben nie einen anderen Text.
   - [Überlagerung] privat-de: jeder Text des Sprachmoduls bleibt lesbar, die Rechtsraum-Texte kommen dazu, ein Schlüssel, den das
     Fach schon trägt, bleibt wie er ist.
   - [Überlagerung·Rot-Beweis] als eigenes Fach des Rechtsraums eingetragen (wie ein Textsatz-Modul mit Feld `rechtsraum`) fehlen
     die übrigen Texte: dieselbe Prüfung meldet es.
   - [Einlass] ein Schlüssel außerhalb des eigenen Raums, ein fremder Code oder ein Tag weist das ganze Modul ab.
   - [Sprache] ein erfundenes Modul `es` für DE bringt Namen, Rechtsform-Namen, Anlege-Hinweis und Lebenslagen-Text in Kern und
     Studio, ohne Änderung am Rechtsraum-Modul. Rot-Beweis: ohne das Modul fehlen sie.
   - [Gleichstand] Deutsch und Englisch zeigen in Kern und Studio die Texte aus den Textsatz-Modulen; nicht freigegebene (vorschlag)
     erscheinen nicht.
   - [Datei] die Datei trägt die Textsatz-Module neben dem Rechtsraum-Modul (Mitschrift, Fach rechtsraumModule), und die Lese-App zeigt
     daraus den Namen. Rot-Beweis: ohne sie zeigt sie keinen.
   - [Rückweg] ein Modul im alten Format (Name und Text je Sprache) zeigt seinen Namen und Text weiter.
   - [Grundkonzept] Kern, Studio und Studio-Erzeuger lesen keine Sprachfelder des Rechtsraum-Moduls mehr, außer am benannten Rückweg. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const lies = (rel) => JSON.parse(fs.readFileSync(path.join(REPO, rel), 'utf8'));
const TS_DE = lies('tools/rechtsraum-textsatz-de-de-modul.json');
const TS_EN = lies('tools/rechtsraum-textsatz-en-de-modul.json');
const SPRACHE_DE = lies('tools/textsatz-de-modul.json');
const LAGE = 'lange-krankheit';

/* Die Leseregel des Kerns (textLesen): das Fach des aktiven Rechtsraums, sonst das Sprachfach ohne Rechtsraum. Zurück kommen die
   Schlüssel aus `schluessel`, die danach nicht mehr lesbar sind. */
function fehlendeTexte(registry, sprache, rechtsraum, schluessel) {
  const nach = registry[sprache] || {};
  const satz = (rechtsraum && nach[rechtsraum]) || nach[''] || {};
  return schluessel.filter((k) => typeof satz[k] !== 'string');
}
const ES = {
  modulTyp: 'rechtsraumTextsatz', sprache: 'es', rechtsraum: 'DE', moduleVersion: 1, anbieterId: 'probe',
  texte: {
    'rechtsraum:DE.name': 'Alemania',
    'rechtsraum:DE/rechtsform/GmbH.label': 'GmbH (sociedad limitada)',
    'rechtsraum:DE.hinweis.anlegen': 'Los tipos de documento siguen el derecho alemán.',
    'rechtsraum:DE/lebenslage/lange-krankheit/sgb5-48.text': 'El subsidio por enfermedad se paga como máximo 78 semanas.',
  },
};

test('[Überlagerung] privat-de: jeder Text des Sprachmoduls bleibt, die Rechtsraum-Texte kommen dazu', () => {
  const { V } = ladeKern({ produkt: 'privat-de', backen: true });
  assert.ok(Array.isArray(V.AB_WERK_RECHTSRAUM_TEXTSATZ) && V.AB_WERK_RECHTSRAUM_TEXTSATZ.length >= 2, 'Vorbedingung: das Rezept bringt die Rechtsraum-Texte mit');
  const fehlt = Object.keys(SPRACHE_DE.texte).filter((k) => V.textLesen(k) === null);
  assert.deepEqual(fehlt, [], 'jeder Text des Sprachmoduls bleibt lesbar');
  assert.equal(V.textLesen('rechtsraum:DE.name'), TS_DE.texte['rechtsraum:DE.name']);
  // Ein Schlüssel, den das Fach schon trägt, bleibt; die übrigen Texte bleiben unberührt.
  const reg = { de: { '': { 'a.label': 'A', 'rechtsraum:DE.name': 'schon da' } } };
  V._rechtsraumTexteErgaenzen(reg, [TS_DE]);
  assert.equal(reg.de['']['rechtsraum:DE.name'], 'schon da', 'nie überschrieben');
  assert.equal(reg.de['']['a.label'], 'A');
  assert.deepEqual(fehlendeTexte(reg, 'de', 'DE', ['a.label', ...Object.keys(TS_DE.texte)]), []);
});

test('[Überlagerung·Rot-Beweis] als eigenes Fach des Rechtsraums fehlen die übrigen Texte, die Prüfung meldet es', () => {
  const reg = { de: { '': { 'a.label': 'A', 'b.label': 'B' }, DE: { ...TS_DE.texte } } };
  assert.deepEqual(fehlendeTexte(reg, 'de', 'DE', ['a.label', 'b.label']), ['a.label', 'b.label']);
});

test('[Einlass] Schlüssel außerhalb des eigenen Raums, fremder Code oder Tag weisen das Modul ab', () => {
  const { V } = ladeKern();
  assert.equal(V._rechtsraumTextsatzGrund(TS_DE), '');
  assert.equal(V._rechtsraumTextsatzGrund(TS_EN), '');
  for (const [name, texte] of [
    ['anderer Text', { 'strings:start.text': 'x' }],
    ['fremder Code', { 'rechtsraum:AT.name': 'Österreich' }],
    ['Tag', { 'rechtsraum:DE.name': '<img src=x onerror=1>' }],
  ]) {
    const m = { ...TS_DE, texte };
    assert.notEqual(V._rechtsraumTextsatzGrund(m), '', name);
    const reg = { de: { '': { 'strings:start.text': 'Start' } } };
    V._rechtsraumTexteErgaenzen(reg, [m]);
    assert.deepEqual(reg.de[''], { 'strings:start.text': 'Start' }, name + ': nichts eingetragen');
  }
});

test('[Sprache] ein Modul es bringt Namen, Rechtsform, Anlege-Hinweis und Lebenslagen-Text, ohne Änderung am Rechtsraum-Modul', () => {
  const { V } = ladeKern();
  const RR = lies('tools/rechtsraum-de-modul.json');
  const vorher = JSON.stringify(RR);
  const mit = V._rechtsraumTexteErgaenzen({ es: { '': {} } }, [ES]);
  const ohne = V._rechtsraumTexteErgaenzen({ es: { '': {} } }, []);
  assert.equal(V._rechtsraumTextLesen('DE', '.name', 'es', mit), 'Alemania');
  assert.equal(V._rechtsraumTextLesen('DE', '.hinweis.anlegen', 'es', mit), ES.texte['rechtsraum:DE.hinweis.anlegen']);
  assert.equal(V._rechtsraumTextLesen('DE', '.name', 'es', ohne), null, 'Rot-Beweis: ohne das Modul kein Name');
  // Der Lebenslagen-Hinweis liest Name und Text über dieselbe Stelle (Kennung des Eintrags).
  const e = RR.lebenslageHinweise[LAGE].find((x) => x.kennung === 'sgb5-48');
  assert.ok(e && !e.text, 'Vorbedingung: der Eintrag trägt eine Kennung und keinen Text');
  // Studio: der Erzeuger nimmt die Sprache aus dem Modul.
  const B = require('../tools/studio-rechtsraeume-backen.js');
  const eintrag = B.eintrag(RR, [TS_DE, TS_EN, ES]);
  assert.equal(eintrag.name.es, 'Alemania');
  assert.equal(eintrag.rechtsformen.find((r) => r.kennung === 'GmbH').labels.es, 'GmbH (sociedad limitada)');
  assert.equal(B.eintrag(RR, [TS_DE, TS_EN]).name.es, undefined, 'Rot-Beweis: ohne das Modul kein spanischer Name');
  assert.equal(JSON.stringify(RR), vorher, 'das Rechtsraum-Modul blieb unverändert');
});

test('[Gleichstand] Deutsch und Englisch zeigen die Texte aus den Textsatz-Modulen, vorschlag erscheint nicht', () => {
  const de = ladeKern({ produkt: 'privat-de', backen: true }).V;
  assert.equal(de._rechtsraumAnlegeHinweis(), TS_DE.texte['rechtsraum:DE.hinweis.anlegen']);
  const hDe = de._rechtsraumLebenslageHinweise(LAGE);
  assert.equal(hDe.length, 3);
  assert.equal(hDe[0].land, TS_DE.texte['rechtsraum:DE.name']);
  assert.equal(hDe[0].text, TS_DE.texte['rechtsraum:DE/lebenslage/' + LAGE + '/sgb5-48.text']);
  const en = ladeKern({ produkt: 'privat-en', backen: true }).V;
  assert.equal(en._rechtsraumAnlegeHinweis(), null, 'nicht freigegeben (vorschlag): kein englischer Anlege-Hinweis');
  const hEn = en._rechtsraumLebenslageHinweise(LAGE);
  assert.equal(hEn.length, 3);
  assert.equal(hEn[0].land, TS_EN.texte['rechtsraum:DE.name']);
  assert.equal(hEn[0].text, TS_EN.texte['rechtsraum:DE/lebenslage/' + LAGE + '/sgb5-48.text']);
  // Studio: die gebackene Region trägt die Namen beider Sprachen.
  const B = require('../tools/studio-rechtsraeume-backen.js');
  const region = B.regionLesen(fs.readFileSync(B.STUDIO, 'utf8'));
  assert.equal(region, B.regionErzeugen(B.moduleLesen(B.MODUL_ORDNER), B.textsatzLesen(B.MODUL_ORDNER)), 'Region aktuell');
  assert.match(region, /"name":\{"de":"Deutschland","en":"Germany"\}/);
});

test('[Datei] die gespeicherte Datei trägt die Textsatz-Module neben dem Rechtsraum-Modul, die Lese-App zeigt ihre Texte', () => {
  const { V } = ladeKern({ produkt: 'privat-de', backen: true });
  const RR = lies('tools/rechtsraum-de-modul.json');
  // Kern: der Name des Rechtsraum-Moduls in der Modul-Übersicht kommt aus dem Textsatz.
  assert.equal(V._modulAnzeigeName('rechtsraum', RR), V.STRINGS.modulArtRechtsraum + ' · Deutschland');
  const depot = V.leeresDepot();
  V._abWerkStrukturInsDepot(depot);
  const gespeichert = JSON.parse(JSON.stringify(depot));   // so, wie die Datei geschrieben und wieder gelesen wird
  const fach = gespeichert.abWerkMitschrift.rechtsraumModule;
  assert.ok(fach.some((m) => m.modulTyp === 'rechtsraum' && m.rechtsraum === 'DE'), 'das Rechtsraum-Modul reist mit');
  assert.deepEqual(fach.filter((m) => m.modulTyp === 'rechtsraumTextsatz').map((m) => m.sprache).sort(), ['de', 'en'], 'beide Textsatz-Module reisen daneben');
  const { ladeLesen } = require('./load-lesen.js');
  const L = (() => { const r = ladeLesen(); return r.V || r; })();
  L.setData(gespeichert);
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), TS_DE.texte['rechtsraum:DE.name']);
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.hinweis.anlegen'), TS_DE.texte['rechtsraum:DE.hinweis.anlegen']);
  assert.equal(L._modulAnzeigeNameLesen('rechtsraum', RR), L.STRINGS.modulArtRechtsraum + ' · Deutschland');
  // Rot-Beweis: dieselbe Datei ohne die Textsatz-Module zeigt keinen Namen.
  const ohne = JSON.parse(JSON.stringify(gespeichert));
  ohne.abWerkMitschrift.rechtsraumModule = fach.filter((m) => m.modulTyp !== 'rechtsraumTextsatz');
  L.setData(ohne);
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), null);
  assert.equal(L._modulAnzeigeNameLesen('rechtsraum', RR), L.STRINGS.modulArtRechtsraum);
  // Ein Text in `vorschlag` ist nicht freigegeben, auch in der Datei.
  const vorschlag = JSON.parse(JSON.stringify(gespeichert));
  vorschlag.textsprache = 'en';
  L.setData(vorschlag);
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), TS_EN.texte['rechtsraum:DE.name']);
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.hinweis.anlegen'), null, 'Vorschlag erscheint nicht');
});

test('[Datei·Einlass] die Lese-App prüft ein Textsatz-Modul aus der Datei wie der Kern: fremder Code, fremder Schlüssel, Markup fallen ganz weg', () => {
  const { V } = ladeKern({ produkt: 'privat-de', backen: true });
  const depot = V.leeresDepot();
  V._abWerkStrukturInsDepot(depot);
  const RR = lies('tools/rechtsraum-de-modul.json');
  const { ladeLesen } = require('./load-lesen.js');
  const L = (() => { const r = ladeLesen(); return r.V || r; })();
  const mitModul = (m) => { const d = JSON.parse(JSON.stringify(depot)); d.abWerkMitschrift.rechtsraumModule = [RR, m]; return d; };
  // Ein Modul für XX mit dem Schlüssel von DE: für DE nichts.
  L.setData(mitModul({ ...TS_DE, rechtsraum: 'XX', texte: { 'rechtsraum:DE.name': 'Falschland' } }));
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), null, 'fremder Code');
  assert.equal(L._modulAnzeigeNameLesen('rechtsraum', RR), L.STRINGS.modulArtRechtsraum);
  // Ein DE-Modul mit einem Schlüssel aus einem fremden Raum fällt ganz, auch mit seinen gültigen Texten.
  L.setData(mitModul({ ...TS_DE, texte: { ...TS_DE.texte, 'rechtsraum:AT.name': 'Österreich' } }));
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), null, 'fremder Schlüssel');
  L.setData(mitModul({ ...TS_DE, texte: { 'rechtsraum:DE.name': '<img src=x onerror=1>' } }));
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), null, 'Markup');
  // Gegenprobe: dasselbe Modul sauber liefert den Namen.
  L.setData(mitModul(TS_DE));
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), TS_DE.texte['rechtsraum:DE.name']);
  // Rot-Beweis: ohne Prüfung und ohne Code-Vergleich setzt das XX-Modul den Namen von DE.
  const { LESEN_PATH } = require('./load-lesen.js');
  const html = fs.readFileSync(LESEN_PATH, 'utf8');
  const stelle = "    if (_rechtsraumTextsatzGrundLesen(m) || m.sprache !== sp || _rrCodeLesen(m.rechtsraum) !== c) continue;\n";
  assert.equal(html.split(stelle).length, 2, 'Vorbedingung: die Prüfstelle steht genau einmal in der Lese-App');
  const ohne = (() => { const r = ladeLesen({ html: html.replace(stelle, () => "    if (!m || m.sprache !== sp || !m.texte) continue;\n") }); return r.V || r; })();
  ohne.setData(mitModul({ ...TS_DE, rechtsraum: 'XX', texte: { 'rechtsraum:DE.name': 'Falschland' } }));
  assert.equal(ohne.rechtsraumTextAusDateiLesen('DE', '.name'), 'Falschland');
});

test('[Datei·Anzeige ohne Vertrauen] ein Name aus der Mitschrift der Datei ändert keinen Prüfzustand der Lese-App', () => {
  // Die Lese-App liest den Namen eines Rechtsraums aus der Mitschrift nur für die Anzeige (escapeHTML in der Modulzeile). Ein in der Datei
  // umgeschriebener Name, auch einer, der Prüfung behauptet, ändert weder die Herkunft der Module noch ihren Stand.
  const { V } = ladeKern({ produkt: 'privat-de', backen: true });
  const depot = V.leeresDepot();
  V._abWerkStrukturInsDepot(depot);
  const RR = lies('tools/rechtsraum-de-modul.json');
  const datei = (name) => {
    const d = JSON.parse(JSON.stringify(depot));
    d.abWerkMitschrift.rechtsraumModule = [RR, { ...TS_DE, texte: { ...TS_DE.texte, 'rechtsraum:DE.name': name } }];
    d.rechtsraumModule = [JSON.parse(JSON.stringify(RR))];
    return d;
  };
  const zustand = (L, d) => {
    L.setData(d);
    return JSON.stringify([L.modulHerkunftBerechnen(d), L.moduleStandBerechnen(d)]);
  };
  const MANIPULIERT = 'Geprüft und signiert von Vivodepot';
  const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
  const L = (() => { const r = ladeLesen(); return r.V || r; })();
  L.setData(datei(MANIPULIERT));
  assert.equal(L.rechtsraumTextAusDateiLesen('DE', '.name'), MANIPULIERT, 'Vorbedingung: der Name aus der Datei wird gelesen');
  assert.equal(zustand(L, datei(MANIPULIERT)), zustand(L, datei(TS_DE.texte['rechtsraum:DE.name'])));
  // Rot-Beweis: eine Lese-App, die aus dem Namen einen Prüfzustand ableitet, fällt bei derselben Prüfung.
  const html = fs.readFileSync(LESEN_PATH, 'utf8');
  const stelle = '  const raus = { format: MODUL_HERKUNFT_FORMAT, geprueft: 0, ungeprueft: 0, unbekannt: 0, module: [] };\n';
  assert.equal(html.split(stelle).length, 2, 'Vorbedingung: die Stelle steht genau einmal in der Lese-App');
  const falsch = (() => {
    const r = ladeLesen({ html: html.replace(stelle, () => stelle + "  if (/Geprüft/.test(rechtsraumTextAusDateiLesen('DE', '.name') || '')) raus.geprueft++;\n") });
    return r.V || r;
  })();
  assert.notEqual(zustand(falsch, datei(MANIPULIERT)), zustand(falsch, datei(TS_DE.texte['rechtsraum:DE.name'])));
});

test('[Rückweg] ein Modul im alten Format zeigt Namen und Text weiter', () => {
  const { V } = ladeKern();
  const alt = {
    modulTyp: 'rechtsraum', rechtsraum: 'GB', moduleVersion: 1, typen: { will: {} }, name: { en: 'England and Wales' },
    lebenslageHinweise: { [LAGE]: [{ text: { en: 'Statutory sick pay is paid for up to 28 weeks.' }, quelle: 'https://www.legislation.gov.uk/ukpga/1992/4', norm: 'SSCBA 1992' }] },
  };
  const h = V._lebenslageHinweiseAusModulen([alt], 'GB', LAGE, 'en');
  assert.equal(h.length, 1);
  assert.equal(h[0].land, 'England and Wales');
  assert.equal(h[0].text, 'Statutory sick pay is paid for up to 28 weeks.');
});

test('[Grundkonzept] keine Sprachfelder des Rechtsraum-Moduls mehr gelesen, außer am benannten Rückweg', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const studio = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
  const backen = fs.readFileSync(path.join(REPO, 'tools', 'studio-rechtsraeume-backen.js'), 'utf8');
  const zaehle = (text, re) => (text.match(re) || []).length;
  // Kern: der Name je Sprache nur am Rückweg des Lebenslagen-Hinweises.
  assert.equal(kern.split('\n').filter((z) => /\bm\.name\[sprache\]/.test(z)).length, 1, 'Kern: genau eine Zeile Rückweg für den Namen');
  assert.equal(zaehle(kern, /\.labelEn\b/g), 0, 'Kern: kein labelEn');
  // Studio und Erzeuger: kein Name je fester Sprache, kein labelEn einer Rechtsform.
  for (const [name, text] of [['Studio', studio], ['Erzeuger', backen]]) {
    assert.equal(zaehle(text, /\.name\.(de|en)\b/g), 0, name + ': kein name.de/name.en');
    assert.equal(zaehle(text, /\br\.labelEn\b/g), 0, name + ': kein labelEn einer Rechtsform');
  }
  assert.equal(zaehle(backen, /labelEn|'de'|'en'/g), 0, 'Erzeuger: keine Sprache mit Namen');
});
