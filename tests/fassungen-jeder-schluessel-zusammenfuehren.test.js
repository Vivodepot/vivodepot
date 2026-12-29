'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   „Beide zusammenführen": kein oberster Schlüssel geht still verloren (Befund ZUSAMMENFUEHREN-LAESST-REGISTER-AUS,
   22.12.2026, HOCH, Datenverlust; U2-ADR-463: „Nichts verschwindet ohne Rückfrage")
   ────────────────────────────────────────────────────────────────────────────
   Bis dahin verglich das Zusammenführen nur Bereiche, Menschen und Institutionen. Ein Dokument, das nur in der Datei lag,
   fehlte danach ohne Frage und ohne Meldung.

   DIE EIGENSCHAFT STATT DER EINZELSTELLE: Jeder Schlüssel aus `leeresDepot()` steht hier in FAELLE (verglichen: die Angabe
   entsteht nur in `alt` und ist nach dem Zusammenführen da) oder in AUSGELASSEN (mit Grund). Ein neuer Schlüssel im
   Grundgerüst ohne Zeile macht die Probe rot. Der Kern selbst vergleicht auch einen Schlüssel, den er nicht kennt.

   Namen wie in tests/fassungen-eintraege-zusammenfuehren.test.js: `alt` ist die Datei, `neu` der Stand auf dem Gerät (= Ziel).
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, _standardProduktBaken } = require('./load-kern.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');
const H = require('./helfer/modul-signiert-einlassen.js');

const PW = 'jeder-schluessel-pw';
const KOPIE = (x) => JSON.parse(JSON.stringify(x));
const LOESCH_A = 'A'.repeat(43), LOESCH_B = 'B'.repeat(42) + 'A';

const liste = (k, eintrag) => ({
  setzen: (V) => { const d = V.getData(); d[k] = (d[k] || []).concat([KOPIE(eintrag)]); },
  da: (d) => (d[k] || []).some((e) => JSON.stringify(e) === JSON.stringify(eintrag)),
});
const wert = (pfad, w) => ({
  setzen: (V) => { let z = V.getData(); for (const t of pfad.slice(0, -1)) z = (z[t] = z[t] || {}); z[pfad[pfad.length - 1]] = KOPIE(w); },
  da: (d) => JSON.stringify(pfad.reduce((z, t) => (z || {})[t], d)) === JSON.stringify(w),
});
const modul = (k) => liste(k, { herkunft: 'probe-herkunft', id: 'probe-modul', kennung: 'probe-modul', sprache: 'xx', rechtsraum: 'XX', format: 'probe', moduleVersion: 1 });

