'use strict';
/* ═════════════════════════════════════════════════════════════════
   U2-ADR-467, Punkt 7 — Klassenwächter über ALLE Ausgaben, die eine Anschrift schreiben: keine verliert die bisherige
   Zeile, solange ein Teil fehlt, der sie ersetzt (`ersetztDurch` an den Feldern, gelesen von anschriftFuerAusgabe).
   Der Fall, aus dem die Probe kommt: nur der Ort ist eingetragen. Bis zum 01.10.2026 ließ die Leseregel bei einer Person
   dann die ganze bisherige Anschrift fallen, und die Personenverweise in Dokumenten lasen die rohe Zeile an der Leseregel
   vorbei — eine Person mit eingetragenen Teilen stand dort ohne Anschrift.
   ZWEI HÄLFTEN:
     1 · Verhalten: jede Ausgabe mit „nur Ort“ trägt die bisherige Zeile; mit allen Teilen trägt sie die Teile.
     2 · Vollständigkeit: jede Funktion des Kerns, die anschriftFuerAusgabe ruft, steht in AUSGABEN — eine neue Ausgabe
         ohne Zeile hier ist rot. Rot-Beweis: ein erfundener Aufrufer wird gefunden, eine Ausgabe ohne Zeile ebenso.
   ═════════════════════════════════════════════════════════════════ */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // VORLAGEN: öffentlich ohne die zurückgehaltenen Vorlagen
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const ALT_STRASSE = 'Lindenweg 4a';
const ALT_ORT = '80331 München';
const ALT_PERSON = 'Am Hang 12, 50667 Köln';

function mit(identity, person) {
  const { V } = ladeKern();
  V.setData(V.depotNormalisieren({ schemaVersion: 91,
    sektoren: { identity: Object.assign({ givenName: 'Maria', familyName: 'von der Heide', birthDate: '1960-01-01', streetAddress: ALT_STRASSE, postcodeCity: ALT_ORT }, identity) },
    menschen: [Object.assign({ id: 'p1', name: 'Dr. Hans-Peter Müller-Lüdenscheidt', adresse: ALT_PERSON }, person)], verwalteteDepots: [] }));
  V.akteurSelbstErklaeren('Maria von der Heide');
  return V;
}
const text = (x) => (typeof x === 'string' ? x : JSON.stringify(x));

// Die fertigen Zeilen des PDF, gerechnet von der Format-Datei selbst.
// The rows of the PDF, with what the kernel hands to the format file (the town line follows the legal area).
const peopleForPdf = (V) => require('../tools/lib/format-code.js').tablesOf('vcard', fs.readFileSync(path.join(__dirname, '..', 'formats', 'vcard.js'), 'utf8'), V.FORMAT_KERNEL).mechanics['vcard-menschen.pdf@1'].pdf;

