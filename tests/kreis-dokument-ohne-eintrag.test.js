'use strict';
/* Befund KREIS-DOKUMENT-NENNT-LEERE-ZEILE (27.12.2026, HOCH): Hält die Person einen Eintrag ganz zurück, nennt auch der Dokument-Datensatz, den die
   Anwendung zu ihm angelegt hat, den Eintrag nicht mehr: nicht seine Art, nicht seine Zeile, kein Datum, kein Ereignis. Eine Datei, ein eigener Name,
   eine Anschrift und eine Stelle gehen weiter mit. Gehalten in der Datei für den Kreis und im Fach. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'Dokument-Inhaberin-2026!', PW_KREIS = 'Dokument-Kreis-2026!';
const REGEL = 'if (!istWeit && !(opt && opt.allRows)) _withoutDocumentsOfEmptiedParts(subset, quelle);';
const S = 'advanceCare', L = 'provisionInstruments', TAG = '2026-03-04';
const kopie = (o) => JSON.parse(JSON.stringify(o));
const engerKreis = (bausteine) => ({ id: 'k', name: 'Kreis', bausteine, ausnahmen: [] });
const dokumente = (V, opt, bereich) => kopie(V.empfaengerZuschnittModell(engerKreis(['bereich:' + (bereich || S)]), undefined, opt).dokumente || []);
// In der Liste der Verfügungen gilt eine Rücknahme je Art der Zeile, in den anderen für jede Zeile.
const zurueck = (V, spalten, bereich, liste) => {
  const arten = liste ? ['*'] : [...new Set(V.getData().sektoren[S][L].map((z) => z.instrument))];
  for (const art of arten) for (const id of spalten) V.sensibelFeldSetzen(bereich || S, V.LISTEN_UNTERFELD_PRAEFIX + (liste || L) + ':' + art + ':' + id, true);
};

async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  return V;
}
const zeile = (V, art, mehr) => V.listenEintragHinzufuegen(S, L, Object.assign({ id: 'z-' + art, instrument: art, dateOfLastChange: TAG }, mehr));
const verweis = (art) => [{ sektorId: S, feldId: L, zeilenId: 'z-' + art }];

/* Je Weg, auf dem die Anwendung einen Datensatz anlegt. `nie`: er geht in keinen engen Kreis, auch wenn der Eintrag offen ist. */
const WEGE = {
  'Standard-Dokument mit Katalogname und Datum': (V) => { zeile(V, 'will'); return V._dokumentTypRegistrieren('will', S, TAG); },
  'übernommener Vorschlag': (V) => { zeile(V, 'living-will'); return V.dokumentAusErkennung('living-will'); },
  'Ereignis an der Zeile': (V) => { zeile(V, 'enduring-power-of-attorney'); return V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: S, felder: verweis('enduring-power-of-attorney') }); },
  'Ereignis ohne Verweis': (V) => { zeile(V, 'living-will'); return V.dokumentAnlegen({ typ: 'living-will', sektorId: S }); },
  'Verweis nur auf das Feld': (V) => { zeile(V, 'will'); return V.dokumentAnlegen({ typ: 'will', name: 'Testament', sektorId: S, felder: [{ sektorId: S, feldId: L }], quelle: 'standard', istStandard: true }); },
  'abgelehnter Vorschlag': (V) => { zeile(V, 'living-will'); return V.erkennungAblehnen('living-will'); },
};
const nie = (weg) => weg === 'abgelehnter Vorschlag';

test('[Kreis·Dokument ohne Eintrag·Klasse] jeder Weg: ist der Eintrag zurückgenommen, fehlt sein Datensatz; ist er offen, geht er mit', async () => {
  for (const [weg, anlegen] of Object.entries(WEGE)) {
    const V = await depot(), doc = anlegen(V);
    assert.ok(doc && doc.id, 'Vorbedingung: der Datensatz entsteht: ' + weg);
    assert.deepEqual(dokumente(V).map((x) => x.id), nie(weg) ? [] : [doc.id], 'offen: ' + weg);
    V.sensibelFeldSetzen(S, L, true);
    const vorher = kopie(V.getData().dokumente);
    for (const opt of [undefined, { fuerFach: true }]) assert.deepEqual(dokumente(V, opt), [], weg + ' ' + JSON.stringify(opt || {}));
    assert.deepEqual(dokumente(V, { allRows: true }).map((x) => x.id), [doc.id], 'die Messung für den Dialog sieht ihn: ' + weg);
    assert.deepEqual(kopie(V.getData().dokumente), vorher, 'das Depot bleibt, wie es ist: ' + weg);
  }
});

