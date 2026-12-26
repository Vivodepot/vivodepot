'use strict';
/* Probe zu tools/zuordnungen-aus-kern.js: die Zuordnungen des Feldregisters entstehen aus den Abbildungstabellen des Kerns.
   (1) Einheitsfälle an erfundenen Tabellen: Kennung aus Bereich und Feld, Fassung je Standard oder je Zeile, FHIR-Zielform,
       Fehler bei unbekannter Kennung oder unbekanntem Standard.
   (2) Zusammenführen: Handzeilen bleiben, eine bestätigte Kernzeile behält ihre Stufe, solange Grad und Fassung gleich sind.
   (3) Drift: bereiche/bezuege.json entspricht dem, was der Kern heute ergibt (ohne das Datum neuer Zeilen). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Z = require('../tools/zuordnungen-aus-kern.js');

const STANDARDS = [
  { datensatz: 'std-a', kernZuordnung: { vokabular: 'A', fassung: '1.0' } },
  { datensatz: 'std-fhir', kernZuordnung: { vokabular: 'F', fassung: '4.0.1', zielForm: 'fhir-ressource' } },
  { datensatz: 'std-je-zeile', kernZuordnung: {} },
];
const KENNUNGEN = new Set(['identity.givenName', 'health.allergies', 'administration.email']);
// Ein Kern mit erfundenen Zuordnungen, je Kennung des Format-Moduls eine Tabelle.
const kernMit = (tabellen) => ({ formatZuordnung: (kennung) => tabellen[kennung] || [] });

test('(1) Kennung, Fassung, Zielform und Begründung aus der Kernzeile', () => {
  const tabellen = {};
  const V = kernMit(tabellen);
  tabellen['vc-identitaet'] = [{ feld: 'givenName', ziel: 'given_name', register: [{ datensatz: 'std-a', ziel: 'given_name', grad: 'exakt' }] }];
  tabellen['fhir-ips'] = [{ sektor: 'health', feld: 'allergies', register: [{ datensatz: 'std-fhir', ziel: 'AllergyIntolerance.code', grad: 'exakt', begruendung: 'B.' }] }];
  tabellen['xoev-verwaltung'] = [{ feld: 'email', register: [{ datensatz: 'std-je-zeile', ziel: 'F1', fassung: '1.6.0', grad: 'eng', name: 'E-Mail', status: 'Entwurf' }, { datensatz: 'std-a', ziel: null }] }];
  const z = Z.kernZeilen({ V, standards: STANDARDS, kennungen: KENNUNGEN, heute: '2026-12-04' });
  assert.strictEqual(z.length, 3);
  const a = z.find((x) => x.kennung === 'identity.givenName');
  assert.deepStrictEqual([a.datensatz, a.ziel, a.vokabular, a.fassung, a.stufe, a.quelle, a.bestaetigtVon, a.datum],
    ['std-a', 'given_name', 'A', '1.0', 'zu-pruefen', 'kern:VC_IDENTITAET_MAPPING', '', '2026-12-04']);
  assert.match(a.begruendung, /VC_IDENTITAET_MAPPING/);
  const f = z.find((x) => x.kennung === 'health.allergies');
  assert.strictEqual(f.ziel, 'AllergyIntolerance#AllergyIntolerance.code');
  assert.strictEqual(f.begruendung, 'B.');
  const v = z.find((x) => x.kennung === 'administration.email');
  assert.deepStrictEqual([v.fassung, v.name, v.status, 'vokabular' in v], ['1.6.0', 'E-Mail', 'Entwurf', false]);
});

test('(1) unbekannte Kennung, unbekannter Standard und fehlende Fassung brechen ab', () => {
  const lauf = (zeile) => () => Z.kernZeilen({ V: kernMit({ 'vc-identitaet': [zeile] }), standards: STANDARDS, kennungen: KENNUNGEN, heute: '2026-12-04' });
  assert.throws(lauf({ feld: 'gibtEsNicht', register: [{ datensatz: 'std-a', ziel: 'x', grad: 'exakt' }] }), /nicht im Feldkatalog/);
  assert.throws(lauf({ feld: 'givenName', register: [{ datensatz: 'std-x', ziel: 'x', grad: 'exakt' }] }), /fehlt in feldregister-standards/);
  assert.throws(lauf({ feld: 'givenName', register: [{ datensatz: 'std-je-zeile', ziel: 'x', grad: 'exakt' }] }), /keine kernZuordnung mit fassung/);
});

/* (1b) Was nicht ins Gerüst gehört, kommt aus den Modulen: die Adresse eines Ziels aus der CURIE und dem Standards-Modul, der
   Freigabestatus eines FIM-Bausteins aus der gepinnten Quelle. Der Kern trägt dafür keine Adresse und kein Statuswort. */
