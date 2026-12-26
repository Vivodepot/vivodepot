#!/usr/bin/env node
'use strict';
/* Format-Module aus dem Kern ziehen (Kern raus, Klasse 5, 19.12.2026; Entscheidung „Alles raus aus dem Kern“).
   Liest die Format-Einträge (EXPORT_FORMATE, IMPORT_FORMATE) und die Zuordnungstabellen eines Kerns, der sie noch fest trägt, und
   schreibt je Format ein Format-Modul als Daten nach tools/format-module/. Code bleibt Kern-Mechanik: jede Funktion eines Eintrags
   (baue, erkennen, parse, einlesen …) und jeder Wandler einer Zuordnungszeile (transform, rueck …) wird im Modul nur mit seinem Namen
   genannt (`<format>.<schluessel>@1` bzw. `<tabelle>.<zeile>.<schluessel>@1`). MECHANIK ersetzt die gezogenen Namen, wo mehrere Formate
   dieselbe Funktion nutzen, und legt Angaben, die im Quelltext der Funktion standen, als Daten daneben (`mit`): Erkennungsmuster, Spalten,
   Zielbereich, Typ. Der Kern hält die Funktionen unter diesen Namen (FORMAT_MECHANIK, FORMAT_BAUSTEINE).
   Ein Text an einem Eintrag (label, toast …) wird als Text-Schlüssel genannt, nie als Wert.

   Aufruf: node tools/format-module-aus-kern-ziehen.js [--kern <vivodepot.html>] [--ziel <ordner>] [--pruefen]
   Ohne --kern: der Kern dieses Baums. Nach dem Umzug (K5) trägt der Kern die Tabellen nicht mehr; dann mit --kern auf einen früheren
   Stand (z. B. `git show a7f8bd2f8:vivodepot.html > /tmp/k.html`). --pruefen schreibt nichts und meldet, ob die Dateien im Ziel dem Zug gleichen (Ausgang 1 sonst). */
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');

const TABELLEN = Object.freeze([
  ['FHIR_IPS_MAPPING', 'fhir-ips'],
  ['IPS_VORSORGE_ABBILDUNG', 'ips-vorsorge'],
  ['VC_IDENTITAET_MAPPING', 'vc-identitaet'],
  ['XOEV_VERWALTUNG_MAPPING', 'xoev-verwaltung'],
  ['EDCI_BILDUNG_MAPPING', 'edci-bildung'],
  ['VC_FINANZEN_MAPPING', 'vc-finanzen'],
  ['VC_SOZIALVERSICHERUNG_MAPPING', 'vc-sozialversicherung'],
  ['VCARD_MAPPING', 'vcard'],
  ['XMELD_IDENTITAET_MAPPING', 'xmeld-identitaet'],
  ['XPS_STERBEFALL_ZUORDNUNG', 'xps-sterbefall'],
]);

function argWert(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; }

// Quelltext eines Eintrags `{ id: '<id>', …` innerhalb der Tabelle `name` (für die Text-Schlüssel hinter Gettern und Werten).
function eintragQuelle(quelle, name, id) {
  const a = quelle.indexOf('const ' + name + ' = Object.freeze([');
  if (a < 0) return '';
  const e = quelle.indexOf('\n]);', a);
  const block = quelle.slice(a, e);
  const i = block.indexOf("{ id: '" + id + "'");
  if (i < 0) return '';
  const n = block.indexOf("\n  { id: '", i + 1);
  return block.slice(i, n < 0 ? block.length : n);
}