test('[Kreis·Dokument ohne Eintrag·Rot-Beweis] ohne die Regel steht auf jedem Weg der Datensatz im Ausschnitt', async () => {
  for (const [weg, anlegen] of Object.entries(WEGE)) {
    const V = await changedCore(REGEL, '', depot), doc = anlegen(V);
    V.sensibelFeldSetzen(S, L, true);
    assert.deepEqual(dokumente(V).map((x) => x.id), [doc.id], weg);
  }
});

test('[Kreis·Dokument ohne Eintrag·Eigenes] Datei, eigener Name, Anschrift und Stelle gehen mit, ohne Art, Verweis, Katalogname, Datum und Ereignis', async () => {
  const V = await depot();
  zeile(V, 'will');
  const d = V.getData();
  d.mappe = [{ id: 'm-offen', beschriftung: 'Scan', bereich: S, mime: 'application/pdf', inhalt: 'data:application/pdf;base64,QQ==', sensibel: false },
    { id: 'm-zu', beschriftung: 'Scan', bereich: S, mime: 'application/pdf', inhalt: 'data:application/pdf;base64,Qg==', sensibel: true }];
  const grund = { typ: 'will', name: 'Testament', sektorId: S, felder: verweis('will'), gueltigAb: TAG, ablaufDatum: '2027-05-06', pruefIntervallMonate: 24, quelle: 'standard', istStandard: true };
  const faelle = { datei: { mappeRef: { ref: 'm-offen', override: null } }, name: { name: 'Mappe im Regal' },
    anschrift: { adresse: 'Beispielweg 1' }, stelle: { partei: 'Kanzlei Beispiel' }, 'datei-zu': { mappeRef: { ref: 'm-zu', override: null } } };
  V.setData(d);
  for (const [id, mehr] of Object.entries(faelle)) V.dokumentAnlegen(Object.assign({ id }, grund, mehr)).ereignisAnlaesse = [{ typ: 'tod', seit: TAG }];
  V.sensibelFeldSetzen(S, L, true);
  const da = Object.fromEntries(dokumente(V).map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(da).sort(), ['anschrift', 'datei', 'name', 'stelle'], 'ohne mitgehende Datei fehlt der Datensatz');
  for (const [id, x] of Object.entries(da)) {
    assert.equal(x.typ, '', id);
    assert.deepEqual(x.felder, [], id);
    for (const verraeterisch of ['will', 'Testament', 'Will', TAG, '2027-05-06', 'tod', 'z-will', L]) assert.ok(!Object.values(kopie(x)).flatMap((v) => JSON.stringify(v)).join(' ').includes(verraeterisch), id + ': ' + verraeterisch);
  }
  assert.equal(da.datei.mappeRef.ref, 'm-offen');
  assert.equal(da.name.name, 'Mappe im Regal');
  assert.equal(da.anschrift.adresse, 'Beispielweg 1');
  assert.equal(da.stelle.partei, 'Kanzlei Beispiel');
});

test('[Kreis·Dokument ohne Eintrag·Kennzeichen] ein als sensibel markiertes Dokument fehlt im Kreis; ohne den Filter davor bliebe es auch gekürzt markiert', async () => {
  const FILTER = 'bereichsDokumente.sammeln(baustein.bereich, (e) => !(sensibelFilter && e.sensibel === true));';
  const OHNE_FILTER = 'bereichsDokumente.sammeln(baustein.bereich, () => true);';
  const gekuerzt = async (V) => {
    zeile(V, 'will');
    for (const [id, sensibel] of [['markiert', true], ['offen', false]]) V.dokumentAnlegen({ id, typ: 'will', name: 'Mappe im Regal', sektorId: S, felder: verweis('will'), sensibel });
    assert.deepEqual(V.getData().dokumente.map((x) => [x.id, x.sensibel]), [['markiert', true], ['offen', false]], 'Vorbedingung: das Kennzeichen steht im Depot');
    V.sensibelFeldSetzen(S, L, true);
    const da = dokumente(V);
    assert.ok(da.length > 0 && da.every((x) => x.typ === '' && x.felder.length === 0), 'Vorbedingung: gekürzt');
    return Object.fromEntries(da.map((x) => [x.id, x.sensibel]));
  };
  assert.deepEqual(await gekuerzt(await depot()), { offen: false }, 'markiert geht nicht mit');
  assert.deepEqual(await gekuerzt(await changedCore(FILTER, OHNE_FILTER, depot)), { markiert: true, offen: false }, 'ohne den Filter bleibt das Kennzeichen');
  const FLAG = 'sensibel: doc.sensibel === true, adresse: doc.adresse';
  const ohneFlag = (opts) => {   // zweite Ersetzung an derselben Kopie des Kerns
    const html = fs.readFileSync(opts.htmlPfad, 'utf8');
    assert.equal(html.split(FLAG).length, 2, 'die Übernahme steht genau einmal im Kern');
    fs.writeFileSync(opts.htmlPfad, html.replace(FLAG, 'sensibel: false, adresse: doc.adresse'));
    return depot(opts);
  };
  const ohne = await gekuerzt(await changedCore(FILTER, OHNE_FILTER, ohneFlag));
  assert.deepEqual(ohne, { markiert: false, offen: false }, 'Rot-Beweis: ohne die Übernahme ginge es verloren');
});

