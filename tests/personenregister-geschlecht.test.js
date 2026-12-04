'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Das Geschlecht: besonders geschützt, im Register der Menschen geführt, für die Anzeige eines Sterbefalls ausdrücklich gewählt
   ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Ein heikles Feld eines amtlichen Formulars wird abgebildet und besonders geschützt, nicht weggelassen. Gehalten wird:
   (a) `identity.gender` ist sensibel: in einer Antwort auf eine Anfrage geht es ohne Freigabe nicht mit.
   (b) Mit Freigabe trägt die Datei zur Nachricht 084021 das Geschlecht als Code mit listVersionID="1"; ohne Freigabe entsteht
       keine Datei (Grund `pflichtangabe-fehlt`), und die Übersicht der Antwort sagt es in einem Satz.
   (c) Das Register der Menschen führt `gender` je Person, sensibel, mit denselben Werten wie `identity.gender`. Es hat keinen
       Leser in einer Ausgabe (das Unterfeld steht nicht in PERSON_REGISTER_UNTERFELDER); der Teil der 084021, der es lesen wird,
       ist ein eigener Posten.
   (d) Der FHIR-Patient (IPS-Bündel und Hülle des Verwahrungsnachweises) trägt `gender` nur mit Freigabe.
   (e) Die Wege, die ganze Bereiche ausgeben (Voll-Export JSON, PDF eines Bereichs), halten das Geschlecht ohne Freigabe zurück.
   (f) Steht „keine Angabe“ (`k`), entsteht ohne Wahl keine Datei; die Übersicht nennt den Grund und bietet die vier Werte des
       Registers an (männlich, weiblich, divers, im Register ohne Geschlechtseintrag).
   (g) Nach der Wahl trägt die Datei diesen Code; die Angabe `k` im Depot bleibt, wenn die Person sie nicht übernimmt.
   (h) Der Wert „im Register ohne Geschlechtseintrag“ (`x`) geht auf Code `x` der Codeliste geschlecht_1 (Version 1).
   `k` wird nie umgeschlüsselt: es ist die Entscheidung der Person über ihre Angabe, kein Eintrag im Register.
   (i) Wo die Person nicht bearbeiten darf (Nur-lesen-Zustand, Notfall), gibt es das Häkchen zur Übernahme nicht, und die
       Übernahme schreibt nichts; die Wahl für die Antwort bleibt möglich. Geschrieben wird erst nach der Ausgabe (der Aufrufer
       hängt die Übernahme in ANTWORT_NACH_AUSGABE an den Datensatz; gelesen an der Stelle, die die Anfrage als beantwortet vermerkt).
   (j) FHIR nach den deutschen Basisprofilen (de.basisprofil.r4 1.6.0, gender-amtlich-de): x geht als 'other' mit X, d als
       'other' mit D hinaus; auf dem Rückweg bleibt x x und d d, nicht „keine Angabe“.
   Rot-Beweis: am Kern vor diesem Posten (KERN_HTML_PATH auf den Stand davor) fallen alle Fälle (a) bis (j).
   Die Prüfung gegen die XSD läuft nicht in der Suite (ohne Genehmigung der KoSIT liegt keine XSD im Repo); gehalten werden hier
   Element, Code und Pflichtattribut, wie die gepinnten Schemata sie verlangen.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const FORMAT = 'xpersonenstand-sterbefall';
const IDENTITAET = { givenName: 'Gerda', familyName: 'Beispiel', birthDate: '1941-05-17', city: 'Beispielstadt' };
const KENNUNGEN = ['identity.givenName', 'identity.familyName', 'identity.birthDate', 'identity.gender', 'identity.city'];
const VIER_WERTE = ['m', 'w', 'd', 'x'];

