'use strict';
/* Bereichsgerüst Z04 (U2-ADR-517): die Wege, auf denen `assets.*` außerhalb von `sektoren` liegt, je eine Zeile mit Probe.
   Die Nummern sind die der Prüfliste der Gegenlesung (Weg 1 bis 15). Weg 6 (Kreise) steht in z04-assets-kreise-freigabe.test.js,
   Wege 1 und 4 für `sektoren` in z04-assets-aufloesen-kein-verlust.test.js.
   Rot-Beweise: Kern-Kopien ohne die jeweilige Regel (Weg 5, 9, 13) lassen die Kennung am alten Ort. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const WURZEL = path.join(__dirname, '..');
const KERN = path.join(WURZEL, 'vivodepot.html');

function mitKernKopie(umbau, fn) {
  const src = fs.readFileSync(KERN, 'utf8');
  const neu = umbau(src);
  assert.notEqual(neu, src, 'Vorbedingung: die Regel steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-z04-wege-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, neu);
    return fn(ladeKern({ htmlPfad: kopie, backen: true }).V);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ── Weg 1/4: assets liegt schon in bereicheVerwaist (alte Datei) ──
test('[Z04·Weg 1/4] assets in bereicheVerwaist zieht ebenfalls an die Zielfelder (Kern und Lese-App)', () => {
  const alt = () => ({ schemaVersion: 94, sektoren: { identity: { givenName: 'Erna' } }, bereicheVerwaist: { assets: { homeSize: '74', monthlyCommitments: 'Rate monatlich' } } });
  const { V } = ladeKern();
  const d = alt();
  V.depotNormalisieren(d);
  assert.equal(d.sektoren.housing.homeSize, '74');
  assert.equal(d.sektoren.finance.monthlyCommitments, 'Rate monatlich');
  assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist.assets), 'nichts bleibt verwaist');
  const l = ladeLesen().V._foldVollmachtenLesen(alt());
  assert.equal(l.sektoren.housing.homeSize, '74');
  assert.equal(l.sektoren.finance.monthlyCommitments, 'Rate monatlich');
});

// ── Weg 2: Sub-Depot betreten ──
test('[Z04·Weg 2] ein Sub-Depot mit assets-Werten: beim Betreten stehen sie am Zielort', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('anker-pw-z04-2026!');
  V.akteurSelbstErklaeren('Tochter Reiter');
  const umschlag = await V.subDepotVersiegeln({ schemaVersion: 94, sektoren: { assets: { homeSize: '61' } }, menschen: [], institutionen: [] }, 'sub-pw-z04-2026!');
  const e = V.subDepotEinhaengen(V.depotDateiAusUmschlag(umschlag), { bezeichnung: 'Hedwig', inhaberin: 'Hedwig Brandt' });
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'sub-pw-z04-2026!');
  V.subKontextBetreten(e.depotUUID);
  const d = V.getData();
  assert.equal(d.sektoren.housing.homeSize, '61');
  assert.ok(!d.sektoren.assets || !Object.keys(d.sektoren.assets).length);
});

// ── Weg 5 und 15: Voll-Export gleicher Schemanummer, kein Doppel-Umzug ──
test('[Z04·Weg 5] ein Voll-Export mit heutiger Schemanummer und assets-Werten: die Werte stehen am Ziel', () => {
  const { V } = ladeKern();
  const d = V._vollDepotParsen(JSON.stringify({ schemaVersion: V.SCHEMA_VERSION_AKTUELL, sektoren: { assets: { homeSize: '74', yourOwnIncomeNetMonthly: '2310,00' } } }));
  assert.equal(d.sektoren.housing.homeSize, '74');
  assert.equal(d.sektoren.education.netMonthlyIncome, '2310,00');
});

test('[Z04·Weg 15] älteres Schema: depotNormalisieren und der Aufruf in _vollDepotParsen ziehen nicht doppelt', () => {
  const { V } = ladeKern();
  const d = V._vollDepotParsen(JSON.stringify({ schemaVersion: 94, sektoren: { assets: { yourOwnIncomeNetMonthly: '2310,00' }, education: { netMonthlyIncome: '2400,00' } } }));
  assert.equal(d.sektoren.education.netMonthlyIncome, '2400,00', 'das Ziel bleibt');
  assert.equal(d.sektoren.finance.formerNetMonthlyIncome, '2310,00', 'der alte Wert steht genau einmal an der Ausweichstelle');
  const zweimal = JSON.parse(JSON.stringify(d));
  V._feldUmzuegeAnwenden(zweimal, V.FELD_UMZUEGE);
  assert.deepEqual(zweimal, d, 'ein weiterer Lauf ändert nichts');
});

test('[Z04·Weg 5·Rot-Beweis] ohne den Aufruf in _vollDepotParsen bleibt der Wert in assets', () => {
  mitKernKopie((s) => s.replace('  _feldUmzuegeAnwenden(d, FELD_UMZUEGE);\n  return d;', '  return d;'), (V) => {
    const d = V._vollDepotParsen(JSON.stringify({ schemaVersion: V.SCHEMA_VERSION_AKTUELL, sektoren: { assets: { homeSize: '74' } } }));
    assert.equal(d.sektoren.assets.homeSize, '74');
    assert.ok(!(d.sektoren.housing && d.sektoren.housing.homeSize));
  });
});

// ── Weg 7 und 12: Kennungen in Zusammenstellungen, Anfragen, Ausnahmen, Blatt-Feldern; Sensibel-Marke an der Ausweichstelle ──
test('[Z04·Weg 7/12] Kennungen ziehen mit, beim Ausweichfall an die Ausweichstelle, samt Sensibel-Marke', () => {
  const { V } = ladeKern();
  const d = {
    schemaVersion: 94,
    sektoren: { assets: { homeSize: '74', yourOwnIncomeNetMonthly: '2310,00' }, education: { netMonthlyIncome: '2400,00' } },
    sensibelFelder: { assets: { yourOwnIncomeNetMonthly: true } },
    zusammenstellungen: [{ id: 'z1', kennungen: ['assets.homeSize', 'assets.yourOwnIncomeNetMonthly'] }],
    anfragen: [{ id: 'a1', felder: [{ kennung: 'assets.homeSize' }] }],
    empfaengerkreise: [{ id: 'k1', name: 'K', bausteine: ['notfall'], ausnahmen: ['assets.homeSize'] }],
    blattFelder: { notfall: ['assets.homeSize'] },
  };
  V.depotNormalisieren(d);
  assert.deepEqual(d.zusammenstellungen[0].kennungen, ['housing.homeSize', 'finance.formerNetMonthlyIncome']);
  assert.equal(d.anfragen[0].felder[0].kennung, 'housing.homeSize');
  assert.deepEqual(d.empfaengerkreise[0].ausnahmen, ['housing.homeSize']);
  assert.deepEqual(d.blattFelder.notfall, ['housing.homeSize']);
  assert.equal(d.sensibelFelder.finance.formerNetMonthlyIncome, true, 'Sensibel-Marke an der Ausweichstelle');
});

// ── Weg 8: fremde Anfrage ──
test('[Z04·Weg 8] eine eingehende Anfrage nach assets.homeSize sucht housing.homeSize', () => {
  const { V } = ladeKern();
  const r = V.anfragePruefen({
    anfrageVersion: 1, von: 'Beratungsstelle', zweck: 'Beratungshilfe', grundlage: 'Einwilligung', vorgang: 'V-1',
    gueltigBis: '2099-12-31', felder: [{ kennung: 'assets.homeSize', zweck: 'Wohnfläche' }], antwort: { art: 'einmalpasswort' },
  });
  assert.ok(r.gueltig, r.grund);
  assert.equal(r.anfrage.felder[0].kennung, 'housing.homeSize');
});

// ── Weg 9 und 1a: mitgeführte Texte, Modul-Kopien ──
// Der Einlass eines Textsatzes übersetzt alte Kennungen (U2-ADR-141); geprüft am englischen Weg wie tests/textsatz-alte-kennungen-einlesen.test.js.
const textePruefen = (V, texte) => V.textsatzModulPruefen({ modulTyp: 'textsatz', sprache: 'en', moduleVersion: 1, texte });

test('[Z04·Weg 9] Textkennungen am alten Ort finden den Text am neuen (direkt und über die Kennungstabelle)', () => {
  const { V } = ladeKern();
  const r = textePruefen(V, { 'assets.homeSize.label': 'Home size', 'vermoegen.belastungen_monatlich.label': 'Monthly commitments' });
  assert.deepEqual(r.verworfene, []);
  assert.deepEqual({ ...r.texte }, { 'housing.homeSize.label': 'Home size', 'finance.monthlyCommitments.label': 'Monthly commitments' });
  const fixtur = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'mitschrift-fruehere-fassung-v918-textsatz-en.json'), 'utf8'));
  const quelle = fixtur.texte || fixtur;
  const alt = Object.fromEntries(Object.keys(quelle).filter((k) => /^(assets|vermoegen)\.[^.#]+\.label$/.test(k)).map((k) => [k, quelle[k]]));
  assert.ok(Object.keys(alt).length, 'Vorbedingung: die Mitschrift trägt alte Kennungen');
  const neu = Object.keys(textePruefen(V, alt).texte);
  assert.ok(neu.includes('housing.homeSize.label'), 'die Wohnfläche der Mitschrift findet housing.homeSize');
  assert.ok(neu.every((k) => !/^(assets|vermoegen)\./.test(k)), 'keine Kennung bleibt am alten Ort: ' + neu.join(', '));
  // Jedes mitgelieferte Modul und jede Liste unter tools/ und bereiche/: keine Textkennung am alten Ort (was im Zuschnitt fehlt, fehlt hier auch).
  const jsonDateien = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsonDateien(path.join(d, e.name)) : /\.json$/.test(e.name) ? [path.join(d, e.name)] : []));
  const mitAssets = ['tools', 'bereiche'].flatMap((d) => jsonDateien(path.join(WURZEL, d))).filter((f) => /"assets\./.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(mitAssets.map((f) => path.relative(WURZEL, f)), [], 'keine Datei trägt eine assets-Kennung');
});

test('[Z04·Weg 9·Rot-Beweis] ohne den Feld-Umzug in der Textübersetzung bleibt die Kennung bei assets', () => {
  mitKernKopie((s) => s.replace('  if (r) return umz(r);\n  if (typeof kennung !== \'string\') return null;\n  const n = umz(kennung);\n  return n !== kennung ? n : null;', '  return r;'), (V) => {
    const r = textePruefen(V, { 'assets.homeSize.label': 'Home size', 'vermoegen.belastungen_monatlich.label': 'Monthly commitments' });
    assert.ok(!Object.prototype.hasOwnProperty.call(r.texte, 'housing.homeSize.label'));
    assert.ok(!Object.prototype.hasOwnProperty.call(r.texte, 'finance.monthlyCommitments.label'), 'über die Kennungstabelle allein findet der Text sein Feld nicht');
  });
});

test('[Z04·Weg 1a] eine Situations-Kopie aus dem Depot mit assets-Verweis wird mit dem heutigen Ort angemeldet', () => {
  const { V } = ladeKern();
  const modul = { moduleVersion: 1, sprache: 'de', herkunft: 'Beratungsstelle Nord', situationen: { 'z04-beratung': { titel: 'Beratung', bloecke: [{ titel: 'Wohnen', eintraege: [{ quelle: 'assets', feld: 'homeSize' }, { quelle: 'identity', feld: 'givenName' }] }] } } };
  const g = V.situationsModulPruefen(modul);
  assert.ok(g.gueltig, g.grund);
  assert.deepEqual(g.situationen[0].bloecke[0].eintraege.map((e) => e.quelle + '.' + e.feld), ['housing.homeSize', 'identity.givenName']);
  assert.equal(modul.situationen['z04-beratung'].bloecke[0].eintraege[0].quelle, 'assets', 'das Modul selbst bleibt, wie es kam');
});

// ── Weg 11: Vorführdepot ──
test('[Z04·Weg 11] das Vorführdepot trägt keine assets-Kennung', () => {
  const t = fs.readFileSync(path.join(WURZEL, 'tools', 'vorfuehrung', 'patientin', 'showcase-depot.json'), 'utf8');
  assert.equal((t.match(/"assets[".]/g) || []).length, 0);
});

// ── Weg 13/14: Ablagen, die nur den Bereich nennen ──
function bereichsDepot() {
  return {
    schemaVersion: 94,
    sektoren: { assets: { monthlyCommitments: 'Rate monatlich' }, identity: { givenName: 'Erna' } },
    dokumente: [
      { id: 'd-leit', typ: 'test', name: 'Kreditvertrag', sektorId: 'assets', felder: [{ sektorId: 'assets', feldId: 'monthlyCommitments' }], leitfeld: { sektorId: 'assets', feldId: 'monthlyCommitments' } },
      { id: 'd-ohne', typ: 'test', name: 'Mietvertrag', sektorId: 'assets' },
      { id: 'd-fremd', typ: 'test', name: 'Pass', sektorId: 'identity' },
    ],
    feldDefinitionen: [{ sektorId: 'assets', feldId: 'garage', typ: 'text', label: 'Garage' }],
    importierteVorlagen: [{ id: 'v1', sektorId: 'assets' }],
    mappe: [{ id: 'm1', bereich: 'assets', dateiname: 'a.pdf' }],
    bereichssatz: ['identity', 'assets'],
    bereichsIdentitaeten: { assets: { label: 'Vermögen und Einkommen', icon: 'coins' } },
    empfaengerkreise: [
      { id: 'k-assets', name: 'Steuer', bausteine: ['bereich:assets'], ausnahmen: [] },
      { id: 'k-housing', name: 'Vermieter', bausteine: ['bereich:housing'], ausnahmen: [] },
      { id: 'k-finance', name: 'Bank', bausteine: ['bereich:finance'], ausnahmen: [] },
    ],
  };
}
function bereichePruefen(roh, wo) {
  const d = JSON.parse(JSON.stringify(roh));   // die Lese-App rechnet in einem eigenen Kontext: verglichen werden Daten, nicht Prototypen
  const doc = (id) => d.dokumente.find((x) => x.id === id);
  assert.equal(doc('d-leit').sektorId, 'finance', wo + ': Dokument mit Leitfeld an den Bereich des Leitfelds');
  assert.deepEqual(doc('d-leit').leitfeld, { sektorId: 'finance', feldId: 'monthlyCommitments' }, wo + ': Leitfeld zieht mit');
  assert.deepEqual(doc('d-leit').felder, [{ sektorId: 'finance', feldId: 'monthlyCommitments' }], wo + ': felder[] ziehen mit');
  assert.equal(doc('d-ohne').sektorId, 'housing', wo + ': Dokument ohne Leitfeld an den Zielbereich');
  assert.equal(doc('d-fremd').sektorId, 'identity', wo + ': ein anderes Dokument bleibt');
  assert.equal(d.feldDefinitionen[0].sektorId, 'housing', wo + ': eigenes Feld');
  assert.equal(d.importierteVorlagen[0].sektorId, 'housing', wo + ': importierte Vorlage');
  assert.equal(d.mappe[0].bereich, 'housing', wo + ': Mappe');
  // Zielbereich housing, dazu jeder Bereich, in dem danach ein umgezogener Wert steht (U2-ADR-517 Punkt 7).
  assert.deepEqual(d.bereichssatz, ['identity', 'housing', 'finance'], wo + ': Bereichssatz');
  assert.ok(!(d.bereichsIdentitaeten && d.bereichsIdentitaeten.assets), wo + ': kein Schnappschuss für einen aufgelösten Bereich');
}

test('[Z04·Weg 13/14] Dokumente, eigene Felder, Vorlagen, Mappe, Bereichssatz und Identität verlassen assets (Kern = Lese-App)', () => {
  const { V } = ladeKern();
  const d = bereichsDepot();
  V.depotNormalisieren(d);
  bereichePruefen(d, 'Kern');
  bereichePruefen(ladeLesen().V._foldVollmachtenLesen(bereichsDepot()), 'Lese-App');
});

test('[Z04·Weg 13·Kreis] verschobene Dokumente: der assets-Kreis sieht sie weiter, Wohnen und Finanzen sehen sie nicht', () => {
  const { V } = ladeKern();
  const d = bereichsDepot();
  V.depotNormalisieren(d);
  // Die Datei m1 lag ohne Datensatz in assets; beim Öffnen bekommt sie einen (dokumenteVerwaisteAufnehmen), mit neuer id in housing.
  const zuM1 = d.dokumente.find((x) => x.mappeRef && x.mappeRef.ref === 'm1');
  assert.ok(zuM1 && zuM1.sektorId === 'housing', 'Vorbedingung: die Datei aus assets hat nach dem Öffnen einen Datensatz in housing');
  const kennung = (x) => x.id === zuM1.id ? 'zu-m1' : x.id;
  const dokumente = (id) => ((V.empfaengerZuschnittModell(d.empfaengerkreise.find((k) => k.id === id), d).dokumente) || []).map(kennung).sort();
  assert.deepEqual(dokumente('k-assets'), ['d-leit', 'd-ohne', 'zu-m1'], 'der assets-Kreis sieht auch das Dokument zu seiner Datei');
  assert.deepEqual(dokumente('k-housing'), [], 'der Wohnen-Kreis sah die Datei aus assets nicht und sieht ihr neues Dokument nicht');
  assert.deepEqual(dokumente('k-finance'), []);
  const neu = { id: 'k-neu', name: 'Neu', bausteine: ['bereich:housing'], ausnahmen: [] };
  assert.deepEqual((V.empfaengerZuschnittModell(neu, d).dokumente || []).map(kennung).sort(), ['d-ohne', 'zu-m1'], 'ein später angelegter Kreis sieht, was heute im Bereich steht');
});

test('[Z04·Weg 13·Rot-Beweis] ohne die Bereichs-Auflösung bleiben die Ablagen auf assets, naiv gibt der Wohnen-Kreis das Dokument frei', () => {
  mitKernKopie((s) => s.replace('  _bereicheAufloesen(obj, liste);\n', ''), (V) => {
    const d = bereichsDepot();
    V.depotNormalisieren(d);
    assert.throws(() => bereichePruefen(d, 'Kopie'));
    assert.equal(d.dokumente[1].sektorId, 'assets');
  });
  mitKernKopie((s) => s.replace("else if (k.bausteine.includes('bereich:' + nach)) kk.bereichOhne = dazu(kk.bereichOhne, id);", ''), (V) => {
    const d = bereichsDepot();
    V.depotNormalisieren(d);
    const docs = (V.empfaengerZuschnittModell(d.empfaengerkreise.find((k) => k.id === 'k-housing'), d).dokumente || []).map((x) => (x.mappeRef ? 'zu-' + x.mappeRef.ref : x.id)).sort();
    assert.deepEqual(docs, ['d-ohne', 'zu-m1'], 'naiv: der Wohnen-Kreis sieht den Mietvertrag und das Dokument zur Datei aus assets');
  });
  // Ohne die Regel „ein Dokument folgt seiner Datei“ sähe der Wohnen-Kreis das neue Dokument zur Datei aus assets.
  mitKernKopie((s) => s.replace(" && !(dateiId(doc) !== '' && zurueck(dateiId(doc)))", ''), (V) => {
    const d = bereichsDepot();
    V.depotNormalisieren(d);
    const docs = (V.empfaengerZuschnittModell(d.empfaengerkreise.find((k) => k.id === 'k-housing'), d).dokumente || []);
    assert.deepEqual(docs.map((x) => x.mappeRef && x.mappeRef.ref), ['m1'], 'naiv: der Wohnen-Kreis sieht das Dokument zur Datei aus assets');
  });
});

/* Der engere Fall (Wort 30.11.2026): ein Dokument, das schon vorher in housing stand und auf eine Datei aus assets zeigt. Vor dem Umzug
   sah der Wohnen-Kreis das Dokument, die Datei aber nicht; nach dem Umzug steht die Datei in seinem bereichOhne, und das Dokument folgt
   ihr. Ein Kreis, der den aufgelösten Baustein „Vermögen“ behält, bekommt beides über umzugFreigabe wieder. */
