'use strict';
/* Pro teilt den Bereich „Betrieb“ (pro-betrieb-zugaenge) in mehrere Bereiche, und fünf Firmenangaben ziehen aus
   pro-vertretung-vollmachten nach identity (am 02.11.2026 als Schema 94 → 95 gebaut, am 30.11.2026 als Stufe 105 → 106 neu aufgesetzt). Diese Probe prüft NUR den Umzug der Werte bestehender Depots
   über `FELD_UMZUEGE` (Vorbild: tests/haustiere-eigener-bereich.test.js). Die Bereichsdefinitionen selbst sind nicht
   Gegenstand dieser Datei. Kennungen der Felder bleiben; nur der Bereich davor wechselt. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

/* Die 52 Umzüge, wörtlich: von → nach, in der Reihenfolge der Tabelle im Kern. */
const BETRIEB = 'pro-betrieb-zugaenge';
const VERTRETUNG = 'pro-vertretung-vollmachten';
const ZIELE_BETRIEB = {
  'pro-beschaeftigte-arbeitsschutz': ['tpl_accident_insurance_membership', 'tpl_employer_number', 'tpl_payroll_records', 'tpl_payroll_run',
    'tpl_personal', 'tpl_risk_assessment_and_safety_staff', 'tpl_social_security_contributions', 'tpl_staff_transfer_notification',
    'tpl_working_time_records'],
  'pro-datenschutz': ['tpl_data_processing_agreements', 'tpl_data_protection_officer', 'tpl_record_of_processing'],
  'pro-geschaeftsbeziehungen': ['tpl_contract_register', 'tpl_key_customers', 'tpl_key_suppliers', 'tpl_laufender_auftrags_projektstand',
    'tpl_laufender_rechtsstreit', 'tpl_offers_and_appointments', 'tpl_verbal_agreements', 'tpl_warranties_given'],
  'pro-post-kommunikation': ['tpl_communication_service', 'tpl_mail_handling'],
  'pro-raeume-sachwerte': ['tpl_fuhrpark', 'tpl_immobilie_im_eigentum', 'tpl_ip_renewal_fees', 'tpl_maschine_oder_betriebsausstattung',
    'tpl_raeume', 'tpl_schutzrecht_patent_marke_rezeptur'],
  'pro-register-meldungen': ['tpl_battery_registration', 'tpl_business_identification_number', 'tpl_business_wallet', 'tpl_crafts_register',
    'tpl_duns_number', 'tpl_einvoicing', 'tpl_eori_number', 'tpl_eu_power_of_attorney', 'tpl_euid', 'tpl_further_registrations',
    'tpl_genehmigung_oder_berufsrechtliche_zulassung', 'tpl_gs1_numbers', 'tpl_lei', 'tpl_memberships', 'tpl_packaging_register_number',
    'tpl_public_customer_routing_ids', 'tpl_tax_registration_of_business', 'tpl_vat_identification_number', 'tpl_weee_registration_number'],
};
const ZIELE_VERTRETUNG = { identity: ['tpl_domestic_business_address', 'tpl_legal_form', 'tpl_legal_form_exact', 'tpl_registernummer',
  'tpl_zustaendiges_registergericht'] };
/* Felder, die eine Liste tragen (aus dem Template des Bereichs Betrieb, Typ liste); alle übrigen sind Text. */
const LISTEN = new Set(['tpl_accident_insurance_membership', 'tpl_business_wallet', 'tpl_communication_service', 'tpl_contract_register',
  'tpl_crafts_register', 'tpl_data_processing_agreements', 'tpl_einvoicing', 'tpl_eu_power_of_attorney', 'tpl_fuhrpark',
  'tpl_further_registrations', 'tpl_genehmigung_oder_berufsrechtliche_zulassung', 'tpl_immobilie_im_eigentum', 'tpl_key_customers',
  'tpl_key_suppliers', 'tpl_laufender_rechtsstreit', 'tpl_lei', 'tpl_mail_handling', 'tpl_maschine_oder_betriebsausstattung',
  'tpl_memberships', 'tpl_offers_and_appointments', 'tpl_payroll_run', 'tpl_personal', 'tpl_public_customer_routing_ids', 'tpl_raeume',
  'tpl_risk_assessment_and_safety_staff', 'tpl_schutzrecht_patent_marke_rezeptur', 'tpl_social_security_contributions',
  'tpl_staff_transfer_notification', 'tpl_tax_registration_of_business', 'tpl_verbal_agreements', 'tpl_warranties_given']);