test('[Kreis·Dokument ohne Eintrag·Englisch] auch der Name aus dem englischen Katalog ist kein eigener Name', async () => {
  const V = await depot({ produkt: 'privat-en' });
  zeile(V, 'will');
  const doc = V.dokumentAusStandard('will', S);
  assert.equal(doc.name, 'Will', 'Vorbedingung: der angelegte Name ist englisch');
  assert.equal(dokumente(V).length, 1);
  V.sensibelFeldSetzen(S, L, true);
  assert.deepEqual(dokumente(V), []);
});

test('[Kreis·Dokument ohne Eintrag·Teil] steht die Zeile noch da, trägt der Datensatz weder ihr zurückgenommenes Datum noch ihre zurückgenommene Art', async () => {
  const anlegen = async (spalten, mehr) => {
    const V = await depot();
    zeile(V, 'will', { certifyingBody: 'Amtsgericht Beispiel' });
    V.dokumentAnlegen(Object.assign({ typ: 'will', name: 'Testament', sektorId: S, felder: verweis('will'), gueltigAb: TAG, quelle: 'standard', istStandard: true }, mehr)).ereignisAnlaesse = [{ typ: 'tod', seit: TAG }];
    zurueck(V, spalten);
    assert.equal(V.empfaengerZuschnittModell(engerKreis(['bereich:' + S])).sektoren[S][L].length, 1, 'Vorbedingung: die Zeile steht im Ausschnitt');
    return dokumente(V);
  };
  const [ganz] = await anlegen([]);
  assert.deepEqual([ganz.typ, ganz.gueltigAb, ganz.aktualisiertAm, ganz.ereignisAnlaesse.length], ['will', TAG, TAG, 1], 'offen bleibt er unverändert');
  const [ohneDatum] = await anlegen(['dateOfLastChange']);
  assert.deepEqual([ohneDatum.typ, ohneDatum.name, ohneDatum.gueltigAb, ohneDatum.aktualisiertAm, 'ereignisAnlaesse' in ohneDatum], ['will', 'Testament', null, null, false]);
  assert.deepEqual(await anlegen(['instrument']), [], 'ohne die Art bleibt vom Datensatz nichts Eigenes');
  const [eigen] = await anlegen(['instrument'], { name: 'Mappe im Regal' });
  assert.deepEqual([eigen.typ, eigen.name, eigen.felder], ['', 'Mappe im Regal', verweis('will')]);
});

test('[Kreis·Dokument ohne Eintrag·Vorschlag] ist nur die Art zurückgenommen, nennt sie auch der Verweis eines übernommenen Vorschlags nicht', async () => {
  const V = await depot();
  zeile(V, 'will', { certifyingBody: 'Amtsgericht Beispiel' });
  const doc = V.dokumentAusErkennung('will');
  assert.ok(JSON.stringify(doc.felder).includes('instrument:will'), 'Vorbedingung: der Verweis nennt die Art');
  V.dokumentSetzen(doc.id, 'name', 'Mappe im Regal');
  zurueck(V, ['instrument']);
  const [x] = dokumente(V);
  assert.deepEqual([x.typ, x.name], ['', 'Mappe im Regal']);
  assert.ok(!JSON.stringify(x.felder).includes('instrument:'), JSON.stringify(x.felder));
});

test('[Kreis·Dokument ohne Eintrag·Altes Datum] auch ein Datum, das heute nicht mehr in der Zeile steht, bleibt zurück, wenn das Datum zurückgenommen ist', async () => {
  const V = await depot();
  zeile(V, 'will', { certifyingBody: 'Amtsgericht Beispiel' });
  V._dokumentTypRegistrieren('will', S, TAG);
  V.getData().sektoren[S][L][0].dateOfLastChange = '2026-09-10';
  assert.equal(dokumente(V)[0].gueltigAb, TAG, 'offen geht der Datensatz mit, wie er ist');
  zurueck(V, ['dateOfLastChange']);
  const [x] = dokumente(V);
  assert.deepEqual([x.typ, x.gueltigAb, x.aktualisiertAm], ['will', null, null]);
});