// Daten eines Werts; Funktionen → Name. `pfad` bildet den Namen.
function alsDaten(wert, pfad, wandler) {
  if (typeof wert === 'function') { const n = pfad + '@1'; wandler.add(n); return { wandler: n }; }
  if (Array.isArray(wert)) return wert.map((w, i) => alsDaten(w, pfad + '.' + i, wandler));
  if (wert && typeof wert === 'object') {
    if (wert instanceof RegExp) return { muster: wert.source, flags: wert.flags };
    const o = {};
    for (const k of Object.keys(wert)) {
      const d = Object.getOwnPropertyDescriptor(wert, k);
      if (d.get) { o[k] = { getter: pfad + '.' + k + '@1' }; wandler.add(pfad + '.' + k + '@1'); continue; }
      o[k] = alsDaten(wert[k], pfad + '.' + k, wandler);
    }
    return o;
  }
  return wert;
}

function formatEintragZiehen(e, tabelle, quelle, wandler) {
  const src = eintragQuelle(quelle, tabelle, e.id);
  // Zwei Arten Text: `get label() { return STRINGS.x; }` liest bei jedem Zugriff (Sprachwechsel), `toast: STRINGS.x` einmal beim Laden.
  const texteGetter = {}, texte = {};
  for (const m of src.matchAll(/get (\w+)\(\) \{ return STRINGS\.(\w+); \}/g)) texteGetter[m[1]] = m[2];
  for (const m of src.matchAll(/(?:^|[\s,{])(\w+): STRINGS\.(\w+)\b(?!\s*\()/g)) if (!texteGetter[m[1]]) texte[m[1]] = m[2];
  const daten = {};
  for (const k of Object.keys(e)) {
    if (texte[k] || texteGetter[k]) continue;
    const d = Object.getOwnPropertyDescriptor(e, k);
    if (d.get) { const n = e.id + '.' + k + '@1'; wandler.add(n); daten[k] = { getter: n }; continue; }
    daten[k] = alsDaten(e[k], e.id + '.' + k, wandler);
  }
  return { daten, texte, texteGetter };
}

function ziehen(kernPfad) {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const V = ladeKern({ htmlPfad: kernPfad, blank: true }).V;
  const quelle = fs.readFileSync(kernPfad, 'utf8');
  // Nicht jede Tabelle reicht ladeKern hinaus: dann das Literal aus dem Quelltext (Funktionen darin werden nur benannt, nie gerufen).
  const tabelleLesen = (name, kennung) => {
    if (V[name] != null) return V[name];
    const t = V.formatZuordnung(kennung);
    if (t != null) return t;
    const a = quelle.indexOf('const ' + name + ' = ');
    if (a < 0) return null;
    const ende = [quelle.indexOf('\n});', a), quelle.indexOf('\n]);', a)].filter((i) => i >= 0).sort((x, y) => x - y)[0] + 4;
    return new Function(quelle.slice(a, ende) + '\nreturn ' + name + ';')();
  };
  const module = new Map();   // format-id → Modul
  const modul = (id) => {
    if (!module.has(id)) module.set(id, { modulTyp: 'formatEintrag', format: id, moduleVersion: 1, herkunft: 'aus-kern-gezogen' });
    return module.get(id);
  };
  const wandlerAlle = new Set();
  for (const [name, richtung] of [['EXPORT_FORMATE', 'export'], ['IMPORT_FORMATE', 'import']]) {
    const liste = V[name] || V.formatListe(richtung); // ein früherer Kern: load-kern reicht seine Tabelle durch
    if (!Array.isArray(liste)) throw new Error(name + ' fehlt im Kern ' + kernPfad);
    liste.forEach((e, reihe) => {
      const w = new Set();
      const { daten, texte, texteGetter } = formatEintragZiehen(e, name, quelle, w);
      w.forEach((n) => wandlerAlle.add(n));
      const m = modul(e.id);
      m[richtung] = Object.assign({ reihe, schluessel: Object.keys(e) }, daten, Object.keys(texte).length ? { texte } : {}, Object.keys(texteGetter).length ? { texteGetter } : {});
    });
  }
  const tabellen = {};
  for (const [name, kennung] of TABELLEN) {
    const t = tabelleLesen(name, kennung);
    if (t == null) throw new Error(name + ' fehlt im Kern ' + kernPfad);
    const w = new Set();
    tabellen[kennung] = { name, zeilen: alsDaten(t, kennung, w) };
    w.forEach((n) => wandlerAlle.add(n));
  }
  return { module: [...module.values()], tabellen, wandler: [...wandlerAlle].sort() };
}

const re = (muster, flags) => ({ muster, flags: flags || '' });
const spalten = (richtung, s) => ({ name: 'spaltenliste.' + richtung + '@1', mit: { spalten: s } });
const rolle = (r) => ({ name: 'bereich-mit-rolle@1', mit: { rolle: r } });
const vct = (v) => ({ name: 'json-form.erkennen@1', mit: { leser: 'claims', alle: [{ feld: 'vct', gleich: [v] }] } });
const XPS_GEBURT = { name: 'text-muster.erkennen@1', mit: { eines: [re('xmlns(:[\\w.-]+)?="http:\\/\\/xpsw\\.domap\\.de\\/xpsw\\d+"')] } };
const SV_RENTE = { system: 'system', pensionInsuranceNumber: 'number' };
const SV_PFLEGE = { system: 'system', longTermCareFundNumber: 'number' };
const SV_AUSWEIS = { system: 'system', storageLocation: 'storage_location', validUntil: 'valid_until' };
const SV_ERMAESSIGUNG = { reductionPurpose: 'purpose', reductionValidUntil: 'valid_until' };
// gezogener Name → Name im Kern, mit Angaben, wo der Baustein sie braucht
const MECHANIK = Object.freeze({
  'fhir-messwerte.sektor@1': { name: 'bereich-mit-export@1', mit: { export: 'fhir-messwerte' } },
  'fhir-messwerte.mime@1': { name: 'ausgabe-angabe@1', mit: { register: 'messwerte', angabe: 'mime', sonst: 'application/octet-stream' } },
  'fhir-messwerte.endung@1': { name: 'ausgabe-angabe@1', mit: { register: 'messwerte', angabe: 'endung', sonst: 'bin' } },
  'kbv-pka.sektor@1': rolle('instrumenteListe'),
  'xpersonenstand-sterbefall.sektor@1': rolle('ankerNameFelder'),
  'xpersonenstand-geburt.sektor@1': rolle('ankerNameFelder'),
  'xpersonenstand-geburt-kind.sektor@1': rolle('schutzbefohleneListe'),
  'fhir-lab.einlesen@1': { name: 'original-ablegen.einlesen@1' },
  'edci-europass-extern.einlesen@1': { name: 'original-ablegen.einlesen@1' },
  'openbadges-3-extern.einlesen@1': { name: 'original-ablegen.einlesen@1' },
  'xpersonenstand-geburt.einlesen@1': { name: 'person-details.import@1' },
  'xpersonenstand-geburt-kind.einlesen@1': { name: 'person-details.import@1' },
  'fhir-lab.parse@1': { name: 'ohne-felder.parse@1' },
  'vivodepot-antwort-eigen.parse@1': { name: 'ohne-felder.parse@1' },
  'vivodepot-widerruf-eigen.parse@1': { name: 'ohne-felder.parse@1' },
  'vivodepot-vereinbarung-bedingung.parse@1': { name: 'ohne-felder.parse@1' },
  'vivodepot-gespraechsblatt-eigen.parse@1': { name: 'ohne-felder.parse@1' },
  'vcard-menschen.parse@1': { name: 'vcard-karten.parse@1', mit: { sektor: 'people', ziel: 'menschen',
    fields: { name: 'name', phone: 'tel', email: 'email', family: 'familyName', given: 'givenName', address: 'adresse', note: 'rolle' } } },
  'fhir-ips.erkennen@1': { name: 'text-muster.erkennen@1', mit: { eines: [re('"resourceType"\\s*:\\s*"Bundle"|application\\/fhir\\+json')] } },
  'camt053.erkennen@1': { name: 'text-muster.erkennen@1', mit: { eines: [re('camt\\.053|<\\w*:?BkToCstmrStmt[\\s>]|<\\w*:?Stmt[\\s>]')] } },
  // XMeld 26.11 trägt den Namensraum osci.de
  'xmeld.erkennen@1': { name: 'text-muster.erkennen@1', mit: { eines: [re('urn:xoev-de:[\\w.-]*xmeld', 'i'),
    re('xmlns(:\\w+)?="http:\\/\\/www\\.osci\\.de\\/xmeld\\d+"'), re('<(\\w+:)?(natuerliche[Pp]erson|personendaten)[\\s>/]')] } },
  'xpersonenstand-geburt.erkennen@1': XPS_GEBURT,
  'xpersonenstand-geburt-kind.erkennen@1': XPS_GEBURT,
  'json.erkennen@1': { name: 'text-muster.erkennen@1', mit: { eines: [re('"vivodepot-klartext-export"|"sektoren"\\s*:')] } },
  // Datei der früheren App: kein Voll-Depot, kein FHIR, keine ELSTER-Datei; dann Bündel-Form, Marker oder zwei ihrer Kennungen
  'vivodepot-beta.erkennen@1': { name: 'text-muster.erkennen@1', mit: {
    ohne: [re('"sektoren"\\s*:'), re('"resourceType"\\s*:'), re('"steuerpflichtige|"lohnsteuerbescheinigung|"identifikationsnummer')],
    eines: [re('"_typ"\\s*:\\s*"vivodepot-beta'), re('"__fokus__"\\s*:')],
    schluessel: ['bundid_email', 'emergencyBackpackStorage', 'careLevelSinceYear', 'infokontakte', 'handwrittenLettersStorage',
      'smartphonePinStorageLocation', 'typeOfFuneral', 'elefand_nr', 'kontakte'], mindestens: 2 } },
  'xoev-verwaltung.erkennen@1': { name: 'json-form.erkennen@1', mit: { alle: [{ feld: 'datensatz', art: 'objekt' },
    { feld: 'nachrichtentyp', muster: re('^vivodepot\\.verwaltung\\.\\d{4}$') }] } },
  'fim-json.erkennen@1': { name: 'json-form.erkennen@1', mit: { alle: [{ feld: 'stammdaten', art: 'objekt' }],
    eine: [{ feld: 'bezugsdatensatz', gleich: ['fim-baukasten'] }, { feld: 'fimSchema', gleich: ['fim-stammdaten-0001'] }] } },
  'bildungsangaben.erkennen@1': { name: 'json-form.erkennen@1', mit: { auchListe: true, alle: [{ feld: 'schemaVersion', gleich: ['vivodepot-bildung-1', 'edci-1.0-vivodepot'] },
    { feld: 'learningAchievements', art: 'verschachtelt' }] } },
  'elster.erkennen@1': { name: 'json-form.erkennen@1', mit: { auchListe: true, alle: [],
    eine: ['steuerpflichtiger', 'steuerpflichtige', 'veranlagung', 'lohnsteuerbescheinigung', 'bescheid'].map((feld) => ({ feld, art: 'wahr' })) } },
  'sd-jwt-vc-identitaet.erkennen@1': vct('urn:vivodepot:identitaet'),
  'sd-jwt-vc-finanzen.erkennen@1': vct('urn:vivodepot:finanzen'),
  'sd-jwt-vc-sozialversicherung.erkennen@1': vct('urn:vivodepot:sozialversicherung'),
  'provider-credential.erkennen@1': { name: 'jws-nachweistyp.erkennen@1', mit: { typ: 'VivodepotProviderCredential' } },
  'provider-credential.felderAusClaims@1': { name: 'anbieter-nachweis.felder@1' },
  'vc-identitaet.1.transform@1': { name: 'familienname-mit-zweitem.transform@1' },
  'vc-identitaet.4.transform@1': { name: 'kein-wert.transform@1' },
  'vc-identitaet.4.rueck@1': { name: 'joined-parts.rueck@1', mit: { teile: ['locality', 'region', 'country'], trenner: ', ' } },
  'vc-identitaet.5.transform@1': { name: 'kein-wert.transform@1' },
  'vc-identitaet.5.rueck@1': { name: 'text.rueck@1' },
  'vc-identitaet.6.transform@1': { name: 'country-codes.transform@1', mit: { feld: 'identity.nationality' } },
  'vc-identitaet.6.rueck@1': { name: 'country-codes.rueck@1', mit: { feld: 'identity.nationality' } },
  'vc-identitaet.9.transform@1': { name: 'kein-wert.transform@1' },
  'vc-identitaet.9.rueck@1': { name: 'text.rueck@1' },
  'vc-identitaet.10.transform@1': { name: 'kein-wert.transform@1' },
  'vc-identitaet.10.rueck@1': { name: 'text.rueck@1' },
  'vc-finanzen.7.transform@1': { name: 'liste.transform@1' },
  'vc-finanzen.7.rueck@1': { name: 'textliste.rueck@1' },
  'vc-sozialversicherung.0.transform@1': spalten('transform', SV_RENTE),
  'vc-sozialversicherung.0.rueck@1': spalten('rueck', SV_RENTE),
  'vc-sozialversicherung.1.transform@1': spalten('transform', SV_PFLEGE),
  'vc-sozialversicherung.1.rueck@1': spalten('rueck', SV_PFLEGE),
  'vc-sozialversicherung.2.transform@1': spalten('transform', SV_AUSWEIS),
  'vc-sozialversicherung.2.rueck@1': spalten('rueck', SV_AUSWEIS),
  'vc-sozialversicherung.3.transform@1': spalten('transform', SV_ERMAESSIGUNG),
  'vc-sozialversicherung.3.rueck@1': spalten('rueck', SV_ERMAESSIGUNG),
  'xmeld-identitaet.5.rueck@1': { name: 'rechtsraum-code.rueck@1', mit: { feld: 'identity.nationality' } },
  'xps-sterbefall.3.transform@1': { name: 'isodatum.transform@1' },
  'xps-sterbefall.5.transform@1': { name: 'xps-geschlecht.transform@1' },
});
// Ersetzt die gezogenen Namen in den Daten eines Moduls und sammelt die Namen, die es danach nennt.
function mechanikSetzen(d, namen) {
  if (Array.isArray(d)) { d.forEach((x) => mechanikSetzen(x, namen)); return; }
  if (!d || typeof d !== 'object') return;
  for (const k of Object.keys(d)) {
    const w = d[k];
    const art = w && typeof w === 'object' && !Array.isArray(w) ? ['wandler', 'getter'].find((x) => typeof w[x] === 'string') : null;
    if (!art) { mechanikSetzen(w, namen); continue; }
    const m = MECHANIK[w[art]];
    if (m) { w[art] = m.name; if (m.mit) w.mit = JSON.parse(JSON.stringify(m.mit)); }
    namen.add(w[art]);
  }
}
// Papierformate, die das Blatt eines Plans tragen darf; stand als Konstante bei der Prüfung des Blatts.
const PLAN_BLATT = Object.freeze(['a4', 'a5', 'letter']);

// Begriffe eines Formats (Codes, Profile, Anzeigetexte des Standards), bisher aus code-listen/terminologie/<format>.json ins Gerüst gebacken:
// sie gehen mit dem Format-Modul (Schlüssel `begriffe`, samt `_zweck`/`_herkunft` für Lizenz und Namensnennung). Nach dem Umzug liegt die
// Datei nicht mehr dort; dann bleiben die Begriffe des vorhandenen Moduls stehen.
function begriffeFuer(format, ziel) {
  const quelle = path.join(REPO, 'code-listen', 'terminologie', format + '.json');
  if (fs.existsSync(quelle)) return JSON.parse(fs.readFileSync(quelle, 'utf8'));
  const modul = path.join(ziel, format + '-format-modul.json');
  if (fs.existsSync(modul)) { const m = JSON.parse(fs.readFileSync(modul, 'utf8')); if (m.begriffe) return m.begriffe; }
  return null;
}
const BEGRIFFE_UMGEZOGEN = Object.freeze(['isik']);
/* Inhalte, die im Kern im Leser selbst standen (19.12.2026): der ELSTER-Leser schrieb Zielfeld und Beschriftungen der Sammel-Notiz fest
   (`_elsterFelder`). Sie gehen in den Import-Teil des Moduls; der Kern liest sie dort. Die Beschriftungen sind deutsch (`sprache`). */
const ZUSAETZE_IMPORT = Object.freeze({
  // Wohin eine Geburtsurkunde geht: die eigene in die Identität, die einer anderen Person als Unterlage zu den Kindern.
  'xpersonenstand-geburt': { abgleich: 'eigene' },
  'xpersonenstand-geburt-kind': { abgleich: 'kind' },
  elster: { sprache: 'de', notiz: { sektor: 'finance', feld: 'taxParticulars' },
    beschriftungen: { steuerId: 'Steuer-ID', finanzamt: 'Finanzamt', steuernummer: 'Steuernummer', veranlagung: 'Veranlagung',
      bruttoarbeitslohn: 'Bruttoarbeitslohn', lohnsteuer: 'Lohnsteuer' } },
});

function dateien(erg, ziel) {
  const out = {};
  const namen = new Set();
  for (const m of erg.module) {
    mechanikSetzen(m, namen);
    if (BEGRIFFE_UMGEZOGEN.includes(m.format)) { const b = begriffeFuer(m.format, ziel); if (b) m.begriffe = b; }
    const z = ZUSAETZE_IMPORT[m.format];
    if (z && m.import) { Object.assign(m.import, z); m.import.schluessel = m.import.schluessel.concat(Object.keys(z).filter((k) => !m.import.schluessel.includes(k))); }
    out[m.format + '-format-modul.json'] = m;
  }
  for (const [k, t] of Object.entries(erg.tabellen)) {
    mechanikSetzen(t.zeilen, namen);
    out['zuordnung-' + k + '-modul.json'] = { modulTyp: 'formatZuordnung', zuordnung: k, moduleVersion: 1, herkunft: 'aus-kern-gezogen', name: t.name, zeilen: t.zeilen };
  }
  out['wandler-namen.json'] = { hinweis: 'Namen der Kern-Mechanik, die die Format-Module nennen; der Kern hält je Name eine Funktion.', namen: [...namen].sort() };
  out['zuordnung-plan-blatt-modul.json'] = { modulTyp: 'formatZuordnung', zuordnung: 'plan-blatt', moduleVersion: 1, herkunft: 'aus-kern-gezogen', zeilen: [...PLAN_BLATT] };
  return out;
}

if (require.main === module) {
  const kern = argWert('--kern') || path.join(REPO, 'vivodepot.html');
  const ziel = argWert('--ziel') || path.join(REPO, 'tools', 'format-module');
  const d = dateien(ziehen(kern), ziel);
  if (process.argv.includes('--pruefen')) {
    let ab = 0;
    for (const [n, inhalt] of Object.entries(d)) {
      const p = path.join(ziel, n);
      const soll = JSON.stringify(inhalt, null, 2) + '\n';
      if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== soll) { ab++; console.log('abweichend: ' + n); }
    }
    console.log(ab ? ab + ' Dateien abweichend' : 'gleich: ' + Object.keys(d).length + ' Dateien');
    process.exit(ab ? 1 : 0);
  }
  fs.mkdirSync(ziel, { recursive: true });
  for (const [n, inhalt] of Object.entries(d)) fs.writeFileSync(path.join(ziel, n), JSON.stringify(inhalt, null, 2) + '\n');
  console.log('geschrieben: ' + Object.keys(d).length + ' Dateien nach ' + path.relative(REPO, ziel));
}
module.exports = { ziehen, dateien, TABELLEN };