async function kern(gender) {
  const { V } = ladeKern({ backen: true });   // Absicht: volles Produkt, auch beim Rot-Beweis über KERN_HTML_PATH
  await V.depotAnlegen('geschlecht-probe-pw-2026');
  V.akteurSelbstErklaeren('Inhaberin');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, IDENTITAET, gender === undefined ? {} : { gender });
  V.setData(d);
  return V;
}
function anfrage(format = FORMAT) {
  return { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Bestattungshaus Beispiel', zweck: 'Anzeige eines Sterbefalls',
    grundlage: '§ 29 PStG', vorgang: 'TF-G', gestelltAm: '2026-11-23', gueltigBis: '2099-12-31',
    felder: KENNUNGEN.map((k) => ({ kennung: k, zweck: 'Anzeige beim Standesamt', pflicht: false })),
    antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid', format } };
}
async function antwort(V, optionen) {
  const ds = await V.anfrageAntwortDatensatzGeprueft({ anfrage: anfrage() }, optionen || { sensibel: false });
  assert.ok(ds, 'die Anfrage ist gültig');
  return JSON.parse(JSON.stringify(ds));
}
function geschlechtElement(xml) {
  const m = /<xps:geschlecht\s+listVersionID="([^"]*)"><code xmlns="">([^<]*)<\/code><\/xps:geschlecht>/.exec(xml || '');
  return m ? { version: m[1], code: m[2] } : null;
}

test('(a) identity.gender ist sensibel und geht ohne Freigabe in keiner Antwort mit', async () => {
  const V = await kern('w');
  assert.equal(V.feldIstSensibel(V.feldDefFuer('identity', 'gender'), 'identity'), true, 'identity.gender ist sensibel');
  const ds = await antwort(V);
  assert.ok(!(ds.felder || []).some((f) => /gender/.test(String(f.kennung))), 'ohne Freigabe steht das Geschlecht nicht in der Antwort');
});

test('(b) mit Freigabe Code und listVersionID="1"; ohne Freigabe keine Datei und der Satz in der Übersicht', async () => {
  const V = await kern('w');
  const mit = await antwort(V, { sensibel: true });
  assert.deepEqual(geschlechtElement(mit.zieldatei && mit.zieldatei.inhalt), { version: '1', code: 'w' });
  const ohne = await antwort(V);
  assert.equal(ohne.zieldatei && ohne.zieldatei.grund, 'pflichtangabe-fehlt');
  const m = V.sterbefallGeschlechtModell(anfrage());
  assert.ok(m && m.art === 'hinweis' && typeof m.satz === 'string' && m.satz.length > 20, 'der Satz steht da: ' + JSON.stringify(m));
  assert.equal(V.sterbefallGeschlechtModell(anfrage('anderes-format')), null, 'ohne die Nachricht 084021 kein Satz');
});

test('(c) das Register der Menschen führt gender, sensibel, mit den Werten der Identität, ohne Leser in einer Ausgabe', async () => {
  const V = await kern('w');
  const u = V.MENSCHEN_REGISTER_FELD.unterFelder.find((x) => x.id === 'gender');
  assert.ok(u, 'Unterfeld gender im Register');
  assert.equal(u.sensibel, true, 'sensibel');
  const werte = (o) => (o.optionen || []).map((x) => x.wert).sort();
  assert.deepEqual(werte(u), werte(V.feldDefFuer('identity', 'gender')), 'dieselben Werte wie identity.gender');
  for (const o of u.optionen) assert.ok(o.label && o.label !== o.wert, 'Beschriftung für ' + o.wert);
  assert.ok(!Object.keys(V.PERSON_REGISTER_UNTERFELDER).includes('gender'), 'kein Leser in einer Ausgabe');
});

test('(d) der FHIR-Patient trägt gender nur mit Freigabe', async () => {
  const V = await kern('w');
  const patient = (b) => b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.equal(patient(V.fhirIpsBundle(null, { sensibel: true })).gender, 'female', 'mit Freigabe wie bisher');
  assert.equal(patient(V.fhirIpsBundle(null, { sensibel: false })).gender, undefined, 'ohne Freigabe kein gender');
});

test('(e) Voll-Export JSON und PDF des Bereichs halten das Geschlecht ohne Freigabe zurück', async () => {
  const V = await kern('w');
  const voll = (o) => { const r = V.vollExportJSON(o); return typeof r === 'string' ? JSON.parse(r) : r; };
  const id = (j) => (j && j.depot && j.depot.sektoren && j.depot.sektoren.identity) || {};   // Hülle: { _typ, …, depot }
  assert.equal(id(voll({ sensibel: true })).gender, 'w', 'mit Freigabe geht es mit');
  assert.equal(id(voll({ sensibel: false })).gender, undefined, 'ohne Freigabe nicht');
  // Das PDF-Modell nennt die Zeile auch ohne Freigabe, aber mit dem Satz „nur mit Freigabe sichtbar“ statt des Werts.
  const def = V.feldDefFuer('identity', 'gender');
  const weiblich = def.optionen.find((o) => o.wert === 'w').label;
  const zeile = (o) => {
    const z = [];
    JSON.stringify(V.bereichVollModell('identity', o), (k, v) => { if (v && v.label === def.label) z.push(v); return v; });
    return z[0] || null;
  };
  assert.equal((zeile({ sensibel: true }) || {}).wert, weiblich, 'mit Freigabe steht der Wert im PDF-Modell');
  const ohne = zeile({ sensibel: false });
  assert.ok(!ohne || (ohne.wert !== weiblich && !String(ohne.wert).includes(weiblich)), 'ohne Freigabe nicht der Wert: ' + JSON.stringify(ohne));
});