test('[Kreis·Dokument ohne Eintrag·Flaches Feld] ein Ereignis ohne Zeile: sind die Felder zurückgenommen, fehlt der Datensatz', async () => {
  const V = await depot(), person = V.personHinzufuegen({ name: 'Paul Beispiel' }), felder = ['supportFromThesePersons', 'confidentialityWaiverFor'];
  for (const f of felder) V.getData().sektoren[S] = Object.assign({}, V.getData().sektoren[S], { [f]: [{ ref: person, override: null }] });
  const markiert = V.ereignisMarkieren('tod', person, new Date('2026-12-01T00:00:00Z'));
  assert.ok(markiert.length > 0 && !(V.getData().sektoren[S][L] || []).length, 'Vorbedingung: ein Datensatz ohne Zeile');
  for (const f of felder) V.sensibelFeldSetzen(S, f, false);
  assert.deepEqual(dokumente(V).map((x) => [x.typ, x.ereignisAnlaesse.length]), [['living-will', 1]], 'offen geht er mit');
  for (const f of felder) V.sensibelFeldSetzen(S, f, true);
  assert.deepEqual(Object.keys(V.empfaengerZuschnittModell(engerKreis(['bereich:' + S])).sektoren[S] || {}).filter((f) => felder.includes(f)), [], 'Vorbedingung: die Felder fehlen');
  assert.deepEqual(dokumente(V), []);
});

test('[Kreis·Dokument ohne Eintrag·Finanzen] der Datensatz einer Bankvollmacht geht im Kreis der Finanzen mit, wenn ein Konto die Vollmacht nennt, sonst nicht', async () => {
  for (const genannt of [true, false]) {
    const V = await depot();
    zeile(V, 'enduring-power-of-attorney', { id: 'v-bank', typeOfPowerOfAttorney: 'bank' });
    V.listenEintragHinzufuegen('finance', 'accounts', Object.assign({ id: 'k1', note: 'Haushalt' }, genannt ? { bankingPowersOfAttorneyFrom: [{ ref: 'v-bank' }] } : {}));
    const doc = V.dokumentAusStandard('bank-power-of-attorney', 'finance');
    assert.equal(doc.felder[0].zeilenId, 'v-bank', 'Vorbedingung: der Datensatz meint die Zeile');
    assert.deepEqual(dokumente(V, undefined, 'finance').map((x) => x.typ), genannt ? ['bank-power-of-attorney'] : []);
  }
});

test('[Kreis·Dokument ohne Eintrag·Zwei Vollmachten] nennt der Datensatz keine Zeile, geht er nur mit, wenn jede Vollmacht da ist, die gemeint sein kann', async () => {
  for (const vorsorge of [true, false]) {
    const V = await depot();
    if (vorsorge) zeile(V, 'enduring-power-of-attorney');
    zeile(V, 'enduring-power-of-attorney', { id: 'v-bank', typeOfPowerOfAttorney: 'bank' });
    V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', note: 'Haushalt', bankingPowersOfAttorneyFrom: [{ ref: 'v-bank' }] });
    V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: 'finance' });
    assert.deepEqual(V.empfaengerZuschnittModell(engerKreis(['bereich:finance'])).sektoren[S][L].map((z) => z.id), ['v-bank'], 'Vorbedingung: nur die Bankvollmacht steht im Ausschnitt');
    assert.equal(dokumente(V, undefined, 'finance').length, vorsorge ? 0 : 1);
  }
});

test('[Kreis·Dokument ohne Eintrag·Andere Liste] ein Ausweis: ohne sein zurückgehaltenes Ausstellungsdatum; ist der Eintrag weg, fehlt er', async () => {
  const V = await depot();
  V.listenEintragHinzufuegen('identity', 'idDocuments', { id: 'a-1', system: 'Ausweis Beispiel', documentNumber: 'X1', issuedOn: TAG });
  const doc = V.dokumentAnlegen({ typ: 'national-id-card', name: 'Personalausweis', sektorId: 'identity', felder: [{ sektorId: 'identity', feldId: 'idDocuments' }], gueltigAb: TAG, quelle: 'standard', istStandard: true });
  assert.deepEqual(dokumente(V, undefined, 'identity').map((x) => [x.id, x.typ, x.gueltigAb]), [[doc.id, 'national-id-card', null]]);
  V.sensibelFeldSetzen('identity', 'idDocuments', true);
  assert.deepEqual(dokumente(V, undefined, 'identity'), []);
});

