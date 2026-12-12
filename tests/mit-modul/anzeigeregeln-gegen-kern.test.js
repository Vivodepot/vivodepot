'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Probe der Anzeigeregeln (U2-ADR-496, Klausel Anzeigeregeln) gegen den Anzeigeweg der Bürger-App.
   docs/pruefregeln/anzeigeregeln.json beschreibt, wie Vorlagen verschiedener Herausgeber angezeigt werden;
   Maßstab ist die App. Gehalten wird:
   1 die Datei passt zu ihrem Schema, und jede genannte Stelle steht als Funktion im Kern;
   2 die Übersicht der Vorlagen (echter Weg über ladeKern) ordnet nach Anlass, dann Herausgeber alphabetisch,
     ohne Vorrang der Einfüge-Reihenfolge; Rot-Beweis: die Einfüge-Reihenfolge fällt durch dieselbe Prüfung;
   3 die drei Listen (Übersicht, Vorlagen eines Bereichs, Blätter für Angehörige) laufen über die eine Ordnung;
   4 der Ablehnungsgrund steht sichtbar da: bei nicht übernommenen Blättern für Angehörige und am ausgefallenen
     Modul, mit Art und Grund der Prüfregel. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('../load-kern.js');

const WURZEL = path.join(__dirname, '..', '..');
const KERN = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
const REGELN = JSON.parse(fs.readFileSync(path.join(WURZEL, 'docs', 'pruefregeln', 'anzeigeregeln.json'), 'utf8'));
const SCHEMA = JSON.parse(fs.readFileSync(path.join(WURZEL, 'docs', 'pruefregeln', 'anzeigeregeln-schema.json'), 'utf8'));
const DE = JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', 'textsatz-de-modul.json'), 'utf8')).texte;

function stellenOhneKern(regeln, kern) {
  return regeln.regeln.map((r) => r.stelle)
    .filter((s) => !/\.json$/.test(s))
    .filter((s) => !new RegExp('\\bfunction ' + s.replace(/[$]/g, '\\$') + '\\(').test(kern));
}

// Prüft eine angezeigte Liste: nach Anlass, innerhalb des Anlasses nach Herausgeber (de, ohne Groß/klein).
function ordnungsFehler(liste, anlassVon, herausgeberVon) {
  const v = (a, b) => String(a).localeCompare(String(b), 'de', { sensitivity: 'base' });
  const fehler = [];
  for (let i = 1; i < liste.length; i++) {
    const a = liste[i - 1], b = liste[i];
    const c = v(anlassVon(a), anlassVon(b)) || v(herausgeberVon(a), herausgeberVon(b));
    if (c > 0) fehler.push(herausgeberVon(a) + ' vor ' + herausgeberVon(b));
  }
  return fehler;
}

function vorlage(id, sektorId, anbieterName) {
  return { id, sektorId, anbieterName, anbieterId: id, wortlaut: 'x', feldIds: [], angelegtAm: '2026-11-28' };
}
// Einfüge-Reihenfolge absichtlich gegen das Alphabet: mitgeliefert/Vivodepot zuerst.
const EINGANG = [
  vorlage('v1', 'gesundheit', 'Vivodepot'),
  vorlage('v2', 'gesundheit', 'Ärztekammer Nord'),
  vorlage('v3', 'finanzen', 'Zentralbank Beispiel'),
  vorlage('v4', 'finanzen', 'bank am Markt'),
];

test('[Anzeigeregeln·Datei] passt zum Schema und nennt die Regeln, jede Stelle steht im Kern', () => {
  const Ajv = require('ajv/dist/2020');
  const pruefe = new Ajv({ allErrors: true }).compile(SCHEMA);
  assert.ok(pruefe(REGELN), JSON.stringify(pruefe.errors));
  const kennungen = REGELN.regeln.map((r) => r.kennung);
  for (const k of ['anzeige.gleiche-pruefung', 'anzeige.gleiche-anzeige', 'anzeige.nach-anlass',
    'anzeige.herausgeber-alphabetisch', 'anzeige.ablehnungsgrund-offen']) assert.ok(kennungen.includes(k), k);
  assert.deepEqual(stellenOhneKern(REGELN, KERN), []);
  const lesbar = fs.readFileSync(path.join(WURZEL, 'docs', 'pruefregeln', 'anzeigeregeln.md'), 'utf8');
  for (const k of kennungen) assert.ok(lesbar.includes('`' + k + '`'), 'lesbare Fassung nennt ' + k);
});