test('(1b) CURIE-Ziel aus dem Standards-Modul, Status aus dem Pin, falsches Präfix bricht ab', () => {
  const ST = [...STANDARDS, { datensatz: 'std-curie', kernZuordnung: { vokabular: 'C', fassung: '3', zielForm: 'curie' }, iri: { praefix: 'c', basis: 'http://c.invalid/o/' } }];
  const tabellen = {};
  const V = kernMit(tabellen);
  tabellen['edci-bildung'] = [{ feld: 'givenName', sektor: 'identity', register: [{ datensatz: 'std-curie', ziel: 'c:Term', grad: 'naeherung' }] }];
  tabellen['xoev-verwaltung'] = [{ feld: 'email', register: [{ datensatz: 'std-je-zeile', ziel: 'F1', fassung: '1.6.0', grad: 'naeherung' }] }];
  const quellen = { quellen: [{ datensatz: 'std-je-zeile', dateien: [{ kennung: 'F1', fassung: '1.6.0', freigabestatus: 'Entwurf' }] }] };
  const z = Z.kernZeilen({ V, standards: ST, kennungen: KENNUNGEN, heute: '2026-12-04', quellen });
  assert.strictEqual(z.find((x) => x.datensatz === 'std-curie').ziel, 'http://c.invalid/o/Term');
  assert.strictEqual(z.find((x) => x.datensatz === 'std-je-zeile').status, 'Entwurf');
  tabellen['edci-bildung'][0].register[0].ziel = 'x:Term';
  assert.throws(() => Z.kernZeilen({ V, standards: ST, kennungen: KENNUNGEN, heute: '2026-12-04', quellen }), /keine CURIE/);
});

test('(2) die Begründung aus bereiche/bezuege.json bleibt, auch bei geändertem Grad; ohne Bestand gilt der Satz des Werkzeugs', () => {
  const alt = { kennung: 'identity.givenName', datensatz: 'std-a', ziel: 'given_name', grad: 'exakt', fassung: '1.0', stufe: 'zu-pruefen', bestaetigtVon: '',
    datum: '2026-11-30', begruendung: 'Redaktioneller Satz.', quelle: 'kern:VC_IDENTITAET_MAPPING' };
  const neu = { ...alt, datum: '2026-12-04', begruendung: 'Der Kern schreibt …' };
  assert.strictEqual(Z.zusammenfuehren([alt], [neu])[0].begruendung, 'Redaktioneller Satz.');
  assert.strictEqual(Z.zusammenfuehren([alt], [{ ...neu, grad: 'eng' }])[0].begruendung, 'Redaktioneller Satz.');
  assert.strictEqual(Z.zusammenfuehren([], [neu])[0].begruendung, 'Der Kern schreibt …');
});