function engerDepot() {
  return {
    schemaVersion: 94,
    sektoren: { identity: { givenName: 'Erna' } },
    dokumente: [{ id: 'd-wohn', typ: 'test', name: 'Mietvertrag', sektorId: 'housing', mappeRef: { ref: 'm-a', override: null } }],
    mappe: [{ id: 'm-a', bereich: 'assets', dateiname: 'miete.pdf' }],
    bereichssatz: ['identity', 'assets', 'housing'],
    empfaengerkreise: [
      { id: 'k-housing', name: 'Vermieter', bausteine: ['bereich:housing'], ausnahmen: [] },
      { id: 'k-beide', name: 'Steuer', bausteine: ['bereich:assets', 'bereich:housing'], ausnahmen: [] },
    ],
  };
}
test('[Z04·Weg 13·enger] ein housing-Dokument mit einer Datei aus assets: vorher sichtbar, jetzt zurückgehalten, mit umzugFreigabe wieder sichtbar', () => {
  const { V } = ladeKern();
  const ids = (d, kreisId) => (V.empfaengerZuschnittModell(d.empfaengerkreise.find((k) => k.id === kreisId), d).dokumente || []).map((x) => x.id);
  // Vorher: das Depot so, wie es vor dem Umzug ausgewertet wurde (Datei noch in assets, keine Umzugsvermerke).
  const vorher = engerDepot();
  vorher.schemaVersion = V.SCHEMA_VERSION_AKTUELL;
  assert.deepEqual(ids(vorher, 'k-housing'), ['d-wohn'], 'Vorbedingung: vor dem Umzug sah der Wohnen-Kreis das Dokument');
  const d = engerDepot();
  V.depotNormalisieren(d);
  assert.equal(d.mappe[0].bereich, 'housing', 'die Datei zog nach housing');
  assert.ok(d.empfaengerkreise.find((k) => k.id === 'k-housing').bereichOhne.includes('id:m-a'), 'der Wohnen-Kreis hält die Datei zurück');
  assert.deepEqual(ids(d, 'k-housing'), [], 'jetzt: das Dokument folgt der zurückgehaltenen Datei');
  assert.ok(d.empfaengerkreise.find((k) => k.id === 'k-beide').umzugFreigabe.includes('id:m-a'), 'der Kreis mit „Vermögen“ gibt die Datei frei');
  assert.deepEqual(ids(d, 'k-beide'), ['d-wohn'], 'mit umzugFreigabe ist das Dokument wieder sichtbar');
});

