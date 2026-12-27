'use strict';
/* Texte des Kerns aus den Sprachmodulen (22.12.2026, W10a, U2-ADR-426/428/362): die Texte vor dem Start (Seitentitel, Hinweis ohne
   JavaScript, Hinweis am Eingang, gesicherte Kopie, erste Beschriftungen der Kopfzeile) stehen im Kern als leere Plätze und im Produkt als
   Text; der Bau füllt sie aus dem Sprachmodul (tools/lib/produkt-text-erzeugen.js, _vorStartTexteAufText). Sätze der Oberfläche liest der
   Kern über STRINGS, Fehler erkennt er an der Kennung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { cspNachBau } = require('../tools/lib/csp-nach-bau.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
const { MARKE_VIVODEPOT_PFAD } = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
// Jede Quelldatei und jedes Format, das der Bau einsetzt (crypto/, formats/ …): der rohe Kern trägt ihren Code nicht.
const { sourceTexts, textsWithPlanted } = require('./helfer/source-functions.js');
const quelldateienMit = (texte, regel) => Object.keys(texte).filter((d) => regel(texte[d]));
const modulPfad = (sprache) => vorlageAufloesen(REPO, path.join(REPO, 'tools', 'textsatz-' + sprache + '-modul.json'));
const modul = (sprache) => JSON.parse(fs.readFileSync(modulPfad(sprache), 'utf8'));
const MARKE = JSON.parse(fs.readFileSync(MARKE_VIVODEPOT_PFAD, 'utf8'));
const PLATZ = / data-ab-werk-(?:text|label|sprache)="([A-Za-z0-9]+)"/g;
// Eine Reihe von Absätzen nennt der Kern einmal; wie viele es sind, sagt das Sprachmodul.
const REIHE = / data-ab-werk-absatz="([A-Za-z0-9]+)"/g;
const reihen = (html) => [...html.matchAll(REIHE)].map((m) => m[1]);
const plaetze = (html) => [...html.matchAll(PLATZ)].map((m) => m[1]).concat(reihen(html));
const schluesselJePlatz = (html) => plaetze(html).flatMap((k) => (reihen(html).includes(k) ? [k + 'Sprache1', k + 'Absatz1'] : [k]));
const leere = P.vorStartLeerePlaetze;
const bauen = (module, kern = KERN) => P._vorStartTexteAufText(kern, module, 'vivodepot.html');
const inhalt = (html, muster) => { const m = muster.exec(html); assert.ok(m, String(muster)); return m[1]; };
const NOSCRIPT = /<noscript[^>]*>([^<]*)<\/noscript>/;
const EINGANG = /<div id="eingang-fehler-hinweis"[^>]*>([^<]*)<\/div>/;
const TITEL = /<title[^>]*>([^<]*)<\/title>/;
// Schlüssel, die der Kern erst seit diesem Schnitt aus dem Modul liest.
// W10b: Sätze der Entfernen-Dialoge und der Abweisungen, die eine Anzeige über `message` zeigt.
const SCHLUESSEL_DIALOG = ['eintragEntfernenTitel', 'eintragEntfernenFrage', 'eintragEntfernenFrageName', 'listenWertEntfernenFrage',
  'personEntfernenTitel', 'personEntfernenFrage', 'personEntfernenVerwendet'];
const SCHLUESSEL_ABWEISUNG = ['shlNurOriginaleTeilbar', 'aushaengenBereitsArchiviert', 'aushaengenOhneAkteur', 'reaktivierenAbgegeben', 'bedingungNichtImKatalog', 'bedingungGleichFehler',
  'shlInhaltNichtLesbar', 'subDepotNichtGefunden', 'reaktivierenSchonAktiv',
  'widerspruchOhneGegenstand', 'widerspruchOhneWeitergeber', 'widerspruchOhneErklaertVon', 'widerspruchUnbekannt', 'shlNurGesundheit'];
const SCHLUESSEL_ALTFASSUNG = ['importVorlageListeOhneKennung'];
const SCHLUESSEL_IM_SKRIPT = ['keinOffenesDepot', 'listenOhneUnterfelder', 'personBearbeitenTitel', 'spracheAnker', 'wirdVerwendetIn', 'feldAutosaveAnsageFeld', 'feldAutosaveAnsageMehrere'].concat(SCHLUESSEL_DIALOG, SCHLUESSEL_ABWEISUNG, SCHLUESSEL_ALTFASSUNG);

test('[Kern-Texte·Plätze] der Kern trägt vor dem Start nur leere Plätze', () => {
  const gefunden = plaetze(KERN);
  assert.ok(gefunden.length > 0);
  assert.deepEqual(leere(KERN).slice().sort(), gefunden.slice().sort(), 'kein Platz im Kern trägt einen Text');
  for (const k of ['vorStartTitel', 'vorStartOhneSkript', 'vorStartEingangFehler', 'vorStartKopieTitel', 'vorStartKopie']) assert.ok(gefunden.includes(k), k);
  assert.match(KERN, /<title[^>]*><\/title>/);
  assert.match(KERN, /<html lang="und">/, 'die Sprache setzt das Produkt aus seinem Sprachmodul');
  assert.match(KERN, /<noscript [^>]*><\/noscript>/);
  assert.match(KERN, /<div id="vd-gesicherte-kopie" hidden><strong[^>]*><\/strong><p data-ab-werk-absatz="vorStartKopie"><\/p><\/div>/);
});

// Ein Sprachmodul, das nicht öffentlich ist, prüft die Probe nur im Kanon; fehlt es dort, wirft die Auflösung.
const reist = (sprache) => { try { return !!modulPfad(sprache); } catch (e) { if (e.code === 'VORLAGE_NICHT_OEFFENTLICH' && sprache === 'fr') return false; throw e; } };
const SPRACHEN = ['de', 'en', 'fr'].filter(reist);
for (const sprache of SPRACHEN) {
  test('[Kern-Texte·' + sprache + '] keine Lücke: jeder Platz und jeder Schlüssel hat einen Text, das Produkt keinen leeren Platz', () => {
    const m = modul(sprache);
    for (const k of new Set([...schluesselJePlatz(KERN), ...SCHLUESSEL_IM_SKRIPT])) {
      const t = m.texte['strings:' + k + '.text'];
      assert.ok(typeof t === 'string' && t.trim(), sprache + ': strings:' + k + '.text fehlt');
    }
    const html = bauen([m, MARKE]);
    assert.deepEqual(leere(html), []);
    assert.equal(inhalt(html, NOSCRIPT), m.texte['strings:vorStartOhneSkript.text'].replace('{marke}', MARKE.name));
    assert.equal(inhalt(html, EINGANG), m.texte['strings:vorStartEingangFehler.text']);
    assert.doesNotMatch(inhalt(html, NOSCRIPT) + inhalt(html, TITEL), /[{}]/);
    assert.equal(P.vorStartPlaetzeVerweigern(html, 'probe'), html);
  });
}

test('[Kern-Texte·Wortlaut] das deutsche Produkt zeigt vor dem Start dieselben Sätze wie bisher', () => {
  const html = bauen([modul('de'), MARKE]);
  assert.equal(inhalt(html, TITEL), 'Vivodepot · v1.0');
  assert.equal(inhalt(html, NOSCRIPT), 'Vivodepot benötigt JavaScript. Diese Datei läuft vollständig offline im Browser.');
  assert.equal(inhalt(html, EINGANG), 'Der Eingang konnte nicht aufgebaut werden.');
  const ohnePlatz = html.replace(/ data-ab-werk-(?:text|label|sprache|absatz)="[A-Za-z0-9]+"/g, '');
  assert.match(ohnePlatz, /<div id="vd-gesicherte-kopie" hidden><strong>Gespeicherte Kopie · Saved copy<\/strong><p lang="de">Diese Datei hat [^<]+<\/p><p lang="en">The browser saved [^<]+<\/p><\/div>/);
  assert.match(ohnePlatz, /id="tb-menue" aria-label="Menü öffnen"/);
  assert.match(ohnePlatz, /id="tb-a11y" aria-label="Barrierefreiheit"/);
  assert.match(ohnePlatz, /<span id="tb-depot-name">Mein Depot<\/span>/);
  assert.match(ohnePlatz, /href="#content">Zum Inhalt springen<\/a>/);
});

test('[Kern-Texte·Sprache] eine neue Sprache entsteht allein durch ein Modul, samt eigener Marke, der Text bleibt Text', () => {
  const neu = { modulTyp: 'textsatz', sprache: 'xx', texte: {} };
  for (const k of schluesselJePlatz(KERN)) neu.texte['strings:' + k + '.text'] = /Sprache1?$/.test(k) ? 'xx' : k + ' {marke} <b> & "x"';
  const html = bauen([neu, { modulTyp: 'branding', name: 'Muster & Söhne' }]);
  assert.deepEqual(leere(html), []);
  assert.equal(inhalt(html, NOSCRIPT), 'vorStartOhneSkript Muster &amp; Söhne &lt;b&gt; &amp; "x"');
  assert.match(html, /aria-label="menueOeffnenLabel Muster &amp; Söhne &lt;b&gt; &amp; &quot;x&quot;"/);
  assert.match(html, / lang="xx"[^>]*>vorStartKopieAbsatz1 /);
  assert.doesNotMatch(html, /Gespeicherte Kopie|Der Eingang konnte/);
});

test('[Kern-Texte·Absätze] wie viele Sprachen der Hinweis der gesicherten Kopie nennt, sagt das Sprachmodul: eine, zwei oder drei', () => {
  const absaetze = (m) => [...bauen([m, MARKE]).matchAll(/<p data-ab-werk-absatz="vorStartKopie" lang="([a-z]+)">([^<]*)<\/p>/g)].map((z) => [z[1], z[2].slice(0, 12)]);
  const drei = modul('de');
  Object.assign(drei.texte, { 'strings:vorStartKopieSprache3.text': 'es', 'strings:vorStartKopieAbsatz3.text': 'El navegador guardó este archivo.' });
  assert.deepEqual(absaetze(modul('de')).map((z) => z[0]), ['de', 'en']);
  assert.deepEqual(absaetze(drei), [['de', 'Diese Datei '], ['en', 'The browser '], ['es', 'El navegador']]);
  assert.equal(P.vorStartNeutral(bauen([drei, MARKE])), KERN, 'der Gerüst-Vergleich geht auf denselben Kern zurück');
  const eine = modul('de');
  for (const k of ['Sprache2', 'Absatz2']) delete eine.texte['strings:vorStartKopie' + k + '.text'];
  assert.deepEqual(absaetze(eine).map((z) => z[0]), ['de']);
  // Rot-Beweis: eine Lücke in der Reihe oder ein Absatz ohne Sprache wird nicht gebaut.
  for (const k of ['Sprache2', 'Absatz2', 'Sprache1']) { const luecke = modul('de'); delete luecke.texte['strings:vorStartKopie' + k + '.text']; assert.throws(() => bauen([luecke, MARKE]), new RegExp('strings:vorStartKopie' + k)); }
});

test('[Kern-Texte·Rot-Beweis] fehlt dem Sprachmodul ein Text, wird nicht gebaut; ohne Sprachmodul wird nicht ausgeliefert', () => {
  const luecke = modul('de');
  delete luecke.texte['strings:vorStartOhneSkript.text'];
  assert.throws(() => bauen([luecke, MARKE]), /strings:vorStartOhneSkript\.text/);
  const kaputt = modul('de');
  kaputt.texte['strings:vorStartKopieSprache1.text'] = 'de" onload="x';
  assert.throws(() => bauen([kaputt, MARKE]), /kein Sprach-Tag/);
  const ohne = bauen([MARKE]);
  assert.equal(ohne, KERN);
  assert.throws(() => P.vorStartPlaetzeVerweigern(ohne, 'probe'), /vor dem Start/);
});

test('[Kern-Texte·Altkern] ein Kern ohne Plätze bleibt Byte für Byte gleich', () => {
  const alt = '<!DOCTYPE html>\n<html lang="de"><head><title>Vivodepot · v1.0</title></head><body><noscript>Alt.</noscript></body></html>\n';
  assert.equal(bauen([modul('en'), MARKE], alt), alt);
  assert.equal(P.vorStartPlaetzeVerweigern(alt, 'probe'), alt);
});

test('[Kern-Texte·Gerüst] zwei Sprachfassungen gehen beim Gerüst-Vergleich auf denselben Kern zurück, ein zweiter Lauf ändert nichts', () => {
  const de = bauen([modul('de'), MARKE]);
  const en = bauen([modul('en'), MARKE]);
  assert.notEqual(de, en);
  assert.equal(P.vorStartNeutral(de), KERN);
  assert.equal(P.vorStartNeutral(en), KERN);
  assert.equal(bauen([modul('en'), MARKE], de), de);
});

test('[Kern-Texte·Weg B] die gehostete Modul-App trägt die Texte vor dem Start im Markup', () => {
  const { geruestMitErscheinungsbild } = require('../tools/lib/pages-erzeugnis.js');
  const html = geruestMitErscheinungsbild();
  assert.deepEqual(leere(html), []);
  assert.match(html, /<noscript[^>]*>Vivodepot benötigt JavaScript\./);
  assert.equal(cspNachBau(html), html, 'die CSP-Hashes passen zum fertigen Text');
});

test('[Kern-Texte·Kennung] der Wächter „kein offenes Depot“ trägt eine Kennung, der Satz kommt aus dem Modul, erkannt wird die Kennung', () => {
  const { V } = ladeKern();
  let fehler = null;
  try { V.institutionAktualisieren('x', { name: 'y' }); } catch (e) { fehler = e; }
  assert.ok(fehler, 'ohne Depot wird abgewiesen');
  assert.equal(fehler.code, 'kein-depot');
  assert.equal(fehler.message, modul('de').texte['strings:keinOffenesDepot.text']);
  assert.equal(V.fehlermeldungFuer(fehler), V.STRINGS.keinOffenesDepotFehlerUnbekannt);
  assert.equal(V.fehlermeldungFuer(new Error(fehler.message)), V.STRINGS.aktionFehlgeschlagen, 'der Satz allein ist keine Kennung');
});

const satz = (k) => modul('de').texte['strings:' + k + '.text'];
const PW = 'kern-texte-probe-lang-genug-2026';
async function depotMitAkteur() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Verwalter B');
  return k;
}
async function wurf(tun) { try { await tun(); } catch (e) { return e; } return null; }

test('[Kern-Texte·Abweisung] was eine Anzeige über `message` zeigt, trägt eine Kennung und den Satz des Moduls, ohne ADR-Nummer', async () => {
  const { V } = await depotMitAkteur();
  const { depotUUID } = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, 'inhaberin-eigenes-pw-456');
  const eintrag = V.getData().verwalteteDepots.find((d) => d.depotUUID === depotUUID);
  const erwartet = [
    ['link-nicht-autoritativ', 'shlNurOriginaleTeilbar', () => V.documentLinkParts('gibt-es-nicht', {})],
    ['bedingung-gleich', 'bedingungGleichFehler', () => V.bedingungFestlegen('SD-BASE', 'SD-BASE')],
    ['bedingung-nicht-im-katalog', 'bedingungNichtImKatalog', () => V.bedingungFestlegen('GIBT-ES-NICHT')],
    ['sub-depot-archiviert', 'aushaengenBereitsArchiviert', () => { V.subDepotAushaengen(depotUUID, {}); V.subDepotAushaengen(depotUUID, {}); }],
    ['sub-depot-abgegeben', 'reaktivierenAbgegeben', () => { eintrag.status = 'abgegeben'; V.subDepotReaktivieren(depotUUID); }],
  ];
  for (const [kennung, schluessel, tun] of erwartet) {
    const e = await wurf(tun);
    assert.ok(e, kennung + ': wird abgewiesen');
    assert.equal(e.code, kennung);
    assert.equal(e.message, satz(schluessel));
  }
  const ohne = ladeKern().V;
  await ohne.depotAnlegen(PW);
  const sub = await ohne.subDepotAnlegen({ bezeichnung: 'X', inhaberin: 'Y', verwaltungsTyp: 'verwaltet' }, 'inhaberin-eigenes-pw-456');
  const e = await wurf(() => ohne.subDepotAushaengen(sub.depotUUID, {}));
  assert.equal(e && e.code, 'kein-akteur');
  assert.equal(e.message, satz('aushaengenOhneAkteur'));
  for (const s of SPRACHEN) for (const k of SCHLUESSEL_ABWEISUNG) assert.doesNotMatch(modul(s).texte['strings:' + k + '.text'], /ADR/, s + ': ' + k);
});

test('[Kern-Texte·Kennung ohne Satz] was keine Anzeige zeigt, trägt nur die Kennung, kein deutsches Wort in der Meldung', async () => {
  const { V } = await depotMitAkteur();
  const ich = V.aktuellerSitzungsAkteur().personId;
  V.getData().inhaberPersonId = ich;
  const faelle = [
    ['person-nicht-gefunden', () => V.personAktualisieren('x', { name: 'y' })],
    ['person-nicht-gefunden', () => V.personLoeschen('x')],
    ['institution-nicht-gefunden', () => V.institutionAktualisieren('x', { name: 'y' })],
    ['inhaberin-nicht-entfernbar', () => V.personLoeschen(ich)],
    ['inhaberin-nicht-verstorben', () => V.personAktualisieren(ich, { verstorben: true })],
    ['uebergabe-pflichtangabe-fehlt', () => V.uebergabeProtokollEintragen({ empfaenger: '', zweck: 'a', umfang: 'b' })],
    ['listen-index-ausserhalb', () => V.listenEintragEntfernen('advanceCare', 'provisionInstruments', 7)],
    ['wizard-unbekannt', () => V.wizardSchrittSetzen('gibt-es-nicht', 0, 'x')],
    ['aushaengen-absicht-unbekannt', () => V.subDepotAushaengen('x', { absicht: 'vielleicht' })],
    ['akteur-ohne-person', () => V.setzeSitzungsAkteur({ eigenschaft: 'selbst' })],
    ['akteur-eigenschaft-unbekannt', () => V.setzeSitzungsAkteur({ personId: ich, eigenschaft: 'irgendwas' })],
    ['akteur-ohne-vollmachtsgrundlage', () => V.setzeSitzungsAkteur({ personId: ich, eigenschaft: 'unter-vollmacht' })],
    ['person-institution-kein-verweis', () => V.personHinzufuegen({ name: 'X', institution: 'Klinikum' })],
    ['cross-sektor-angabe-fehlt', () => V.crossSektorAnmelden({ quelle: 'a' })],
    ['situation-feld-export-angabe-fehlt', () => V.situationFeldExportAnmelden({ quelle: 'a' })],
    ['export-format-unbekannt', () => V.kernAPI.exportiere('docx')],
    ['anlass-ohne-kennung', () => V.kernAPI.registriereAnlass({})],
    ['sub-depot-nicht-gefunden', () => V.subDepotBlackboxExportieren('x')],
    ['logikmodul-ohne-datenschema', () => V.antwortAufTemplateErzeugen({ id: 'x' }, {}, [])],
  ];
  for (const [kennung, tun] of faelle) {
    const e = await wurf(tun);
    assert.ok(e, kennung + ': wird abgewiesen');
    assert.equal(e.code, kennung);
    assert.match(e.message, /^[a-z]+(-[a-z]+)+(:\S+)?$/, kennung + ': ' + e.message);
  }
});

test('[Kern-Texte·Umschlag] Öffnen und Einhängen: jeder Wurf trägt nur eine Kennung, und die Anzeige nimmt den Satz des Moduls', async () => {
  const { V } = await depotMitAkteur();
  const gut = await V.depotSerialisieren();
  const kopie = (f) => { const u = JSON.parse(JSON.stringify(gut)); f(u); return u; };
  const NUR_KENNUNG = /^[a-z0-9]+(-[A-Za-z0-9]+)+(:\S+)?$/;
  const faelle = [
    ['kein-umschlag', () => V.pruefeBlackboxUmschlag(null)],
    ['krypto-fassung', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.kryptoVersion = 99; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.depotUUID = 'x'; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.pbkdf2 = {}; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.depotSalt = 'AA=='; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.einheiten = {}; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.umschlagTabelle = []; }))],
    ['umschlag-form', () => V.pruefeBlackboxUmschlag(kopie((u) => { u.fremd = 1; }))],
    ['keine-datei', () => V.umschlagAusDatei(null)],
    ['keine-depot-datei', () => V.umschlagAusDatei({ a: 1 })],
    ['krypto-fassung', () => V.depotLaden(kopie((u) => { u.kryptoVersion = 99; }), PW)],
  ];
  for (const [kennung, tun] of faelle) {
    const e = await wurf(tun);
    assert.equal(e && e.code, kennung, String(e && e.message));
    assert.match(e.message, NUR_KENNUNG);
    assert.ok(e.message === kennung || e.message.startsWith(kennung + ':'), 'die Kennung steht vorn, sonst zeigte anzeigeSatz sie als Satz: ' + e.message);
    assert.equal(V.anzeigeSatz ? V.anzeigeSatz(e, 'ALLGEMEIN') : 'ALLGEMEIN', 'ALLGEMEIN');
  }
  // Ein fehlender Schlüsselumschlag bleibt ein Strukturfehler, nie „Passwort falsch“.
  const e = await wurf(() => V.depotLaden(kopie((u) => { delete u.einheiten[Object.keys(u.einheiten).pop()]; }), PW));
  assert.equal(e && e.__vdStruktur, true); assert.match(e.message, /^laden-/);
});

test('[Kern-Texte·Abweisung] Aushängen und Reaktivieren: Kennung und Satz des Moduls, in jeder Sprache', async () => {
  const { V } = await depotMitAkteur();
  const { depotUUID } = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, 'inhaberin-eigenes-pw-456');
  for (const tun of [() => V.subDepotAushaengen('fremd-$&', {}), () => V.subDepotReaktivieren('fremd-$&')]) {
    const e = await wurf(tun);
    assert.equal(e && e.code, 'sub-depot-nicht-gefunden');
    assert.equal(e.message, satz('subDepotNichtGefunden'));
  }
  const e = await wurf(() => V.subDepotReaktivieren(depotUUID));
  assert.equal(e && e.code, 'sub-depot-schon-aktiv');
  assert.equal(e.message, satz('reaktivierenSchonAktiv'));
  for (const s of SPRACHEN) assert.doesNotMatch(modul(s).texte['strings:subDepotNichtGefunden.text'], /[{}]/, s + ': keine interne Nummer im Satz');
});

test('[Kern-Texte·Abweisung] ein Original ohne lesbaren Inhalt: Kennung und Satz des Moduls', async () => {
  const { V } = await depotMitAkteur();
  const id = V.importAutoritativDokument(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'eigenprobe-eu-lab.json'), 'utf8'));
  assert.ok(id);
  delete V.getData().mappe.find((d) => d.id === id).inhalt;
  const e = await wurf(() => V.documentLinkParts(id));
  assert.equal(e && e.code, 'link-inhalt-nicht-lesbar');
  assert.equal(e.message, satz('shlInhaltNichtLesbar'));
});

test('[Kern-Texte·Altfassung] was beim Import kein Ziel im Produkt hat, steht mit seiner alten Kennung ganz im Vermerk, ohne Satz aus dem Kern', () => {
  const { V } = ladeKern();
  const weg = (bereich, feld) => { for (const s of V.SEKTOR_BY_ID[bereich].sektionen) s.felder = s.felder.filter((f) => f.id !== feld); };
  weg('health', 'specialistDoctors'); weg('finance', 'accounts');
  const aus = V._b16Felder({ data: { facharzt_1: 'Dr. Herz', facharzt_2: 'Dr. Kopf', konto_bank: 'Bank $& Söhne', konto_iban: 'DE89' } });
  const zeilen = aus.felder.find((f) => f.sektorId === 'identity' && f.feldId === 'furtherDetails').wert.split('\n');
  for (const z of ['facharzt_1: Dr. Herz', 'facharzt_2: Dr. Kopf', 'konto_bank: Bank $& Söhne', 'konto_iban: DE89']) assert.ok(zeilen.includes(z), z + ' fehlt in ' + JSON.stringify(zeilen));
});

test('[Kern-Texte·Altfassung] eine Liste der Vorlage ohne Kennung steht mit dem Namen des Moduls in der Verworfen-Zeile', () => {
  const { V } = ladeKern();
  const text = V.importAnzeigeText(V.importAnzeigeModell('vorlage', { codeListenVerworfen: V._templateCodeListenUebersetzen({ codeListen: [{ eintraege: [] }] }, 'x').verworfeneCodeListen }));
  assert.ok(text.includes(satz('importVorlageListeOhneKennung')), text);
});

test('[Kern-Texte·Entfernen] die Entfernen-Dialoge nehmen Titel, Frage und Knopf aus dem Modul, der Name bleibt Text', async () => {
  const { V, document } = await depotMitAkteur();
  const name = 'Dr. <b>$& Müller';
  const id = V.personHinzufuegen({ name });
  V.sektorFeldSetzen('health', 'generalPractitioner', { ref: id, override: '' });
  V.flowPersonRegisterEntfernen(id);
  let html = document.getElementById('modal-inhalt').innerHTML;
  assert.ok(html.includes(satz('personEntfernenTitel')));
  assert.ok(html.includes('<p>' + satz('personEntfernenFrage').replace('{name}', () => 'Dr. &lt;b&gt;$&amp; Müller') + '</p>'), html);
  assert.ok(html.includes('<p>' + satz('personEntfernenVerwendet') + '</p>'));
  assert.equal(satz('personEntfernenVerwendet'), 'Nach dem Entfernen fehlt der Name hier:');
  assert.ok(html.includes('„Dr. &lt;b&gt;$&amp; Müller“'), 'typografisches Schlusszeichen');
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { typeOfPowerOfAttorney: 'vorsorge' });
  const feld = V.SEKTOR_BY_ID.advanceCare.sektionen.flatMap((s) => s.felder).find((f) => f.id === 'provisionInstruments');
  V.flowListenEintragEntfernen('advanceCare', feld, 0);
  html = document.getElementById('modal-inhalt').innerHTML;
  assert.ok(html.includes(satz('eintragEntfernenTitel')));
  const [vorn, hinten] = satz('eintragEntfernenFrageName').split('{name}');
  assert.ok(html.includes('<p>' + satz('eintragEntfernenFrage') + '</p>') || (html.includes('<p>' + vorn) && html.includes(hinten + '</p>')), html);
});

test('[Kern-Texte·Abweisung] Widerspruch und Vorsorge-Anweisung: Kennung am Fehler, Satz des Moduls in der Meldung', async () => {
  const { V } = await depotMitAkteur();
  const { depotUUID } = await V.subDepotAnlegen({ bezeichnung: 'Depot Oma', inhaberin: 'Oma', verwaltungsTyp: 'verwaltet' }, 'inhaberin-eigenes-pw-456');
  const faelle = [
    ['widerspruch-ohne-gegenstand', 'widerspruchOhneGegenstand', () => V.subDepotWiderspruchErfassen(depotUUID, { gegenstand: ' ', erklaertVon: 'person-selbst' })],
    ['widerspruch-ohne-erklaert-von', 'widerspruchOhneErklaertVon', () => V.subDepotWiderspruchErfassen(depotUUID, { gegenstand: 'x' })],
    ['widerspruch-ohne-weitergeber', 'widerspruchOhneWeitergeber', () => V.subDepotWiderspruchErfassen(depotUUID, { gegenstand: 'x', erklaertVon: 'weitergegeben' })],
    ['widerspruch-unbekannt', 'widerspruchUnbekannt', () => V.subDepotWiderspruchEntfernen(depotUUID, 'gibt-es-nicht')],
    ['widerspruch-sub-depot-unbekannt', 'subDepotNichtGefunden', () => V.subDepotWiderspruchErfassen('x', { gegenstand: 'x', erklaertVon: 'person-selbst' })],
    ['vorsorge-anweisung-sub-depot-unbekannt', 'subDepotNichtGefunden', () => V.subDepotVorsorgeAnweisungSetzen('x', { text: 'y' })],
  ];
  for (const [kennung, schluessel, tun] of faelle) {
    const e = await wurf(tun);
    assert.equal(e && e.code, kennung);
    assert.equal(e.message, satz(schluessel));
    assert.equal(V.anzeigeSatz(e), satz(schluessel));
  }
});

test('[Kern-Texte·Anzeige] die Person sieht einen Satz, nie eine Kennung und nie die rohe Meldung des Browsers', () => {
  const { V } = ladeKern();
  const allgemein = satz('aktionFehlgeschlagen');
  const mit = (code, message) => Object.assign(new Error(message), { code });
  assert.equal(V.anzeigeSatz(mit('a-b', 'Ein Satz.')), 'Ein Satz.');
  const zahl = new Error('Failed to fetch'); zahl.code = 11;   // DOMException trägt eine Zahl als code
  for (const e of [new Error('Failed to fetch'), zahl, mit('a-b', 'a-b'), mit('a-b', 'a-b:zusatz'), mit('a-b', ''), 'Text', null, undefined]) {
    assert.equal(V.anzeigeSatz(e), allgemein);
    assert.equal(V.anzeigeSatz(e, 'Satz der Stelle.'), 'Satz der Stelle.');
  }
  assert.notEqual(V.anzeigeSatz(mit('kein-depot', 'Kein offenes Depot.'), 'x'), 'x');
  // Eine einzige Ausnahme (Gegenlesung 23.12.2026): der Kern ganz ohne Sprachmodul hat am Eingang keinen Satz; dort steht der Fehler selbst,
  // sonst bliebe die Fläche leer. Sie greift nur bei leerem Platz; daß jedes Produkt dort den Satz trägt, hält [Kern-Texte·Eingang].
  const ohneModul = "    if (el) { el.hidden = false; if (!el.textContent && e) el.textContent = String(e.message || e); }";
  assert.equal(KERN.split(ohneModul).length, 2, 'Anker: die Ausnahme steht genau einmal im Kern');
  const rumpf = KERN.slice(KERN.indexOf('function _eingangsFehlerAnzeigen('));
  assert.ok(rumpf.slice(0, rumpf.indexOf('\n}')).includes(ohneModul), 'Anker: und zwar in _eingangsFehlerAnzeigen');
  const rohAnzeige = /(?:toast|textContent|modalFeldFehlerZeigen)\b[^\n;]*\b(?:e|err|ex)\.message\b/;
  assert.doesNotMatch(KERN.replace(ohneModul, ''), rohAnzeige, 'keine Anzeige gibt message unbearbeitet aus');
  assert.match(KERN.replace(ohneModul, '') + '\n  el.textContent = String(e.message || e);', rohAnzeige, 'Rot-Beweis: jede andere Stelle fällt auf');
  const roh = (t) => rohAnzeige.test(t);
  assert.deepEqual(quelldateienMit(sourceTexts(), roh), []);
  assert.deepEqual(quelldateienMit(textsWithPlanted('crypto/health-link.js', 'const added = (el, e) => { el.textContent = String(e.message || e); };'), roh), ['crypto/health-link.js']);
});

test('[Kern-Texte·Eingang] jedes Produkt trägt am Eingang den Satz seines Sprachmoduls, nie einen leeren Platz', () => {
  const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  let geprueft = 0;
  for (const p of PRODUKTE) {
    let dateien;
    try { dateien = modulDateienFuer(p); } catch (e) { if (e && e.code === 'VORLAGE_NICHT_OEFFENTLICH') continue; throw e; }
    const module = dateien.map((d) => JSON.parse(fs.readFileSync(d, 'utf8')));
    const erwartet = module.filter((m) => m.modulTyp === 'textsatz' && m.texte).map((m) => m.texte['strings:vorStartEingangFehler.text']).find(Boolean);
    assert.ok(erwartet, p.slug + ': das Sprachmodul führt den Satz');
    assert.equal(inhalt(P._vorStartTexteAufText(KERN, module, p.slug), EINGANG), erwartet, p.slug);
    geprueft++;
  }
  assert.ok(geprueft > 0, 'Vorbedingung: mindestens ein Produkt ist geprüft');
});

// Die Kennungen, die Signatur- und Zertifikatsprüfung im Kern liefern, wie sie im Quelltext stehen; eine neue ohne Satz macht die Probe rot.
const PRUEF_KENNUNG = /'((?:jws|template|ausstellerzertifikat)-[a-z]+(?:-[a-z]+)*|anbieter-widerrufen):?'/g;
const pruefKennungen = (V) => [...new Set([V._verifyJWS, V.verifiziereProviderCredential, V._verifiziereTemplateSignatur, V._jwsImportVerifyKey]
  .map((f) => { assert.equal(typeof f, 'function'); return f.toString(); })
  .concat(KERN.match(/^function _jwsAlgFuerKey\([\s\S]*?^\}/m)[0], KERN.match(/res\.grund = 'anbieter-widerrufen'/)[0], KERN.match(/grund: 'ausstellerzertifikat-ungueltig:'[^\n]*/)[0])
  .flatMap((q) => [...q.matchAll(PRUEF_KENNUNG)].map((m) => m[1])))];