test('(2) Handzeilen bleiben, Bestätigung bleibt bei gleichem Grad, fällt bei geändertem Grad', () => {
  const hand = { kennung: 'identity.givenName', datensatz: 'std-a', ziel: 'h', grad: 'exakt', stufe: 'aufgenommen' };
  const bestaetigt = { kennung: 'identity.givenName', datensatz: 'std-a', ziel: 'given_name', grad: 'exakt', fassung: '1.0', stufe: 'fachlich-bestaetigt',
    bestaetigtVon: 'x', bestaetigtAm: '2026-12-01', datum: '2026-11-30', begruendung: 'alt', quelle: 'kern:VC_IDENTITAET_MAPPING' };
  const neu = { ...bestaetigt, stufe: 'zu-pruefen', bestaetigtVon: '', datum: '2026-12-04', begruendung: 'neu' };
  delete neu.bestaetigtAm;
  const gleich = Z.zusammenfuehren([hand, bestaetigt], [neu, { ...hand, quelle: 'kern:X' }]);
  assert.strictEqual(gleich.length, 2, 'die Kernzeile, die schon von Hand dasteht, entsteht nicht doppelt');
  assert.deepStrictEqual(gleich[0], hand);
  assert.deepStrictEqual([gleich[1].stufe, gleich[1].bestaetigtAm, gleich[1].datum, gleich[1].begruendung], ['fachlich-bestaetigt', '2026-12-01', '2026-11-30', 'alt']);
  const anders = Z.zusammenfuehren([bestaetigt], [{ ...neu, grad: 'eng' }]);
  assert.deepStrictEqual([anders[0].stufe, anders[0].bestaetigtVon, anders[0].grad], ['zu-pruefen', '', 'eng']);
});

test('(3) bereiche/bezuege.json entspricht den Abbildungstabellen des Kerns', () => {
  const { V } = require('./load-kern.js').ladeKern();
  const lesen = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8'));
  const FV = require('../tools/lib/feldkatalog-voll.js');
  const bezuege = FV.bezuegeVoll();   // volle Bezüge (18.12.2026): öffentlicher Teil und Modul der Vorlagenfelder
  const aus = Z.erzeugen({ V, bezuege, standards: lesen('tools/feldregister-standards.json'), katalog: require('../tools/lib/feldkatalog-voll.js').feldkatalogVoll(), heute: '2000-01-01',
    quellen: lesen('bereiche/bezuege-quellen.json') });
  const ohneNeuesDatum = (t) => t.zeilen.map((z) => (z.quelle ? { ...z, datum: '' } : z));
  assert.ok(aus.zeilen.some((z) => z.quelle), 'der Kern ergibt Zuordnungen');
  // Je Teil verglichen; die Reihenfolge in jedem Teil ist die der erzeugten Tabelle.
  const t = FV.bezuegeTeilen(aus);
  assert.deepStrictEqual(ohneNeuesDatum(t.oeffentlich), ohneNeuesDatum(lesen('bereiche/bezuege.json')), 'Drift — node tools/zuordnungen-aus-kern.js');
  const modulDatei = path.join(__dirname, '..', FV.BEZUEGE_MODUL_REL);
  if (fs.existsSync(modulDatei)) assert.deepStrictEqual(ohneNeuesDatum(t.modul), ohneNeuesDatum(lesen(FV.BEZUEGE_MODUL_REL)), 'Drift im Modul — node tools/zuordnungen-aus-kern.js');
});

/* (3b) Am echten Kern: Die Register-Einträge der Tabellen tragen nur Struktur. Begründungssätze stehen in bereiche/bezuege.json,
   der Freigabestatus eines FIM-Bausteins in der gepinnten Quelle, die Adresse eines CURIE-Ziels im Standards-Modul (Gerüst-Wächter,
   Satz-Eimer; Positivliste der https-Adressen). Rot, solange ein Eintrag einen Satz, ein Statuswort oder eine Adresse trägt. */
test('(3b) die Register-Einträge im Kern tragen keine Begründung, kein Statuswort und keine Ziel-Adresse', () => {
  const { V } = require('./load-kern.js').ladeKern();
  const st = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'feldregister-standards.json'), 'utf8')).standards;
  const curie = new Map(st.filter((s) => s.kernZuordnung && s.kernZuordnung.zielForm === 'curie').map((s) => [s.datensatz, s.iri.praefix]));
  assert.ok(curie.size >= 1, 'Positivkontrolle: mindestens ein Standard mit CURIE-Zielen');
  const fehler = [];
  let n = 0;
  for (const t of Z.KERN_TABELLEN) {
    for (const zeile of V.formatZuordnung(t.kennung)) {
      for (const r of zeile.register || []) {
        n += 1;
        const ds = r.datensatz || t.datensatz;
        if ('begruendung' in r) fehler.push(t.konstante + ' ' + zeile.feld + ': begruendung');
        if ('status' in r) fehler.push(t.konstante + ' ' + zeile.feld + ': status');
        if (r.ziel && /^(?:https?|urn):/.test(r.ziel)) fehler.push(t.konstante + ' ' + zeile.feld + ': Ziel-Adresse ' + r.ziel);
        if (curie.has(ds) && r.ziel && !String(r.ziel).startsWith(curie.get(ds) + ':')) fehler.push(t.konstante + ' ' + zeile.feld + ': keine CURIE ' + r.ziel);
      }
    }
  }
  assert.ok(n > 80, 'Positivkontrolle: Register-Einträge gelesen (' + n + ')');
  assert.deepStrictEqual(fehler, []);
});