const UMZUEGE = [];
for (const [b, fs_] of Object.entries(ZIELE_BETRIEB)) for (const f of fs_) UMZUEGE.push({ von: BETRIEB + '.' + f, nach: b + '.' + f });
for (const [b, fs_] of Object.entries(ZIELE_VERTRETUNG)) for (const f of fs_) UMZUEGE.push({ von: VERTRETUNG + '.' + f, nach: b + '.' + f });

const wertFuer = (f) => (LISTEN.has(f) ? [{ id: 'e1', tpl_probe: 'Wert ' + f }] : 'Wert ' + f);
const kopie = (x) => JSON.parse(JSON.stringify(x));

function altDepot() {
  const sektoren = { identity: { givenName: 'Erna', familyName: 'Probe' }, [BETRIEB]: {}, [VERTRETUNG]: { eigenesFeld: 'bleibt' } };
  const sensibel = { [BETRIEB]: {}, [VERTRETUNG]: {} };
  const gueltig = { [BETRIEB]: {}, [VERTRETUNG]: {} };
  const kennungen = [];
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.');
    sektoren[vb][vf] = wertFuer(vf);
    sensibel[vb][vf] = true;
    gueltig[vb][vf] = { bis: '2027-01-01' };
    kennungen.push(LISTEN.has(vf) ? u.von + '[0].tpl_probe' : u.von);
  }
  return {
    schemaVersion: 94,
    sektoren,
    sensibelFelder: sensibel,
    feldGueltigkeit: gueltig,
    empfaengerkreise: [
      { id: 'A', name: 'Mit Betrieb', bausteine: ['bereich:' + BETRIEB], ausnahmen: [UMZUEGE[0].von] },
      { id: 'B', name: 'Nur Identität', bausteine: ['bereich:identity'], ausnahmen: [] },
    ],
    zusammenstellungen: [{ id: 'z', name: 'Alles', kennungen: kennungen.concat(['identity.givenName']) }],
  };
}

function pruefeUmgezogen(d, was) {
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.deepEqual(d.sektoren[nb] && d.sektoren[nb][nf], wertFuer(vf), was + ': Wert unter ' + u.nach);
    assert.ok(!(d.sektoren[vb] && vf in d.sektoren[vb]), was + ': nichts mehr unter ' + u.von);
  }
}

test('[Betrieb-Teilung·Tabelle] FELD_UMZUEGE trägt die 52 Umzüge und das Tier-Vorbild; Feldkennungen bleiben', () => {
  const { V } = ladeKern();
  const tab = V.FELD_UMZUEGE.map((u) => u.von + ' -> ' + u.nach);
  for (const u of UMZUEGE) assert.ok(tab.includes(u.von + ' -> ' + u.nach), 'Tabelle trägt ' + u.von);
  assert.ok(tab.includes('identity.pets -> pets.pets'), 'der Umzug der Tiere bleibt');
  assert.equal(UMZUEGE.length, 52);
  for (const u of UMZUEGE) assert.equal(u.von.split('.')[1], u.nach.split('.')[1], 'Feld-ID bleibt: ' + u.von);
});

test('[Betrieb-Teilung·1] ein 94er-Depot: jeder der 52 Werte steht unter dem Ziel, nichts mehr unter der Quelle, Nebenablagen und Kennungen mit', () => {
  const { V } = ladeKern();
  const d = altDepot();
  assert.equal(UMZUEGE.length, 52);
  V._feldUmzuegeAnwenden(d);
  pruefeUmgezogen(d, 'Kern');
  assert.equal(d.sektoren[VERTRETUNG].eigenesFeld, 'bleibt', 'ein nicht umgezogenes Feld bleibt');
  assert.equal(d.sektoren.identity.givenName, 'Erna');
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.equal(d.sensibelFelder[nb][nf], true, 'sensibel mit: ' + u.nach);
    assert.ok(!(d.sensibelFelder[vb] && vf in d.sensibelFelder[vb]), 'sensibel nicht mehr bei ' + u.von);
    assert.deepEqual(d.feldGueltigkeit[nb][nf], { bis: '2027-01-01' }, 'Gültigkeit mit: ' + u.nach);
    assert.ok(!(d.feldGueltigkeit[vb] && vf in d.feldGueltigkeit[vb]), 'Gültigkeit nicht mehr bei ' + u.von);
  }
  const k = d.zusammenstellungen[0].kennungen;
  assert.ok(k.includes('pro-register-meldungen.tpl_lei[0].tpl_probe'), 'Listen-Kennung mit Unterfeld');
  assert.ok(k.includes('pro-register-meldungen.tpl_gs1_numbers'), 'Text-Kennung');
  assert.ok(k.includes('identity.tpl_legal_form_exact'), 'tpl_legal_form_exact wird nicht von tpl_legal_form verschluckt');
  assert.ok(k.includes('identity.givenName'));
  assert.ok(!k.some((x) => x.startsWith(BETRIEB + '.') || x.startsWith(VERTRETUNG + '.')), 'keine alte Kennung übrig');
  const vorher = JSON.stringify(d);
  V._feldUmzuegeAnwenden(d);
  assert.equal(JSON.stringify(d), vorher, 'ein zweiter Lauf ändert nichts');
});

