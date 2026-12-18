'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Das Antwort-Schema hält, was der Kern schreibt (W1, Befund UEBERNAHME-OHNE-ABTIPPEN, 03.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Neben dem Anfrage-Schema liegt docs/template-generator/antwort-schema.json (draft 2020-12, ohne fremde Schlüssel). Wer
   eine Antwort einliest, prüft sie damit und übernimmt die Angaben, statt sie abzutippen.
   Gehalten wird:
   · KLASSE: Eine Anfrage nach JEDER Kennung, die der Kern kennt (so wie er seine Bereiche aufzählt), dazu eine unbekannte,
     wird in Privat und Pro beantwortet, mit Wert, Code-Form, Verweis und Vertretung. Jede Antwort validiert gegen das
     Schema. Ein neuer Schlüssel im Kern macht die Probe rot, bis das Schema ihn kennt.
   · SCHLÜSSELGLEICHHEIT: Jeder Schlüssel des Schemas kommt in einer dieser Antworten vor, außer den benannten
     (AUSSTEHEND unten, mit Grund). Ein Schlüssel, den der Kern nicht mehr schreibt, macht die Probe rot.
   · AUSSTEHEND SCHRUMPFT: Schreibt der Kern einen Pfad, der unter AUSSTEHEND steht, ist die Probe rot, bis der Eintrag
     gestrichen ist. Die Liste kann so nicht stehen bleiben, nachdem der Bau den Schlüssel liefert.
   ROT-BEWEIS: Ein fremder Schlüssel oben, ein fremder Schlüssel in einem Feld und ein fehlender Pflichtschlüssel werden
   gemeldet (Positivkontrolle unten).
   Liegt hier, weil sie Ajv braucht.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'template-generator', 'antwort-schema.json'), 'utf8'));
const PW = 'antwort-schema-pw-2026';
/* Schlüssel des Schemas, die diese Probe noch nicht erzeugt — mit Grund. Die Liste kann nur kürzer werden. */
const AUSSTEHEND = {
  antwortAuf: 'nur bei einer Anfrage aus einer geprüften Vorlage (U2-ADR-366); eigene Probe in tests/kette-07-die-anfrage.test.js',
};

function unterAusstehend(p, liste = AUSSTEHEND) { return Object.keys(liste).some((a) => p === a || p.startsWith(a + '[]') || p.startsWith(a + '.')); }
/* AUSSTEHEND-Einträge, deren Pfad der Kern schon schreibt (gesehen = Pfade aus echten Antworten). */
function ausstehendGeliefert(gesehen, liste = AUSSTEHEND) { return Object.keys(liste).filter((a) => [...gesehen].some((p) => unterAusstehend(p, { [a]: 1 }))); }

function pruefer() { return new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(SCHEMA); }
function fehler(pruefe, ds) { return pruefe(ds) ? [] : pruefe.errors.map((e) => (e.instancePath || '/') + ' ' + e.message + ' ' + JSON.stringify(e.params)); }

function alleKennungen(V) {
  const k = new Set();
  for (const b of V.bereicheAlle()) for (const s of (b.sektionen || [])) for (const f of (s.felder || [])) k.add(b.id + '.' + f.id);
  return [...k];
}
/* Am Verweis auf die Partnerin verlangt die Anfrage alle Personenfelder, die eine Anfrage nennen darf. Die Telefonnummer
   fehlt in den Klassenproben, damit `personen[].fehlend` entsteht; eine eigene Probe unten liefert sie. */
const VERWEIS_PERSON = 'people.spouseOrCivilPartner';
const PERSON_FELDER = ['name', 'familyName', 'givenName', 'birthDate', 'birthYear', 'birthPlace', 'street', 'houseNumber',
  'postalCode', 'city', 'telephone', 'deceased'].map((f) => 'people.person/' + f);