/* (4) Das Ziel als IRI nach der Form seines Standards (tools/lib/feldregister-iri.js), an erfundenen Formen. */
test('(4) IRI-Form: Vorlage, Abbildung, Pflicht der Abbildung, schon eine IRI, Standard ohne Form', () => {
  const I = require('../tools/lib/feldregister-iri.js');
  const ST = [
    { datensatz: 'v', iri: { praefix: 'v', basis: 'http://v.invalid/ns#', vorlage: 'http://v.invalid/ns#{ziel}', abbildungPflicht: true, abbildung: { FN: 'fn' } } },
    { datensatz: 'f', iri: { praefix: 'f', basis: 'http://f.invalid/', vorlage: 'http://f.invalid/{vor}#{nach}', abbildung: { ProfilA: 'profil-a' } } },
    { datensatz: 'u', iri: { praefix: 'u', basis: 'urn:x:u_1#', vorlage: 'urn:x:u_{fassung}#{ziel}' } },
    { datensatz: 'ohne' },
  ];
  assert.strictEqual(I.zielIri({ datensatz: 'v', ziel: 'FN' }, ST), 'http://v.invalid/ns#fn');
  assert.throws(() => I.zielIri({ datensatz: 'v', ziel: 'TEL' }, ST), /keine Abbildung/);
  assert.strictEqual(I.zielIri({ datensatz: 'f', ziel: 'ProfilA#Res.pfad' }, ST), 'http://f.invalid/profil-a#Res.pfad');
  assert.strictEqual(I.zielIri({ datensatz: 'f', ziel: 'Res#Res.pfad' }, ST), 'http://f.invalid/Res#Res.pfad');
  assert.strictEqual(I.zielIri({ datensatz: 'u', ziel: 'typ/el', fassung: '1' }, ST), 'urn:x:u_1#typ/el');
  assert.strictEqual(I.zielIri({ datensatz: 'ohne', ziel: 'http://schon.invalid/iri' }, ST), 'http://schon.invalid/iri');
  assert.throws(() => I.zielIri({ datensatz: 'ohne', ziel: 'x' }, ST), /keine IRI-Form/);
  assert.deepStrictEqual(I.praefixe(ST), { v: 'http://v.invalid/ns#', f: 'http://f.invalid/', u: 'urn:x:u_1#' });
});

test('(4) jede veröffentlichte Zuordnung des Bestands hat ein IRI-Ziel', () => {
  const I = require('../tools/lib/feldregister-iri.js');
  const st = I.standardsLesen();
  const veroeffentlicht = new Set(st.filter((s) => s.zuordnungenVeroeffentlicht === true).map((s) => s.datensatz));
  const zeilen = require('../tools/lib/feldkatalog-voll.js').bezuegeVoll().zeilen.filter((z) => veroeffentlicht.has(z.datensatz));
  assert.ok(veroeffentlicht.size >= 8 && zeilen.length > 200, 'Positivkontrolle');
  for (const z of zeilen) assert.match(I.zielIri(z, st), I.IST_IRI, z.kennung + ' → ' + z.datensatz);
});

/* (4) Richtung von eng und weit (Befund ENG-WEIT-SKOS-RICHTUNG, 06.12.2026). Der Grad liest wie der SKOS-Bezug, den das Register
   daraus schreibt (tools/lib/feldregister-adressen.js, SKOS_BEZUG): vom Depotfeld zum Ziel. weit = broadMatch, das Ziel ist weiter
   (das Feld ist ein Teil davon); eng = narrowMatch, das Ziel ist enger. Bis 06.12. trugen die Kerntabellen die umgekehrte Lesart.
   Je Tabelle mit eng/weit ein Paar Teil/Ganzes aus dem echten Kern, dazu eine Gegenprobe (Ziel enger), im Kern und in
   bereiche/bezuege.json. Rot-Beweis: derselbe Abgleich an den Graden des alten Stands (eng und weit vertauscht) meldet jedes Paar. */