/* Die Schemastufe selbst. Die neuen Bereiche sind erst mit den Bereichsdefinitionen da; bis dahin hält der Kern einen Wert
   unter einem Bereich, den das Produkt nicht führt, in `bereicheVerwaist` unter dem NEUEN Bereich (er geht nicht verloren und
   wird von der Definition geweckt). Darum sucht diese Probe den Wert unter dem Ziel in `sektoren` ODER dort. */
function findeUnterZiel(d, nb, nf) {
  if (d.sektoren[nb] && nf in d.sektoren[nb]) return d.sektoren[nb][nf];
  return d.bereicheVerwaist && d.bereicheVerwaist[nb] ? d.bereicheVerwaist[nb][nf] : undefined;
}
test('[Betrieb-Teilung·Stufe] depotNormalisieren hebt ein altes Depot auf die Stufe des Umzugs (106); kein Wert bleibt unter dem alten Bereich, keiner geht verloren', () => {
  const { V } = ladeKern();
  const d = altDepot();
  V.depotNormalisieren(d);
  assert.equal(d.schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.ok(d.schemaVersion >= 106, 'mindestens Stufe 106');
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.deepEqual(findeUnterZiel(d, nb, nf), wertFuer(vf), 'Wert unter ' + u.nach);
    assert.ok(!(d.sektoren[vb] && vf in d.sektoren[vb]), 'nichts mehr in sektoren unter ' + u.von);
    assert.ok(!(d.bereicheVerwaist && d.bereicheVerwaist[vb] && vf in d.bereicheVerwaist[vb]), 'nichts mehr verwaist unter ' + u.von);
  }
  const k = d.zusammenstellungen[0].kennungen;
  assert.ok(!k.some((x) => x.startsWith(BETRIEB + '.') || x.startsWith(VERTRETUNG + '.')), 'keine alte Kennung übrig');
  // Ein zweiter Lauf verliert nichts (die Rettung verwaister Werte darf Angaben zwischen `bereicheVerwaist` und `sektoren` bewegen).
  V.depotNormalisieren(d);
  for (const u of UMZUEGE) {
    const [, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.deepEqual(findeUnterZiel(d, nb, nf), wertFuer(vf), 'nach dem zweiten Lauf noch da: ' + u.nach);
  }
});

test('[Betrieb-Teilung·Kreise] ein Kreis mit dem alten Bereich bekommt die neuen dazu, die Ausnahme zieht mit; ein anderer Kreis gewinnt nichts aus der Teilung', () => {
  const { V } = ladeKern();
  const d = altDepot();
  V._feldUmzuegeAnwenden(d);
  const [a, b] = d.empfaengerkreise;
  assert.ok(a.bausteine.includes('bereich:' + BETRIEB), 'der alte Baustein bleibt');
  for (const nb of Object.keys(ZIELE_BETRIEB)) assert.ok(a.bausteine.includes('bereich:' + nb), 'Kreis A bekommt ' + nb);
  // Die Ausnahme zieht mit; dazu je neuem Bereich die Abwahl der leeren Notiz (Umfang bleibt, belegt von der Klassenprobe der Kreis-Verengung).
  assert.deepEqual(a.ausnahmen.slice().sort(), ['pro-beschaeftigte-arbeitsschutz.tpl_accident_insurance_membership']
    .concat(Object.keys(ZIELE_BETRIEB).map((nb) => nb + '.notiz')).sort());
  assert.ok(!b.bausteine.some((x) => /^bereich:pro-/.test(x)), 'Kreis nur mit Identität: kein Pro-Bereich dazu');
  assert.deepEqual(b.bausteine.filter((x) => x !== 'bereich:pets'), ['bereich:identity'], 'sonst nur der Umzug der Tiere');
});

test('[Betrieb-Teilung·Konflikt] steht am Ziel schon ein Wert, bleibt die Quelle stehen — kein Überschreiben', () => {
  const { V } = ladeKern();
  const d = altDepot();
  d.sektoren.identity.tpl_legal_form = 'GmbH';
  V._feldUmzuegeAnwenden(d);
  assert.equal(d.sektoren.identity.tpl_legal_form, 'GmbH');
  assert.equal(d.sektoren[VERTRETUNG].tpl_legal_form, 'Wert tpl_legal_form', 'die Quelle bleibt stehen');
});

test('[Betrieb-Teilung·Lese-App] dieselbe 94er-Datei: die Lese-App zieht dieselben Werte um, der Block steht byte-gleich', () => {
  const L = ladeLesen(); const V = L.V || L;
  const d = altDepot();
  V._foldVollmachtenLesen(d);
  pruefeUmgezogen(d, 'Lese-App');
  const block = (datei) => {
    const t = fs.readFileSync(path.join(__dirname, '..', datei), 'utf8');
    const a = t.indexOf('/* >>> FELD-UMZUG-BLOCK BEGIN'); const e = t.indexOf('/* <<< FELD-UMZUG-BLOCK END <<< */');
    assert.ok(a >= 0 && e > a, datei + ' trägt den Block');
    return t.slice(a, e);
  };
  assert.equal(block('vivodepot-lesen.html'), block('vivodepot.html'));
});

test('[Betrieb-Teilung·Rot-Beweis] ohne die neuen Tabelleneinträge (Tabelle auf den alten Stand gekürzt) fehlt der Wert unter dem Ziel', () => {
  const { V } = ladeKern();
  const alt = V.FELD_UMZUEGE.filter((u) => u.von === 'identity.pets');
  assert.equal(alt.length, 1);
  const d = altDepot();
  V._feldUmzuegeAnwenden(d, alt);
  const u = UMZUEGE[0]; const [nb, nf] = u.nach.split('.');
  assert.ok(!(d.sektoren[nb] && nf in d.sektoren[nb]), 'mit der alten Tabelle zieht nichts um');
  assert.ok(u.von.split('.')[1] in d.sektoren[BETRIEB], 'der Wert steht noch unter der Quelle');
  assert.throws(() => pruefeUmgezogen(d, 'alte Tabelle'), /Wert unter/);
});

/* Rundweg (Datenverlust-Klasse, volle Regel, 30.11.2026): ein Depot von vor dem Umzug wird gespeichert und mit dem Passwort
   wieder geöffnet. Danach steht jeder der 52 Werte genau einmal unter seinem Ziel, nichts unter der Quelle, nichts verloren. */
test('[Betrieb-Teilung·Rundweg] ein 104er-Depot: speichern, mit Passwort öffnen, jeder der 52 Werte genau einmal am Ziel', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  const d = V.getData();
  const alt = altDepot();
  for (const [b, w] of Object.entries(alt.sektoren)) d.sektoren[b] = Object.assign({}, d.sektoren[b] || {}, kopie(w));
  d.schemaVersion = 104;
  const umschlag = await V.depotSerialisieren();
  const leser = ladeKern().V;
  await leser.depotLaden(umschlag, 'pw');
  const neu = kopie(leser.getData());
  assert.equal(neu.schemaVersion, leser.SCHEMA_VERSION_AKTUELL);
  assert.ok(neu.schemaVersion >= 106, 'nach dem Öffnen mindestens Stufe 106');
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.deepEqual(findeUnterZiel(neu, nb, nf), wertFuer(vf), 'Wert unter ' + u.nach);
    const orte = Object.entries(neu.sektoren).filter(([, s]) => s && vf in s).map(([b]) => b);
    assert.deepEqual(orte.filter((b) => b !== nb), [], vf + ' steht nur unter ' + nb);
    assert.ok(!(neu.sektoren[vb] && vf in neu.sektoren[vb]), 'nichts mehr unter ' + u.von);
  }
  assert.equal(neu.sektoren[VERTRETUNG].eigenesFeld, 'bleibt', 'ein nicht umziehendes Feld bleibt');
});