const FAELLE = {
  menschen: liste('menschen', { id: 'p-1', name: 'Berta Beispiel' }),
  institutionen: liste('institutionen', { id: 'i-1', name: 'Beispielbank' }),
  messwerte: liste('messwerte', { id: 'm-1', code: { system: 'http://loinc.org', code: '8867-4' }, art: 'einzel', wert: 72, einheit: '/min', beginn: '2026-12-01T08:00:00Z', ende: '2026-12-01T08:00:00Z' }),
  posteingang: liste('posteingang', { id: 'pe-1', dateiname: 'brief.pdf', mime: 'application/pdf', groesse: 3, inhalt: 'data:application/pdf;base64,AAAA' }),
  fragen: liste('fragen', { id: 'f-1', ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Wie lange noch?', an: { ref: 'p-1' }, gestellt: '2026-12-01' }),
  mappe: {   // der Weg der App, nicht ein gesetzter Eintrag
    setzen: (V) => V.mappeEintragHinzufuegen({ beschriftung: 'Mietvertrag', dateiname: 'miete.txt', mime: 'text/plain', groesse: 7, inhalt: 'data:text/plain;base64,TUlFVEU=' }),
    da: (d) => d.mappe.some((e) => e.beschriftung === 'Mietvertrag' && e.inhalt === 'data:text/plain;base64,TUlFVEU='),
  },
  sektoren: { setzen: (V) => V.sektorFeldSetzen('health', 'bloodType', 'A+'), da: (d) => ((d.sektoren || {}).health || {}).bloodType === 'A+' },
  situationen: { setzen: (V) => V.situationFeldSetzen('probe-anlass', 'probeFeld', 'Notiz zum Anlass'), da: (d) => (d.situationen['probe-anlass'] || {}).probeFeld === 'Notiz zum Anlass' },
  empfaengerkreise: liste('empfaengerkreise', { id: 'k-1', name: 'Notfall', bausteine: ['notfall'], ausnahmen: [], stand: '2026-12-01T00:00:00.000Z', letzteAusgabe: null }),
  eigeneWidersprueche: liste('eigeneWidersprueche', { id: 'w-1', erklaertAm: '2026-12-01T00:00:00.000Z', gegenstand: 'Kontovollmacht' }),
  blattFelder: { setzen: (V) => { V.getData().blattFelder = { 'probe-blatt': ['health.bloodType'] }; }, da: (d) => (d.blattFelder['probe-blatt'] || []).includes('health.bloodType'), wahl: 'alt' },
  notfallKarte: { setzen: (V) => { V.getData().notfallKarte.auswahl.bloodType = false; }, da: (d) => d.notfallKarte.auswahl.bloodType === false, wahl: 'alt' },
  angehoerigen_passwort_ort: wert(['angehoerigen_passwort_ort'], 'Umschlag beim Notar'),
  bevollmaechtigte: liste('bevollmaechtigte', { id: 'b-1', name: 'Berta' }),
  todUebergangsWege: wert(['todUebergangsWege'], { weg: 'notar' }),
  ankerWechselEmpfehlung: wert(['ankerWechselEmpfehlung'], { an: 'p-1' }),
  schwangerschaften: liste('schwangerschaften', { id: 's-1', beginn: '2026-10-01' }),
  delegationsGeschichte: liste('delegationsGeschichte', { art: 'eingehaengt', zeitpunkt: '2026-12-01T00:00:00.000Z', akteur: 'p-1' }),
  verwalteteDepots: liste('verwalteteDepots', { depotUUID: 'u-1', bezeichnung: 'Depot Kind', status: 'aktiv', delegationsGeschichte: [], umschlag: { ct: 'x' } }),
  uebergabeProtokoll: liste('uebergabeProtokoll', { kennung: 'ue-1', empfaenger: 'Hausarzt', zweck: 'Überweisung', umfang: 'Medikation', zeitpunkt: '2026-12-01T00:00:00.000Z', herkunft: 'manuell' }),
  zusammenstellungen: liste('zusammenstellungen', { id: 'z-1', name: 'Heimaufnahme', kennungen: ['health.bloodType'], erstelltAm: '2026-12-01T00:00:00.000Z' }),
  anfragen: liste('anfragen', { id: 'a-1', vorgang: 'v-1', von: 'Pflegeheim', anbieterId: null, zweck: 'Aufnahme' }),
  feldGueltigkeit: wert(['feldGueltigkeit', 'health', 'bloodType'], { bis: '2027-01-31' }),
  bereicheVerwaist: wert(['bereicheVerwaist', 'fremder-bereich', 'feld'], 'Angabe'),
  feldDefinitionenVerwaist: liste('feldDefinitionenVerwaist', { sektorId: 'fremder-bereich', feldId: 'tpl_feld', label: 'Feld' }),
  bereichsIdentitaeten: wert(['bereichsIdentitaeten', 'fremder-bereich'], { label: 'Verein', icon: 'x' }),
  bereicheVerwaistIdentitaet: wert(['bereicheVerwaistIdentitaet', 'fremder-bereich'], { label: 'Verein', icon: 'x' }),
  herausgenommeneModule: liste('herausgenommeneModule', { typ: 'situation', kennung: 'weg' }),
  ausdruecklichKeine: wert(['ausdruecklichKeine', 'health', 'implantatesProstheses'], { datum: '2026-12-01T00:00:00.000Z' }),
  sensibelFelder: { setzen: (V) => V.sensibelFeldSetzen('identity', 'telephone', true), da: (d) => (d.sensibelFelder.identity || {}).telephone === true },
  dokumente: liste('dokumente', { id: 'd-1', typ: 'testament', name: 'Testament', sektorId: '' }),
  dokumentOrte: { gemeinsam: (V) => V.getData().dokumente.push({ id: 'd-0', name: 'Urkunde' }), ...wert(['dokumentOrte', 'd-0'], 'Schrank, oben') },
  feldDefinitionen: liste('feldDefinitionen', { sektorId: 'health', feldId: 'tpl_x', label: 'Feld X', typ: 'text' }),
  situationFeldDefinitionen: liste('situationFeldDefinitionen', { situationId: 'probe', feldId: 'tpl_y', label: 'Feld Y', typ: 'text' }),
  codeListen: liste('codeListen', { systemId: 'tpl_liste', quelle: 'Probe', eintraege: [{ code: '1', text: 'eins' }] }),
  rechtsraumModule: modul('rechtsraumModule'), textsatzModule: modul('textsatzModule'), institutionsArten: modul('institutionsArten'),
  formatModule: modul('formatModule'), bereichsModule: modul('bereichsModule'), situationsModule: modul('situationsModule'),
  wizardsModule: modul('wizardsModule'), ereignisAchseModule: modul('ereignisAchseModule'), angehoerigenVorlagenModule: modul('angehoerigenVorlagenModule'),
  bereichssatz: { gemeinsam: (V) => { V.getData().bereichssatz = ['identity']; }, setzen: (V) => { V.getData().bereichssatz = ['identity', 'health']; }, da: (d) => d.bereichssatz.includes('health') },
};
const AUSGELASSEN = {
  schemaVersion: 'Stufe der Datei; beide Fassungen stehen nach dem Laden auf derselben',
  kryptoVersion: 'gehört zur Verschlüsselung der Datei, nicht zum Inhalt',
  verwaltungsTyp: 'Rolle dieser Datei; beide Fassungen sind dasselbe Depot',
  urheberschaft: 'jede Übernahme stempelt neu (eingabeArt fassungs-merge, U2-ADR-165); die Ketten entscheiden den Vergleich',
  codes: 'leere Andockpunkte, der Kern schreibt nur null',
  zutatenliste: 'beschreibt die Anlage der Datei, danach unverändert',
  abWerkMitschrift: 'Spiegel des Produkts, keine Angabe der Person',
  releaseManifeste: 'gelten nur nachgerechnet; jede Fassung prüft und schreibt ihre beim Öffnen selbst, nie aus anderen Daten',
  anschriftVorschlaege: 'offener Vorschlag aus einer Angabe, die selbst verglichen wird; fehlt er in einer Fassung, ist er dort erledigt',
  inhaberPersonId: 'einmal beim Anlegen gesetzt; die Person selbst wird in menschen verglichen',
  feldGueltigkeitGerettet: 'überholter Rettungswert, nirgends gelesen und nirgends angezeigt',
  _letzterAnlass: 'Anzeige-Spur dieses Geräts',
  _wiedereinstiegHinweisGezeigt: 'ob der Hinweis schon gezeigt wurde',
};

async function gemeinsamerStand(vorbereiten) {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Anna');
  V.sektorFeldSetzen('identity', 'telephone', '0301 000000');
  if (vorbereiten) vorbereiten(V);
  return KOPIE(await V.depotSerialisieren());
}
function ladeKernAus(pfad) {
  fs.writeFileSync(pfad, _standardProduktBaken(fs.readFileSync(pfad, 'utf8')));
  const lader = require.resolve('./load-kern.js');
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = pfad;
  delete require.cache[lader];
  try { return require(lader).ladeKern({ blank: true }); } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[lader];
  }
}
async function fassung(stand, aendern, kernPfad, opts) {
  const { V } = kernPfad ? ladeKernAus(kernPfad) : ladeKern();
  await V.depotLaden(KOPIE(stand), PW, opts);
  V.inhaberAkteurEtablieren();
  if (aendern) await aendern(V);
  return V;
}
const geraetAendert = (V) => V.sektorFeldSetzen('identity', 'email', 'geraet@example.org');
// Vergleicht und führt mit den Vorbelegungen zusammen; `wahl` überschreibt je Zeile.
function zusammen(alt, neu, wahl) {
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  const w = {};
  for (const z of v.eintraege) { const x = typeof wahl === 'function' ? wahl(z) : wahl; if (x !== undefined && z.art === 'frage') w[z.key] = x; }
  neu.fassungenZusammenfuehren(v, w);
  return v;
}

/* Schlüssel des Grundgerüsts ohne Zeile: weder verglichen (FAELLE) noch mit Grund ausgelassen (AUSGELASSEN). */
function ohneZeile(schluessel) {
  return schluessel.filter((k) => !(k in FAELLE) && !(k in AUSGELASSEN));
}

test('[Schlüssel·Abdeckung] jeder Schlüssel aus leeresDepot() ist verglichen oder mit Grund ausgelassen', () => {
  const { V } = ladeKern();
  const alle = Object.keys(V.leeresDepot());
  assert.deepEqual(ohneZeile(alle), [], 'ohne Zeile: verglichen (FAELLE) oder ausgelassen mit Grund (AUSGELASSEN)');
  assert.deepEqual(Object.keys(FAELLE).filter((k) => k in AUSGELASSEN), [], 'nie beides');
  assert.deepEqual([...Object.keys(FAELLE), ...Object.keys(AUSGELASSEN)].filter((k) => !alle.includes(k)), [], 'keine Karteileiche');
  // Der Kern lässt nichts aus, was hier nicht begründet ist (Buchführung außerhalb des Grundgerüsts eigens genannt).
  const ohneGeruest = ['sicherungsStand', 'textsprache', 'vorgeschlageneLage'];
  assert.deepEqual(V._ZUSAMMENFUEHREN_AUSGELASSEN.filter((k) => !(k in AUSGELASSEN) && !ohneGeruest.includes(k)), []);
  // Rot-Beweis: ein neuer Schlüssel ohne Zeile fällt auf.
  assert.deepEqual(ohneZeile([...alle, 'neuerSchluessel']), ['neuerSchluessel']);
});

// Alle Fälle in einem Depot, je Schlüssel eine Unterprobe: ein Kern je Fassung statt vier je Schlüssel.
test('[Schlüssel·Verbleib] je Schlüssel: nur in der Datei → danach da; nur auf dem Gerät → bleibt', async (t) => {
  const stand = await gemeinsamerStand((V) => { for (const f of Object.values(FAELLE)) if (f.gemeinsam) f.gemeinsam(V); });
  const alles = (V) => { for (const f of Object.values(FAELLE)) f.setzen(V); };
  const leer = await fassung(stand);
  const wahl = (z) => { const f = FAELLE[z.key.slice(2).split('/')[0]]; return f && f.wahl; };
  const alt = await fassung(stand, alles), neu = await fassung(stand, geraetAendert);
  zusammen(alt, neu, wahl);
  const altB = await fassung(stand, geraetAendert), neuB = await fassung(stand, alles);
  zusammen(altB, neuB);
  for (const [k, fall] of Object.entries(FAELLE)) await t.test(k, () => {
    assert.equal(!!fall.da(leer.getData()), false, 'Aufbau: ohne den Fall steht die Angabe nicht da');
    assert.ok(fall.da(alt.getData()), 'Aufbau: die Angabe steht in der Datei');
    assert.ok(fall.da(neu.getData()), k + ': die Angabe aus der Datei fehlt nach dem Zusammenführen');
    assert.ok(fall.da(neuB.getData()), k + ': die Angabe vom Gerät fehlt nach dem Zusammenführen');
  });
  assert.equal(neu.getData().sektoren.identity.email, 'geraet@example.org', 'die Änderung auf dem Gerät bleibt');
});

test('[Schlüssel·unbekannt] ein Schlüssel, den der Kern nicht kennt, geht nicht verloren', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { Object.assign(V.getData(), { kuenftigeListe: [{ id: 'x', name: 'X' }], kuenftigeTafel: { a: 1 }, kuenftigerWert: 'w' }); });
  const neu = await fassung(stand, geraetAendert);
  zusammen(alt, neu);
  const d = neu.getData();
  assert.deepEqual([d.kuenftigeListe, d.kuenftigeTafel, d.kuenftigerWert].map((x) => JSON.stringify(x)), ['[{"id":"x","name":"X"}]', '{"a":1}', '"w"']);
});

test('[Schlüssel·kein Spuk] zwei unveränderte Fassungen eines vollen Depots → kein Unterschied, keine Frage', async () => {
  const stand = await gemeinsamerStand((V) => { for (const f of Object.values(FAELLE)) { if (f.gemeinsam) f.gemeinsam(V); f.setzen(V); } });
  const alt = await fassung(stand), neu = await fassung(stand);
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  assert.deepEqual(v.eintraege.map((z) => z.key), []);
  assert.equal(neu.fassungenHabenAbweichung(v), false);
});

test('[Schlüssel·beide verschieden] derselbe Eintrag auf beiden Seiten anders → Frage mit lesbarem Unterschied, die Wahl gilt', async () => {
  const stand = await gemeinsamerStand((V) => FAELLE.institutionen.setzen(V));
  const setze = (tel) => (V) => { V.getData().institutionen.find((e) => e.id === 'i-1').tel = tel; };
  const alt = await fassung(stand, setze('0301 1')), neu = await fassung(stand, setze('0301 2'));
  const v = zusammen(alt, neu, 'alt');
  const z = v.eintraege.find((x) => x.key === 'e:institutionen/i-1');
  assert.equal(z.art, 'frage');
  assert.notEqual(neu._eintragZeileText(z, z.alt), neu._eintragZeileText(z, z.neu), 'zweimal derselbe Name ist keine Frage, die sich beantworten lässt');
  assert.equal(neu.getData().institutionen.find((e) => e.id === 'i-1').tel, '0301 1');
});