test('(f) bei „keine Angabe“ ohne Wahl keine Datei; die Übersicht nennt den Grund und die vier Werte', async () => {
  const V = await kern('k');
  const ds = await antwort(V, { sensibel: true });
  assert.equal(ds.zieldatei && ds.zieldatei.grund, 'pflichtangabe-fehlt', 'k wird nicht umgeschlüsselt');
  const m = V.sterbefallGeschlechtModell(anfrage());
  assert.ok(m && m.art === 'wahl', 'Wahl angeboten: ' + JSON.stringify(m));
  assert.ok(typeof m.satz === 'string' && m.satz.length > 20);
  assert.deepEqual(m.werte.map((w) => w.wert), VIER_WERTE);
  for (const w of m.werte) assert.ok(w.label && w.label !== w.wert, 'Beschriftung für ' + w.wert);
  const html = V.sterbefallGeschlechtKopfHTML(m);
  assert.equal((html.match(/<option value="[mwdx]"/g) || []).length, 4, 'vier Werte zur Wahl');
  assert.ok(!/<option value="k"/.test(html), 'k steht nicht zur Wahl');
  assert.ok(/id="sterbefall-geschlecht-uebernehmen"/.test(html) && !/checked/.test(html) && !/<option value="[a-z]+"[^>]*selected/.test(html), 'nichts vorgewählt, auch nicht die Übernahme ins Depot (gewählt ist nur der Platzhalter)');
  assert.ok(html.includes('data-platzhalter="1">' + V.STRINGS.auswahlPlatzhalter + '</option>'), 'der Platzhalter kommt aus der einen Quelle aller Auswahlfelder');
  assert.ok(/<label class="export-uebersicht-zeile"><input type="checkbox" id="sterbefall-geschlecht-uebernehmen">/.test(html), 'Ankreuzzeile: Beschriftung neben dem Kästchen');
  // auch ohne Eintrag
  const V2 = await kern(undefined);
  assert.equal((V2.sterbefallGeschlechtModell(anfrage()) || {}).art, 'wahl');
});

test('(g) nach der Wahl trägt die Datei den gewählten Code; k im Depot bleibt', async () => {
  const V = await kern('k');
  const ds = await antwort(V, { sensibel: false, registerGeschlecht: 'w' });
  assert.deepEqual(geschlechtElement(ds.zieldatei && ds.zieldatei.inhalt), { version: '1', code: 'w' });
  assert.equal(V.getData().sektoren.identity.gender, 'k', 'die Angabe im Depot bleibt');
  assert.equal(V.sterbefallGeschlechtUebernehmen('k'), false, 'k wird nicht übernommen');
  assert.equal(V.getData().sektoren.identity.gender, 'k');
  assert.equal(V.sterbefallGeschlechtUebernehmen('w'), true, 'auf ausdrücklichen Wunsch übernommen');
  assert.equal(V.getData().sektoren.identity.gender, 'w');
  const V2 = await kern('k');
  const falsch = await antwort(V2, { sensibel: true, registerGeschlecht: 'k' });
  assert.equal(falsch.zieldatei && falsch.zieldatei.grund, 'pflichtangabe-fehlt', 'nur einer der vier Werte gilt als Wahl');
});

test('(h) „im Register ohne Geschlechtseintrag“ geht auf Code x', async () => {
  const V = await kern('x');
  const werte = V.feldDefFuer('identity', 'gender').optionen.map((o) => o.wert);
  assert.ok(werte.includes('x') && werte.includes('k'), 'x neu, k bleibt: ' + werte.join(','));
  const ds = await antwort(V, { sensibel: true });
  assert.deepEqual(geschlechtElement(ds.zieldatei && ds.zieldatei.inhalt), { version: '1', code: 'x' });
  assert.equal(V.XPS_GESCHLECHT.k, undefined, 'k hat keinen Code');
});