function anfrage(kennungen, format) {
  return { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe-Stelle', zweck: 'Probe', grundlage: 'Probe', vorgang: 'AS-1',
    gestelltAm: '2026-11-03', gueltigBis: '2099-12-31',
    felder: kennungen.map((k, i) => Object.assign({ kennung: k, zweck: 'Probe', pflicht: i % 2 === 0 },
      k === VERWEIS_PERSON ? { personFelder: PERSON_FELDER } : {})),
    antwort: Object.assign({ art: 'einmalpasswort', an: 'probe@beispiel.invalid' }, format ? { format } : {}) };
}
// Ein Ausgabe-Format-Modul, damit die Antwort eine Zieldatei trägt (W2).
const MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'antwort-schema-probe', richtung: 'export',
  sektor: 'identity', label: 'Probe', quelle: 'antrag', zuordnung: [{ feld: 'givenName', ziel: 'vorname' }] };
function institutionsVerweis(V) {
  for (const b of V.bereicheAlle()) for (const sek of (b.sektionen || [])) for (const f of (sek.felder || [])) {
    if ((f.typ !== 'ref' && f.typ !== 'refMehrfach') || f.entitaet !== 'institution') continue;
    const w = f.sichtbarWenn;
    return { bereich: b.id, feld: f.id, mehrfach: f.typ === 'refMehrfach', bedingung: (w && w.feld && 'wert' in w) ? { [w.feld]: w.wert } : {} };
  }
  return null;
}
async function depot(produkt, mitTelefon) {
  const { V } = ladeKern(produkt ? { produkt } : {});
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Walter', familyName: 'Beispiel', birthDate: '1941-05-02' });
  d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat([MODUL]);
  d.menschen.push(Object.assign({ id: 'p-1', name: 'Erika Beispiel', givenName: 'Erika', familyName: 'Beispiel', birthDate: '1943-03-04',
    yearOfBirthIfTheExactDayIs: '1943', birthPlace: 'Köln', street: 'Lindenweg', houseNumber: '3', postalCode: '50667',
    city: 'Köln' }, mitTelefon ? { tel: '0221 000000' } : {}));
  if (V.SEKTOR_BY_ID.health) {
    d.sektoren.health = Object.assign({}, d.sektoren.health, {
      allergiesMedicationFoodOther: [V.chipAusEingabe('snomedAllergen', 'Penicillin'), { text: 'Hausstaub' }] });
  }
  if (V.SEKTOR_BY_ID.people) d.sektoren.people = Object.assign({}, d.sektoren.people, { spouseOrCivilPartner: { ref: 'p-1' } });
  // Ein Verweis auf eine Institution, damit der Block `institutionen` entsteht: das erste solche Feld außerhalb von Listen.
  d.institutionen = (Array.isArray(d.institutionen) ? d.institutionen : []).concat([{ id: 'i-1', name: 'Beispiel-Krankenkasse' }]);
  const iv = institutionsVerweis(V);
  if (iv) d.sektoren[iv.bereich] = Object.assign({}, d.sektoren[iv.bereich], iv.bedingung, { [iv.feld]: iv.mehrfach ? [{ ref: 'i-1' }] : { ref: 'i-1' } });
  V.setData(d);
  return V;
}
async function antwort(V, kennungen, format) {
  const ds = await V.anfrageAntwortDatensatzGeprueft({ anfrage: anfrage(kennungen, format) }, { sensibel: true });
  assert.ok(ds, 'die Anfrage ist gültig und ergibt einen Datensatz');
  return JSON.parse(JSON.stringify(ds));
}
/* Pfade aller Schlüssel einer Antwort, in der Form des Schemas: Listen als [], Werte unter roh/wert nicht weiter. */
function schluesselPfade(x, pfad = '', aus = new Set()) {
  if (Array.isArray(x)) { for (const e of x) schluesselPfade(e, pfad + '[]', aus); return aus; }
  if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      const p = pfad ? pfad + '.' + k : k;
      aus.add(p);
      if (k === 'roh' || k === 'wert' || /antworten$/.test(p)) continue;
      schluesselPfade(v, p, aus);
    }
  }
  return aus;
}
function schemaPfade(s, pfad = '', aus = new Set()) {
  if (s.anyOf) { for (const t of s.anyOf) schemaPfade(t, pfad, aus); return aus; }
  if (s.items) return schemaPfade(s.items, pfad + '[]', aus);
  for (const [k, t] of Object.entries(s.properties || {})) {
    const p = pfad ? pfad + '.' + k : k;
    aus.add(p);
    if (k === 'roh' || k === 'wert' || k === 'antworten') continue;
    schemaPfade(t, p, aus);
  }
  return aus;
}