test('[Z04·Weg 13·enger·nachträglich] mappeRef wird erst nach dem Umzug an ein housing-Dokument gesetzt: zurückgehalten, mit umzugFreigabe sichtbar', () => {
  const { V } = ladeKern();
  const ids = (d, kreisId) => (V.empfaengerZuschnittModell(d.empfaengerkreise.find((k) => k.id === kreisId), d).dokumente || []).map((x) => x.id);
  const d = engerDepot();
  d.dokumente[0] = { id: 'd-wohn', typ: 'test', name: 'Mietvertrag', sektorId: 'housing' };   // zunächst ohne Datei
  V.depotNormalisieren(d);
  assert.deepEqual(ids(d, 'k-housing'), ['d-wohn'], 'Vorbedingung: ohne Datei sieht der Wohnen-Kreis das Dokument');
  d.dokumente[0].mappeRef = { ref: 'm-a', override: null };                                   // die Datei aus assets wird angehängt
  assert.deepEqual(ids(d, 'k-housing'), [], 'mit der zurückgehaltenen Datei bleibt das Dokument zurück');
  // Die Datei lag beim Öffnen ohne Datensatz und bekam einen eigenen (dokumenteVerwaisteAufnehmen); auch er folgt ihr.
  assert.deepEqual(ids(d, 'k-beide').filter((x) => x === 'd-wohn'), ['d-wohn'], 'mit umzugFreigabe ist es sichtbar');
  assert.ok(ids(d, 'k-beide').every((x) => { const doc = d.dokumente.find((y) => y.id === x); return doc.mappeRef && doc.mappeRef.ref === 'm-a'; }),
    'der Kreis mit „Vermögen“ sieht nur Dokumente zur freigegebenen Datei');
});