const RICHTUNG_PAARE = Object.freeze([
  { tabelle: 'fhir-ips', feld: 'houseNumber', kennung: 'identity.houseNumber', datensatz: 'hl7-fhir-r4-basisprofil-de', ziel: 'Patient.address.line', bezug: 'skos:broadMatch' },
  { tabelle: 'fhir-ips', feld: 'secondLastName', kennung: 'identity.secondLastName', datensatz: 'fhir-ips', ziel: 'PatientUvIps#Patient.name.family', bezug: 'skos:broadMatch' },
  { tabelle: 'vcard', feld: 'houseNumber', kennung: 'identity.houseNumber', datensatz: 'vcard-4', ziel: 'ADR', bezug: 'skos:broadMatch' },
  { tabelle: 'vc-identitaet', feld: 'nationality', kennung: 'identity.nationality', datensatz: 'pid-eudi-wallet', ziel: 'nationalities', bezug: 'skos:broadMatch' },
  { tabelle: 'vc-identitaet', feld: 'telephone', kennung: 'identity.telephone', datensatz: 'pid-eudi-wallet', ziel: 'phone_number', bezug: 'skos:narrowMatch' },
  { tabelle: 'xoev-verwaltung', feld: 'protonMailEncryptedEmail', kennung: 'administration.protonMailEncryptedEmail', datensatz: 'fim-baukasten', ziel: 'F00000000071', bezug: 'skos:broadMatch' },
]);

function richtungAbgleich(V, grad = (g) => g) {
  const A = require('../tools/lib/feldregister-adressen.js');
  const fehler = [];
  for (const p of RICHTUNG_PAARE) {
    const zeile = V.formatZuordnung(p.tabelle).find((z) => z.feld === p.feld && (z.register || []).some((r) => r.ziel === p.ziel));
    if (!zeile) { fehler.push(p.tabelle + ' ' + p.feld + ': Zeile fehlt'); continue; }
    const r = zeile.register.find((x) => x.ziel === p.ziel && (!x.datensatz || x.datensatz === p.datensatz));
    if (!r) { fehler.push(p.tabelle + ' ' + p.feld + ' → ' + p.datensatz + ': Eintrag fehlt'); continue; }
    if (A.SKOS_BEZUG[grad(r.grad)] !== p.bezug) fehler.push(p.tabelle + ' ' + p.feld + ' → ' + p.ziel + ': ' + A.SKOS_BEZUG[grad(r.grad)] + ' statt ' + p.bezug);
  }
  return fehler;
}

test('(4) eng und weit lesen wie SKOS vom Depotfeld zum Ziel: Teil → Ganzes ist weit (broadMatch), im Kern und im Register', () => {
  const { V } = require('./load-kern.js').ladeKern();
  const A = require('../tools/lib/feldregister-adressen.js');
  assert.deepStrictEqual(richtungAbgleich(V), []);
  const zeilen = require('../tools/lib/feldkatalog-voll.js').bezuegeVoll().zeilen;
  for (const p of RICHTUNG_PAARE) {
    const z = zeilen.find((x) => x.kennung === p.kennung && x.datensatz === p.datensatz && (x.ziel === p.ziel || x.ziel.endsWith('#' + p.ziel) || x.ziel.endsWith('/' + p.ziel)));
    assert.ok(z, 'Registerzeile: ' + p.kennung + ' → ' + p.datensatz + ' ' + p.ziel);
    assert.strictEqual(A.SKOS_BEZUG[z.grad], p.bezug, p.kennung + ' → ' + z.ziel);
  }
  // Rot-Beweis: der alte Stand (eng und weit vertauscht) fällt bei jedem Paar durch.
  const alt = richtungAbgleich(V, (g) => ({ eng: 'weit', weit: 'eng' }[g] || g));
  assert.strictEqual(alt.length, RICHTUNG_PAARE.length, alt.join(' | '));
});
