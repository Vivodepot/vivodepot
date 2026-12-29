'use strict';
/* A detail that is held back changes no way out, also where its value cannot be searched for as a text of its own (yes or no, currency, frequency). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');
const {
  PW, gepflanzterKern, anlassIds, wertFuer, marke, zeileFuer, katalogListen, allesFreigeben, alleAuswegeText, markenPlan,
} = require('./helfer/output-subfields.js');

/* Die Unterfelder ohne eindeutige Marke (Ja/Nein, Währung, Häufigkeit …) misst die Klassen-Probe der übrigen nicht: ihr Wert steht auch anderswo. Hier
   zählt der Unterschied: Dieselbe Zeile, jede Option einmal eingetragen und zurückgenommen, gleicht auf jedem Ausgabeweg der Zeile ohne diese
   Angabe. Gegenprobe je Unterfeld: freigegeben unterscheiden sich die Ausgaben, die Messung sieht die Angabe also. */
async function ohneMarkeMessen(kern, hoechstens) {
  const plan = markenPlan(kern(), katalogListen(kern(), true)), offen = plan.unmarkierbar.slice(0, hoechstens || Infinity);
  const raus = [], blind = [], rauschen = new Set();
  // Ohne Kennungen und ohne die laufende Uhr: ISO-Zeiten und die Sekundenzahlen eines signierten Nachweises (auch in einer Zeichenkette).
  const glatt = (x) => ohneZufallsKennungen(x).replace(/\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})/g, '<zeit>').replace(/(\\*"(?:iat|exp|nbf)\\*":\s*)\d+/g, '$10')
    // Das Bereichs-PDF sagt im Fuß, wie viele Angaben zurückgeblieben sind: gewollt, darum zählt hier nur, was sonst anders ist.
    .replace(/(\\*"nichtAngeboten\\*":)\d+/g, '$10');
  for (const kennung of offen) {
    const [liste, unterfeld] = kennung.split(' ')[0].split('/'), V = kern();
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Gertrud Beispiel');
    const ref = V.personHinzufuegen({ name: 'Anna Beispiel', beziehung: 'kind' });
    const l = katalogListen(V, true).find((x) => x.kennung === liste), uf = l.fdef.unterFelder.find((u) => u.id === unterfeld);
    const zeile = zeileFuer(l.fdef, uf, ref);
    for (const u of l.fdef.unterFelder) if (u.id !== uf.id && u.typ === 'text' && zeile[u.id] === undefined && V.feldSichtbar(u, zeile)) zeile[u.id] = marke(l.fdef.id, u.id);
    // Die Zeile trägt daneben eine zweite Angabe: Bliebe nichts übrig, fehlte sie ganz (Proben „Leere Zeile“), und verglichen würde etwas anderes.
    const daneben = () => l.fdef.unterFelder.some((u) => u.id !== uf.id && zeile[u.id] !== undefined);
    for (const u of l.fdef.unterFelder) {
      if (daneben()) break;
      if (u.id === uf.id || u.typ === 'hinweis' || !V.feldSichtbar(u, zeile)) continue;
      zeile[u.id] = wertFuer(V, u, ref, marke(l.fdef.id, u.id));
    }
    const werte = (uf.optionen || []).map((o) => (uf.typ === 'mehrfachauswahl' ? [o.wert] : o.wert));
    zeile[uf.id] = werte[0];
    assert.ok(werte.length && V.feldSichtbar(uf, zeile), kennung + ': in der Probezeile sichtbar');
    V.listenEintragHinzufuegen(l.sek, l.fdef.id, zeile);
    allesFreigeben(V, [l]);
    // Der QR packt genau den Datensatz, der daneben im Klartext verglichen wird, samt seiner Uhrzeit: gepackt ließe sie sich nicht ausblenden.
    const ohneQr = Object.create(V, { anlassQrTeile: { value: () => [] } });
    const ids = anlassIds(V), eintrag = V.getData().sektoren[l.sek][l.fdef.id][0];
    const marker = V.LISTEN_UNTERFELD_PRAEFIX + l.fdef.id + ':' + ((typeof eintrag.instrument === 'string' && eintrag.instrument) || '*') + ':' + uf.id;
    const mit = async (wert, zurueck) => {
      if (wert === undefined) delete eintrag[uf.id]; else eintrag[uf.id] = wert;
      V.sensibelFeldSetzen(l.sek, marker, zurueck);
      return Object.fromEntries(Object.entries(await alleAuswegeText(ohneQr, ids)).map(([fam, text]) => [fam, glatt(text)]));
    };
    const ohne = await mit(undefined, true), ohneFrei = await mit(undefined, false), nochmal = await mit(undefined, false);
    for (const fam of Object.keys(ohneFrei)) if (ohneFrei[fam] !== nochmal[fam]) rauschen.add(fam);
    let gesehen = false;
    for (const wert of werte) {
      const zu = await mit(wert, true), frei = await mit(wert, false);
      if (Object.keys(frei).some((fam) => frei[fam] !== ohneFrei[fam])) gesehen = true;
      for (const fam of Object.keys(zu)) {
        if (zu[fam] === ohne[fam]) continue;
        let i = 0; while (i < ohne[fam].length && zu[fam][i] === ohne[fam][i]) i++;
        raus.push(fam + ': ' + kennung + ' = ' + JSON.stringify(wert) + ' … ' + zu[fam].slice(Math.max(0, i - 80), i + 160));
      }
    }
    if (!gesehen) blind.push(kennung);
  }
  return { raus, blind, rauschen: [...rauschen], zahl: offen.length };
}
test('[IPS·Unterfeld-Rücknahme · Klasse · ohne Marke] eine zurückgenommene Angabe ohne eindeutige Marke ändert keinen Ausgabeweg', async (t) => {
  const { raus, blind, rauschen, zahl } = await ohneMarkeMessen(() => ladeKern().V);
  t.diagnostic('gemessen: ' + zahl + ', nicht gesehen: ' + (blind.join(', ') || 'keine') + ', Rauschen: ' + (rauschen.join(', ') || 'keins') + ', Funde: ' + raus.length);
  for (const fund of raus) t.diagnostic('FUND ' + fund.slice(0, 700));
  assert.ok(zahl > 0);
  assert.deepEqual(rauschen, [], 'derselbe Stand, zweimal ausgegeben, ist gleich');
  assert.deepEqual(blind, [], 'freigegeben ist jede Angabe auf einem Ausgabeweg zu sehen');
  assert.deepEqual(raus, [], 'zurückgenommen gleicht jeder Ausgabeweg dem ohne die Angabe');
});

test('[IPS·Unterfeld-Rücknahme · Klasse · ohne Marke · Rot-Beweis] ohne den Filter der Unterfelder fällt eine solche Angabe auf', async () => {
  const { raus } = await ohneMarkeMessen(() => gepflanzterKern('datensatzFilter'), 3);
  assert.ok(raus.length > 0);
});
