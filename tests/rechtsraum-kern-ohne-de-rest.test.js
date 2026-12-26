'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Kern raus: Rechtsraum (19.12.2026: alles raus aus dem Kern, nichts kommt wieder hinein)
   ────────────────────────────────────────────────────────────────────────
   Was nach dem Prüfziffer-Umzug noch deutsch im Kern stand, kommt jetzt aus dem Rechtsraum-Modul der Zusammenstellung:
   · die Bindung der IBAN-Meldung an ihr Feld (`kennungsformen.*.melden`, Verfahren `iso13616`: dieselbe Prüfung wie zuvor im Kern,
     Länge je Ländercode und Prüfsumme; der allgemeine Baustein `iso7064-rein` kann die Zeichen dafür auch `umstellen`);
   · die Anschriftregel (`regeln.anschrift`, je ein Muster mit zwei Gruppen; U2-ADR-467: nur Vorschlag);
   · die Umbenennung von Stellen im Signatursatz (`regeln.stellenHeute`);
   · die Form der Versichertennummer in ISiK, KBV-PKA und im FHIR-Einlesen (aus `melden.muster` der Art `kvnr`);
   · die Sperre des Depots gegen den Ab-Werk-Rechtsraum in `rechtsraumRegeln` (jeder Ab-Werk-Code, nicht fest „DE“, U2-ADR-504 § 3).
   · die bekannten Instrument-Typen (die Dokumenttypen des Produkts aus seinen Inhalts-Modulen).
   Gehalten wird mit einem erfundenen Rechtsraum `XA` (keine Rechtsaussage): seine Regeln wirken ohne Kern-Änderung, ein Rückfall
   auf Deutschland besteht nicht. Rot-Beweise: eine Regel, die nicht trägt, weist das Modul ab, und der Kern nennt die entfernten
   deutschen Stellen nicht mehr. Selbst-Einlass (22.12.2026): dieselben Regeln in einem Modul aus dem Depot bleiben ohne
   Wirkung, mit fremdem und mit dem Ab-Werk-Code; Rot-Beweis an einer Kern-Kopie, deren Auflösung das Depot mitliest.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern, HTML_PATH } = require('./load-kern.js');

const IBAN_VERFAHREN = Object.freeze({ verfahren: 'iso7064-rein', modulus: 97, radix: 10, buchstaben: 'ab-10', umstellen: 4 });
function modulXA(regeln, formen) {
  return {
    modulTyp: 'rechtsraum', rechtsraum: 'XA', moduleVersion: 1, typen: { 'enduring-power-of-attorney': { katalogVersion: 1 } },
    regeln: Object.assign({
      anschrift: { plzOrt: '^(\\d{4})\\s+(\\D.*)$' },
      stellenHeute: { ABC: 'XYZ' },
    }, regeln || {}),
    kennungsformen: Object.assign({
      'xa-konto': { muster: '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$', entfernen: ' ', pruefziffer: { verfahren: 'iso13616' },
        melden: { felder: ['finance.accounts.iban'], art: 'xa-konto' } },
    }, formen || {}),
  };
}
// Die Beispiel-IBAN aus ISO 13616 / ECBS (öffentlich, kein Konto einer Person).
const IBAN_GUT = 'GB82WEST12345698765432';

test('[Rechtsraum·IBAN] iso7064-rein mit `umstellen` trägt die IBAN, jede andere letzte Ziffer nicht', () => {
  const { V } = ladeKern();
  assert.equal(V.pruefzifferStimmt(IBAN_VERFAHREN, IBAN_GUT), true);
  for (let d = 0; d <= 9; d++) {
    const w = IBAN_GUT.slice(0, -1) + d;
    if (w !== IBAN_GUT) assert.equal(V.pruefzifferStimmt(IBAN_VERFAHREN, w), false, w);
  }
  const ohne = Object.assign({}, IBAN_VERFAHREN); delete ohne.umstellen;
  assert.equal(V.pruefzifferStimmt(ohne, IBAN_GUT), false, 'ohne Umstellen rechnet der Baustein anders');
  // iso13616 prüft dazu die Länge je Ländercode, wie die frühere Kern-Prüfung (_ibanPlausibel)
  assert.equal(V.pruefzifferStimmt({ verfahren: 'iso13616' }, IBAN_GUT), true);
  assert.equal(V.pruefzifferStimmt({ verfahren: 'iso13616' }, 'GB82WEST1234569876543'), false, 'eine Stelle zu kurz für GB');
  for (const w of [IBAN_GUT, 'GB82WEST12345698765431', 'DE89370400440532013000', 'DE89370400440532013001', 'XX00AAAA1111222233'])
    assert.equal(V.pruefzifferStimmt({ verfahren: 'iso13616' }, w), V._ibanPlausibel(w), w);
});