test('[Kreis·Dokument ohne Eintrag·Unverändert] ohne Eintrag im Depot, ohne Bezug und im weiten Baustein geht der Datensatz mit wie bisher', async () => {
  const V = await depot();
  V.dokumentAnlegen({ id: 'leer', typ: 'will', name: 'Testament', sektorId: S, felder: [{ sektorId: S, feldId: L }], gueltigAb: TAG, quelle: 'standard', istStandard: true });
  V.dokumentAnlegen({ id: 'eigen', name: 'Brief', sektorId: S, gueltigAb: TAG });
  assert.deepEqual(dokumente(V), kopie(V.getData().dokumente));
  zeile(V, 'will');
  V.sensibelFeldSetzen(S, L, true);
  assert.deepEqual(dokumente(V).map((x) => x.id), ['eigen']);
  const weit = V.empfaengerBausteineAlle().filter((b) => b.weit).map((b) => b.id);
  assert.ok(weit.length > 0, 'Vorbedingung: es gibt einen weiten Baustein');
  assert.deepEqual(kopie(V.empfaengerZuschnittModell(engerKreis(weit)).dokumente), kopie(V.getData().dokumente));
});

async function imFach(V) {
  await V.empfaengerkreisSetzen({ name: 'Kreis', bausteine: ['bereich:' + S] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_KREIS);
  const F = ladeKern().V;
  await F.depotLaden(kopie(await V.depotSerialisierenV4()), PW_KREIS);
  return F.getData();
}
async function zweiDatensaetze(opts) {
  const V = await depot(opts);
  WEGE['Standard-Dokument mit Katalogname und Datum'](V);
  V.dokumentAnlegen({ id: 'eigen', name: 'Brief', sektorId: S });
  V.sensibelFeldSetzen(S, L, true);
  return V;
}
test('[Kreis·Dokument ohne Eintrag·Fach] das geöffnete Fach trägt nur den übrigen Datensatz; ohne die Regel auch den anderen', async () => {
  const namen = (d) => (d.dokumente || []).map((x) => x.name);
  assert.deepEqual(namen(await imFach(await zweiDatensaetze())), ['Brief']);
  assert.deepEqual(namen(await imFach(await changedCore(REGEL, '', zweiDatensaetze))), ['Testament', 'Brief']);
});

test('[Kreis·Dokument ohne Eintrag·Zusammenführen] ein fehlender Datensatz gilt in keiner Reihenfolge als gelöscht', async () => {
  const V = await zweiDatensaetze();
  const voll = kopie(V.getData()), ausschnitt = kopie(V.empfaengerZuschnittModell(engerKreis(['bereich:' + S])));
  assert.deepEqual(ausschnitt.dokumente.map((x) => x.id), ['eigen'], 'Vorbedingung: dem Ausschnitt fehlt einer');
  V.fassungenZusammenfuehren(V.fassungenVergleichen(ausschnitt, V.getData()), {});
  assert.deepEqual(kopie(V.getData().dokumente), voll.dokumente, 'im Depot fehlt nichts');
  const K = await depot();
  const d = K.getData(); d.dokumente = ausschnitt.dokumente; K.setData(d);
  K.fassungenZusammenfuehren(K.fassungenVergleichen(voll, K.getData()), {});
  assert.deepEqual(K.getData().dokumente.map((x) => x.id).sort(), voll.dokumente.map((x) => x.id).sort(), 'der Datensatz des Depots kommt hinzu');
});

test('[Kreis·Dokument ohne Eintrag·Zusammenführen·gekürzt] ein gekürzter Datensatz ändert den im Depot ohne Wahl der Person nicht', async () => {
  const V = await depot();
  zeile(V, 'will', { certifyingBody: 'Amtsgericht Beispiel' });
  V._dokumentTypRegistrieren('will', S, TAG);
  zurueck(V, ['dateOfLastChange']);
  const vorher = kopie(V.getData().dokumente), ausschnitt = kopie(V.empfaengerZuschnittModell(engerKreis(['bereich:' + S])));
  assert.equal(ausschnitt.dokumente[0].gueltigAb, null, 'Vorbedingung: der Ausschnitt trägt ihn gekürzt');
  V.fassungenZusammenfuehren(V.fassungenVergleichen(ausschnitt, V.getData()), {});
  assert.deepEqual(kopie(V.getData().dokumente), vorher);
});
