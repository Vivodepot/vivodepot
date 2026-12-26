'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Test — W-13 („Die Sensibel-Architektur", 09.08.2026, Zug 4):
   Ausgabeweg ohne Sensibel-Prüfung. Statische Quelltext-Prüfung: jeder
   Ausgabeweg muss feldIstSensibel/unterfeldIstSensibel im Aufruf-Baum
   tragen. Bauart wie tests/w1-betrag-ohne-zahl-pruefen.test.js —
   Grundlinie, nicht Nulltoleranz.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  funktionsKoerper, prueftSensibel, bauZielFunktion, schluesselFund, gateBewerten, ermittleFunde, EXPORT_FORMAT_IDS, WEITERE_WEGE,
} = require('../tools/w13-ausgabeweg-ohne-sensibel-pruefen.js');
const { ladeKern } = require('./load-kern.js');

const GRUNDLINIE = require('../tools/w13-ausgabeweg-ohne-sensibel-grundlinie.json');

test('[W-13] jeder Grundlinien-Eintrag trägt einen der drei erlaubten Vermerke', () => {
  const erlaubt = new Set(['zu beheben', 'begründete Ausnahme', 'Entscheidung offen']);
  for (const f of GRUNDLINIE) {
    assert.ok(erlaubt.has(f.vermerk), 'unerlaubter Vermerk "' + f.vermerk + '" bei ' + schluesselFund(f));
    assert.ok(f.begruendung && f.begruendung.trim().length > 0, 'Begründung fehlt bei ' + schluesselFund(f));
  }
});

test('[W-13] echter Kern: kein neuer Fund gegen die Grundlinie, die diese nicht kennt', () => {
  const { html } = ladeKern();
  const funde = ermittleFunde(html);
  const { neu, rot } = gateBewerten(funde, GRUNDLINIE);
  assert.deepEqual(neu.map(schluesselFund), [], 'kein neuer Fund gegen die Grundlinie');
  assert.equal(rot, false);
});

test('[W-13] echter Kern: neun der zehn EXPORT_FORMATE-Wege sind über feldIstSensibel/baueAusMapping strukturell abgedeckt', () => {
  const { html } = ladeKern();
  const funde = ermittleFunde(html).filter((f) => f.carrier === 'EXPORT_FORMATE');
  // 11 -> 10 (U2-ADR-508, 18.09.2026): 'json' aus EXPORT_FORMAT_IDS entfernt — der offene
  // JSON-Vollexport ist aus EXPORT_FORMATE entfernt, kein Ausgabeweg mehr, den diese Probe
  // dort finden könnte (vollExportJSON bleibt internes Meßinstrument, unverändert geprüft
  // über tests/u2-adr-102-vollexport-weitergabe-filtert.test.js u. a.).
  assert.equal(EXPORT_FORMAT_IDS.length, 10);
  // „Die Ausgabewege, an denen die Prüfung vorbeiläuft" (12.08.2026), Befund 4:
  // vcardIdentitaet() bekam einen echten feldIstSensibel-Prüfpfad — kein struktureller Fund mehr,
  // Grundlinien-Eintrag entfernt (nicht umgeschrieben). Eine bleibt als begründete Ausnahme
  // stehen (kein sensibel-fähiges Sektorfeld betroffen), s. Grundlinie; die Termine prüfen seit 22.12.2026 selbst.
  assert.deepEqual(funde.map((f) => f.id).sort(), ['vcard-menschen']);
});