test('[Rechtsraum·Ortszeile] die Reihenfolge von Postleitzahl und Ort nennt die Regel mit benannten Gruppen; ohne sie bleibt die des Moduls', () => {
  const line = (rule) => { const { V } = ladeKern({ rechtsraumModule: [modulXA({ anschrift: { plzOrt: rule } })] });
    const address = V.anschriftFuerAusgabe({ postalCode: '1010', city: 'Wien' });
    return [V.FORMAT_KERNEL.townLine('1010', 'Wien'), address.plzOrt]; };
  assert.deepEqual(line('^(?<town>\\D+?)\\s+(?<postcode>\\d{4})$'), ['Wien 1010', 'Wien 1010'], 'Ort zuerst, ohne Änderung am Kern');
  assert.deepEqual(line('^(?<postcode>\\d{4})\\s+(?<town>\\D.*)$'), ['1010 Wien', '1010 Wien']);
  assert.deepEqual(line('^(\\d{4})\\s+(\\D.*)$'), ['1010 Wien', '1010 Wien'], 'Rot-Beweis: ohne benannte Gruppen wie bisher');
});

test('[Rechtsraum·Straßenzeile] Reihenfolge und Trennzeichen von Straße und Hausnummer kommen aus dem Modul, in jeder Ausgabe gleich; ohne Angabe wie bisher', () => {
  const NUMBER_FIRST = '^(?<number>\\d+)\\s+(?<street>\\D.*)$', NUMBER_LAST = '^(?<street>\\D+?),\\s*(?<number>\\d+)$', UNNAMED = '^(\\D+)\\s+(\\d+)$';
  const lines = (address, street) => {
    const { V } = ladeKern(address ? { rechtsraumModule: [modulXA({ anschrift: address })] } : {});
    const depot = V.leeresDepot(), parts = { street, houseNumber: '12', postalCode: '1010', city: 'Wien' };
    depot.sektoren.identity = Object.assign(depot.sektoren.identity || {}, { nameFamily: 'Muster', nameGiven: 'Mara' }, parts);
    depot.menschen = [{ id: 'p1', name: 'Berta Beispiel', nameFamily: 'Beispiel', nameGiven: 'Berta', ...parts }];
    V.setData(depot);
    const [vcard, people] = ['vcard-identitaet', 'vcard-menschen'].map((id) => { const out = V.EXPORT_FORMAT_BY_ID[id].baue({}); return typeof out === 'string' ? out : out.inhalt; });
    const patient = V.fhirIpsBundle(new Date('2026-10-01T10:00:00Z')).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
    return { sheet: V.anschriftFuerAusgabe(parts).strasseNr, own: V.anschriftFuerAusgabe('identity', depot).strasseNr, vcard: /^ADR[^:]*:;;((?:\\.|[^;])*);/m.exec(vcard)[1],
      people: /^ADR[^:]*:;;((?:\\.|[^;])*);/m.exec(people)[1], fhir: patient.address[0].line.join('|') };
  };
  const every = (line, inCard) => ({ sheet: line, own: line, vcard: inCard || line, people: inCard || line, fhir: line });
  assert.deepEqual(lines({ strasseNr: NUMBER_FIRST }, 'High Street'), every('12 High Street'));
  assert.deepEqual(lines({ strasseNr: NUMBER_LAST, strasseNrTrennzeichen: ', ' }, 'Calle Mayor'), every('Calle Mayor, 12', 'Calle Mayor\\, 12'));
  assert.deepEqual(lines({ strasseNr: UNNAMED }, 'Lindenweg'), every('Lindenweg 12'), 'Rot-Beweis: ohne benannte Gruppen und ohne Trennzeichen wie bisher');
  assert.deepEqual(lines(null, 'Lindenweg'), every('Lindenweg 12'), 'der Rechtsraum ab Werk');
});