/* ── Rundweg im ausgelieferten Pro-Kern (Gegenlesung Pro 2, 30.11.2026, F1/F2/F7) ──────────────────────────────────────────────
   Der blanke Kern führt die neuen Pro-Bereiche nicht; dort darf ein Wert in `bereicheVerwaist` warten. Im Pro-Kern kennt das Produkt
   jeden Zielbereich: Jeder der 52 Werte steht danach in `sektoren` unter dem Ziel, genau einmal über `sektoren` UND
   `bereicheVerwaist`, mit seinen Nebenablagen (sensibel, Gültigkeit). Geprüft über drei Wege: Öffnen mit Passwort, Öffnen mit dem
   Wiederherstellungs-Code, und das Einspielen einer Sicherung von vor dem Umzug in einen Kern, der schon ein neues Depot offen hat. */
const os = require('node:os');
let _proHtml = null;
function proKernNeu() {
  if (!_proHtml) {
    const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
    const VP = require('../tools/lib/vier-produkte.js');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-umzug-'));
    process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
    const p = VP.PRODUKTE.find((x) => x.slug === 'pro-de');
    const r = konfektionieren({ ziel: path.join(tmp, 'pro-de'), slug: 'pro-de', modulauswahl: [],
      vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: VP.modulDateienFuer(p) });
    _proHtml = path.join(r.ordner, 'vivodepot.html');
  }
  return ladeKern({ htmlPfad: _proHtml }).V;
}
function orteDesFelds(d, f) {
  const orte = [];
  for (const [ablage, wo] of [['sektoren', d.sektoren], ['verwaist', d.bereicheVerwaist]]) {
    for (const [b, s] of Object.entries(wo || {})) if (s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(s, f)) orte.push(ablage + '.' + b);
  }
  return orte;
}
async function altesDepotImProKern(V, pw) {
  await V.depotAnlegen(pw);
  const d = V.getData();
  const alt = altDepot();
  for (const [b, w] of Object.entries(alt.sektoren)) d.sektoren[b] = Object.assign({}, d.sektoren[b] || {}, kopie(w));
  for (const abl of ['sensibelFelder', 'feldGueltigkeit']) {
    d[abl] = d[abl] || {};
    for (const [b, w] of Object.entries(alt[abl])) d[abl][b] = Object.assign({}, d[abl][b] || {}, kopie(w));
  }
  d.schemaVersion = 104;
  return d;
}
function pruefeAmZielImProKern(neu, was) {
  assert.ok(neu.schemaVersion >= 106, was + ': mindestens Stufe 106');
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    assert.deepEqual(neu.sektoren[nb] && neu.sektoren[nb][nf], wertFuer(vf), was + ': Wert in sektoren unter ' + u.nach + ' (nicht verwaist)');
    assert.deepEqual(orteDesFelds(neu, vf), ['sektoren.' + nb], was + ': ' + vf + ' steht genau einmal');
    assert.equal(neu.sensibelFelder && neu.sensibelFelder[nb] && neu.sensibelFelder[nb][nf], true, was + ': sensibel mit ' + u.nach);
    assert.ok(!(neu.sensibelFelder && neu.sensibelFelder[vb] && vf in neu.sensibelFelder[vb]), was + ': sensibel nicht mehr bei ' + u.von);
    assert.deepEqual(neu.feldGueltigkeit && neu.feldGueltigkeit[nb] && neu.feldGueltigkeit[nb][nf], { bis: '2027-01-01' }, was + ': Gültigkeit mit ' + u.nach);
  }
  assert.equal(neu.sektoren[VERTRETUNG].eigenesFeld, 'bleibt', was + ': ein nicht umziehendes Feld bleibt');
}