test('[Schutz·Rücknahme] „nicht weitergeben" gilt aus jeder Fassung; eine Freigabe wird nie übernommen', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', true); V.sensibelFeldSetzen('identity', 'email', false); });
  const neu = await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', false); V.sensibelFeldSetzen('identity', 'email', true); });
  zusammen(alt, neu, 'neu');
  assert.deepEqual({ ...neu.getData().sensibelFelder.identity }, { telephone: true, email: true });
});

// Eine Rücknahme gilt auch, wenn die Person sie auf dem anderen Gerät bewusst aufgehoben hat: darum steht jede Angabe beim Namen da.
const zurueckgenommen = async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', true); });
  return { stand, alt, neu: await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', false); }) };
};
test('[Schutz·Rücknahme·Hinweis] der Satz nennt jede übernommene Rücknahme beim Namen, nie bei der Kennung; ohne Rücknahme steht nichts da', async () => {
  const { stand, alt, neu } = await zurueckgenommen();
  const name = neu.feldDefFuer('identity', 'telephone').label;
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  assert.equal(neu._fassungenRuecknahmeText(v), neu.STRINGS.fassungenRuecknahmeHinweis.replace('{angaben}', name));
  const gleich = await fassung(stand);
  assert.equal(neu._fassungenRuecknahmeText(neu.fassungenVergleichen(KOPIE(gleich.getData()), neu.getData())), '');
  // Ein Feld, das kein Katalog mehr kennt, trägt den Sammelnamen; eine Lebenslage wird in ihrem eigenen Katalog gesucht.
  const fremd = { eintraege: [['identity', 'gibt-es-nicht'], ['sit:gibt-es-nicht', 'feld']].map(([s, f]) => ({ schutz: true, withheld: true, ort: { pfad: ['sensibelFelder', s, f] } })) };
  const text = neu._fassungenRuecknahmeText(fremd);
  assert.ok(text.includes(neu.STRINGS.anzeigeSammelFeld));
  assert.doesNotMatch(text, /gibt-es-nicht/);
});
test('[Schutz·Rücknahme·Hinweis] ohne Rückfrage erscheint er als Meldung, die stehen bleibt; mit Rückfrage steht er im Dialog', async () => {
  for (const mitFrage of [false, true]) {
    const stand = await gemeinsamerStand();
    const alt = await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', true); if (mitFrage) V.sektorFeldSetzen('identity', 'email', 'datei@example.org'); });
    const neu = await fassung(stand, mitFrage ? geraetAendert : undefined);
    const satz = neu._fassungenRuecknahmeText(neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData()));
    assert.ok(satz, 'Vorbedingung: es gibt eine Rücknahme');
    const toasts = [], dialoge = [];
    neu.ui.toast = (text, art, knopf) => { toasts.push({ text: String(text), knopf }); };
    neu.ui.modal = (m) => { dialoge.push(m.koerperHTML); };
    neu._fassungenNachOeffnenPruefen(KOPIE(alt.getData()), neu._aktuelleDepotUUID());
    for (let i = 0; i < 100 && !toasts.some((t) => t.text === satz) && !dialoge.length; i++) await new Promise((r) => setTimeout(r, 20));
    if (mitFrage) assert.ok(dialoge.length === 1 && dialoge[0].includes(neu.escapeHTML(satz)), 'der Dialog nennt sie');
    else {
      const m = toasts.find((t) => t.text === satz);
      assert.ok(m, 'die Meldung nennt sie: ' + JSON.stringify(toasts.map((t) => t.text)));
      assert.equal(m.knopf.bleibt, true, 'sie bleibt, bis die Person sie schließt');
    }
  }
});

test('[Schutz·Marke] „Privat" an einer Person und „sensibel" an einer Datei gelten, gleich welche Fassung gewählt wird', async () => {
  const stand = await gemeinsamerStand((V) => { FAELLE.menschen.setzen(V); FAELLE.mappe.setzen(V); });
  for (const wahl of ['alt', 'neu']) {
    const alt = await fassung(stand, (V) => { V.getData().menschen.find((e) => e.id === 'p-1').nichtMitgeben = true; V.getData().mappe[0].sensibel = true; });
    const neu = await fassung(stand, (V) => { V.getData().menschen.find((e) => e.id === 'p-1').telefon = '1'; });
    zusammen(alt, neu, wahl);
    assert.equal(neu.getData().menschen.find((e) => e.id === 'p-1').nichtMitgeben, true, wahl);
    assert.equal(neu.getData().mappe[0].sensibel, true, wahl);
  }
});

test('[Schutz·Widerspruch] Widersprüche an einem Sub-Depot stehen aus beiden Fassungen da, auch wenn das Gerät gewählt wird', async () => {
  const stand = await gemeinsamerStand((V) => FAELLE.verwalteteDepots.setzen(V));
  const mit = (id, mehr) => (V) => Object.assign(V.getData().verwalteteDepots[0], { widersprueche: [{ id, gegenstand: id }] }, mehr);
  const alt = await fassung(stand, mit('w-datei', { bezeichnung: 'Anders' })), neu = await fassung(stand, mit('w-geraet'));
  zusammen(alt, neu, 'neu');
  assert.deepEqual([...neu.getData().verwalteteDepots[0].widersprueche.map((w) => w.id)].sort(), ['w-datei', 'w-geraet']);
  assert.equal(neu.getData().verwalteteDepots[0].bezeichnung, 'Depot Kind', 'die Wahl gilt für das Übrige');
});

test('[Schutz·Lösch-Code] der Code einer Weitergabe bleibt ohne Rückfrage; zwei verschiedene Codes bleiben beide', async () => {
  const stand = await gemeinsamerStand((V) => FAELLE.uebergabeProtokoll.setzen(V));
  const code = (loesch) => (V) => V.uebergabeAblageVermerken({ kennung: 'ue-1', host: 'ablage.example', loesch });
  const codes = (V) => [...V.getData().uebergabeProtokoll].filter((e) => e.ablage).map((e) => e.ablage.loesch).sort();
  const nurDatei = await fassung(stand, geraetAendert);
  zusammen(await fassung(stand, code(LOESCH_A)), nurDatei, 'neu');
  assert.deepEqual(codes(nurDatei), [LOESCH_A]);
  const beide = await fassung(stand, code(LOESCH_B));
  const alt = await fassung(stand, code(LOESCH_A));
  zusammen(alt, beide, 'neu');
  assert.deepEqual(codes(beide), [LOESCH_A, LOESCH_B]);
  zusammen(alt, beide, 'neu');
  assert.deepEqual(codes(beide), [LOESCH_A, LOESCH_B], 'ein zweites Zusammenführen verdoppelt nichts');
  // Ein neuer Eintrag mit Code, der nur in der Datei steht: kein Dialog kann ihn verlieren.
  const neuer = await fassung(stand, (V) => V.uebergabeAblageVermerken({ host: 'ablage.example', loesch: LOESCH_A }));
  const ziel = await fassung(stand, geraetAendert);
  const v = zusammen(neuer, ziel, 'entfernen');
  assert.equal(v.eintraege.filter((z) => z.art === 'frage').length, 0);
  assert.deepEqual(codes(ziel), [LOESCH_A]);
});