test('[Rechtsraum·Straßenzeile·Grenzen] ein Teil allein trägt kein Trennzeichen; eine Zeile, die jemand so geschrieben hat, bleibt; ein Trennzeichen aus Buchstaben weist das Modul ab', () => {
  const rule = { strasseNr: '^(?<number>\\d+)\\s+(?<street>\\D.*)$', strasseNrTrennzeichen: ', ' };
  const { V } = ladeKern({ rechtsraumModule: [modulXA({ anschrift: rule })] });
  assert.equal(V.anschriftFuerAusgabe({ street: 'High Street' }).strasseNr, 'High Street');
  assert.equal(V.anschriftFuerAusgabe({ adresse: 'High Street 12, London' }).zeile, 'High Street 12, London');
  for (const sign of ['', 'Nr.', '12', '\n', ', , ', 5]) assert.equal(V.validateRechtsraumModul(modulXA({ anschrift: { ...rule, strasseNrTrennzeichen: sign } })), 'regeln', String(sign));
  assert.notEqual(V.validateRechtsraumModul(modulXA({ anschrift: rule })), 'regeln');
});

test('[Rechtsraum·Modul] die Regeln von XA wirken ohne Kern-Änderung, ohne Rückfall auf Deutschland', () => {
  const { V } = ladeKern({ rechtsraumModule: [modulXA()] });
  assert.equal(V.validateRechtsraumModul(modulXA()), '');
  // Bekannte Typen: die Dokumenttypen des Produkts, auch wenn XA zu einem keinen Inhalt trägt; ein anderer bleibt unbekannt
  assert.equal(V._rechtsraumTypBekannt('enduring-power-of-attorney'), true);
  assert.equal(V._rechtsraumTypBekannt('will'), true);
  assert.equal(V._rechtsraumTypBekannt('fremder-typ'), false);
  // IBAN-Meldung aus dem Modul, mit dessen Art
  assert.equal(V.pruefzifferArtFuer('finance', 'accounts', 'iban'), 'xa-konto');
  assert.equal(V.pruefzifferHinweis('finance', 'accounts', IBAN_GUT, 'iban'), null);
  assert.deepEqual(V.pruefzifferHinweis('finance', 'accounts', 'GB82WEST12345698765431', 'iban'), { art: 'xa-konto', wert: 'GB82WEST12345698765431' });
  // Anschrift: vier Ziffern; eine fünfstellige Postleitzahl ist in XA keine
  assert.deepEqual(V._anschriftTeileNachRegel('', '1010 Wien'), { postalCode: '1010', city: 'Wien' });
  assert.deepEqual(V._anschriftTeileNachRegel('', '10115 Berlin'), {});
  assert.deepEqual(V._anschriftTeileNachRegel('Ringstraße 3', ''), {}, 'XA nennt keine Straßenregel: kein Vorschlag');
  // Stellen: nur die Umbenennung aus dem Modul
  assert.match(V.signaturStelleName('Amt für Proben (ABC)'), /XYZ/);
  assert.equal(V.signaturStelleName('Bundesministerium der Justiz (BMJ)'), 'Bundesministerium der Justiz (BMJ)');
});

test('[Rechtsraum·Modul·Rot-Beweis] eine Regel, die nicht trägt, weist das ganze Modul ab', () => {
  const { V } = ladeKern();
  const regelnFalsch = [
    { anschrift: { plzOrt: '^(\\d{4})\\s+\\D.*$' } },          // nur eine Gruppe
    { anschrift: { plzOrt: '^(\\d{4})(\\s+)(\\D.*)$' } },       // drei Gruppen
    { anschrift: { plzOrt: '(' } },
    { anschrift: { ort: '^(a)(b)$' } },
    { anschrift: {} },
    { stellenHeute: { 'A B': 'X' } },
    { stellenHeute: { ABC: '' } },
    { stellenHeute: ['ABC'] },
  ];
  for (const r of regelnFalsch) assert.equal(V.validateRechtsraumModul(modulXA(r)), 'regeln', JSON.stringify(r));
  assert.equal(V.validateRechtsraumModul(modulXA(null, { 'xa-konto': { muster: '^[A-Z]{2}$', pruefziffer: { verfahren: 'iso13616', modulus: 97 } } })),
    'kennungsformen', 'iso13616 trägt keine Parameter');
  for (const u of [0, 9, '4']) {
    const m = modulXA(null, { 'xa-konto': { muster: '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$', pruefziffer: Object.assign({}, IBAN_VERFAHREN, { umstellen: u }) } });
    assert.equal(V.validateRechtsraumModul(m), 'kennungsformen', 'umstellen ' + JSON.stringify(u));
  }
});

