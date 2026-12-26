'use strict';
/* Depots of every schema stage from 19 on, for the comparison of the upgrade chain before and after its names moved into the module
   altbestand-stufen (24.12.2026, U2-ADR-108). Every area and field name the chain knew by itself is filled here, each with several shapes of a value,
   and with the target free or taken. All entries are invented. The names are written out on purpose: they must not follow the module. */
const TEXT = {
  gesundheit: { impfungen: 'Tetanus 2022', implantate: 'Knie links', hauptpflegeperson: 'Ida Beispiel', facharzt_1: 'Dr. Herz', facharzt_2: 'Dr. Ohr, Nordtal', facharzt_3: 'Dr. Auge',
    allergien: 'Pollen, Nüsse', medikamente: 'Mittel A 5 mg', krankheiten: 'Asthma', voroperationen: 'Knie 2001', familienanamnese: 'Vater: Herz', kv_art: 'Kasse Nord' },
  vorsorge: { erben: 'Mia Beispiel', vollmacht_person: 'Eva Beispiel', vollmachtsTyp: 'notariell', vollmacht_ort: 'Ordner 3', vollmachtsGrundlage: ['bank', 'general'],
    gesundheitsvollmacht_person: 'Jan Beispiel', gesundheitsvollmacht_ort: 'Schublade', testament_vorhanden: 'ja', testament_ort: 'Notariat' },
  mobilitaet: { auto1: 'Kleinwagen NT-AB 1', auto1_ausweis: 'Handschuhfach', auto2: 'Kombi', auto2_leasing: 'Leasing Nord', kfz_versicherung: 'Versicherung Süd',
    botschaft: 'Botschaft in Beispielstadt', fuehrerschein: 'B, Handschuhfach', fuehrerschein_ort: 'Geldbörse' },
  finanzen: { kreditkarte1: 'Karte eins', kreditkarte2: 'Karte zwei', nachlass_vermoegen: 'Bild im Flur', konto_haupt_bank: 'Bank Nordtal', konto_haupt_iban: 'DE02 1234',
    dt_rentenversicherungsnr: '12 345678 A 123', bav_rentenbeginn: 'mit 67' },
  persoenliches: { brief_1: 'Liebe Mia', brief_2: 'Lieber Jan', brief_3: 'An alle', abhaengige_personen: 'Tante Eva, Nordtal' },
  identitaet: { vorname: 'Maria', strasse: 'Bachstraße 7a', plz_ort: '12345 Nordtal', tier_name: 'Minka', tier_betreuung: 'Nachbarin', tier_tierarzt: 'Dr. Hund', tier_futter: 'trocken', tier_sonstiges: 'scheu', heirat_namenswahl: 'Ehename Beispiel', steuerklasse: 'IV' },
  wohnen: { zw_strasse: 'Seeweg 1', zw_plz_ort: '12345 Nordtal', zw_typ: 'miete', zw_vermieter: 'Haus GmbH', zw_vermieter_tel: '030 123, haus@example.org', zw_miete: '500', zw_kaution: '1000',
    zw_mietvertrag_ort: 'Ordner 4', zw_wohnsituation_bem: 'nur im Sommer', zw_unbekannt: 'fremd', vermieter_tel: '030 456 miete@example.org' },
  verwaltung: { wohnungsschluessel_ort: 'bei Jan', ki_grundentscheidung: 'erlaubnis', ki_zweck: 'Fragen der Familie', ki_berechtigte: 'Familie',
    ki_berechtigte_personen: 'Eva Beispiel', ki_raum: 'nur zu Hause', ki_datenarten: 'Briefe', ki_befristung: 'befristet', ki_befristung_jahre: '5', ki_befristung_zeitpunkt: '2030-05-01',
    ki_verhaltensgrenze: 'keine Werbung', ki_nachlassverwaltung: 'ja', ki_nachlassverwalter: 'Jan Beispiel', ki_verhalten_ton: 'sachlich', ks_wasser_liter: '20 Liter', bundid_status: 'hoch' },
  'meine-menschen': { schutzbefohlene: 'Neffe Tom' },
  sozialversicherung: { pflegekasse: 'Pflegekasse Nord', pflegedienst_kontakt: 'Dienst Süd', gdb_merkmale: 'G, aG, Eigenes', pflegegeld: 'Pflegegeld, monatlich' },
  krisenvorsorge: { ks_wasser_haltbar: 'alle 6 Monate', ks_lebensmittel_haltbar: '2026-12-01' },
  bildung: { schulabschluss: 'Abitur', studium: 'Physik, Diplom', ausbildung: 'Industriekauffrau, 1990', ausbildung_beruf: 'Kauffrau', ausbildung_betrieb: 'IHK', ausbildung_jahr: '1990' },
};
const SITUATION = { heirat_ehevertrag: 'kein Ehevertrag', heirat_ehevertrag_vorhanden: 'ja', heirat_ehevertrag_ort: 'Ordner 5', heirat_name: 'gemeinsamer Ehename' };
/* The targets, taken before the chain runs. */
const TAKEN = {
  gesundheit: { fachaerzte: [{ id: 'f1', arzt: { ref: 'p1', override: '' }, fach: 'Herz' }] }, vorsorge: { vollmachten: [{ id: 'v1', art: 'bank', bevollmaechtigter: 'Nora Beispiel' }] },
  mobilitaet: { fahrzeuge: [{ id: 'w1', bezeichnung: 'Roller' }] }, finanzen: { kreditkarten: [{ id: 'k1', karte: 'Karte drei' }], konten: [{ id: 'k2', bank: 'Bank Süd' }, { id: 'k3', bank: '' }] },
  persoenliches: { persoenliche_briefe: [{ id: 'b1', text: 'Schon da' }] }, identitaet: { haustiere: [{ id: 't1', name: 'Rex' }] },
  wohnen: { weitere_wohnungen: [{ id: 'z1', strasse: 'Bergweg 2', vermieter_tel: '040 1 berg@example.org' }, { id: 'z2', vermieter_tel: 'x', vermieter_email: 'da@example.org' }], vermieter_email: 'schon@example.org' },
  verwaltung: {}, 'meine-menschen': { kinder: [{ id: 'c1', kind: { ref: 'p1' }, kind_beziehung: 'kind' }, { id: 'c2', kind: 'Tom', person: 'Tim', kind_beziehung: 'x', art: 'pflege' }] },
  sozialversicherung: { pflegedienst: { ref: 'p1', override: '' }, rentenversicherungsnummer: '99 999999 Z 999' }, krisenvorsorge: { ks_wasser_haltbar_frueher: 'alt', ks_nachbar: { ref: 'p1' } }, bildung: { schulabschluss_frueher: 'alt' },
};
/* Lists the stages fill which TAKEN does not hold. */
const MORE_TARGETS = { vorsorge: ['vorsorge_instrumente', 'erben'], gesundheit: ['voroperationen'], verwaltung: ['bundid_status'], krisenvorsorge: ['ks_wasser_liter'] };
/* The shapes: how each text above is stored. */
const SHAPES = {
  text: (t) => t,
  empty: () => '',
  spaces: () => '   ',
  nothing: () => null,
  coded: (t) => ({ anzeigeName: t, system: 'http://example.org/s', code: 'C1' }),
  reference: () => ({ ref: 'p1', override: '' }),
  named: (t) => ({ ref: '', override: t }),
  emptyReference: () => ({ ref: '', override: '' }),
  list: (t) => [t],
  rows: (t) => [{ id: 'r1', text: t }],
  emptyList: () => [],
  number: () => 7,
  flag: () => true,
};
const copy = (x) => JSON.parse(JSON.stringify(x));
const mapped = (fields, shape) => Object.fromEntries(Object.entries(fields).map(([k, t]) => [k, shape(t)]));
/* The two modules of Vivodepot whose old copy leaves a depot, as the table names them. */
const REPLACED = require('../../../tools/inhalt-module/altbestand-stufen-inhalt-modul.json').eintraege.modulAbgeloest;
const each = (object, change) => Object.fromEntries(Object.entries(object).map(([k, v]) => [k, change(v, k)]));
/* The stamps of a field as the app writes them: a list, the oldest first; their times differ from field to field and overlap between the fields. */
const stamps = (name) => { const n = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7); return [n, n + 400].map((t, i) => ({ ts: new Date(Date.UTC(2026, 0, 1) + t * 3600000).toISOString(), quelle: i ? 'fremd' : 'selbst', akteur: name })); };
function depot(version, shapeName, { taken = false, area = null, field = null } = {}) {
  const shape = SHAPES[shapeName];
  const areas = {};
  for (const [id, fields] of Object.entries(TEXT)) {
    if (area && id !== area) continue;
    areas[id] = Object.assign(mapped(field ? { [field]: fields[field] } : fields, shape), taken ? copy(TAKEN[id]) : {});
  }
  return {
    schemaVersion: version, sektoren: areas, situationen: area ? {} : { hauskauf: mapped(SITUATION, shape), erbfall: { erb_erbschein: 'vorhanden' } },
    menschen: [{ id: 'p1', name: 'Eva Beispiel', vorname: 'Eva', adresse: 'Seeweg 1, 12345 Nordtal' }], verwalteteDepots: [],
    dokumente: [{ id: 'd1', typ: 'testament', titel: 'Testament 2020' }, { id: 'd2', typ: 'vorsorgevollmacht', sektorId: 'vorsorge', titel: 'Vollmacht' },
      ...['bankvollmacht', 'vorsorgevollmacht', 'testament'].map((typ, i) => ({ id: 'd' + (3 + i), typ, titel: typ, felder: [{ sektorId: 'vorsorge', feldId: 'vorsorge_instrumente' }] }))],
    mappe: [{ id: 'm1', titel: 'Urkunde', anhang: { name: 'urkunde.pdf', daten: 'QUJD' } }],
    urheberschaft: each(areas, (fields, id) => each(fields, (_, k) => stamps(id + '.' + k))),
    sensibelFelder: each(areas, (fields) => Object.fromEntries(Object.keys(fields).map((k, i) => [k, i % 2 === 0]))),
    logikModule: [[REPLACED.idStufe81, 'vivodepot'], [REPLACED.idStufe81, 'eigene'], [REPLACED.id, 'vivodepot'], [REPLACED.id, 'eigene'], ['probe-ablauf', 'vivodepot']]
      .map(([m, herkunft]) => ({ modulTyp: 'logik', id: m, herkunft, titel: m })),
    feldGueltigkeit: { finanzen: { bav_rentenbeginn: taken ? { von: '2030-01-01', bis: '2031-01-01' } : { bis: '2031-01-01' } } },
  };
}
const FIRST = 19;
/* All cases as [name, depot]. Every stage as a start for the shapes that people's files have; every shape at stage 24; every single field by itself. */
function cases(present) {
  const out = [];
  for (let v = FIRST; v <= present; v += 1) for (const [shape, taken] of [['text', false], ['text', true], ['empty', false], ['named', true]]) {
    out.push(['schema ' + v + ' ' + shape + (taken ? ' taken' : ''), depot(v, shape, { taken })]);
  }
  for (const shape of Object.keys(SHAPES)) for (const area of Object.keys(TEXT)) {
    for (const taken of [false, true]) out.push([area + ' ' + shape + (taken ? ' taken' : ''), depot(24, shape, { taken, area })]);
    for (const field of Object.keys(TEXT[area])) out.push([area + '.' + field + ' ' + shape, depot(24, shape, { area, field })]);
  }
  for (const area of Object.keys(TEXT)) for (const wrong of ['ein Text', ['Liste'], 3, null]) {
    const d = depot(24, 'text'); d.sektoren[area] = wrong; out.push(['area ' + area + ' as ' + JSON.stringify(wrong), d]);
  }
  /* The target of a stage holds the wrong type. */
  for (const area of Object.keys(TAKEN)) for (const target of new Set([...Object.keys(TAKEN[area]), ...(MORE_TARGETS[area] || [])])) for (const wrong of ['ein Text', '', 7, true, null, {}, { ref: 'p1' }, ['Text'], [null]]) {
    const d = depot(24, 'text', { area }); d.sektoren[area][target] = wrong; d.urheberschaft[area][target] = 'ein Text'; out.push([area + '.' + target + ' as target is ' + JSON.stringify(wrong), d]);
  }
  for (const wrong of ['ein Text', {}, null]) for (const key of ['institutionen', 'dokumente', 'urheberschaft', 'sensibelFelder', 'feldGueltigkeit', 'logikModule', 'menschen', 'situationen']) {
    const d = depot(24, 'text'); d[key] = wrong; out.push([key + ' is ' + JSON.stringify(wrong), d]);
  }
  /* The same number of the pension insurance, written in another way, and a different one. */
  for (const version of [24, 40, 62]) for (const number of ['12345678A123', ' 12 345678 a 123 ', '12 345678 A 124', '', 7]) {
    const d = depot(version, 'text'); d.sektoren.sozialversicherung.rentenversicherungsnummer = number; out.push(['pension number ' + JSON.stringify(number) + ' at ' + version, d]);
  }
  /* A row for the use of AI is there already: with the same, with other and without values, with and without a note, with stamps of its own. */
  for (const version of [24, 39]) for (const [what, row] of Object.entries({
    same: { ki_zweck: TEXT.verwaltung.ki_zweck }, other: { ki_zweck: 'Forschung', ki_raum: 'überall' }, note: { ki_zweck: 'Forschung', zusatz: 'eigene Notiz' }, empty: {}, blank: { ki_zweck: '' },
  })) for (const shape of ['text', 'list', 'named']) {
    const d = depot(version, shape); d.sektoren.vorsorge.vorsorge_instrumente = [{ id: 'i1', typ: 'testament' }, { id: 'i2', typ: 'ki-verfuegung', ...row }];
    d.urheberschaft.vorsorge.vorsorge_instrumente = stamps('rows'); out.push(['row for AI ' + what + ' ' + shape + ' at ' + version, d]);
  }
  /* The two fields for persons held a list of references; the row holds none, the same and other persons. */
  for (const version of [24, 39]) for (const [what, row] of Object.entries({ none: null, same: [{ ref: 'p1', override: '' }, { ref: '', override: 'Eva Beispiel' }], other: [{ ref: '', override: 'Kim Beispiel' }] })) {
    const d = depot(version, 'text'), persons = [{ ref: 'p1', override: '' }, { ref: '', override: 'Eva Beispiel' }];
    Object.assign(d.sektoren.verwaltung, { ki_berechtigte_personen: persons, ki_nachlassverwalter: persons });
    if (row) d.sektoren.vorsorge.vorsorge_instrumente = [{ id: 'i2', typ: 'ki-verfuegung', ki_berechtigte_personen: row, ki_nachlassverwalter: row }];
    out.push(['persons for AI ' + what + ' at ' + version, d]);
  }
  /* Marks in the form of a list or an object, as a file changed by hand may hold them. */
  for (const version of [24, 39, 80]) {
    const d = depot(version, 'text'); d.urheberschaft = each(d.sektoren, (fields) => each(fields, () => ({ von: 'p1' }))); d.sensibelFelder = each(d.sektoren, (fields) => Object.keys(fields)); out.push(['marks of another form at ' + version, d]);
  }
  for (const s of require('../migrations-stufen.js').STUFEN) if (typeof s.baue === 'function') out.push(['step fixture ' + s.nach + ' ' + s.was, s.baue()]);
  out.push(['reference depot 19', require('../referenzdepot-schema19.js').baueDepotSchema19()]);
  return out.map(([name, d]) => [name, copy(d)]);
}
module.exports = { TEXT, TAKEN, SITUATION, SHAPES, depot, cases };