/* Was der Dialog über eine Zeile sagt: Beschriftung und beide Kurzfassungen, wie flowStandKonfliktDialog sie schreibt. */
const dialogText = (V, v) => v.eintraege.map((z) => [V._eintragOrtLabel(z), V._eintragZeileText(z, z.alt), V._eintragZeileText(z, z.neu)].join(' | ')).join('\n');
const blaetter = (w) => (w && typeof w === 'object' ? Object.values(w).flatMap(blaetter) : (typeof w === 'string' && w.length >= 6 ? [w] : []));
test('[Schutz·Dialogtext] der Dialog nennt nie Schlüssel, Umschlag oder Lösch-Code und zeigt von Unbekanntem keinen Inhalt', async () => {
  const stand = await gemeinsamerStand((V) => {
    V.getData().empfaengerkreise.push({ id: 'k-1', name: 'Anja', bausteine: ['notfall'], ausnahmen: [], stand: '2026-12-01T00:00:00.000Z', letzteAusgabe: null });
    FAELLE.verwalteteDepots.setzen(V); FAELLE.uebergabeProtokoll.setzen(V);
  });
  const seite = (n) => async (V) => {
    const d = V.getData();
    await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], 'Zugang-Anja-' + n + '-Wolke-Kiesel-2026', 'Ablage ' + n);   // der echte Weg
    d.empfaengerkreise[0].fachSeit = '203' + n + '-05-05T00:00:00.000Z';
    d.empfaengerkreise[0].giltBis = '2028-0' + n + '-01';
    d.empfaengerkreise[0].stand = '2027-0' + n + '-01T00:00:00.000Z';
    d.verwalteteDepots[0].umschlag = { ct: 'UMSCHLAG-INHALT-' + n, salt: 'UMSCHLAG-SALZ-' + n };
    d.verwalteteDepots[0].umschlagRoh = 'UMSCHLAG-ROH-' + n;
    V.uebergabeAblageVermerken({ kennung: 'ue-1', host: 'ablage.example', loesch: n === 1 ? LOESCH_A : LOESCH_B });
    d.uebergabeProtokoll[0].zweck = 'Zweck ' + n;
    Object.assign(d, { kuenftigerWert: 'UNBEKANNT-WERT-' + n, kuenftigeListe: [{ id: 'x', name: 'UNBEKANNT-NAME-' + n, notiz: 'UNBEKANNT-NOTIZ-' + n }] });
  };
  const alt = await fassung(stand, seite(1)), neu = await fassung(stand, seite(2));
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  const text = dialogText(neu, v);
  // Positivkontrolle: die Zeilen stehen da, und eine genannte Angabe wird als Unterschied gezeigt.
  for (const k of ['empfaengerkreise', 'verwalteteDepots', 'uebergabeProtokoll', 'kuenftigeListe', 'kuenftigerWert']) assert.ok(v.eintraege.some((z) => z.key.startsWith('e:' + k)), k + ' wird verglichen');
  assert.match(text, /Anja \(.*2027/); assert.match(text, /Depot Kind/);
  const geheim = [LOESCH_A, LOESCH_B];
  for (const V of [alt, neu]) {
    const kreis = V.getData().empfaengerkreise[0];
    for (const f of neu._FACH_MATERIAL_FELDER) { assert.ok(kreis[f], 'Vorbedingung: ' + f + ' ist gesetzt'); geheim.push(...blaetter(kreis[f])); }
  }
  assert.notEqual(alt.getData().empfaengerkreise[0].fachKeyRoh, neu.getData().empfaengerkreise[0].fachKeyRoh, 'Vorbedingung: verschiedene Zugänge');
  assert.deepEqual(geheim.filter((g) => text.includes(g)).length, 0, 'Schlüsselmaterial oder Lösch-Code im Dialogtext');
  assert.doesNotMatch(ohneZufallsKennungen(text), /203[12]/, 'fachSeit');
  assert.doesNotMatch(ohneZufallsKennungen(text), /2028/, 'the end date belongs to the access, which is not asked');
  assert.doesNotMatch(text, /UMSCHLAG-/); assert.doesNotMatch(text, /UNBEKANNT-/);
});

/* Welche Felder kennt der Kern je Register, und was nennt der Dialog davon? Gefragt werden die Schreibwege und Felddefinitionen des Kerns
   selbst, nicht eine Abschrift: ein neues Feld dort steht von allein in dieser Liste. Jedes ist genannt (Modul merge-view, `shown`), Teil der Kurzfassung
   oder hier mit Grund ausgenommen. */
const NICHT_GENANNT = {
  menschen: { gender: 'sensibel', institution: 'Verweis, keine lesbare Angabe am Eintrag', nichtMitgeben: 'gilt aus beiden Fassungen, nie ein Unterschied', verstorben: 'Häkchen ohne eigenen Text' },
  institutionen: {},
  mappe: { bereich: 'Kennung', mime: 'technisch', groesse: 'technisch', sensibel: 'gilt aus beiden Fassungen', inhalt: 'Dateiinhalt', autoritativ: 'technisch', importDatum: 'technisch', gepruefteIG: 'technisch', erzeugtVonVivodepot: 'technisch' },
  posteingang: { mime: 'technisch', groesse: 'technisch', inhalt: 'Dateiinhalt', quelle: 'Kennung' },
  dokumente: { typ: 'Kennung', sektorId: 'Kennung', erstelltAm: 'einmal beim Anlegen gesetzt', felder: 'verschachtelt', mappeRef: 'Verweis', istStandard: 'Häkchen ohne eigenen Text', quelle: 'Kennung', sensibel: 'gilt aus beiden Fassungen', pruefIntervallMonate: 'Zahl ohne Beschriftung' },
  fragen: { ziel: 'Verweis', an: 'Verweis', antwortVon: 'Verweis' },
  anfragen: { vorgang: 'Kennung', anbieterId: 'Kennung', geprueft: 'wird beim Herausgeben neu geprüft', anfrage: 'verschachtelt', umschlag: 'signierter Umschlag', beantwortetAm: 'Zustand des Vorgangs', abgelehntAm: 'Zustand des Vorgangs' },
  zusammenstellungen: { kennungen: 'Kennungen' },
  empfaengerkreise: { bausteine: 'Kennungen', ausnahmen: 'gilt aus beiden Fassungen', freigaben: 'Kennungen', letzteAusgabe: 'verschachtelt', verengt: 'Kennungen', vertretung: 'Kennung', bereichOhne: 'gilt aus beiden Fassungen',
    kennung: 'Platz des Zugangs in der Datei', kdfSalt: 'Schlüsselmaterial', tuerSalt: 'Schlüsselmaterial', fachSchluessel: 'Schlüsselmaterial', fachKeyRoh: 'Schlüsselmaterial', fachSeit: 'Schlüsselmaterial', fachDepotUUID: 'Schlüsselmaterial' },
  verwalteteDepots: { vorname: 'steht in inhaberin', nachname: 'steht in inhaberin', nachname2: 'steht in inhaberin', familienname_zuerst: 'Schreibweise', verwaltungsTyp: 'Kennung', status: 'Kennung',
    delegationsGeschichte: 'gilt aus beiden Fassungen', akzent: 'Gestaltung', beziehungZu: 'Kennung', vertreteneRegisterId: 'Verweis', umschlag: 'versiegelter Inhalt',
    widersprueche: 'gilt aus beiden Fassungen', eigeneWiderspruecheSicht: 'gilt aus beiden Fassungen', eigeneWiderspruecheEntfernt: 'gilt aus beiden Fassungen', kindDatei: 'verschachtelt', vorsorgeAnweisung: 'verschachtelt' },
};
async function bekannteFelder() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW); V.akteurSelbstErklaeren('Anna');
  const d = V.getData(), aus = {};
  // Der Schreibweg liest je Feld aus dem übergebenen Satz; jede Nachfrage wird mitgeschrieben.
  const gelesen = (schreiben) => { const g = new Set(); schreiben(new Proxy({}, { get: (_, k) => { if (typeof k === 'string') g.add(k); return k === 'name' ? 'Beispiel' : undefined; } })); return [...g]; };
  const pid = V.personHinzufuegen({ name: 'Berta Beispiel' }), iid = V.institutionHinzufuegen({ name: 'Beispielbank' });
  aus.menschen = [...V.MENSCHEN_REGISTER_FELD.unterFelder.map((f) => f.id), ...gelesen((p) => V.personHinzufuegen(p)), ...gelesen((p) => V.personAktualisieren(pid, p))];
  aus.institutionen = [...V._institutionFelder().unterFelder.map((f) => f.id), ...gelesen((p) => V.institutionHinzufuegen(p)), ...gelesen((p) => V.institutionAktualisieren(iid, p))];
  V.mappeEintragHinzufuegen({ beschriftung: 'Mietvertrag', dateiname: 'miete.txt', erzeugtVonVivodepot: true });
  V.posteingangAufnehmen({ dateiname: 'brief.pdf' });
  V.dokumentAnlegen({ name: 'Testament', pruefIntervallMonate: 12 });
  const frage = V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Wie lange noch?', an: { ref: pid }, gestellt: '2026-12-01' });
  V.frageBeantworten(frage, { antwort: 'Bis Mai', antwortVon: { ref: pid }, antwortAm: '2026-12-02' });
  const m = V.anfrageMerken({ anfrage: { anfrageVersion: 1, von: 'Pflegeheim', zweck: 'Aufnahme', grundlage: 'Vertrag', vorgang: 'v-1', gueltigBis: '2027-12-01', felder: [{ kennung: 'health.bloodType', zweck: 'Aufnahme' }], antwort: { art: 'einmalpasswort' } } }, null);
  assert.ok(m.ok, 'Aufbau: ' + m.grund);
  assert.ok(V.anfrageAblehnen(m.eintrag.id).ok, 'Aufbau');
  assert.ok(V.zusammenstellungSpeichern('Heimaufnahme', ['health.bloodType']).ok, 'Aufbau');
  await V.empfaengerkreisSetzen({ name: 'Anja', bausteine: ['notfall'], freigaben: ['health.bloodType'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], 'Zugang-Anja-Wolke-Kiesel-2026', 'Ablage');
  await V.subDepotAnlegen({ bezeichnung: 'Depot Kind', inhaberin: 'Kim Beispiel', verwaltungsTyp: 'verwaltet' }, 'Sub-Beispiel-2026!');
  for (const k of ['mappe', 'posteingang', 'dokumente', 'fragen', 'anfragen', 'zusammenstellungen', 'empfaengerkreise', 'verwalteteDepots']) {
    assert.ok((d[k] || []).length, 'Aufbau: ' + k + ' trägt einen Eintrag');
    aus[k] = d[k].flatMap((e) => Object.keys(e));
  }
  aus.dokumente.push(...V.DOKUMENT_FELDER_SETZBAR);
  // Felder, die erst ein späterer Schritt anlegt (Umzug eines Felds, Vertretung, Widerspruch, Datei für das Kind, Vorsorge-Anweisung).
  aus.empfaengerkreise.push(...V._FACH_MATERIAL_FELDER, 'verengt', 'vertretung', 'bereichOhne');
  aus.verwalteteDepots.push('widersprueche', 'eigeneWiderspruecheSicht', 'eigeneWiderspruecheEntfernt', 'kindDatei', 'vorsorgeAnweisung');
  for (const k of Object.keys(aus)) aus[k] = [...new Set(aus[k])];
  return { V, felder: aus };
}
// Kennung und Kurzfassung: die Felder, aus denen `id` und `zeige` ihren Text nehmen (Modul merge-view: `title` und `line`, sonst der Name).
const KURZFASSUNG = { menschen: ['id', 'name'], institutionen: ['id', 'name'], mappe: ['id', 'beschriftung', 'dateiname'], posteingang: ['id', 'dateiname'], dokumente: ['id', 'name'], fragen: ['id', 'frage'],
  anfragen: ['id', 'von', 'zweck'], zusammenstellungen: ['id', 'name'], empfaengerkreise: ['id', 'name'], verwalteteDepots: ['depotUUID', 'bezeichnung', 'inhaberin'] };