test('[Kern-Texte·Prüfgrund] jede Kennung der Signatur- und Zertifikatsprüfung hat in jeder Sprache einen Satz', () => {
  const { V } = ladeKern();
  const alle = pruefKennungen(V);
  for (const k of ['jws-signatur-ungueltig', 'jws-alg-ungleich', 'jws-pruefschluessel-art', 'template-signatur-ungueltig', 'ausstellerzertifikat-fehlt', 'anbieter-widerrufen']) assert.ok(alle.includes(k), k);
  for (const k of alle) {
    for (const s of SPRACHEN) assert.ok(modul(s).texte['strings:pruefGrund_' + k.replace(/-/g, '_') + '.text'], s + ': kein Satz für ' + k);
    assert.doesNotMatch(V.pruefGrundText(k + ':A:B'), new RegExp(k + '|[{}]'), k);
  }
  assert.equal(V.pruefGrundText('jws-abgelaufen:2026-12-04T00:00:00Z'), 'JWS: abgelaufen (2026-12-04T00:00:00Z)');
  assert.equal(V.pruefGrundText('jws-alg-ungleich:none:ES256'), 'JWS: alg-Mismatch (Header none, Schlüssel ES256)');
  assert.equal(V.pruefGrundText('template-signatur-ungueltig:jws-signatur-ungueltig'), 'Template-Signatur ungültig: JWS: Signatur ungültig');
  assert.equal(V.pruefGrundText('ausstellerzertifikat-ungueltig:ausstellerzertifikat-fehlt'), 'Ausgabestellen-Zertifikat ungültig: kein Ausgabestellen-Zertifikat');
  assert.equal(V.pruefGrundText('Failed to fetch'), 'Failed to fetch');
  assert.equal(V.pruefGrundText(null), '');
});