test('[Anzeigeregeln·Datei·Rot-Beweis] eine Stelle, die es im Kern nicht gibt, fällt auf', () => {
  const kaputt = { regeln: [...REGELN.regeln, { kennung: 'anzeige.x', satz: {}, stelle: 'gibtEsNichtImKern' }] };
  assert.deepEqual(stellenOhneKern(kaputt, KERN), ['gibtEsNichtImKern']);
});

test('[Anzeigeregeln·Ordnung] die Übersicht der Vorlagen steht nach Anlass, dann Herausgeber alphabetisch', () => {
  const { V } = ladeKern();
  V.setData({ importierteVorlagen: EINGANG.map((x) => ({ ...x })) });
  const anlass = (id) => { const s = V.SEKTOR_BY_ID && V.SEKTOR_BY_ID[id]; return (s && s.label) || id; };
  const gezeigt = V.importierteVorlagenUebersicht();
  assert.equal(gezeigt.length, EINGANG.length);
  assert.deepEqual(ordnungsFehler(gezeigt, (v) => anlass(v.sektorId), (v) => v.anbieterName), []);
  // Innerhalb Gesundheit steht Vivodepot nicht vorn, obwohl zuerst eingefügt.
  const gesundheit = gezeigt.filter((v) => v.sektorId === 'gesundheit').map((v) => v.anbieterName);
  assert.deepEqual(gesundheit, ['Ärztekammer Nord', 'Vivodepot']);
});

/* Wer nach Anlass ordnet, zeigt den Anlass (28.11.2026): in den Einstellungen steht jeder Anlass als
   Zwischenüberschrift über seinen Vorlagen, die Bezeichnung aus dem Bereich der Vorlage. */
function anlassKoepfe(html) {
  const a = html.indexOf('class="einst-vorlagenliste"');
  assert.ok(a >= 0, 'Vorbedingung: die Vorlagenliste steht in den Einstellungen');
  const von = html.lastIndexOf('</p>', a);
  const stueck = html.slice(html.lastIndexOf('<p class="einst-hint">', von), html.indexOf('</details>', a) > 0 ? html.indexOf('</details>', a) : undefined);
  return [...stueck.matchAll(/<p class="einst-label">([^<]*)<\/p><ul class="einst-vorlagenliste">/g)].map((m) => m[1]);
}
test('[Anzeigeregeln·Anlass sichtbar] die Vorlagenliste trägt je Anlass eine Zwischenüberschrift aus dem Bereich', () => {
  const { V } = ladeKern();
  V.setData({ importierteVorlagen: EINGANG.map((x) => ({ ...x })) });
  const gezeigt = V.importierteVorlagenUebersicht();
  const erwartet = gezeigt.map((v) => v.anlass).filter((x, i, l) => x && l.indexOf(x) === i);
  assert.ok(erwartet.length >= 2, 'Vorbedingung: der Eingang hat mindestens zwei Anlässe');
  for (const v of gezeigt) assert.equal(v.anlass, (V.SEKTOR_BY_ID[v.sektorId] && V.SEKTOR_BY_ID[v.sektorId].label) || v.sektorId);
  assert.deepEqual(anlassKoepfe(V.einstellungenHTML()), erwartet);
});
test('[Anzeigeregeln·Anlass sichtbar·Rot-Beweis] eine Liste ohne Zwischenüberschrift fällt durch', () => {
  const ohne = '<p class="einst-hint">x</p><ul class="einst-vorlagenliste"><li>a</li><li>b</li></ul></details>';
  assert.deepEqual(anlassKoepfe(ohne), []);
});

function regalTitel(html) {
  return [...html.matchAll(/class="regal-karte-titel">(?:<span class="ico">[\s\S]*?<\/span>)?([^<]*)</g)].map((m) => m[1]);
}

/* Das Vorsorge-Regal (28.11.2026): die Dokumente eines Moduls stehen in der Reihenfolge, die das Modul trägt —
   die Produktmodule in der Folge ihrer Liste (Patientenverfügung, Vorsorgevollmacht, Betreuungsverfügung zuerst); geordnet
   nach Anlass wird nur, was keine Reihenfolge trägt (eingelesene Logikmodule), dahinter. */