test('[Rechtsraum·Kern] der Kern nennt die entfernten deutschen Stellen nicht mehr', () => {
  const kern = fs.readFileSync(HTML_PATH, 'utf8');
  assert.equal(/\[A-Z\]\[0-9\]\{9\}/.test(kern), false, 'keine feste Form der Versichertennummer im Kern');
  for (const [was, muster] of [['Feldpfad der IBAN', /'finance\.accounts\.iban'/], ['fünfstellige Postleitzahl', /\\d\{5\}\)\\*s/], ['umbenannte Stelle', /BMJ: '/],
    ['Typliste', /_RECHTSRAUM_TYP_SCHLUESSEL/]]) assert.equal(muster.test(kern), false, 'nicht mehr im Kern: ' + was);
  const regelnFn = /function rechtsraumRegeln\(rechtsraumRoh\) \{[\s\S]*?\n\}/.exec(kern);
  assert.ok(regelnFn, 'rechtsraumRegeln gefunden');
  assert.equal(/'DE'/.test(regelnFn[0]), false, 'rechtsraumRegeln kennt keinen festen Rechtsraum');
  const studio = fs.readFileSync(path.join(path.dirname(HTML_PATH), 'vivodepot-studio.html'), 'utf8');
  // Im Studio ist kein Code reserviert (leere Ab-Werk-Saat): die Meldung dazu entfällt.
  assert.equal(/Rechtsraum[^']*ist reserviert/.test(studio), false, 'das Studio nennt keinen reservierten Rechtsraum');
});

/* ── Selbst-Einlass: ein Modul aus dem Depot ändert an diesen Regeln nichts ──
   Das Modul liegt direkt in `data.rechtsraumModule`, wie in einer manipulierten Datei (am Einlass vorbei). Es trägt alles, was wirken
   könnte: Anschrift, Stellen, Bindungen für IBAN und Versichertennummer, dazu ein eigenes Datumsformat. */
function modulFremd(code) {
  return {
    modulTyp: 'rechtsraum', rechtsraum: code, moduleVersion: 1, typen: { 'enduring-power-of-attorney': { katalogVersion: 1 }, 'fremder-typ': { katalogVersion: 1 } },
    regeln: { datumsformat: 'MM/TT/JJJJ', dezimaltrenner: '.', tausendertrenner: "'",
      anschrift: { plzOrt: '^(\\d{4})\\s+(\\D.*)$', strasseNr: '^(\\D+)#(\\d+)$' }, stellenHeute: { BMJ: 'FREMD', ABC: 'FREMD' } },
    kennungsformen: {
      'fremd-konto': { muster: '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$', entfernen: ' ', pruefziffer: { verfahren: 'iso7064-rein', modulus: 97, radix: 10, buchstaben: 'ab-10' },
        melden: { felder: ['finance.accounts.iban'], art: 'fremd-konto' } },
      'fremd-kvnr': { muster: '^[A-Z][0-9]{9}$', entfernen: ' ', pruefziffer: { verfahren: 'iso7064-rein', modulus: 97, radix: 10, buchstaben: 'ab-10' },
        melden: { felder: ['health.insuranceNumber'], art: 'fremd-kvnr' } },
    },
  };
}
function sagtDerKern(opts, modul) {
  const { V } = ladeKern(opts);
  const d = V.leeresDepot();
  if (modul) { d.rechtsraumModule = [modul]; d.rechtsraum = modul.rechtsraum; }
  V.setData(d);
  V._rechtsraumModuleAusDepotAnmelden();
  return JSON.parse(JSON.stringify({
    anschrift: [['Hauptstraße 12a', '10115 Berlin'], ['Ring#3', '1010 Wien']].map(([s, o]) => V._anschriftTeileNachRegel(s, o)),
    stellen: ['Bundesministerium der Justiz (BMJ)', 'Amt für Proben (ABC)'].map((b) => V.signaturStelleName(b)),
    art: [V.pruefzifferArtFuer('finance', 'accounts', 'iban'), V.pruefzifferArtFuer('health', 'insuranceNumber')],
    iban: [IBAN_GUT, 'GB82WEST12345698765431'].map((w) => V.pruefzifferHinweis('finance', 'accounts', w, 'iban')),
    kvnr: ['A123456780', 'A123456781', 'A123456782'].map((w) => V.pruefzifferHinweis('health', 'insuranceNumber', w)),
    typen: ['will', 'fremder-typ'].map((t) => V._rechtsraumTypBekannt(t)),
    regelnAbWerk: V.rechtsraumRegeln('DE'),
  }));
}
const FAELLE_FREMD = [['anderer Code', 'XA'], ['derselbe Code wie ab Werk', 'DE']];

test('[Rechtsraum·Selbst-Einlass] ein Modul aus dem Depot ändert Anschrift, Stellen, IBAN- und KVNR-Bindung und bekannte Typen nicht', () => {
  const { V } = ladeKern();
  assert.ok(Object.keys(V._rechtsraumAbWerkRegistrySeed()).includes('DE'), 'Vorbedingung: DE steckt ab Werk');
  const ohne = sagtDerKern();
  assert.deepEqual(ohne.typen, [true, false], 'Vorbedingung: der Typ ab Werk ist bekannt, der fremde nicht');
  assert.ok(ohne.art.every(Boolean), 'Vorbedingung: beide Felder melden eine Prüfziffer');
  assert.ok(ohne.iban.some(Boolean) && ohne.kvnr.some(Boolean), 'Vorbedingung: beide Meldungen kommen vor');
  for (const [was, code] of FAELLE_FREMD) {
    assert.equal(V.validateRechtsraumModul(modulFremd(code)), '', was + ': Vorbedingung, das Modul ist gültig und scheitert nicht an der Form');
    assert.deepEqual(sagtDerKern({}, modulFremd(code)), ohne, was);
  }
});

test('[Rechtsraum·Selbst-Einlass·Rot-Beweis] liest die Auflösung auch das Depot, wirkt das fremde Modul in beiden Fällen', () => {
  let kern = fs.readFileSync(HTML_PATH, 'utf8');
  const ersetze = (alt, neu) => { assert.equal(kern.split(alt).length, 2, 'Stelle steht genau einmal im Kern: ' + alt); kern = kern.replace(alt, () => neu); };
  // 1. das Modul der Zusammenstellung: zuerst aus dem Depot; 2. die Melde-Tabelle aus genau diesem Modul;
  // 3. die Formatregeln: ohne Reservierung des Ab-Werk-Codes, das Depot zuerst.
  ersetze('  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {\n    if (!validateRechtsraumModul(modul) && rechtsraumKennung(modul.rechtsraum) === rr) return modul;',
    '  try { for (const modul of (data.rechtsraumModule || [])) if (!validateRechtsraumModul(modul)) return modul; } catch (_) { /* vor dem Depot */ }\n'
    + '  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {\n    if (!validateRechtsraumModul(modul) && rechtsraumKennung(modul.rechtsraum) === rr) return modul;');
  ersetze('tpl = modul ? _RECHTSRAUM_LISTEN_AB_WERK[rechtsraumCodeNormalisieren(modul.rechtsraum)] : null;', 'tpl = modul ? _rechtsraumListenUebersetzen(modul) : null;');
  ersetze('  if (!_rechtsraumCodeAbWerk(rr)) {   // R1', '  if (true) {   // R1');
  ersetze("_depotModuleWirksam(data.rechtsraumModule, 'rechtsraumModule') : [];\n      for (const m of liste) kandidaten.push(m);",
    "_depotModuleWirksam(data.rechtsraumModule, 'rechtsraumModule') : [];\n      for (const m of liste) kandidaten.unshift(m);");
  // 4. die bekannten Typen: auch aus dem Depot
  ersetze('function _rechtsraumTypBekannt(typ) { return _RECHTSRAUM_TYPEN.indexOf(typ) >= 0; }', 'function _rechtsraumTypBekannt(typ) { let fremd = []; try { fremd = data.rechtsraumModule || []; } catch (_) { /* vor dem Depot */ }\n  return _RECHTSRAUM_TYPEN.indexOf(typ) >= 0 || fremd.some((m) => !!m && !!m.typen && Object.prototype.hasOwnProperty.call(m.typen, typ)); }');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-rr-selbst-'));
  try {
    const opts = { htmlPfad: path.join(ordner, 'vivodepot.html'), backen: true };
    fs.writeFileSync(opts.htmlPfad, kern);
    const ohne = sagtDerKern();
    for (const [was, code] of FAELLE_FREMD) {
      const mit = sagtDerKern(opts, modulFremd(code));
      for (const k of ['anschrift', 'stellen', 'art', 'iban', 'kvnr', 'typen']) assert.notDeepEqual(mit[k], ohne[k], was + ': ' + k + ' bliebe unbemerkt');
      assert.deepEqual(mit.art, ['fremd-konto', 'fremd-kvnr'], was);
      if (code === 'DE') assert.notDeepEqual(mit.regelnAbWerk, ohne.regelnAbWerk, was + ': rechtsraumRegeln bliebe unbemerkt');
    }
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