test('(i) ohne Bearbeitungsrecht kein Häkchen zur Übernahme und kein Schreiben; die Wahl bleibt', async () => {
  const V = await kern('k');
  const mit = V.sterbefallGeschlechtModell(anfrage());
  assert.ok(mit.uebernehmen && /id="sterbefall-geschlecht-uebernehmen"/.test(V.sterbefallGeschlechtKopfHTML(mit)), 'mit Recht: Häkchen da');
  V.Modus._setzeIntern('notfall');
  assert.equal(V.Modus.darfBearbeiten(), false, 'Lage: Nur lesen');
  const m = V.sterbefallGeschlechtModell(anfrage());
  assert.equal(m.art, 'wahl');
  assert.equal(m.uebernehmen, null);
  const html = V.sterbefallGeschlechtKopfHTML(m);
  assert.ok(!/sterbefall-geschlecht-uebernehmen/.test(html), 'kein Häkchen');
  assert.equal((html.match(/<option value="[mwdx]"/g) || []).length, 4, 'die Wahl bleibt');
  assert.equal(V.sterbefallGeschlechtUebernehmen('w'), false, 'nichts geschrieben');
  assert.equal(V.getData().sektoren.identity.gender, 'k');
  V.Modus._setzeIntern('anker');
});

test('(j) Rundweg über FHIR: x bleibt x, d bleibt d (gender-amtlich-de)', async () => {
  const URL = 'http://fhir.de/StructureDefinition/gender-amtlich-de';
  const SYS = 'http://fhir.de/CodeSystem/gender-amtlich-de';
  for (const [wert, code] of [['x', 'X'], ['d', 'D']]) {
    const V = await kern(wert);
    const bundle = V.fhirIpsBundle(null, { sensibel: true });
    const p = bundle.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
    assert.equal(p.gender, 'other', wert + ' geht als other');
    const ext = (p._gender && p._gender.extension) || [];
    assert.equal(ext.length, 1);
    assert.equal(ext[0].url, URL);
    assert.equal(ext[0].valueCoding.system, SYS);
    assert.equal(ext[0].valueCoding.code, code);
    const g = V._fhirIpsFelder(JSON.parse(JSON.stringify(bundle)), []).find((f) => f.sektorId === 'identity' && f.feldId === 'gender');
    assert.ok(g, 'gender kommt zurück');
    assert.equal(g.wert, wert, 'Rundweg ' + wert);
  }
  const V = await kern('w');
  const p = V.fhirIpsBundle(null, { sensibel: true }).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  assert.equal(p._gender, undefined, 'bei w keine Extension');
  // other ohne Extension bleibt d wie bisher
  const ohne = { resourceType: 'Bundle', type: 'document', entry: [{ resource: { resourceType: 'Patient', gender: 'other' } }] };
  const g = V._fhirIpsFelder(ohne, []).find((f) => f.feldId === 'gender');
  assert.equal(g && g.wert, 'd');
});

test('(k) ohne Bereich mit der Rolle ankerNameFelder bleibt das Geschlecht zurückgehalten (fail-closed)', async () => {
  // Gegenlesung 29.11.2026, Hinweis: fehlt die Identität über ihre Rolle, darf feldIstSensibel(undefined) das Feld nicht freigeben.
  // Rot-Beweis: gegen den Stand ohne diese Absicherung trägt der FHIR-Patient gender ohne Freigabe.
  const V = await kern('w');
  const patient = (b) => b.entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  const s = V._sektorAusKatalog('identity');
  const rollenAlt = s.rollen;
  s.rollen = Object.assign({}, rollenAlt); delete s.rollen.ankerNameFelder;
  assert.equal(V.bereichRolle('identity', 'ankerNameFelder'), null, 'Vorbedingung: die Identität trägt die Rolle nicht mehr');
  try {
    assert.equal(patient(V.fhirIpsBundle(null, { sensibel: false })).gender, undefined, 'ohne Rolle und ohne Freigabe kein gender');
    assert.equal(V.sterbefallGeschlechtModell(anfrage()), null, 'ohne Rolle keine Wahl und kein Hinweis zum Geschlecht');
  } finally {
    s.rollen = rollenAlt;
  }
  assert.equal(patient(V.fhirIpsBundle(null, { sensibel: false })).gender, undefined, 'mit Rolle wie (d)');
});