function modulTitel() {
  const a = KERN.indexOf('const VORSORGE_MODULE = Object.freeze([');
  assert.ok(a >= 0, 'Vorbedingung: VORSORGE_MODULE steht im Kern');
  const quelle = KERN.slice(a, KERN.indexOf(']);', a));
  // Titel stehen als Getter mit Rückfallwort oder als Literal.
  return [...quelle.matchAll(/get titel\(\) \{ return _dokumentTextsatzText\('[^']+', 'name', '([^']+)'\)|\btitel:\s*'([^']+)'/g)].map((m) => m[1] || m[2]);
}
function regalFehler(titel, modul) {
  const vorn = titel.filter((t) => modul.includes(t));
  const fehler = [];
  if (JSON.stringify(vorn) !== JSON.stringify(modul.filter((t) => vorn.includes(t)))) fehler.push('Modul-Reihenfolge verletzt: ' + vorn.join(', '));
  const erstesFremd = titel.findIndex((t) => !modul.includes(t));
  if (erstesFremd >= 0 && titel.slice(erstesFremd).some((t) => modul.includes(t))) fehler.push('ein Dokument ohne Reihenfolge steht vor einem Moduldokument');
  fehler.push(...ordnungsFehler(titel.filter((t) => !modul.includes(t)), (t) => t, () => ''));
  return fehler;
}

test('[Anzeigeregeln·Regal] im Vorsorge-Regal gilt die Reihenfolge des Moduls; geordnet wird, was keine trägt, dahinter', () => {
  const { V } = ladeKern();
  const titel = regalTitel(V.vorsorgeRegalHTML('advanceCare'));
  const modul = modulTitel();
  assert.ok(titel.length >= 3, 'Vorbedingung: das Regal hat Karten: ' + titel.join(', '));
  assert.deepEqual(titel.slice(0, 3), ['Patientenverfügung', 'Vorsorgevollmacht', 'Betreuungsverfügung']);
  assert.deepEqual(regalFehler(titel, modul), []);
});

test('[Anzeigeregeln·Regal·Rot-Beweis] das Regal allein nach Anlass (ohne Reihenfolge des Moduls) fällt durch dieselbe Prüfung', () => {
  const modul = modulTitel();
  const nurAlphabet = [...modul, 'Beratungshilfe — Vorbereitungsauszug'].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
  assert.notDeepEqual(regalFehler(nurAlphabet, modul), []);
});

test('[Anzeigeregeln·Reihenfolge] vorlagenAnzeigeOrdnen: Einträge mit Reihenfolge vorn in dieser Folge, der Rest nach Anlass und Herausgeber', () => {
  const { V } = ladeKern();
  const liste = [{ n: 'Zeta', a: 'z' }, { n: 'Beta', a: 'b', r: 1 }, { n: 'Alpha', a: 'a' }, { n: 'Omega', a: 'o', r: 0 }];
  const ordne = (r) => V.vorlagenAnzeigeOrdnen(liste, (x) => x.a, () => '', r).map((x) => x.n);
  assert.deepEqual(ordne((x) => x.r), ['Omega', 'Beta', 'Alpha', 'Zeta']);
  assert.deepEqual(ordne(undefined), ['Alpha', 'Beta', 'Omega', 'Zeta'], 'ohne Reihenfolge wie bisher');
});

test('[Anzeigeregeln·Ordnung·Rot-Beweis] die Einfüge-Reihenfolge fällt durch dieselbe Prüfung', () => {
  assert.notDeepEqual(ordnungsFehler(EINGANG, (v) => v.sektorId, (v) => v.anbieterName), []);
});

test('[Anzeigeregeln·Eine Ordnung] Übersicht, Vorlagen eines Bereichs, Vorsorge-Regal und Blätter für Angehörige laufen über vorlagenAnzeigeOrdnen', () => {
  const rumpf = (kopf) => {
    const a = KERN.indexOf(kopf);
    assert.ok(a >= 0, 'Vorbedingung: ' + kopf);
    return KERN.slice(a, KERN.indexOf('\n}\n', a));
  };
  assert.match(rumpf('function importierteVorlagenUebersicht()'), /vorlagenAnzeigeOrdnen\(/);
  assert.match(rumpf('function _angSituationenFuerAnzeige()'), /vorlagenAnzeigeOrdnen\(/);
  assert.match(rumpf('function vorsorgeRegalHTML(sektorId)'), /vorlagenAnzeigeOrdnen\(/);
  const b = KERN.indexOf('const _k9Vorlagen =');
  assert.ok(b >= 0, 'Vorbedingung: Vorlagen eines Bereichs');
  assert.match(KERN.slice(b, b + 200), /vorlagenAnzeigeOrdnen\(/);
  // Suche und Ausgang der Blätter für Angehörige nehmen die geordnete Liste.
  assert.ok((KERN.match(/_angSituationenFuerAnzeige\(\)/g) || []).length >= 3, 'Definition plus zwei Aufrufe');
});

function grundBauer(verworfen) {
  const a = KERN.indexOf('function ablehnungsgrundSatz(art, grund) {');
  const b = KERN.indexOf('function _angVorlagenNichtUebernommenHTML() {');
  assert.ok(a >= 0 && b > a, 'Vorbedingung: beide Funktionen stehen im Kern');
  const quelle = KERN.slice(a, KERN.indexOf('\n}\n', b) + 2);
  const { V } = ladeKern();
  return new Function('STRINGS', 'escapeHTML', 'ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN',
    quelle + '\nreturn _angVorlagenNichtUebernommenHTML;')(
    { ablehnungsgrundZusatz: DE['strings:ablehnungsgrundZusatz.text'],
      angVorlageNichtUebernommenZeile: DE['strings:angVorlageNichtUebernommenZeile.text'] },
    V.escapeHTML, verworfen);
}

test('[Anzeigeregeln·Grund] ein nicht übernommenes Blatt für Angehörige zeigt Art und Grund', () => {
  const html = grundBauer([{ herkunft: 'Beispielverein', grund: 'signaturUngueltig' }])();
  assert.match(html, /Beispielverein wurde nicht übernommen\./);
  assert.match(html, /signaturUngueltig/);
  assert.match(html, /angehoerigenVorlage/);
  assert.equal(grundBauer([])(), '', 'ohne Ablehnung keine Liste');
});

test('[Anzeigeregeln·Grund] am ausgefallenen Modul steht der Grund mit Art', () => {
  assert.match(KERN, /escapeHTML\(ablehnungsgrundSatz\(m\.typ, m\.grund\)\)/);
});

test('[Anzeigeregeln·Grund·Rot-Beweis] ohne Grund in der Vorlage-Zeile fehlt die Kennung', () => {
  const ohne = grundBauer([{ herkunft: 'Beispielverein', grund: 'signaturUngueltig' }]).toString()
    .replace(/ \+ ' <span class="modul-ausgefallen">[^\n]*?<\/span><\/li>'/, " + '</li>'");
  assert.notEqual(ohne, grundBauer([]).toString(), 'Vorbedingung: der Grund-Teil wurde entfernt');
  const f = new Function('escapeHTML', 'STRINGS', 'ANGEHOERIGEN_VORLAGEN_MODUL_VERWORFEN', 'return (' + ohne + ')();');
  const html = f((s) => String(s), { angVorlageNichtUebernommenZeile: '{name} wurde nicht übernommen.' },
    [{ herkunft: 'Beispielverein', grund: 'signaturUngueltig' }]);
  assert.doesNotMatch(html, /signaturUngueltig/);
});

/* Bedingung zum Wort der Gegenlesung (28.11.2026, Positivliste vertrauen-nie-aus-selbstauskunft): die Stellen, die
   `herkunft` als Anbieterkennung lesen, speisen keine Prüfstufen- oder Vertrauensanzeige. */
const FUNKTION = (name) => { const t = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8'); const a = t.indexOf('\nfunction ' + name + '('); assert.ok(a >= 0, name); const e = t.indexOf('\nfunction ', a + 1); return t.slice(a, e); };
test('[Anzeigeregeln·Herkunft] die Stellen mit herkunft als Anbieterkennung speisen keine Prüfstufen- oder Vertrauensanzeige', () => {
  for (const n of ['_angVorlagenNichtUebernommenHTML', '_angSituationenFuerAnzeige']) assert.doesNotMatch(FUNKTION(n), /pruefstufe|geprueft|signiert|verifiziert|vertrau|abWerk|beleg/i, n);
  // logikModuleAlsKarten trägt herkunft als `herausgeber`; gelesen wird es nur als Sortierschlüssel der Regal-Ordnung.
  const t = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
  assert.deepEqual((t.match(/\bm\.herausgeber\b/g) || []).length, 1);
  assert.match(t, /vorlagenAnzeigeOrdnen\(VORSORGE_MODULE\.concat\(logikModuleAlsKarten\(\)\),\n[^\n]*\n\s*\(m\) => \(m && m\.herausgeber\)/);
});