test('[W-13] echter Kern: xoev-verwaltung und fim-json schreiben nach den Angaben ihres Moduls; jede Quelle mit Angaben der Person prüft auf Sensibles', () => {
  const { html } = ladeKern();
  // Beide Kanäle geben FIM aus (18.12.2026); der Eintrag von xoev-verwaltung ist länger als das frühere Suchfenster.
  for (const id of ['xoev-verwaltung', 'fim-json', 'bildungsangaben', 'sd-jwt-vc-identitaet', 'sd-jwt-vc-finanzen', 'sd-jwt-vc-sozialversicherung']) assert.equal(bauZielFunktion(html, id), 'FORMAT_WRITE_SOURCES', id);
  assert.equal(prueftSensibel(html, 'FORMAT_WRITE_SOURCES', 2).ok, true);
  const zeile = "  'bezuege': (s, run) => _referencedValues(_referenceTable(s.tabelle), s.schluessel, run.opt),\n";
  assert.ok(html.includes(zeile), 'Vorbedingung: die Quelle steht im Kern');
  assert.equal(prueftSensibel(html.replace(zeile, zeile + "  'roh': (s, run) => feldRohwert(s.bereich, s.feld),\n"), 'FORMAT_WRITE_SOURCES', 2).ok, false,
    'Rot-Beweis: eine Quelle, die roh liest, fällt auf');
  const mapped = '  const found = baueAusMapping(area, formatZuordnung(row.zuordnung), opt);';
  assert.ok(html.includes(mapped), 'Vorbedingung: die Zuordnung geht durch baueAusMapping');
  assert.equal(prueftSensibel(html.replace(mapped, '  const found = {};'), 'FORMAT_WRITE_SOURCES', 2).ok, false, 'Rot-Beweis: ohne den Filter der Zuordnung fällt der Schreiber auf');
  // Die Bezugsliste filtert selbst: ohne `sensibel` geht kein sensibles Feld hinaus.
  assert.match(funktionsKoerper(html, '_referencedValues'), /!sensibelOk && feldIstSensibel\(/);
});

test('[W-13] echter Kern: die Kontaktkarten in formats/vcard.js werden bis zur Kern-Funktion verfolgt, die ihnen die Angaben gibt', () => {
  const { html } = ladeKern();
  assert.equal(bauZielFunktion(html, 'vcard-identitaet'), '_releasedIdentity');
  assert.equal(bauZielFunktion(html, 'vcard-menschen'), '_releasedPeople');
  // The table of the areas may name the place instead of the area (orte in the module bereich-ablauf); the way is followed all the same.
  const table = /\nconst FORMAT_AREAS = Object\.freeze\(\{\n[\s\S]*?\n\}\);/.exec(html)[0];
  const byPlace = html.replace(table, () => table.replace('\n  identity: ', '\n  person: ').replace('\n  people: ', '\n  menschen: '));
  assert.equal(bauZielFunktion(byPlace, 'vcard-identitaet'), '_releasedIdentity');
  assert.equal(bauZielFunktion(byPlace, 'vcard-menschen'), '_releasedPeople');
  const filter = "(_personFieldWithheld(B, k) ? '' : (_liesSektorWertText(B, k) || ''))";
  const koerper = funktionsKoerper(html, '_releasedIdentity');
  assert.ok(koerper.includes(filter), 'Vorbedingung: der Filter steht in der Kern-Funktion');
  const ohne = html.replace(koerper, () => koerper.replace(filter, "(_liesSektorWertText(B, k) || '')"));
  assert.deepEqual(gateBewerten(ermittleFunde(ohne), GRUNDLINIE).neu.map(schluesselFund), ['EXPORT_FORMATE|vcard-identitaet'], 'Rot-Beweis: ohne Filter ein neuer Fund');
  // The step in between is read too: does it no longer ask, the way falls.
  const step = funktionsKoerper(html, '_personFieldWithheld');
  assert.match(step, /_namensfeldZurueck\(field, data\) : feldIstSensibel\(/, 'Vorbedingung: der Zwischenschritt fragt je Feld');
  const blind = html.replace(step, () => step.replace(/feldIstSensibel\([^;]*;/, 'false;'));
  assert.deepEqual(gateBewerten(ermittleFunde(blind), GRUNDLINIE).neu.map(schluesselFund), ['EXPORT_FORMATE|vcard-identitaet'], 'Rot-Beweis: ein Zwischenschritt ohne Prüfung');
});

test('[W-13] die eigene Kontaktkarte trägt kein Feld, das sensibel ist: jedes Feld einzeln geprüft', () => {
  const { V } = ladeKern({ zusatzBindungen: ['feldDefFuer'] });
  const field = (id) => V.__zusatz.feldDefFuer('identity', id);
  const card = V.formatListe('export').find((f) => f.id === 'vcard-identitaet');
  const written = (identity) => { V.setData({ menschen: [], sektoren: { identity } }); return String(card.baue({})); };
  const parts = { givenName: 'Annamarke', familyName: 'Beispielmarke', secondLastName: 'Zweitmarke', telephone: '030 1234567', email: 'marke@example.org', birthDate: '1961-04-17',
    street: 'Strassenmarke', houseNumber: '4711', postalCode: '51234', city: 'Ortsmarke' };
  const lines = { givenName: 'Annamarke', streetAddress: 'Zeilenmarke 5', postcodeCity: '54321 Zeilenort' };
  for (const identity of [parts, lines]) {
    for (const [id, value] of Object.entries(identity)) {
      const def = field(id), shown = id === 'birthDate' ? value.replace(/-/g, '') : value;
      assert.ok(written(identity).includes(shown), id + ' steht ohne Schutz in der Karte (Positivkontrolle)');
      const before = def.sensibel;
      def.sensibel = true;
      try { assert.ok(!written(identity).includes(shown), id + ' ist sensibel und steht nicht in der Karte'); } finally { def.sensibel = before; }
    }
  }
});

test('[W-13] echter Kern: jeder Teil der Patientenkurzakte prüft selbst auf Sensibles', () => {
  const { html } = ladeKern();
  assert.equal(bauZielFunktion(html, 'fhir-ips'), '_releasedSummary');
  assert.equal(prueftSensibel(html, '_releasedSummary', 2).ok, true);
  const without = (name, part) => {
    const body = funktionsKoerper(html, name), changed = body.replace(/\b(?:feldIstSensibel|unterfeldIstSensibel|angabeNachKennungSensibel)\(/g, 'Boolean(').replace(/ && \(e\.sensibel !== true \|\| \(opt && opt\.sensibel\)\)/, '');
    assert.notEqual(changed, body, 'Vorbedingung: ' + name + ' prüft');
    const found = prueftSensibel(html.replace(body, () => changed), '_releasedSummary', 2);
    assert.equal(found.ok, false, 'Rot-Beweis: ' + name + ' ohne Prüfung fällt auf');
    assert.ok(found.grund.includes('Teil ' + part + ' '), found.grund);
  };
  without('_releasedSummaryFields', 'fields');
  without('_releasedSummaryPerson', 'person');
  without('_releasedDeclarations', 'declarations');
  without('_datensatzAusEintraegen', 'occasion');
  without('_releasedOriginals', 'originals');
  const entry = 'fields: _releasedSummaryFields(opt, format),';
  assert.ok(html.includes(entry), 'Vorbedingung: der Teil steht im Kern');
  assert.equal(prueftSensibel(html.replace(entry, entry + ' raw: data.sektoren,'), '_releasedSummary', 2).ok, false, 'Rot-Beweis: ein Teil, der roh liest, fällt auf');
});

test('[W-13·Rotmachbarkeit] bauZielFunktion: langer Eintrag wird aufgelöst, das baue des Folgeeintrags nie', () => {
  const lang = "{ id: 'lang', label: 'x',\n  // " + 'k'.repeat(600) + "\n  baue: (opt) => zielLang(opt) },\n";
  const ohne = "{ id: 'ohne', label: 'y' },\n  { id: 'nachbar', baue: (opt) => zielNachbar(opt) },\n";
  const html = '[' + lang + ohne + ']';
  assert.equal(bauZielFunktion(html, 'lang'), 'zielLang');
  assert.equal(bauZielFunktion(html, 'ohne'), null);
  assert.equal(bauZielFunktion(html, 'nachbar'), 'zielNachbar');
});

test('[W-13] echter Kern: situationModell/akutZeileHTML/angehoerigenCacheModell sind alle abgedeckt (Zug 2)', () => {
  const { html } = ladeKern();
  const funde = ermittleFunde(html).filter((f) => f.carrier === 'Weiterer-Weg');
  assert.equal(WEITERE_WEGE.length, 3);
  assert.deepEqual(funde, [], 'alle drei weiteren Wege müssen abgedeckt sein — Zug 2 hat sie verdrahtet');
});

test('[W-13] funktionsKoerper: Klammerzählung findet das echte Ende, nicht das erste `}` im Text', () => {
  const { html } = ladeKern();
  const koerper = funktionsKoerper(html, 'baueAusMapping');
  assert.ok(koerper, 'baueAusMapping muss gefunden werden');
  assert.match(koerper, /angabeNachKennungSensibel\(/, 'der echte Fix muss im extrahierten Körper stehen');
});

test('[W-13·Rotmachbarkeit] Positivkontrolle: eine erfundene Funktion ohne Sensibel-Aufruf wird gefunden', () => {
  const html = 'function meineTestFunktion(sektorId) { return _liesSektorWertText(sektorId, "x"); }';
  const r = prueftSensibel(html, 'meineTestFunktion', 2);
  assert.equal(r.ok, false);
});

test('[W-13·Rotmachbarkeit] Negativkontrolle: direkter feldIstSensibel-Aufruf macht die Probe grün', () => {
  const html = 'function meineTestFunktion(sektorId) { if (feldIstSensibel(f, sektorId)) return; return _liesSektorWertText(sektorId, "x"); }';
  const r = prueftSensibel(html, 'meineTestFunktion', 2);
  assert.equal(r.ok, true);
});

test('[W-13·Rotmachbarkeit] Negativkontrolle: Aufruf über einen bekannten Zwischenschritt macht die Probe grün', () => {
  const html = 'function aussen(sektorId) { return baueAusMapping(sektorId, []); }\n'
    + 'function baueAusMapping(sektorId, m) { if (feldIstSensibel(f, sektorId)) return; }';
  const r = prueftSensibel(html, 'aussen', 2);
  assert.equal(r.ok, true);
});
