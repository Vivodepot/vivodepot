'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Wer das Depot ändert, markiert die Änderung selbst (Befund DOKUMENT-IN-MAPPE-UNGESICHERT, 22.12.2026, HOCH, Datenverlust)
   ────────────────────────────────────────────────────────────────────────────
   Ein Dokument, das in die Mappe abgelegt wurde, stand im Speicher, aber niemand markierte die Änderung. Der Kopf zeigte weiter
   „Auf diesem Gerät aktuell“, die stille Sicherung lief nicht, beim Verlassen kam keine Rückfrage, und nach dem nächsten Öffnen
   fehlte das Dokument. Dieselbe Lücke hatten Personen, Institutionen, Dokument-Datensätze und die Vorgänge an verwalteten Depots.

   Geprüft wird jede Schreibfunktion einzeln: vorher ist nichts offen, danach genau eine Änderung. Mehr als eine wäre eine doppelte
   Zählung (der Kopf nennt die Zahl). Ein Schreibweg, der nichts ändert, markiert nichts; ebenso das Aufnehmen beim Öffnen.

   Rot-Beweis (nachgefahren am Kern vor dem Fix): die Proben „genau eine offene Änderung“ und kindDateiEinrichten fallen. Grün bleiben
   dort dokumentMitDateiAblegen (markierte schon vorher) und die zwei Gegenproben „markiert nichts“.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const DATEI = { dateiname: 'miete.txt', mime: 'text/plain', groesse: 5, inhalt: 'data:text/plain;base64,TUlFVEU=' };
const JETZT = new Date('2026-12-22T10:00:00Z');

async function depot(opt) {
  const { V } = ladeKern(opt);
  await V.depotAnlegen('quelle-markiert-2026');
  V.akteurSelbstErklaeren('Anna Beispiel');
  return V;
}
async function mitKind() {
  const V = await depot();
  await V.subDepotAnlegen({ bezeichnung: 'Lea', inhaberin: 'Lea', verwaltungsTyp: 'verwaltet' }, 'sub-markiert-2026');
  return V;
}
const uuid = (V) => V.getData().verwalteteDepots[0].depotUUID;

/* Je Zeile: vorbereiten (zählt nicht) und handeln (zählt). `n` ist die erwartete Zahl, ohne Angabe 1. */
const FAELLE = {
  mappeEintragHinzufuegen: { tun: (V) => V.mappeEintragHinzufuegen(DATEI) },
  mappeEntfernen: { vor: (V) => V.mappeEintragHinzufuegen(DATEI), tun: (V, id) => V.mappeEntfernen(id) },
  personHinzufuegen: { tun: (V) => V.personHinzufuegen({ name: 'Berta Beispiel' }) },
  personAktualisieren: { vor: (V) => V.personHinzufuegen({ name: 'Berta' }), tun: (V, id) => V.personAktualisieren(id, { tel: '030 1' }) },
  personLoeschen: { vor: (V) => V.personHinzufuegen({ name: 'Berta' }), tun: (V, id) => V.personLoeschen(id) },
  institutionHinzufuegen: { tun: (V) => V.institutionHinzufuegen({ name: 'Beispielbank' }) },
  institutionAktualisieren: { vor: (V) => V.institutionHinzufuegen({ name: 'Beispielbank' }), tun: (V, id) => V.institutionAktualisieren(id, { tel: '030 1' }) },
  dokumentAnlegen: { tun: (V) => V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT) },
  dokumentSetzen: { vor: (V) => V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT).id, tun: (V, id) => V.dokumentSetzen(id, 'partei', 'Hausverwaltung') },
  dokumentOrtSetzen: { vor: (V) => V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT).id, tun: (V, id) => V.dokumentOrtSetzen(id, 'Ordner im Flur') },
  dokumentAlsGeprueft: { vor: (V) => V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT).id, tun: (V, id) => V.dokumentAlsGeprueft(id, JETZT) },
  dokumentLoeschen: { vor: (V) => V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT).id, tun: (V, id) => V.dokumentLoeschen(id) },
  dokumentEreignisSchliessen: {
    vor: (V) => { const d = V.dokumentAnlegen({ name: 'Vollmacht' }, JETZT); d.ereignisAnlaesse = [{ typ: 'tod', seit: '2026-12-01' }]; return d.id; },
    tun: (V, id) => V.dokumentEreignisSchliessen(id),
  },
  'dokumentHinzufuegenSpeichern mit Datei und Ablageort': { tun: (V) => V.dokumentHinzufuegenSpeichern('identity', { name: 'Ausweis', ort: 'Schublade' }, DATEI, JETZT) },
  'dokumentHinzufuegenSpeichern nur Ablageort': { tun: (V) => V.dokumentHinzufuegenSpeichern('identity', { name: 'Ausweis', ort: 'Schublade' }, null, JETZT) },
  dokumentMitDateiAblegen: { tun: (V) => V.dokumentMitDateiAblegen(Object.assign({ typ: 'probe', name: 'Bescheid' }, DATEI), JETZT) },
  feldAlsGeprueft: {
    opt: { kennungsPruefungAus: true },   // ein erfundenes Feld
    vor: (V) => { V.sektorFeldSetzen('housing', 'probeAblauf', '2026-01-01'); V.feldGueltigkeitSetzen('housing', 'probeAblauf', '2020-01-01', '2026-01-01'); },
    tun: (V) => assert.ok(V.feldAlsGeprueft('housing', 'probeAblauf', JETZT), 'Vorbedingung: der Haken schreibt'),
  },
  vorgeschlageneLageSchliessen: { vor: (V) => { V.getData().vorgeschlageneLage = { lageId: 'trennung', seit: '2026-12-01' }; }, tun: (V) => V.vorgeschlageneLageSchliessen() },
  'importAnwenden mit Personen-Register': { tun: (V) => V.importAnwenden({ zeilen: [], listen: [], register: [{ id: 'p-neu', name: 'Carl Beispiel' }] }) },
  'importAnwenden mit einem übrigen Schlüssel': { tun: (V) => V.importAnwenden({ zeilen: [], listen: [], rest: { institutionen: [{ id: 'i-neu', name: 'Beispielkasse' }] } }) },
  subDepotAushaengen: { kind: true, tun: (V) => V.subDepotAushaengen(uuid(V), { empfaenger: 'Lea' }) },
  subDepotReaktivieren: { kind: true, vor: (V) => V.subDepotAushaengen(uuid(V), { empfaenger: 'Lea' }), tun: (V) => V.subDepotReaktivieren(uuid(V)) },
  subDepotBlackboxExportieren: { kind: true, tun: (V) => V.subDepotBlackboxExportieren(uuid(V)) },
  subDepotWiderspruchErfassen: { kind: true, tun: (V) => V.subDepotWiderspruchErfassen(uuid(V), { gegenstand: 'Fotos', erklaertVon: 'person-selbst' }) },
  subDepotWiderspruchEntfernen: {
    kind: true, vor: (V) => V.subDepotWiderspruchErfassen(uuid(V), { gegenstand: 'Fotos', erklaertVon: 'person-selbst' }).id,
    tun: (V, id) => V.subDepotWiderspruchEntfernen(uuid(V), id),
  },
  subDepotEinhaengen: {
    kind: true, vor: (V) => { const d = V.subDepotBlackboxExportieren(uuid(V)); V.getData().verwalteteDepots = []; return d; },
    tun: (V, datei) => V.subDepotEinhaengen(datei, { bezeichnung: 'Lea', inhaberin: 'Lea' }),
  },
};