const GESEHEN = new Set();
const baubar = (slug) => require('../../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);

test('[Antwort·Schema·Klasse] jede Kennung des Kerns, Privat und Pro: die Antwort validiert gegen das Schema', async () => {
  const pruefe = pruefer();
  // Pro nur, wo es gebaut wird: öffentlich gehen nur die zwei Privat-Produkte hinaus. Privat-de läuft immer und liefert
  // der Gleichheitsprobe unten ihre Schlüssel.
  for (const produkt of [undefined, 'pro-de'].filter((p) => !p || baubar(p))) {
    const V = await depot(produkt);
    const ds = await antwort(V, alleKennungen(V).concat(['xyz.gibtEsNicht']), MODUL.format);
    assert.ok(ds.zieldatei && ds.zieldatei.inhalt, 'Vorbedingung: die Antwort trägt eine Zieldatei (' + (produkt || 'privat-de') + ')');
    assert.ok(ds.felder.length >= 3 && ds.fehlend.length > 0 && ds.unbekannt.length === 1,
      'Vorbedingung: Werte, fehlende und eine unbekannte Kennung (' + (produkt || 'privat-de') + ')');
    assert.deepEqual(fehler(pruefe, ds), [], produkt || 'privat-de');
    for (const p of schluesselPfade(ds)) GESEHEN.add(p);
  }
});

test('[Antwort·Schema·Klasse] alle Personenfelder am Verweis, mit Telefonnummer: die Antwort validiert', async () => {
  const pruefe = pruefer();
  const V = await depot(undefined, true);
  const ds = await antwort(V, [VERWEIS_PERSON]);
  assert.ok(ds.personen && ds.personen[0] && ds.personen[0].telephone, 'Vorbedingung: die Telefonnummer geht mit');
  assert.equal(ds.personen[0].fehlend, undefined, 'Vorbedingung: nichts fehlt');
  assert.deepEqual(fehler(pruefe, ds), []);
  for (const p of schluesselPfade(ds)) GESEHEN.add(p);
});

test('[Antwort·Schema·Klasse] eine Person mit bisheriger Anschriftzeile: die Antwort trägt die Zeile und validiert', async () => {
  const pruefe = pruefer();
  const V = await depot(undefined, true);
  const d = V.getData();
  const p = d.menschen.find((m) => m.id === 'p-1');
  for (const k of ['street', 'houseNumber', 'postalCode']) delete p[k];
  p.adresse = 'Lindenweg 3, 50667 Köln';
  V.setData(d);
  const ds = await antwort(V, [VERWEIS_PERSON]);
  assert.equal(ds.personen[0].anschrift, 'Lindenweg 3, 50667 Köln', 'Vorbedingung: die Zeile geht mit');
  assert.deepEqual(fehler(pruefe, ds), []);
  for (const q of schluesselPfade(ds)) GESEHEN.add(q);
});

test('[Antwort·Schema·Klasse] Vertretung aus einem verwalteten Depot validiert ebenso', async () => {
  const pruefe = pruefer();
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna Beispiel');
  V.betreteApp();
  const e = await V.subDepotAnlegen({ bezeichnung: 'Mutter', inhaberin: 'Gertrud Beispiel', verwaltungsTyp: 'verwaltet',
    vertretungsGrundlage: 'vorsorge' }, PW);
  await V.subDepotVertrauenOeffnen(e.depotUUID, PW);
  V.subKontextBetreten(e.depotUUID);
  const ds = await antwort(V, ['identity.givenName', 'identity.familyName']);
  assert.ok(ds.vertretung && ds.vertretung.handelnd, 'Vorbedingung: die Antwort trägt die Vertretung');
  assert.deepEqual(fehler(pruefe, ds), []);
  for (const p of schluesselPfade(ds)) GESEHEN.add(p);
});

/* Die Kennung fügt erst antwortVerschluesseln in den Datensatz ein (U2-ADR-520 Nr. 3). Die Klassenproben oben prüfen davor; diese
   Probe prüft, was im Chiffrat steht. */
test('[Antwort·Schema·Kennung] der Datensatz im Chiffrat trägt anfrage.kennung und validiert gegen das Schema', async () => {
  const pruefe = pruefer();
  const V = await depot();
  const a = anfrage(['identity.givenName']);
  const passwort = 'p' + require('node:crypto').randomBytes(12).toString('hex');
  const ds = await V.anfrageAntwortDatensatzGeprueft({ anfrage: a }, { sensibel: true });
  const jwe = await V.antwortVerschluesseln(ds, a, { passwort });
  const L = require('../load-lesen.js').ladeLesen().V;
  const offen = await L.antwortJweOeffnen(jwe, { passwort });
  const inhalt = (await L.antwortSignaturPruefen(offen.klartext, L._antwortErwartetAusKopf(offen.kopf))).datensatz;
  assert.equal(inhalt.anfrage.kennung, offen.kopf.kennung, 'Vorbedingung: Kennung im Chiffrat gleich der im Kopf');
  assert.deepEqual(fehler(pruefe, inhalt), []);
  for (const p of schluesselPfade(inhalt)) GESEHEN.add(p);
});

test('[Antwort·Schema·Klasse] ein Produkt mit Sprach- und Rechtsraum-Template: textsatz trägt die Regeln samt Währung und validiert', async () => {
  const pruefe = pruefer();
  const V = await depot('privat-de');
  const ds = await antwort(V, alleKennungen(V), MODUL.format);
  assert.ok(ds.textsatz && ds.textsatz.regeln, 'die Antwort trägt den Textsatz');
  assert.equal(ds.textsatz.regeln.waehrung, V.textsatzWaehrung(), 'die Währung kommt aus ihrer einen Lesestelle');
  assert.match(String(ds.textsatz.regeln.waehrung), /^[A-Z]{3}$/, 'privat-de trägt eine Währung');
  assert.deepEqual(fehler(pruefe, ds), []);
  for (const p of schluesselPfade(ds)) GESEHEN.add(p);
});

/* Ein Sprachmodul mit eigener Regel für Anführungszeichen (wie das griechische Sprachmodul): der Kern schreibt
   sie in den Textsatz der Antwort, das Schema kennt dieselbe geschlossene Liste. Das Modul der aktiven Sprache bekommt hier die Regel
   dazu, angemeldet über die Registry wie jedes Sprachmodul. */
test('[Antwort·Schema·Klasse] ein Sprachmodul mit Regel für Anführungszeichen: textsatz trägt sie und validiert', async () => {
  const pruefe = pruefer();
  const V = await depot('privat-de');
  const sprache = V.textsatzSpracheAktiv();
  const reg = V._TEXTSATZ_MODUL_REGISTRY;
  assert.ok(sprache && reg[sprache], 'Vorbedingung: privat-de hat ein aktives Sprachmodul');
  const nach = Object.assign(Object.create(null), reg[sprache]);
  for (const r of Object.keys(nach)) {
    const alt = nach[r];
    const m = Object.create(alt);
    Object.defineProperty(m, '_regeln', { value: Object.assign({}, alt._regeln, { anfuehrungszeichen: '„…“' }), enumerable: false, configurable: true });
    nach[r] = m;
  }
  V._TEXTSATZ_MODUL_REGISTRY = Object.assign(Object.create(null), reg, { [sprache]: nach });
  const ds = await antwort(V, alleKennungen(V), MODUL.format);
  assert.equal(ds.textsatz.regeln.anfuehrungszeichen, '„…“', 'die Regel des Moduls reist mit');
  assert.deepEqual(fehler(pruefe, ds), []);
  for (const p of schluesselPfade(ds)) GESEHEN.add(p);
});

test('[Antwort·Schema·Gleichheit] jeder Schlüssel des Schemas kommt im Kern vor, außer den benannten', () => {
  assert.ok(GESEHEN.size > 0, 'Vorbedingung: die Klassenproben liefen');
  const offen = [...schemaPfade(SCHEMA)].filter((p) => !GESEHEN.has(p) && !unterAusstehend(p));
  /* Schlüssel, die nur in seltenen Fällen entstehen, stehen hier mit Ort im Kern, statt in einer eigenen Antwort. */
  const SELTEN = {
    'felder[].codeForm.systeme': 'nur mit geführtem oder fremdem Code (gesehen: Penicillin trägt einen)',
    'zieldatei.grund': 'nur ohne passendes Modul (Probe: tests/mit-modul/antwort-zieldatei.test.js)',
    'felder[].abgeleitet': 'nur abgeleitete Angaben (_datensatzAusEintraegen, e.abgeleitet)',
    'felder[].gueltigBis': 'nur Felder mit Gültigkeit (feldGueltigkeitLesen)',
    'felder[].herkunft': 'nur Felder mit Eingabe-Stempel (_letzterStempel)',
    'felder[].herkunft.art': 'wie herkunft', 'felder[].herkunft.verifiziert': 'wie herkunft',
    'modulHerkunft.module[].typ': 'nur mit Modulen im Depot', 'modulHerkunft.module[].kennung': 'wie typ',
    'modulHerkunft.module[].stand': 'wie typ', 'modulHerkunft.module[].stufe': 'wie typ',
    'moduleStand.module[].typ': 'nur mit Modulen im Depot', 'moduleStand.module[].kennung': 'wie typ',
    'moduleStand.module[].version': 'wie typ',
  };
  assert.deepEqual(offen.filter((p) => !SELTEN[p]), [], 'Schlüssel im Schema, die der Kern nicht schreibt');
});

test('[Antwort·Schema·Ausstehend] kein Eintrag unter AUSSTEHEND, den der Kern schon schreibt', () => {
  assert.ok(GESEHEN.size > 0, 'Vorbedingung: die Klassenproben liefen');
  assert.deepEqual(ausstehendGeliefert(GESEHEN), [], 'der Kern schreibt diese Schlüssel: Eintrag aus AUSSTEHEND streichen');
});

test('[Antwort·Schema·Rot-Beweis] ein gelieferter AUSSTEHEND-Pfad wird gemeldet, ein nur ähnlich benannter nicht', () => {
  const liste = { personen: 'x', antwortAuf: 'y' };
  assert.deepEqual(ausstehendGeliefert(new Set(['felder', 'personen', 'personen[].ref']), liste), ['personen']);
  assert.deepEqual(ausstehendGeliefert(new Set(['felder', 'personenZahl', 'anfrage.antwortAufX']), liste), [], 'Präfix ohne Trenner zählt nicht');
});

test('[Antwort·Schema·Rot-Beweis] fremde und fehlende Schlüssel werden gemeldet', () => {
  const pruefe = pruefer();
  const gut = { format: 'vivodepot-anlass', formatKennung: 'vivodepot-anlass@1', anlass: { id: 'anfrage' }, erstelltAm: '2026-11-03T00:00:00.000Z',
    felder: [{ kennung: 'identity.givenName', bereich: 'identity', feld: 'givenName', label: 'Vorname', wert: 'Walter', roh: 'Walter' }],
    fehlend: [], unbekannt: [], zurueckgehalten: { sensibel: 0 },
    anfrage: { von: 'S', zweck: 'Z', grundlage: 'G', vorgang: 'V', gueltigBis: '2099-12-31' }, vollstaendig: true };
  assert.deepEqual(fehler(pruefe, gut), [], 'Positivkontrolle');
  assert.ok(fehler(pruefe, Object.assign({}, gut, { fremd: 1 })).length, 'fremder Schlüssel oben');
  assert.ok(fehler(pruefe, Object.assign({}, gut, { felder: [Object.assign({}, gut.felder[0], { fremd: 1 })] })).length, 'fremder Schlüssel im Feld');
  const ohne = Object.assign({}, gut); delete ohne.felder;
  assert.ok(fehler(pruefe, ohne).length, 'fehlender Pflichtschlüssel');
});