test('[Betrieb-Teilung·Rundweg·Pro·Passwort] Pro-Kern: ein 104er-Depot speichern und mit Passwort öffnen; jeder Wert genau einmal in sektoren am Ziel', async () => {
  const V = proKernNeu();
  await altesDepotImProKern(V, 'pw');
  const umschlag = await V.depotSerialisieren();
  const leser = proKernNeu();
  await leser.depotLaden(umschlag, 'pw');
  pruefeAmZielImProKern(kopie(leser.getData()), 'Passwort');
});

test('[Betrieb-Teilung·Rundweg·Pro·Code] Pro-Kern: dasselbe Depot mit dem Wiederherstellungs-Code geöffnet', async () => {
  const V = proKernNeu();
  await altesDepotImProKern(V, 'pw');
  const code = V.whcCodeErzeugen();
  await V.whcHuelleWickeln('pw', code.slice(0, V.WHC_STELLEN));
  const umschlag = JSON.parse(JSON.stringify(await V.depotSerialisieren()));
  const leser = proKernNeu();
  await leser.depotMitCodeLaden(umschlag, V.whcCodeGruppiert(code), 'pw-neu');
  pruefeAmZielImProKern(kopie(leser.getData()), 'Wiederherstellungs-Code');
});

test('[Betrieb-Teilung·Rundweg·Pro·Sicherung] eine Sicherung von vor dem Umzug, eingespielt in einen Kern mit offenem neuem Depot', async () => {
  const V = proKernNeu();
  await altesDepotImProKern(V, 'pw');
  const sicherung = JSON.parse(JSON.stringify(await V.depotSerialisieren()));
  const leser = proKernNeu();
  await leser.depotAnlegen('pw');
  leser.getData().sektoren['pro-register-meldungen'] = { tpl_lei: [{ id: 'neu', tpl_probe: 'aus dem neuen Depot' }] };
  await leser.depotLaden(sicherung, 'pw');
  const neu = kopie(leser.getData());
  pruefeAmZielImProKern(neu, 'Sicherung');
  assert.ok(!JSON.stringify(neu).includes('aus dem neuen Depot'), 'nichts aus dem vorher offenen Depot mischt sich hinein');
});