for (const [name, f] of Object.entries(FAELLE)) {
  test('[Quelle markiert] ' + name + ': genau eine offene Änderung', async () => {
    const V = f.kind ? await mitKind() : await depot(f.opt);
    const v = f.vor ? f.vor(V) : undefined;
    V.markiereGespeichert();
    assert.equal(V.ungespeichertAnzahl(), 0, 'Vorbedingung: nichts offen');
    f.tun(V, v);
    assert.equal(V.ungespeichertAnzahl(), 1);
  });
}

test('[Quelle markiert] kindDateiEinrichten: der Eintrag in der Geschichte entsteht nach einem await und ist eine eigene Änderung', async () => {
  const datei = { name: 'lea.vivodepot', getFile: async () => ({ size: 0, text: async () => '' }), createWritable: async () => ({ write: async () => {}, close: async () => {} }) };
  const { V } = ladeKern({ Blob, showSaveFilePicker: async () => datei });
  await V.depotAnlegen('quelle-markiert-2026');
  V.akteurSelbstErklaeren('Anna Beispiel');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Lea', inhaberin: 'Lea', verwaltungsTyp: 'verwaltet' }, 'sub-markiert-2026');
  V.markiereGespeichert();
  assert.equal(await V.kindDateiEinrichten(e.depotUUID, 'datei'), 'geschrieben');
  assert.equal(V.ungespeichertAnzahl(), 2, 'eine für die geschriebene Datei, eine für den Eintrag danach');
});

test('[Quelle markiert] was nichts ändert, markiert nichts', async () => {
  const V = await depot();
  const id = V.dokumentAnlegen({ name: 'Mietvertrag' }, JETZT).id;
  V.markiereGespeichert();
  V.dokumentSetzen(id, 'name', 'Mietvertrag');
  V.mappeEntfernen('gibt-es-nicht');
  V.dokumentLoeschen('gibt-es-nicht');
  V.vorgeschlageneLageSchliessen();
  V.importAnwenden({ zeilen: [], listen: [] });
  assert.equal(V.ungespeichertAnzahl(), 0);
});

test('[Quelle markiert] das Öffnen markiert nichts: verwaiste Dateien aufnehmen und normalisieren', async () => {
  const V = await depot();
  V.mappeEintragHinzufuegen(DATEI);
  V.markiereGespeichert();
  V.depotNormalisieren(V.getData());
  assert.equal(V.getData().dokumente.length, 1, 'Vorbedingung: die Datei hat ihren Datensatz bekommen');
  assert.equal(V.ungespeichertAnzahl(), 0);
});
