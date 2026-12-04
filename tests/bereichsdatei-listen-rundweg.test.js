'use strict';
/* Bereichsdatei mit Listenzeilen (30.11.2026). Ein Bereich, dessen erste Datei im Standard ausgeht, trägt als zweite Datei seinen
   Datensatz im eigenen Format (`vivodepot-anlass@1`, ein Leser für alle): jeder Wert der Seiten, auch jede Listenzeile, die der
   Standard nicht fasst. Nie das Zeichen-Modell. Rundweg: Bereichsdateien eines gefüllten Depots → die zweite Datei → Erkennung →
   Übernahme in ein frisches Depot; die Listenzeile kommt an.
   Rot-Beweis: eine Kern-Kopie ohne die zweite Datei trägt nur die Standarddatei, und die Listenzeile fehlt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'bereichsdatei-listen-2026';
const ZUSATZ = ['_bereicheAusgabeRoh'];
const ZEILE = 'Bereichsdatei-Zeile 7';

async function depot(htmlPfad) {
  const k = ladeKern(Object.assign({ zusatzBindungen: ZUSATZ }, htmlPfad ? { htmlPfad, backen: true } : {}));
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  return k;
}

// Ein Bereich mit Standarddatei und einem Listenfeld mit Text-Unterfeld, gefunden statt eingetragen (kein Bereichsname im Test).
function bereichMitStandardUndListe(V) {
  for (const b of V.bereicheAlle()) {
    const liste = (V.bereichFelder(b.id) || []).find((f) => f.typ === 'liste' && !f.sichtbarWenn && !f.verborgenWenn
      && Array.isArray(f.unterFelder) && f.unterFelder.some((u) => u.typ === 'text'));
    if (!liste) continue;
    const u = liste.unterFelder.find((x) => x.typ === 'text').id;
    V.listenEintragHinzufuegen(b.id, liste.id, { [u]: ZEILE });
    const roh = V.__zusatz._bereicheAusgabeRoh([b.id], { sensibel: true });
    if (roh.length && roh[0].def) return { s: b.id, f: liste.id, u, roh };
  }
  return null;
}

test('[Bereichsdatei·Listen] nach der Standarddatei folgt der Datensatz des Bereichs, mit der Listenzeile', async () => {
  const { V } = await depot();
  const t = bereichMitStandardUndListe(V);
  assert.ok(t, 'ein Bereich mit Standarddatei und Listenfeld gefunden');
  assert.ok(t.roh[0].def, 'die erste Datei ist die im Standard');
  const zweite = t.roh.find((x) => x.datensatz && x.sektorId === t.s);
  assert.ok(zweite, 'die zweite Datei ist der Datensatz des Bereichs');
  assert.ok(t.roh.indexOf(zweite) > 0, 'nach der Standarddatei');
  assert.ok(JSON.stringify(zweite.datensatz).includes(ZEILE), 'die Listenzeile steht in der Datei');
  assert.ok(!('bereiche' in zweite.datensatz && 'untertitel' in zweite.datensatz), 'nie das Zeichen-Modell');
  assert.ok(zweite.datensatz.felder.every((f) => f.bereich === t.s), 'nur Zeilen dieses Bereichs');

  const datei = JSON.stringify(zweite.datensatz);
  const ziel = await depot();
  assert.equal(ziel.V.importFormatErkennen(datei, undefined), 'vivodepot-datensatz', 'die Registry erkennt die Bereichsdatei');
  const plan = ziel.V.importPlan('vivodepot-datensatz', datei);
  assert.ok(!plan.ungueltig, 'gültiger Plan');
  ziel.V.importAnwenden(plan, {});
  const z = ziel.V.getData().sektoren;
  assert.ok(((z[t.s] || {})[t.f] || []).some((r) => r && r[t.u] === ZEILE), 'die Listenzeile kommt an');
});

test('[Bereichsdatei·Listen·Rot-Beweis] ohne die zweite Datei trägt der Bereich nur die Standarddatei, die Listenzeile fehlt', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const alt = '      const ds = _bereichDatensatzZweiteDatei(id, opt);';
  assert.equal(quelle.split(alt).length, 2, 'Vorbedingung: die Regel steht einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-bereichsdatei-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, quelle.replace(alt, '      const ds = null;'));
    const { V } = await depot(kopie);
    const t = bereichMitStandardUndListe(V);
    assert.ok(t, 'derselbe Bereich');
    assert.equal(t.roh.some((x) => x.datensatz && x.sektorId === t.s), false, 'keine zweite Datei');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