/* F6 (Gegenlesung Pro 2): steht am Ziel schon ein Eintrag einer Nebenablage, geht die Markierung „sensibel“ der Quelle nicht verloren.
   Ein Schutz wird beim Umzug nie schwächer. */
test('[Betrieb-Teilung·Nebenablage·sensibel] Ziel hat schon eine Nebenablage ohne sensibel; die Quelle war sensibel: das Ziel bleibt sensibel', () => {
  const { V } = ladeKern();
  const d = altDepot();
  const u = UMZUEGE[0]; const [, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
  d.sensibelFelder[nb] = { [nf]: false };
  V._feldUmzuegeAnwenden(d);
  assert.deepEqual(d.sektoren[nb][nf], wertFuer(vf), 'der Wert zieht um');
  assert.equal(d.sensibelFelder[nb][nf], true, 'die Markierung sensibel der Quelle bleibt am Ziel');
});

/* F5 (Gegenlesung 30.11.2026): steht am Ziel schon DERSELBE Wert, bleibt kein unsichtbarer Rest an der Quelle; der Wert steht
   genau einmal am Ziel. Verschiedene Werte bleiben unberührt (Probe [Betrieb-Teilung·Konflikt]). */
test('[Betrieb-Teilung·Konflikt·gleich] derselbe Wert an Quelle und Ziel: die Quelle entfällt, der Wert steht einmal am Ziel', () => {
  const { V } = ladeKern();
  const d = altDepot();
  d.sektoren.identity.tpl_legal_form = 'Wert tpl_legal_form';
  V._feldUmzuegeAnwenden(d);
  assert.equal(d.sektoren.identity.tpl_legal_form, 'Wert tpl_legal_form');
  assert.ok(!('tpl_legal_form' in d.sektoren[VERTRETUNG]), 'kein Rest an der Quelle');
  assert.equal(d.sensibelFelder.identity.tpl_legal_form, true, 'sensibel zieht mit');
});

/* F5, zweiter Fall (30.11.2026): steht am Ziel ein ANDERER Wert, bleibt der alte an der Quelle und die Person sieht ihn in der
   Ansicht des alten Bereichs, beschriftet wie das Feld am neuen Ort. Nichts wird still verworfen. Im Pro-Kern, über Speichern und Öffnen. */
test('[Betrieb-Teilung·Konflikt·verschieden] Pro-Kern: der abweichende alte Wert bleibt erhalten und steht sichtbar im alten Bereich', async () => {
  const V = proKernNeu();
  const d = await altesDepotImProKern(V, 'pw');
  d.sektoren.identity.tpl_legal_form = 'GmbH';
  const umschlag = await V.depotSerialisieren();
  const leser = proKernNeu();
  await leser.depotLaden(umschlag, 'pw');
  const neu = leser.getData();
  assert.equal(neu.sektoren.identity.tpl_legal_form, 'GmbH', 'der Wert am Ziel bleibt');
  assert.equal(neu.sektoren[VERTRETUNG].tpl_legal_form, 'Wert tpl_legal_form', 'der alte Wert bleibt an der Quelle');
  const reste = leser.umzugsResteModell(VERTRETUNG, neu.sektoren[VERTRETUNG]);
  assert.deepEqual(reste.map((r) => [r.feld, r.nachBereich, r.text]), [['tpl_legal_form', 'identity', 'Wert tpl_legal_form']]);
  assert.ok(reste[0].label && reste[0].label !== 'tpl_legal_form', 'beschriftet wie das Feld am neuen Ort');
  const html = leser.umzugsResteHTML(VERTRETUNG, neu.sektoren[VERTRETUNG]);
  // Die Ansicht maskiert („Identität & Person“ steht dort als „Identität &amp; Person“); verglichen wird mit dem maskierten Namen.
  const maskiert = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  assert.ok(html.includes('Wert tpl_legal_form') && html.includes(maskiert(reste[0].bereichLabel)), 'Wert und neuer Bereich stehen in der Ansicht');
  assert.equal(leser.umzugsResteHTML(BETRIEB, neu.sektoren[BETRIEB] || {}), '', 'ohne Konflikt keine Anzeige');
});

/* ── Anzeige am neuen Ort nach Speichern und Wiederöffnen (Klasse Datenverlust, 01.12.2026) ─────────────────────────────────────
   Die Rundwege oben prüfen die Ablage. Diese Probe prüft, was die Person sieht: ein altes Depot (Stufe 104) trägt für jedes der 52
   umziehenden Felder einen echten Wert, bei Listen im ersten Text-Unterfeld der Vorlage. Gespeichert, mit Passwort im Pro-Kern
   geöffnet, zeigt der Bereich am neuen Ort jeden Wert, und der alte Bereich zeigt ihn nicht mehr. Rot-Beweis: dieselben Werte nur in
   den Speicher des offenen Depots unter den alten Bereich gelegt, ohne Speichern und Öffnen (keine Normalisierung, kein Umzug): der Wert
   fehlt am neuen Ort. */
function vorlagenFeld(bereich, feldId) {
  const datei = bereich === 'identity' ? 'vivodepot-identity-pro.json' : 'vivodepot-' + bereich + '.json';
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'bereich-templates', datei), 'utf8'));
  for (const b of Object.values(j.bereiche || {})) for (const s of b.sektionen || []) for (const f of s.felder || []) if (f.id === feldId) return f;
  return null;
}
function anzeigeWert(u) {
  const [nb, nf] = u.nach.split('.');
  const f = vorlagenFeld(nb, nf);
  assert.ok(f, 'Vorbedingung: ' + u.nach + ' steht in der Vorlage');
  /* Mit Endzeichen: sonst steckt „Anzeige tpl_legal_form“ in „Anzeige tpl_legal_form_exact“, und ein Abgleich mit includes fände den falschen Wert. */
  const text = 'Anzeige ' + nf + '.';
  if (f.typ !== 'liste') return { wert: text, text };
  const uf = (f.unterFelder || []).find((x) => x.typ === 'text');
  assert.ok(uf, 'Vorbedingung: ' + u.nach + ' hat ein Text-Unterfeld');
  return { wert: [{ id: 'e1', [uf.id]: text }], text };
}
function proKernMitDokument() {
  proKernNeu();
  return ladeKern({ htmlPfad: _proHtml });
}
async function anzeigeNachRundweg(ohneUmzug) {
  const erst = proKernMitDokument();
  const { V } = erst;
  await V.depotAnlegen('pw');
  const d = V.getData();
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.');
    d.sektoren[vb] = d.sektoren[vb] || {};
    d.sektoren[vb][vf] = anzeigeWert(u).wert;
  }
  d.schemaVersion = 104;
  let leser = erst;
  if (!ohneUmzug) {
    const umschlag = await V.depotSerialisieren();
    leser = proKernMitDokument();
    await leser.V.depotLaden(umschlag, 'pw');
  }
  const html = {};
  for (const b of new Set(UMZUEGE.flatMap((u) => [u.von.split('.')[0], u.nach.split('.')[0]]))) {
    leser.V.renderSektor(b);
    html[b] = leser.document.getElementById('content').innerHTML;
  }
  return html;
}
test('[Betrieb-Teilung·Anzeige·Prüftext] kein Prüftext steckt in einem anderen, ein Abgleich mit includes trifft nur seinen eigenen Wert', () => {
  const texte = UMZUEGE.map((u) => anzeigeWert(u).text);
  const steckt = (liste) => liste.flatMap((a, i) => liste.filter((b, j) => i !== j && b.includes(a)).map((b) => a + ' in ' + b));
  assert.deepEqual(steckt(texte), []);
  /* Rot-Beweis: ohne Endzeichen steckt „Anzeige tpl_legal_form“ in „Anzeige tpl_legal_form_exact“. */
  assert.ok(steckt(texte.map((t) => t.replace(/\.$/, ''))).includes('Anzeige tpl_legal_form in Anzeige tpl_legal_form_exact'));
});