const ohneAntwort = (V, k, felder) => {
  return felder.filter((f) => !(V.MERGE_VIEW[k].shown || []).includes(f) && !KURZFASSUNG[k].includes(f) && !(f in NICHT_GENANNT[k]));
};
test('[Dialog·Felder] jedes bekannte Feld eines Registers ist im Dialog genannt oder mit Grund ausgenommen', async () => {
  const { V, felder } = await bekannteFelder();
  // Jedes Register mit einer Liste genannter Felder ist dabei; eigeneWidersprueche trägt außer Kennung und Gegenstand nur das genannte Datum.
  assert.deepEqual(Object.keys(V.MERGE_VIEW).filter((k) => V.MERGE_VIEW[k].shown && k !== 'eigeneWidersprueche').sort(), Object.keys(felder).sort());
  for (const [k, liste] of Object.entries(felder)) {
    assert.deepEqual(ohneAntwort(V, k, liste), [], k + ': weder genannt noch mit Grund ausgenommen');
    assert.deepEqual(Object.keys(NICHT_GENANNT[k]).filter((f) => !liste.includes(f)), [], k + ': Ausnahme für ein Feld, das es nicht gibt');
    const zeigt = V.MERGE_VIEW[k].shown;
    assert.deepEqual(zeigt.filter((f) => f in NICHT_GENANNT[k] || V._FACH_MATERIAL_FELDER.includes(f)), [], k + ': genannt und zugleich ausgenommen');
  }
  // Rot-Beweis: ein neues Feld ohne Antwort fällt auf.
  assert.deepEqual(ohneAntwort(V, 'menschen', [...felder.menschen, 'neuesFeld']), ['neuesFeld']);
});

test('[Dialog·Unterschied] Art, Notariatsnummer und Geburtsjahr stehen lesbar da, nie als Kennung', async () => {
  const stand = await gemeinsamerStand((V) => { FAELLE.menschen.setzen(V); FAELLE.institutionen.setzen(V); });
  const { V: K } = ladeKern();
  const arten = K._institutionFelder().unterFelder.find((f) => f.id === 'art').optionen.map((o) => o.wert || o).slice(0, 2);
  for (const [register, id, feld, werte, lesbar] of [
    ['institutionen', 'i-1', 'art', arten, arten.map((a) => K.institutionsArtLabel(a))],
    ['menschen', 'p-1', 'notariatsnummer', ['N-100', 'N-200'], ['N-100', 'N-200']],
    ['menschen', 'p-1', 'yearOfBirthIfTheExactDayIs', ['1950', '1951'], ['1950', '1951']]]) {
    const setze = (w) => (V) => { V.getData()[register].find((e) => e.id === id)[feld] = w; };
    const alt = await fassung(stand, setze(werte[0])), neu = await fassung(stand, setze(werte[1]));
    const z = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData()).eintraege.find((x) => x.key === 'e:' + register + '/' + id);
    const texte = [neu._eintragZeileText(z, z.alt), neu._eintragZeileText(z, z.neu)];
    assert.ok(lesbar[0] && lesbar[0] !== lesbar[1], 'Aufbau: ' + feld);
    texte.forEach((t, i) => assert.ok(t.includes(lesbar[i]), feld + ': ' + t));
    for (const t of texte) { assert.ok(!t.includes(feld), 'der Feldname steht nicht da: ' + t); if (feld === 'art') for (const a of arten) if (!lesbar.includes(a)) assert.ok(!t.includes(a), 'die Kennung steht nicht da: ' + t); }
    // Every answer names its side, none is given beforehand (tests/fassungen-wahl-nennt-die-seite.test.js).
    assert.match(neu._eintragFrageHTML(z, 'DATEI', 'GERAET', ' checked'), /<option value="">[^<]+<\/option><option value="alt">DATEI<\/option><option value="neu">GERAET<\/option>/);
  }
});