/* Je Ausgabe: wie sie aufgerufen wird. `traeger` sagt, wessen Anschrift sie schreibt. */
const AUSGABEN = {
  _releasedPerson: { traeger: 'identity', aus: (V) => V.fhirIpsBundle(new Date('2026-10-01T10:00:00Z')).entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient').address },
  _formatAddress: { traeger: 'identity', aus: (V) => V.sdJwtVcIdentitaet({ inklSensibel: true }) },
  _releasedIdentity: { traeger: 'identity', aus: (V) => V.vcardIdentitaet() },
  _identitaetPersonalienSatz: { traeger: 'identity', aus: (V) => V._identitaetPersonalienSatz() },
  _identitaetLuecken: { traeger: 'identity', nurVorhanden: true, aus: (V) => V._identitaetLuecken(['adresse']) },
  _extractValue: { traeger: 'identity', aus: (V) => V.inheritanceExtractData() },
  // one function for every engine that opens with a sentence: the wording of the legal area and the engine's own
  _engineOpeningSentence: { traeger: 'identity', aus: (V) => V._pvEingangsformel() + '\n' + V._kiEingangsformel() },
  // Zwei Ausgaben aus einer Freigabe: die Datei und die Zeilen des PDF.
  _releasedPeople: { traeger: 'person', aus: (V) => V.vcardMenschen() + JSON.stringify(peopleForPdf(V)(V._releasedPeople('vcard')).map((p) => p.rows)) },
  // Die Zeilen einer Person im PDF des Depots und des Bereichs (22.12.2026).
  _personZeilen: { traeger: 'person', aus: (V) => V._personZeilen(V.getData().menschen.find((m) => m.id === 'p1'), 'people', false) },
  personVollzeile: { traeger: 'person', aus: (V) => V.personVollzeile({ ref: 'p1' }) },
  verweisExportFelder: { traeger: 'person', aus: (V) => V._verweisExportZeile('person', 'vollmacht', { ref: 'p1' }) },
  // Die Einbettung eines Dokuments trägt je Person die gezeigten Angaben; „voll“ nimmt die Anschrift wie personVollzeile (30.11.2026).
  _dokumentPersonEinbetten: { traeger: 'person', aus: (V) => V._dokumentPersonEinbetten({ ref: 'p1' }, 'voll') },
  // Die Antwort auf eine Anfrage, die am Verweis alle vier Anschriftteile der Person verlangt (personFelder, 06.11.2026).
  _antwortPersonFelder: { traeger: 'person', aus: (V) => {
    const d = V.getData();
    d.sektoren.people = Object.assign({}, d.sektoren.people, { spouseOrCivilPartner: { ref: 'p1' } });
    V.setData(d);
    return V.anfrageAntwortDatensatz({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Meldebehörde', zweck: 'Anmeldung',
      grundlage: 'Probe', vorgang: 'A-2', gueltigBis: '2099-12-31',
      felder: [{ kennung: 'people.spouseOrCivilPartner', zweck: 'Ehegatte', pflicht: true,
        personFelder: ['street', 'houseNumber', 'postalCode', 'city'].map((t) => 'people.person/' + t) }],
      antwort: { art: 'einmalpasswort' } }, { sensibel: true }).personen;
  } },
  // Die Antwort auf eine Anfrage, die die bisherigen Zeilen fragt (Befund ANFRAGE-BISHERIGE-ZEILE-STILL, 05.11.2026).
  _bisherigeZeileAusTeilen: { traeger: 'identity', aus: (V) => V.anfrageAntwortDatensatz({ modulTyp: 'anfrage', anfrageVersion: 1,
    von: 'Standesamt', zweck: 'Anschrift', grundlage: 'Probe', vorgang: 'A-1', gueltigBis: '2099-12-31',
    felder: ['identity.streetAddress', 'identity.postcodeCity'].map((kennung) => ({ kennung, zweck: 'Anschrift', pflicht: true })),
    antwort: { art: 'einmalpasswort' } }, { sensibel: true }).felder },
};

function aufrufer(quelle) {
  const namen = new Set();
  let fn = null;
  for (const z of quelle.split('\n')) {
    const m = /^\s*(?:async\s+)?function\s+([\w$]+)/.exec(z);
    if (m) fn = m[1];
    if (/^\s*(\/\/|\*)/.test(z)) continue;
    if (/\banschriftFuerAusgabe\(/.test(z) && fn && fn !== 'anschriftFuerAusgabe') namen.add(fn);
  }
  return [...namen].sort();
}

test('[Anschrift·Spiegel·Vollständigkeit] jede Ausgabe, die die Leseregel ruft, steht in der Probe', () => {
  assert.deepEqual(aufrufer(KERN), Object.keys(AUSGABEN).sort());
});

test('[Anschrift·Spiegel] nur der Ort eingetragen: keine Ausgabe verliert die bisherige Zeile', () => {
  const V = mit({ city: 'München' }, { city: 'Köln' });
  for (const [name, a] of Object.entries(AUSGABEN)) {
    const aus = a.aus(V);
    if (a.nurVorhanden) { assert.ok(!text(aus).includes('"adresse"') && !text(aus).toLowerCase().includes('anschrift'), name + ': die Anschrift gilt als vorhanden'); continue; }
    if (a.traeger === 'identity') assert.ok(text(aus).includes(ALT_STRASSE) && text(aus).includes('80331'), name + ': eine bisherige Zeile fehlt');
    else assert.ok(text(aus).includes('Am Hang 12'), name + ': die bisherige Anschrift der Person fehlt');
  }
});

test('[Anschrift·Spiegel] alle Teile eingetragen: jede Ausgabe nimmt die Teile', () => {
  const V = mit({ street: 'Rosenweg', houseNumber: '7', postalCode: '10115', city: 'Berlin' },
    { street: 'Talweg', houseNumber: '3', postalCode: '01067', city: 'Dresden' });
  for (const [name, a] of Object.entries(AUSGABEN)) {
    if (a.nurVorhanden) continue;
    const aus = text(a.aus(V));
    if (a.traeger === 'identity') {
      assert.ok(aus.includes('Rosenweg') && aus.includes('Berlin'), name + ': die Teile fehlen');
      assert.ok(!aus.includes(ALT_STRASSE), name + ': die bisherige Zeile steht neben den Teilen');
    } else {
      assert.ok(aus.includes('Talweg') && aus.includes('Dresden'), name + ': die Teile fehlen');
      assert.ok(!aus.includes('Am Hang 12'), name + ': die bisherige Zeile steht neben den Teilen');
    }
  }
});

test('[Anschrift·Spiegel·Rot-Beweis] ein neuer Aufrufer ohne Zeile und eine Ausgabe ohne die Zeile fallen auf', () => {
  const erfunden = KERN + '\nfunction neueAusgabe() {\n  return anschriftFuerAusgabe(\'identity\').zeile;\n}\n';
  assert.notDeepEqual(aufrufer(erfunden), Object.keys(AUSGABEN).sort());
  assert.ok(aufrufer(erfunden).includes('neueAusgabe'));
  assert.ok(!aufrufer('// anschriftFuerAusgabe(p)\nfunction x() {}').length, 'ein Kommentar ist kein Aufrufer');
  // Die Leseregel von vor dem 01.10.2026 (Person: ein Teil verdrängt die Zeile) wäre hier rot:
  const alteRegel = (p) => [p.city].filter(Boolean).join(' ') || p.adresse;
  assert.ok(!alteRegel({ adresse: ALT_PERSON, city: 'Köln' }).includes('Am Hang 12'));
});

/* STREET AND HOUSE NUMBER TOGETHER (U2-ADR-467, addendum to no. 7): is one of the two held back, no output that respects a held-back detail carries the other.
   The outputs are not listed by name: every export format, every occasion, the full extract and the part for a circle are made, and those that carry the
   address while nothing is held back are the ones that count. `MUST` says which of them have to be among them. */
const LINE = { street: 'QSTRASSEQ', houseNumber: '7QX7' }, TOWN = { postalCode: '99998', city: 'QORTQ' };
const MUST = ['fhir-ips', 'sd-jwt-vc-identitaet', 'xoev-verwaltung', 'fim-json', 'vcard-identitaet', 'full extract', 'circle'];
async function outputs(V) {
  const out = {}, put = async (name, make) => { let made = null; try { made = await make(); } catch (_) { made = null; } out[name] = made == null ? '' : text(made); };
  for (const f of V.formatListe('export')) await put(f.id, () => f.baue({ sensibel: false }));
  for (const id of Object.keys(V.SITUATION_BY_ID)) await put('occasion ' + id, () => V.anlassAusgaben(id, { sensibel: false }));
  await put('full extract', () => V.vollDepotModell({ sensibel: false }));
  await put('circle', () => V.empfaengerPdfModell({ id: 'k1', name: 'Anna', bausteine: ['bereich:identity'] }).zuschnitt.sektoren);
  // A signed credential carries its content encoded.
  for (const [k, v] of Object.entries(out)) if (/^"?[\w-]+\.[\w-]+\./.test(v)) out[k] = v + v.split(/[.~"]/).map((p) => Buffer.from(p, 'base64url').toString('utf8')).join(' ');
  return out;
}
async function lockedOutputs(locks) {
  const V = mit({ ...LINE, ...TOWN, streetAddress: '', postcodeCity: '' });
  for (const f of Object.keys({ ...LINE, ...TOWN })) V.sensibelFeldSetzen('identity', f, locks.includes(f));
  return outputs(V);
}
test('[Anschrift·Paar] ist Straße oder Hausnummer zurückgehalten, trägt keine Ausgabe die andere; Postleitzahl und Ort bleiben', async () => {
  const open = await lockedOutputs([]), carry = Object.keys(open).filter((k) => open[k].includes(LINE.street) && open[k].includes(LINE.houseNumber));
  for (const k of MUST) assert.ok(carry.includes(k), k + ' trägt die Anschrift (Positivkontrolle): ' + carry.join());
  assert.ok(carry.some((k) => k.startsWith('occasion ')), 'ein Anlass trägt die Anschrift (Positivkontrolle)');
  const half = [], lost = [];
  for (const f of Object.keys(LINE)) {
    const now = await lockedOutputs([f]);
    for (const k of carry) {
      if (Object.values(LINE).some((w) => now[k].includes(w))) half.push(k + ' ohne ' + f);
      if (!Object.values(TOWN).every((w) => now[k].includes(w))) lost.push(k + ' ohne ' + f);
    }
  }
  assert.deepEqual(half, []);
  assert.deepEqual(lost, [], 'Postleitzahl und Ort gehen weiter mit');
});
test('[Anschrift·Paar] die Rücknahme gilt für beide, die Freigabe je Angabe; andere Bereiche und Postleitzahl und Ort sind kein Paar', () => {
  const V = mit({ ...LINE, ...TOWN }), held = (f, area = 'identity') => V.feldIstSensibel({ id: f }, area);
  V.sensibelFeldSetzen('identity', 'houseNumber', true);
  V.sensibelFeldSetzen('identity', 'street', false);
  assert.deepEqual([held('street'), held('houseNumber'), held('postalCode'), held('city'), held('street', 'people')], [true, true, false, false, false]);
  V.sensibelFeldSetzen('identity', 'houseNumber', false);
  assert.deepEqual([held('street'), held('houseNumber')], [false, false]);
  V.sensibelFeldSetzen('identity', 'postalCode', true);
  assert.deepEqual([held('postalCode'), held('city')], [true, false]);
});
/* A tick in the overview before an output is an explicit choice: the ticked half of the line goes out alone. The rule for the line only answers what the person
   holds back, never what she left unticked beside it. */
test('[Anschrift·Paar] ein gesetztes Häkchen gewinnt: nur die Straße angekreuzt, geht genau die Straße mit; danach gilt wieder die Rücknahme', async () => {
  for (const [ticked, held] of [['street', null], ['houseNumber', null], ['street', 'houseNumber'], ['houseNumber', 'street']]) {
    const V = mit({ ...LINE, ...TOWN, streetAddress: '', postcodeCity: '' }), other = ticked === 'street' ? 'houseNumber' : 'street';
    if (held) V.sensibelFeldSetzen('identity', held, true);
    const m = V.exportUebersichtModell(null), all = m.enthalten.concat(m.zurueckgehalten);
    for (const f of Object.keys(LINE)) assert.ok(all.some((e) => e.sektor === 'identity' && e.feld === f), f + ' wird angeboten');
    let now = null;
    await V.exportAuswahlEphemerAnwenden(all, new Set(['identity/' + ticked]), async () => { now = await outputs(V); });
    for (const k of MUST.filter((x) => x !== 'circle')) {
      assert.ok(now[k].includes(LINE[ticked]), k + ' trägt das angekreuzte ' + ticked + (held ? ', ' + held + ' zurückgehalten' : ''));
      assert.ok(!now[k].includes(LINE[other]), k + ' trägt das nicht angekreuzte ' + other + ' nicht');
    }
    assert.equal(V.feldIstSensibel({ id: ticked }, 'identity'), !!held, 'danach gilt, was die Person festgelegt hat');
  }
});
/* The reading app shows a full file of the person with the same rule. The file is a real one: written and encrypted by the core, opened by the reading app. */
async function readingApp(locks, more) {
  const { V } = ladeKern();
  await V.depotAnlegen('Anschrift-Paar-2026!');
  V.akteurSelbstErklaeren('Maria von der Heide');
  for (const [f, w] of Object.entries({ ...LINE, ...TOWN, ...more })) V.sektorFeldSetzen('identity', f, w);
  for (const f of locks) V.sensibelFeldSetzen('identity', f, true);
  const file = JSON.parse(JSON.stringify(await V.depotSerialisierenV4())), L = require('./load-lesen.js').ladeLesen().V;
  L.setData(await L.leseDepotUmschlag(file, 'Anschrift-Paar-2026!'));
  return L.sektorHTML('identity');
}
test('[Anschrift·Paar·Lese-App] ist Straße oder Hausnummer zurückgehalten, zeigt die Lese-App beide nicht; Postleitzahl und Ort bleiben', async () => {
  const shown = (html) => Object.entries({ ...LINE, ...TOWN }).filter(([, w]) => html.includes(w)).map(([f]) => f);
  assert.deepEqual(shown(await readingApp([])), ['street', 'houseNumber', 'postalCode', 'city'], 'Positivkontrolle');
  for (const f of Object.keys(LINE)) assert.deepEqual(shown(await readingApp([f])), ['postalCode', 'city'], f);
  assert.deepEqual(shown(await readingApp(['postalCode'])), ['street', 'houseNumber', 'city']);
});
test('[Anschrift·Paar·Lese-App] die bisherige Zeile neben den Teilen fehlt, sobald ein Teil zurückgehalten ist, wie im Kern', async () => {
  const more = { streetAddress: 'QALTSTRASSEQ 9', postcodeCity: '99997 QALTORTQ' }, shown = (html) => Object.keys(more).filter((f) => html.includes(more[f]));
  assert.deepEqual(shown(await readingApp([], more)), Object.keys(more), 'Positivkontrolle');
  for (const [f, left] of [['street', ['postcodeCity']], ['houseNumber', ['postcodeCity']], ['postalCode', ['streetAddress']], ['city', ['streetAddress']], ['streetAddress', ['postcodeCity']]]) {
    assert.deepEqual(shown(await readingApp([f], more)), left, f);
  }
});