test('[Betrieb-Teilung·Anzeige·Pro] ein altes Depot gespeichert und wieder geöffnet: jeder der 52 Werte steht sichtbar am neuen Ort, nicht mehr am alten', async () => {
  const html = await anzeigeNachRundweg(false);
  const fehlt = []; const doppelt = [];
  for (const u of UMZUEGE) {
    const vb = u.von.split('.')[0]; const nb = u.nach.split('.')[0]; const { text } = anzeigeWert(u);
    if (!html[nb].includes(text)) fehlt.push(u.nach);
    if (html[vb].includes(text)) doppelt.push(u.von);
  }
  assert.deepEqual(fehlt, [], 'am neuen Ort nicht zu sehen');
  assert.deepEqual(doppelt, [], 'am alten Ort noch zu sehen');
});
test('[Betrieb-Teilung·Anzeige·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert am neuen Ort', async () => {
  const html = await anzeigeNachRundweg(true);
  const fehlt = UMZUEGE.filter((u) => !html[u.nach.split('.')[0]].includes(anzeigeWert(u).text));
  assert.ok(fehlt.length > 0, 'ohne Umzug muss die Probe rot werden');
});

/* ── Zweites Speichern und Öffnen, Ausgabe unter dem neuen Bereich (Klasse Datenverlust, 01.12.2026) ────────────────────────────
   (b) Nach dem Umzug wird das Depot ein zweites Mal gespeichert und in einem frischen Pro-Kern geöffnet: jeder der 52 Werte steht
   danach in der Ablage am neuen Ort und nicht am alten. (c) Der Datensatz-Export (`zusammenstellungDatensatz`, dieselbe Ausgabe wie
   die Herausgabe) und das PDF-Modell daraus (`anlassPdfModell`) tragen jeden der 52 Werte unter dem neuen Bereich. Rot-Beweis je Probe: dieselbe Prüfung gegen das offene Depot
   ohne Speichern und Öffnen (kein Umzug) wird rot. */