test('[Dialog·Restfall] unterscheidet sich nur ein nicht genanntes Feld, steht der Text einmal da und die Fassung wird gewählt', async () => {
  const stand = await gemeinsamerStand((V) => { FAELLE.institutionen.setzen(V); });
  const setze = (n) => (V) => { V.getData().institutionen.find((e) => e.id === 'i-1').kuenftig = 'UNBEKANNT-' + n; V.getData().kuenftigeListe = [{ id: 'x', name: 'UNBEKANNT-' + n }]; };
  const alt = await fassung(stand, setze(1)), neu = await fassung(stand, setze(2));
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  for (const [key, name] of [['e:institutionen/i-1', 'Beispielbank'], ['e:kuenftigeListe/x', null]]) {
    const z = v.eintraege.find((x) => x.key === key), html = neu._eintragFrageHTML(z, 'DATEI', 'GERAET', ' checked');
    if (name) assert.equal(html.split(name).length - 1, 1, 'der Text steht einmal da: ' + html);
    assert.doesNotMatch(html, /UNBEKANNT-|kuenftig(?!eListe\/x")/);
    assert.match(html, /<option value="">[^<]+<\/option><option value="alt">DATEI<\/option><option value="neu">GERAET<\/option>/);
  }
  neu.fassungenZusammenfuehren(v, { 'e:institutionen/i-1': 'alt' });
  assert.equal(neu.getData().institutionen.find((e) => e.id === 'i-1').kuenftig, 'UNBEKANNT-1', 'die Wahl gilt');
});

/* Zwei Fassungen desselben Eintrags, die sich nur in `feld` unterscheiden: der Dialog-Satz und beide Kurzfassungen. */
async function dialogZu(register, eintrag, feld, w1, w2) {
  const stand = await gemeinsamerStand((V) => { V.getData()[register].push(KOPIE(eintrag)); });
  const setze = (w) => (V) => { V.getData()[register].find((e) => e.id === eintrag.id)[feld] = w; };
  const alt = await fassung(stand, setze(w1)), neu = await fassung(stand, setze(w2));
  const z = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData()).eintraege.find((x) => x.key === 'e:' + register + '/' + eintrag.id);
  return { V: neu, html: neu._eintragFrageHTML(z, 'DATEI', 'GERAET', ' checked'), texte: [neu._eintragZeileText(z, z.alt), neu._eintragZeileText(z, z.neu)] };
}
test('[Dialog·Antwort] zwei Antworten auf dieselbe Frage und ihr Datum stehen nebeneinander', async () => {
  const frage = { id: 'f-1', ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Wie lange noch?', an: { ref: 'p-1' }, gestellt: '2026-12-01', antwort: 'Bis Mai', antwortVon: { ref: 'p-1' }, antwortAm: '2026-12-02' };
  const a = await dialogZu('fragen', frage, 'antwort', 'Bis Mai', 'Bis Juni');
  assert.match(a.texte[0], /Antwort: Bis Mai/); assert.match(a.texte[1], /Antwort: Bis Juni/);
  const d = await dialogZu('fragen', frage, 'antwortAm', '2026-12-02', '2026-12-03');
  assert.match(d.texte[0], /Antwort am: .*2026/); assert.notEqual(d.texte[0], d.texte[1]);
});
test('[Dialog·Ausschnitt] ein langer Text steht als Ausschnitt um die erste Abweichung da, als Text und nie als HTML', async () => {
  const lang = (x) => 'Anfang ' + 'gleich '.repeat(40) + x + ' ende'.repeat(40), stelle = { id: 'i-9', name: 'Beispielpraxis' };
  const { html, texte } = await dialogZu('institutionen', stelle, 'anmerkung', lang('<b id="x">ALTSTELLE</b>'), lang('NEUSTELLE'));
  assert.ok(texte[0].includes('ALTSTELLE') && texte[1].includes('NEUSTELLE'), texte.join(' | '));
  for (const t of texte) {
    const ausschnitt = t.slice(t.indexOf('…'), t.lastIndexOf('…') + 1);
    assert.ok(ausschnitt.length > 40 && ausschnitt.length <= 80, 'Länge ' + ausschnitt.length); assert.ok(!t.includes('Anfang'));
  }
  assert.ok(!html.includes('<b') && html.includes('&lt;b'), 'als Text eingesetzt');
  // Die eine Fassung endet, wo die andere weitergeht: auch das ist zu sehen.
  const kurz = 'wort '.repeat(30), e = await dialogZu('institutionen', stelle, 'anmerkung', kurz, kurz + 'NACHTRAG');
  assert.ok(e.texte[1].includes('NACHTRAG')); assert.notEqual(e.texte[0], e.texte[1]);
  // Ein Text, der mit einem Datum beginnt, ist kein Datum.
  const t = await dialogZu('institutionen', stelle, 'anmerkung', '2026-12-01 Termin', '2026-12-01 Absage');
  assert.ok(t.texte[0].includes('Termin') && t.texte[1].includes('Absage'));
});
test('[Dialog·sensibel] ein sensibles Feld bleibt verdeckt, seine Beschriftung steht da; ebenso die eines nicht genannten Felds', async () => {
  const person = { id: 'p-9', name: 'Berta Beispiel' };
  const g = await dialogZu('menschen', person, 'gender', 'w', 'd');
  const def = g.V.MENSCHEN_REGISTER_FELD.unterFelder.find((f) => f.id === 'gender');
  assert.ok(def.sensibel && def.label, 'Aufbau');
  assert.equal(g.html.split('Berta Beispiel').length - 1, 1); assert.equal(g.html.split(def.label).length - 1, 1, g.html);
  assert.match(g.html, /f-offen/);
  for (const o of def.optionen.filter((x) => x.wert === 'w' || x.wert === 'd')) assert.ok(o.label && !g.html.includes(o.label), 'der Inhalt bleibt verdeckt');
  // Unterscheidet sich daneben ein genanntes Feld, steht dessen Inhalt da und vom sensiblen nur die Beschriftung.
  const z = { ort: { register: 'menschen' }, alt: { ...person, gender: 'w', tel: '0301 1' }, neu: { ...person, gender: 'd', tel: '0301 2' } };
  assert.equal(g.V._eintragZeileText(z, z.alt), 'Berta Beispiel (Telefon: 0301 1, ' + def.label + ')');
  const v = await dialogZu('menschen', person, 'institution', { ref: 'i-1' }, { ref: 'i-2' });
  assert.ok(v.html.includes(v.V.MENSCHEN_REGISTER_FELD.unterFelder.find((f) => f.id === 'institution').label), v.html);
  assert.doesNotMatch(v.html, /i-[12]/);
});

test('[Ganz oder gar nicht] scheitert die Übernahme eines Felds, steht der Stand von vorher da; die Rücknahme gilt trotzdem', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { V.sensibelFeldSetzen('identity', 'telephone', true); V.sektorFeldSetzen('identity', 'street', 'Rosenweg 1'); FAELLE.mappe.setzen(V); });
  const neu = await fassung(stand, geraetAendert);
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  v.automatisch.push({ sektorId: 'advanceCare', feldId: 'provisionInstruments', altWert: 'Text' });   // der Typ-Wächter wirft
  assert.throws(() => neu.fassungenZusammenfuehren(v, {}));
  assert.equal(neu.getData().sensibelFelder.identity.telephone, true);
  assert.ok(!neu.getData().sektoren.identity.street, 'das schon übernommene Feld ist zurückgenommen');
  assert.equal(neu.getData().mappe.length, 0);
  assert.equal(neu.getData().sektoren.identity.email, 'geraet@example.org');
});

test('[Karte und Blatt] eine abweichende Schalterstellung wird ohne Vorbelegung gefragt', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { FAELLE.notfallKarte.setzen(V); FAELLE.blattFelder.setzen(V); }), neu = await fassung(stand, geraetAendert);
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  const offen = v.eintraege.filter((z) => z.offen);
  assert.deepEqual(offen.map((z) => z.key).sort(), ['e:blattFelder/probe-blatt/health.bloodType', 'e:notfallKarte/auswahl/bloodType']);
  for (const z of offen) assert.notEqual(neu._eintragZeileText(z, z.alt), neu._eintragZeileText(z, z.neu));
});

test('[Module] ein auf dem Gerät herausgenommenes Modul kehrt nicht zurück', async () => {
  const stand = await gemeinsamerStand((V) => FAELLE.situationsModule.setzen(V));
  const alt = await fassung(stand);
  const neu = await fassung(stand, (V) => { const d = V.getData(); d.situationsModule = []; d.herausgenommeneModule = [{ typ: 'situation', kennung: 'probe-herkunft' }]; });
  zusammen(alt, neu);
  assert.equal(neu.getData().situationsModule.length, 0);
});

test('[Dokument·eine Frage] Datei und Dokument auf derselben Seite sind eine Frage; „nicht behalten" nimmt beide', async () => {
  const stand = await gemeinsamerStand();
  const ablegen = (V, name) => { const ref = V.mappeEintragHinzufuegen({ beschriftung: name, dateiname: name + '.txt', mime: 'text/plain', groesse: 7, inhalt: 'data:text/plain;base64,TUlFVEU=' }); V.dokumentAnlegen({ name, mappeRef: { ref } }); };
  const alt = await fassung(stand, (V) => ablegen(V, 'Datei')), neu = await fassung(stand, (V) => ablegen(V, 'Geraet'));
  const v = neu.fassungenVergleichen(KOPIE(alt.getData()), neu.getData());
  const fragen = v.eintraege.filter((z) => z.art === 'frage');
  assert.deepEqual(fragen.map((z) => neu._eintragZeileText(z, z.alt || z.neu)).sort(), ['Datei', 'Geraet']);
  neu.fassungenZusammenfuehren(v, { [fragen.find((z) => z.neu).key]: 'entfernen' });
  assert.deepEqual([...neu.getData().mappe.map((m) => m.beschriftung)], ['Datei']);
  assert.deepEqual([...neu.getData().dokumente.map((m) => m.name)], ['Datei']);
});

test('[Dokument·Foto] eine Datei, auf die ein Feld zeigt, kommt ohne Frage mit', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { FAELLE.mappe.setzen(V); V.getData().sektoren.identity.fotoProbe = { ref: V.getData().mappe[0].id }; });
  const neu = await fassung(stand, geraetAendert);
  const v = zusammen(alt, neu, 'entfernen');
  assert.equal(v.eintraege.filter((z) => z.ort.register === 'mappe' && z.art === 'frage').length, 0);
  assert.equal(neu.getData().mappe.length, 1);
});

test('[Dokument] mit dem Dokument kommt sein Ablageort; „ausdrücklich keine" weicht einem eingetragenen Feld', async () => {
  const stand = await gemeinsamerStand();
  const alt = await fassung(stand, (V) => { FAELLE.dokumente.setzen(V); V.getData().dokumentOrte['d-1'] = 'Notar'; V.getData().ausdruecklichKeine = { health: { bloodType: { datum: '2026-12-01T00:00:00.000Z' } } }; });
  const neu = await fassung(stand, (V) => V.sektorFeldSetzen('health', 'bloodType', 'A+'));
  const v = zusammen(alt, neu);
  assert.equal(neu.getData().dokumentOrte['d-1'], 'Notar');
  assert.equal(v.eintraege.filter((z) => z.key.startsWith('e:dokumentOrte')).length, 0, 'keine eigene Frage nach dem Ort');
  assert.equal(neu.getData().sektoren.health.bloodType, 'A+');
});