test('[Kern-Texte·Modul-Import] wird ein Modul abgewiesen, zeigt der Hinweis den Satz, nie die Kennung', () => {
  const { V } = ladeKern();
  const hinweise = [];
  const vorher = V.ui.toast;
  V.ui.toast = (text) => { hinweise.push(text); };
  try {
    V._moduleEinlassWirken({ angenommen: false, grund: 'jws-signatur-ungueltig' });
    V._moduleEinlassWirken({ angenommen: false, grund: 'template-signatur-ungueltig:jws-signatur-ungueltig' });
    V._moduleEinlassWirken({ angenommen: false, grund: null });
  } finally { V.ui.toast = vorher; }
  assert.deepEqual(hinweise, ['JWS: Signatur ungültig', 'Template-Signatur ungültig: JWS: Signatur ungültig', '—'].map((g) => satz('moduleEinlassenFehler').replace('{grund}', g)));
  // Rot-Beweis: ohne die Übersetzung stünde die Kennung im Hinweis.
  assert.match(satz('moduleEinlassenFehler').replace('{grund}', 'jws-signatur-ungueltig'), /jws-signatur-ungueltig/);
});

// Ein geworfener Satz in einer dieser Funktionen wäre wieder Text im Kern: hinter dem Fehler steht nur eine Kennung.
test('[Kern-Texte·Kennung ohne Satz] die übrigen internen Meldungen im Kern sind Kennungen, kein Satz', () => {
  const { V } = ladeKern();
  const koerper = [V.crossSektorAnmelden, V.situationFeldExportAnmelden, V.setzeSitzungsAkteur, V.codeListeAnmelden,
    V.subDepotBlackboxExportieren, V.antwortAufTemplateErzeugen, V.shlUriBauen];
  for (const f of koerper) {
    assert.equal(typeof f, 'function');
    const saetze = [...f.toString().matchAll(/new (?:Type)?Error\(\s*(['"`])((?:(?!\1).)*)\1/g)].map((m) => m[2]).filter((t) => / /.test(t));
    assert.deepEqual(saetze, [], f.name);
  }
  const konsoleIn = (text) => [...text.matchAll(/console\.(?:error|warn)\(\s*(['"`])((?:(?!\1)[^\n])*)\1/g)].map((m) => m[2]).filter((t) => /[A-ZÄÖÜa-zäöü]+ [a-zäöü]+/.test(t));
  assert.deepEqual(konsoleIn(KERN), [], 'kein Satz in einer Konsolenmeldung des Kerns');
  const inKonsole = (t) => konsoleIn(t).length > 0;
  assert.deepEqual(quelldateienMit(sourceTexts(), inKonsole), []);
  assert.deepEqual(quelldateienMit(textsWithPlanted('crypto/health-link.js', "const added = (console) => console.warn('Das ging nicht');"), inKonsole), ['crypto/health-link.js']);
});

// „Sub-Depot nicht gefunden“ steht noch in einer Funktion, deren Meldung keine Anzeige zeigt (Vertrauen öffnen).
test('[Kern-Texte·Kern] keiner der umgezogenen Sätze steht noch im Kern oder in einer Quelldatei', () => {
  const teile = [];
  const kern = KERN.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
  const name = (k) => k === 'importVorlageListeOhneKennung';
  // Ein Name wie „Kontakt“ kommt im Kern auch sonst vor: geprüft wird der Import der alten Fassung selbst.
  const V = ladeKern().V;
  const imImport = V._b16Felder.toString() + V._templateCodeListenUebersetzen.toString();
  for (const k of SCHLUESSEL_ALTFASSUNG.filter(name)) assert.ok(!imImport.includes("'" + satz(k)), k + ' steht noch als Zeichenkette im Import');
  for (const k of SCHLUESSEL_DIALOG.concat(SCHLUESSEL_ABWEISUNG, SCHLUESSEL_ALTFASSUNG).filter((s) => !name(s))) for (const teil of satz(k).split(/\{[a-z]+\}/).filter((t) => t.length > 12)) {
    assert.ok(!kern.includes(teil), k + ': „' + teil + '“ steht noch im Kern');
    teile.push(teil);
  }
  const traegtSatz = (t) => teile.some((teil) => t.includes(teil));
  assert.deepEqual(quelldateienMit(sourceTexts(), traegtSatz), []);
  assert.deepEqual(quelldateienMit(textsWithPlanted('crypto/health-link.js', 'const added = ' + JSON.stringify(teile[0]) + ';'), traegtSatz), ['crypto/health-link.js']);
});