async function depotNachRundwegen(anzahl) {
  const erst = proKernMitDokument();
  await erst.V.depotAnlegen('pw');
  const d = erst.V.getData();
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.');
    d.sektoren[vb] = d.sektoren[vb] || {};
    d.sektoren[vb][vf] = anzeigeWert(u).wert;
  }
  d.schemaVersion = 104;
  let leser = erst;
  for (let i = 0; i < anzahl; i++) {
    const umschlag = await leser.V.depotSerialisieren();
    leser = proKernMitDokument();
    await leser.V.depotLaden(umschlag, 'pw');
  }
  return leser.V;
}
function ablageAbweichungen(V) {
  const d = V.getData(); const fehlt = []; const doppelt = [];
  for (const u of UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    const neu = d.sektoren && d.sektoren[nb] && d.sektoren[nb][nf];
    if (!neu || !JSON.stringify(neu).includes(anzeigeWert(u).text)) fehlt.push(u.nach);
    const alt = d.sektoren && d.sektoren[vb] && d.sektoren[vb][vf];
    if (alt && JSON.stringify(alt).includes(anzeigeWert(u).text)) doppelt.push(u.von);
  }
  return { fehlt, doppelt };
}
function exportFehlt(V) {
  const kennungen = UMZUEGE.map((u) => { const [nb, nf] = u.nach.split('.'); return V.kennungBauen({ sektor: nb, feld: nf }); });
  const ds = V.zusammenstellungDatensatz(kennungen, null, { sensibel: true });
  assert.ok(ds && Array.isArray(ds.felder), 'Vorbedingung: der Datensatz entsteht');
  const pdf = V.anlassPdfModell(ds);
  assert.ok(pdf && Array.isArray(pdf.bereiche), 'Vorbedingung: das PDF-Modell entsteht');
  const fehlt = [];
  for (const u of UMZUEGE) {
    const [nb, nf] = u.nach.split('.'); const { text } = anzeigeWert(u);
    const e = ds.felder.find((x) => x.bereich === nb && x.feld === nf);
    if (!e || !JSON.stringify([e.wert, e.roh]).includes(text)) fehlt.push('Datensatz ' + u.nach);
    const b = pdf.bereiche.find((x) => x.id === nb);
    if (!b || !JSON.stringify(b.sektionen).includes(text)) fehlt.push('PDF ' + u.nach);
  }
  return fehlt;
}
test('[Betrieb-Teilung·Zweiter-Rundweg·Pro] nach dem Umzug noch einmal gespeichert und geöffnet: jeder der 52 Werte steht am neuen Ort, nicht am alten', async () => {
  const { fehlt, doppelt } = ablageAbweichungen(await depotNachRundwegen(2));
  assert.deepEqual(fehlt, [], 'nach dem zweiten Öffnen nicht am neuen Ort');
  assert.deepEqual(doppelt, [], 'nach dem zweiten Öffnen wieder am alten Ort');
});
test('[Betrieb-Teilung·Zweiter-Rundweg·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert am neuen Ort', async () => {
  const { fehlt, doppelt } = ablageAbweichungen(await depotNachRundwegen(0));
  assert.equal(fehlt.length, UMZUEGE.length, 'ohne Umzug muss jeder Wert am neuen Ort fehlen');
  assert.equal(doppelt.length, UMZUEGE.length, 'ohne Umzug steht jeder Wert am alten Ort');
});
test('[Betrieb-Teilung·Ausgabe·Pro] der Datensatz-Export und das PDF-Modell tragen jeden der 52 Werte unter dem neuen Bereich, auch nach dem zweiten Öffnen', async () => {
  assert.deepEqual(exportFehlt(await depotNachRundwegen(1)), [], 'nach dem ersten Öffnen nicht im Export unter dem neuen Bereich');
  assert.deepEqual(exportFehlt(await depotNachRundwegen(2)), [], 'nach dem zweiten Öffnen nicht im Export unter dem neuen Bereich');
});
test('[Betrieb-Teilung·Ausgabe·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert in Datensatz und PDF-Modell unter dem neuen Bereich', async () => {
  assert.equal(exportFehlt(await depotNachRundwegen(0)).length, 2 * UMZUEGE.length, 'ohne Umzug muss die Ausgabe rot werden');
});