test('[Schlüssel·Rot-Beweis] überspringt der Kern die Schlüssel außerhalb der Bereiche, fehlt das Dokument still', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const anker = "if (k === 'sektoren' || _zusammenAusgelassen(k)) continue;";
  assert.equal(kern.split(anker).length, 2, 'Anker trifft genau einmal');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'schluessel-rot-'));
  try {
    const ziel = path.join(tmp, 'vivodepot.html');
    fs.writeFileSync(ziel, kern.replace(anker, "if (k !== 'menschen' && k !== 'institutionen') continue;"));
    const stand = await gemeinsamerStand();
    const alt = await fassung(stand, FAELLE.mappe.setzen, ziel), neu = await fassung(stand, geraetAendert, ziel);
    const v = zusammen(alt, neu);
    assert.equal(FAELLE.mappe.da(neu.getData()), false, 'mutiert: das Dokument der Datei fehlt');
    assert.equal(neu.fassungenHabenAbweichung(v), false, 'mutiert: ohne Frage und ohne Meldung');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* ── Selbst-Einlass-Sperre beim Zusammenführen (25.12.2026) ──────────────────────────────────────────────────────────────
   Ob ein Modul wirkt, steht im Arbeitsspeicher am Objekt, nicht in der Datei. „Beide zusammenführen" und das Zurücksetzen nach einem
   Abbruch kopierten die Objekte; die Kopie trug keine Marke, und ein nicht gewähltes Modul wirkte bis zum nächsten Öffnen. Geprüft wird
   jedes Fach aus EINLASS_REGISTER; ein neues Fach ist damit von selbst dabei. */
const FAECHER = ladeKern().V.EINLASS_REGISTER.map((r) => r.slot);
const probeModul = (slot, zusatz) => ({ name: 'zz-' + slot, id: 'zz-' + slot, kennung: 'zz-' + slot, herkunft: 'zz-fremd', sprache: 'xx', rechtsraum: 'XX', format: 'zz', version: '1.0.0', moduleVersion: 1, zzProbe: true, ...zusatz });
const mitModulen = (zusatz) => (V) => { const d = V.getData(); for (const s of FAECHER) d[s] = (d[s] || []).concat([probeModul(s, zusatz)]); };
const proben = (d, s) => (d[s] || []).filter((m) => m && m.zzProbe);
// Die Fächer, deren Modul der Probe wirkt; ein Fach ohne Modul zählt als eigener Fehler.
function wirksam(V) {
  return FAECHER.flatMap((s) => { const l = proben(V.getData(), s); return l.length ? l.filter((m) => !V._depotModulNichtGewaehlt(s, m)).map(() => s) : [s + ': fehlt']; });
}
function mitWurf(neu, alt) {
  const v = neu.fassungenVergleichen(alt, neu.getData());
  v.automatisch.push({ sektorId: 'advanceCare', feldId: 'provisionInstruments', altWert: 'Text' });   // der Typ-Wächter wirft
  assert.throws(() => neu.fassungenZusammenfuehren(v, {}));
}
async function nachGelingen(kernPfad) {
  const ohne = await gemeinsamerStand(), mit = await gemeinsamerStand(mitModulen());
  const alt = await fassung(mit, null, kernPfad), neu = await fassung(ohne, geraetAendert, kernPfad);
  assert.deepEqual(wirksam(alt), [], 'Vorbedingung: in der anderen Fassung ist keines gewählt');
  zusammen(alt, neu);
  return neu;
}
async function nachWurf(kernPfad) {
  const mit = await gemeinsamerStand(mitModulen());
  const alt = await fassung(mit, null, kernPfad), neu = await fassung(mit, geraetAendert, kernPfad);
  assert.deepEqual(wirksam(neu), [], 'Vorbedingung: nach dem Öffnen ist keines gewählt');
  mitWurf(neu, KOPIE(alt.getData()));
  return neu;
}
async function mitKern(ersetzen, tun) {
  let kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  for (const [a, b] of ersetzen) { assert.equal(kern.split(a).length, 2, 'Anker trifft genau einmal: ' + a); kern = kern.replace(a, () => b); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zusammen-modul-'));
  try { const ziel = path.join(tmp, 'vivodepot.html'); fs.writeFileSync(ziel, kern); return await tun(ziel); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const OHNE_UEBERTRAGUNG = [['if (eintrag) _carryModuleState(z.alt, eintrag, z.ort.register);', '']];
const OHNE_OBJEKTE = [[', importierteVorlagen: d.importierteVorlagen, abWerkMitschrift: d.abWerkMitschrift,\n    ...Object.fromEntries(EINLASS_REGISTER.map((r) => [r.slot, d[r.slot]])) });', ' });']];

test('[Modul·Gelingen] ein nicht gewähltes Modul der anderen Fassung wirkt nach dem Zusammenführen nicht, je Fach', async (t) => {
  assert.ok(FAECHER.length > 10 && new Set(FAECHER).size === FAECHER.length, 'Vorbedingung: die Fächer kommen aus dem Register');
  const w = wirksam(await nachGelingen());
  for (const s of FAECHER) await t.test(s, () => assert.deepEqual(w.filter((x) => x.startsWith(s)), []));
});
test('[Modul·Gelingen·Rot-Beweis] ohne die Übertragung wirkt es in jedem Fach', async () => {
  await mitKern(OHNE_UEBERTRAGUNG, async (p) => assert.deepEqual(wirksam(await nachGelingen(p)), FAECHER));
});
test('[Modul·Wurf] scheitert die Übernahme, bleibt jedes nicht gewählte Modul ohne Wirkung, je Fach', async (t) => {
  const w = wirksam(await nachWurf());
  for (const s of FAECHER) await t.test(s, () => assert.deepEqual(w.filter((x) => x.startsWith(s)), []));
});
test('[Modul·Wurf·Rot-Beweis] mit kopierten Objekten wirken nach dem Wurf alle', async () => {
  await mitKern(OHNE_OBJEKTE, async (p) => assert.deepEqual(wirksam(await nachWurf(p)), FAECHER));
});

test('[Modul·ab Werk] ein als ab Werk festgestelltes Modul wirkt nach Gelingen und nach Wurf weiter, je Fach', async () => {
  const stand = await gemeinsamerStand();
  const neu = await fassung(stand, geraetAendert);
  const alt = KOPIE(neu.getData());
  for (const s of FAECHER) alt[s] = (alt[s] || []).concat([neu._alsAbWerkFestgestellt(probeModul(s))]);
  neu.fassungenZusammenfuehren(neu.fassungenVergleichen(alt, neu.getData()), {});
  assert.deepEqual(wirksam(neu), FAECHER);
  mitWurf(neu, KOPIE(neu.getData()));
  assert.deepEqual(wirksam(neu), FAECHER);
  for (const s of FAECHER) assert.ok(neu._abWerkHerkunft(proben(neu.getData(), s)[0]), s);
});

/* Das Verzeichnis des Produkts in der Datei bleibt beim Zurücksetzen dasselbe Objekt. Wird vor dem Abbruch hineingeschrieben, steht danach der
   Stand von vorher da. Der Wurf kommt hier nach dem Schreiben, an der letzten Stelle der Übernahme. */
const SPAETER_WURF = [['  _ausdruecklichKeineNachZusammenfuehren();\n  return uebernommen;', "  data.abWerkMitschrift.zzNeu = 1; data.abWerkMitschrift.bereichsErsatz.neu = { zz: {} }; delete data.abWerkMitschrift.wizards;\n  throw new Error('zz');"]];
async function mitschriftNachWurf(kernPfad) {
  const stand = await gemeinsamerStand((V) => { V.getData().abWerkMitschrift.bereichsErsatz = { modulTyp: 'bereichsErsatz', ersetzt: [], neu: {} }; });
  const neu = await fassung(stand, geraetAendert, kernPfad), ms = neu.getData().abWerkMitschrift, vorher = KOPIE(ms);
  assert.ok(vorher.bereichsErsatz && 'wizards' in vorher, 'Vorbedingung: das Verzeichnis trägt beide Fächer');
  const v = neu.fassungenVergleichen(KOPIE(neu.getData()), neu.getData());
  assert.throws(() => neu.fassungenZusammenfuehren(v, {}), /zz/);
  assert.equal(neu.getData().abWerkMitschrift, ms, 'dasselbe Objekt, die Marken bleiben');
  return { vorher, nachher: KOPIE(ms) };
}
test('[Mitschrift·Wurf] nach dem Abbruch steht das Verzeichnis des Produkts wie vorher da, auch was hineingeschrieben war', async () => {
  await mitKern(SPAETER_WURF, async (p) => { const r = await mitschriftNachWurf(p); assert.deepEqual(r.nachher, r.vorher); });
});
test('[Mitschrift·Wurf·Rot-Beweis] ohne das Zurückschreiben bliebe die Änderung stehen', async () => {
  await mitKern([...SPAETER_WURF, ['for (const [o, was] of inPlace) {', 'for (const [o, was] of []) {']], async (p) => {
    const { nachher } = await mitschriftNachWurf(p);
    assert.equal(nachher.zzNeu, 1); assert.ok(nachher.bereichsErsatz.neu.zz); assert.equal('wizards' in nachher, false);
  });
});

/* Ein signiert eingelassenes Modul: in der Datei, auf dem Gerät noch nicht. Der Weg der App prüft die Belege der anderen Fassung nach,
   bevor er vergleicht (das Öffnen der zweiten Fassung hat das Ergebnis der ersten verworfen). */
const signiertesModul = { modulTyp: 'format', sprache: 'de', moduleVersion: 1, format: 'probe-zusammen-format', richtung: 'import', sektor: 'health', label: 'Probe-Format', leser: 'json', zuordnung: [{ feld: 'medicationOngoing', ziel: 'meds' }] };
async function geprueft(kernPfad) {
  const opts = await H.probeOpts(), ohne = await gemeinsamerStand();
  const quelle = await fassung(ohne, async (V) => { const r = await H.einlassenSigniert(V, signiertesModul, V.getData()); assert.equal(r.angenommen, true, 'Vorbedingung: eingelassen: ' + r.grund); });
  const mit = KOPIE(await quelle.depotSerialisieren());
  return { opts, ohne, mit, alt: (await fassung(mit, null, kernPfad, opts)).getData() };
}
const formatZeile = (V) => V.getData().formatModule.find((m) => m.format === signiertesModul.format);
const formatWirkt = (V) => !V._depotModulNichtGewaehlt('formatModule', formatZeile(V)) && !!V.modulBelegGeprueft(formatZeile(V));
test('[Modul·geprüft] ein geprüftes Modul wirkt nach dem Zusammenführen; ohne nachgeprüften Beleg nicht', async () => {
  const { opts, ohne, alt } = await geprueft();
  const neu = await fassung(ohne, geraetAendert, null, opts);
  const a = KOPIE(alt);
  await neu._checkStoredProofs(a, opts);
  neu.fassungenZusammenfuehren(neu.fassungenVergleichen(a, neu.getData()), {});
  assert.equal(formatWirkt(neu), true);
  const streng = await fassung(ohne, geraetAendert, null, opts);
  streng.fassungenZusammenfuehren(streng.fassungenVergleichen(KOPIE(alt), streng.getData()), {});
  assert.ok(formatZeile(streng), 'das Modul ist übernommen');
  assert.equal(streng._depotModulNichtGewaehlt('formatModule', formatZeile(streng)), true, 'kein Beleg nachgeprüft: nicht gewählt');
});
test('[Modul·geprüft·verändert] ein Modul, das von seiner signierten Fassung abweicht, wirkt auch mit Beleg nicht', async () => {
  const { opts, ohne, alt } = await geprueft();
  const neu = await fassung(ohne, geraetAendert, null, opts);
  const a = KOPIE(alt);
  a.formatModule.find((m) => m.format === signiertesModul.format).label = 'GEÄNDERT';
  await neu._checkStoredProofs(a, opts);
  neu.fassungenZusammenfuehren(neu.fassungenVergleichen(a, neu.getData()), {});
  assert.equal(formatWirkt(neu), false);
  assert.equal(neu._depotModulNichtGewaehlt('formatModule', formatZeile(neu)), true);
});
test('[Modul·geprüft·Wurf] scheitert die Übernahme, wirkt das geprüfte Modul weiter', async () => {
  const { opts, mit } = await geprueft();
  const neu = await fassung(mit, geraetAendert, null, opts);
  assert.equal(formatWirkt(neu), true, 'Vorbedingung');
  mitWurf(neu, KOPIE(neu.getData()));
  assert.equal(formatWirkt(neu), true);
});
test('[Modul·geprüft·Rot-Beweis] ohne Übertragung und mit kopierten Objekten ist der Beleg weg', async () => {
  await mitKern([...OHNE_UEBERTRAGUNG, ...OHNE_OBJEKTE], async (p) => {
    const { opts, mit } = await geprueft(p);
    const neu = await fassung(mit, geraetAendert, p, opts);
    mitWurf(neu, KOPIE(neu.getData()));
    assert.equal(neu.modulBelegGeprueft(formatZeile(neu)), null);
  });
});
test('[Modul·Vorrang] eine neuere, nicht gewählte Fassung verdrängt kein wirksames Modul; beide stehen im Depot', async () => {
  const neu = await fassung(await gemeinsamerStand(), geraetAendert);
  for (const s of FAECHER) neu.getData()[s] = (neu.getData()[s] || []).concat([neu._alsAbWerkFestgestellt(probeModul(s))]);
  const alt = KOPIE(neu.getData());
  for (const s of FAECHER) Object.assign(proben(alt, s)[0], { moduleVersion: 2, version: '2.0.0' });
  neu.fassungenZusammenfuehren(neu.fassungenVergleichen(alt, neu.getData()), {});
  assert.deepEqual(wirksam(neu), FAECHER, 'je Fach wirkt genau das bisherige');
  for (const s of FAECHER) assert.deepEqual(proben(neu.getData(), s).map((m) => m.moduleVersion), [1, 2], s);
});

test('[Modul·Weg der App] vor jedem Vergleich zweier Fassungen werden die Belege der anderen nachgeprüft', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.match(kern, /await _checkStoredProofs\(datei\);[^\n]*\n\s*let vergleich; try \{ vergleich = fassungenVergleichen\(datei, data\); \}/);
  assert.match(kern, /await _checkStoredProofs\(_fassungVorher\);[^\n]*\n?[^\n]*_fassungenNachOeffnenPruefen\(_fassungVorher, _uuidVorher\)/);
  assert.equal((kern.match(/(?:function|=) fassungenVergleichen\(/g) || []).length, 3, 'die Funktion und zwei Aufrufe; ein neuer Aufruf prüft ebenso nach');
});

/* Eine eingelesene Vorlage, deren Herausgeberschlüssel seither widerrufen ist: das stellt das Öffnen fest, es steht nicht in der Datei. */
async function widerrufeneVorlage(kernPfad) {
  const { buendel, JETZT } = require('./helfer/vorlage-signiert.js');
  const { b, ankerJwk, herausgeber } = await buendel();
  const ohne = await gemeinsamerStand();
  const quelle = await fassung(ohne);
  const teil = quelle._importEingabeAufteilen(JSON.stringify(b));
  const plan = await quelle.importPlanGeprueft('provider-credential', teil.text, Object.assign({}, teil.opts, { jetzt: JETZT, ankerJwk }));
  assert.equal(plan.ungueltig, false, 'Vorbedingung: gültig eingelesen: ' + plan.grund);
  quelle.importAnwenden(plan, {});
  const mit = KOPIE(await quelle.depotSerialisieren());
  const opts = { ankerJwk, widerrufsListe: [await quelle._jwkThumbprint(herausgeber.pub)] };
  return { opts, ohne, mit, alt: KOPIE((await fassung(mit, null, kernPfad, opts)).getData()) };
}
const widerrufen = (V) => V.importierteVorlagenUebersicht().map((x) => !!x.widerrufen);
async function vorlageNachBeidem(kernPfad) {
  const { opts, ohne, mit, alt } = await widerrufeneVorlage(kernPfad);
  const neu = await fassung(ohne, geraetAendert, kernPfad, opts);
  await neu._checkStoredProofs(alt, opts);
  neu.fassungenZusammenfuehren(neu.fassungenVergleichen(alt, neu.getData()), {});
  const wurf = await fassung(mit, geraetAendert, kernPfad, opts);
  assert.deepEqual(widerrufen(wurf), [true], 'Vorbedingung: beim Öffnen als widerrufen festgestellt');
  mitWurf(wurf, KOPIE(wurf.getData()));
  return [widerrufen(neu), widerrufen(wurf)];
}
test('[Vorlage·Widerruf] eine widerrufene Vorlage gilt nach Gelingen und nach Wurf weiter als widerrufen', async () => {
  assert.deepEqual(await vorlageNachBeidem(), [[true], [true]]);
});
test('[Vorlage·Widerruf·Rot-Beweis] ohne Übertragung und mit kopierten Objekten gälte sie wieder', async () => {
  await mitKern([...OHNE_UEBERTRAGUNG, ...OHNE_OBJEKTE], async (p) => assert.deepEqual(await vorlageNachBeidem(p), [[false], [false]]));
});
test('[Vorlage·Widerruf·Wahl] steht der Widerruf in einer der Fassungen, gilt er, gleich welche gewählt wird', async () => {
  const vorlage = { id: 'v-1', vorlageId: 'zz', vorlageVersion: 1, feldIds: [], wortlaut: 'Text' };
  const stand = await gemeinsamerStand((V) => { V.getData().importierteVorlagen = [KOPIE(vorlage)]; });
  const zurueck = (V) => { V.getData().importierteVorlagen[0].widerrufen = { grund: 'zurückgezogen', am: '2026-12-01' }; };
  const anders = (V) => { V.getData().importierteVorlagen[0].wortlaut = 'Text 2'; };
  for (const [a, n] of [[zurueck, anders], [anders, zurueck]]) for (const wahl of ['alt', 'neu']) {
    const neu = await fassung(stand, n);
    zusammen(await fassung(stand, a), neu, wahl);
    assert.deepEqual(neu.getData().importierteVorlagen.map((v) => !!v.widerrufen), [true]);
  }
});

/* Proben-Deklaration (U2-ADR-099): die Diskriminante, die der Wächter ruft und deren Liste er leer verlangt. */
module.exports = {
  PROBEN: [
    { fuer: '[Schlüssel·Abdeckung] jeder Schlüssel aus leeresDepot() ist verglichen oder mit Grund ausgelassen', diskriminante: ohneZeile },
  ],
};
