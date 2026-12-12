'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* rubrik-medikation.test.js — Medikation als eigene Rubrik im Bereich Gesundheit (Desktop-Dummy „Medikation“, Z. 392–405)
   ─────────────────────────────────────────────────────────────────
   Belegt:
     • [Rub·a] die Gruppe „Medikation“ trägt medicationOngoing, „Im Notfall“ nennt es nur noch als Verweis; kein Feld steht in zwei Gruppen;
     • [Rub·b] die Karte „Im Notfall“ zeigt die Kurzzeile mit dem Wert als Klartext und dem Sprung auf die Rubrik „Medikation“; die
       Karte „Medikation“ trägt das Feld; die Liste des Bereichs führt die Rubrik;
     • [Rub·c] Notfall-QR (notfallKernModell), Notfallblatt und IPS sind byte-gleich zum Stand mit Medikation in „Im Notfall“;
     • [Rub·d] Verdrahtung: der Sprung nimmt denselben Weg wie ein Klick in der Liste;
     • [Rubrik·Template] die Karten kommen aus dem Template; der Kern nennt den Abschnitt nicht; ungültige Karten fallen;
     • [Rub·Rot-Beweis] der Vergleich aus [Rub·c] sieht eine Änderung an einer Notfall-Ausgabe (Medikation aus dem IPS genommen). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { istOeffentlich } = require('./helfer/nur-privat.js');   // nur-privat: s. tests/helfer/nur-privat.js
/* Die Bereichs-Templates bleiben drinnen (ZURUECK_INTERN); nur der Vergleich mit der Template-Datei in [Rubrik·Template] entfällt öffentlich. */
const OHNE_TEMPLATES = istOeffentlich() && 'läuft nur im privaten Repo: liest tools/bereich-templates (zurückgehalten)';   // zuschnitt-privat: Grundtext des skip

const KERN_PFAD = path.join(__dirname, '..', 'vivodepot.html');
const KERN = fs.readFileSync(KERN_PFAD, 'utf8');
const ZUSATZ = { zusatzBindungen: ['SEKTION_STATUSKARTEN_CLUSTER', 'feldgruppenKarteHTML', 'notfallblattHTML'] };
const JETZT = '2026-10-01T12:00:00Z';

/* Die Rubriken stehen seit 02.12.2026 im Bereichs-Template (`karten` am Abschnitt), nicht mehr in der Tabelle des Kerns. */
const gruppen = (V) => V.SEKTOR_BY_ID.health.sektionen.find((s) => s.id === 'notfall-aerzte').karten;
const sektion = (V) => V.SEKTOR_BY_ID.health.sektionen.find((s) => s.id === 'notfall-aerzte');

async function mitDepot(optionen, umbau) {
  const k = ladeKern(Object.assign({}, ZUSATZ, optionen || {}));
  if (umbau) umbau(k.V);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  // Erfunden: Namen und Angaben stammen aus keiner echten Person.
  k.V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  k.V.sektorFeldSetzen('identity', 'familyName', 'Musterfrau');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Beispielol', name: 'Beispielol', dosis: 'morgens' }, { text: 'Zweitol' }]);
  k.V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Hasel' }]);
  return k;
}

test('[Rub·a] Medikation hat ihre Gruppe, „Im Notfall“ verweist nur', () => {
  const { V } = ladeKern(ZUSATZ);
  const g = gruppen(V);
  const med = g.find((x) => x.id === 'fg-gesundheit-medikation');
  const notfall = g.find((x) => x.id === 'fg-gesundheit-notfall');
  assert.deepEqual([...med.felder], ['medicationOngoing']);
  assert.equal(notfall.felder.includes('medicationOngoing'), false);
  assert.deepEqual([...notfall.verweise], ['medicationOngoing']);
  const alle = g.flatMap((x) => x.felder);
  assert.equal(new Set(alle).size, alle.length, 'kein Feld in zwei Gruppen');
  assert.equal(g.indexOf(med), g.indexOf(notfall) + 1, 'Medikation steht direkt nach „Im Notfall“');
});

test('[Rub·b] Kurzzeile in „Im Notfall“, Feld in „Medikation“, Rubrik in der Liste', async () => {
  const k = await mitDepot();
  const V = k.V;
  const sd = V.getData().sektoren.health;
  const html = V.__zusatz.feldgruppenKarteHTML(gruppen(V), sektion(V).felder, 'health', sd, true, {});
  const karte = (id) => {
    const i = html.indexOf('data-karte="health|' + id + '"');
    assert.ok(i > 0, id);
    return html.slice(i, html.indexOf('</details>', i));
  };
  const notfall = karte('fg-gesundheit-notfall');
  assert.match(notfall, /data-feld-verweis="medicationOngoing"/);
  assert.match(notfall, /data-rubrik-sprung="health\|fg-gesundheit-medikation">Beispielol · morgens, Zweitol<\/button>/);
  assert.ok(!/data-chip-liste="medicationOngoing"/.test(notfall), 'kein zweites Feld');
  const med = karte('fg-gesundheit-medikation');
  assert.match(med, /data-chip-liste="medicationOngoing"/);
  assert.match(med, /<span class="feldgruppen-karte-titel">Medikation<\/span>/);
});

test('[Rub·leer] ohne Medikation steht in „Im Notfall“ keine Kurzzeile und nicht die Leer-Phrase', async () => {
  const k = await mitDepot();
  const V = k.V;
  const sd = V.getData().sektoren.health;
  sd.medicationOngoing = [];
  const html = V.__zusatz.feldgruppenKarteHTML(gruppen(V), sektion(V).felder, 'health', sd, true, {});
  assert.ok(html.indexOf('data-karte="health|fg-gesundheit-notfall"') > 0, 'Positivkontrolle: die Karte ist da');
  assert.ok(!/data-feld-verweis="medicationOngoing"/.test(html), 'leer: keine Kurzzeile');
  assert.ok(!html.includes('class="feld-verweis-sprung" data-rubrik-sprung="health|fg-gesundheit-medikation">' + V.STRINGS.leerZustand), 'kein Sprung mit der Leer-Phrase');
});

/* Die Notfall-Ausgaben eines Kerns, mit festen Platzhaltern für zufällige Kennungen. */
async function notfallAusgaben(optionen, umbau) {
  const k = await mitDepot(optionen, umbau);
  const roh = JSON.stringify({
    kern: k.V.notfallKernModell(),
    blatt: k.V.__zusatz.notfallblattHTML(),
    ips: k.V.fhirIpsBundle(JETZT, { sensibel: true }),
  });
  return roh.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'UUID')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, 'ZEIT');
}
/* Die alte Gruppierung (Medikation in „Im Notfall“, keine eigene Rubrik), im Speicher des geladenen Kerns zurückgedreht: die Karten
   stehen seit 02.12.2026 im Template; der Umbau braucht so keine Kopie der Template-Dateien und läuft auch im öffentlichen Zuschnitt. */
function alteGruppierung(V) {
  const sek = sektion(V);
  const notfall = sek.karten.find((k) => k.id === 'fg-gesundheit-notfall');
  const felder = [...notfall.felder];
  felder.splice(felder.indexOf('chronicConditionsDiagnoses') + 1, 0, 'medicationOngoing');
  sek.karten = sek.karten.filter((k) => k.id !== 'fg-gesundheit-medikation').map((k) => (k === notfall ? { id: k.id, felder } : k));
  assert.equal(sek.karten.some((k) => k.id === 'fg-gesundheit-medikation'), false, 'die Gruppe ist zurückgenommen');
}

test('[Rub·c] Notfall-QR, Notfallblatt und IPS bleiben byte-gleich', async () => {
  const jetzt = await notfallAusgaben();
  const vorher = await notfallAusgaben({}, alteGruppierung);
  assert.ok(jetzt.includes('Beispielol'), 'die Medikation steht in den Ausgaben');
  assert.equal(jetzt, vorher);
});

test('[Rub·d] der Sprung nimmt den Weg der Liste', () => {
  assert.match(KERN, /eb\.querySelectorAll\('\[data-rubrik-sprung\]'\)\.forEach\(\(b\) => \{ b\.onclick = \(\) => oeffnen\(b\.getAttribute\('data-rubrik-sprung'\)\); \}\);/);
  assert.match(KERN, /for \(const vid of \(c\.verweise \|\| \[\]\)\) html \+= _feldVerweisZeileHTML\(vid, vollListe, alleFelder, sektorId, sektorDaten\);/);
});

test('[Rub·Rot-Beweis] der Vergleich sieht eine Änderung an einer Notfall-Ausgabe', async () => {
  // Die Medikation fehlt im IPS: genau die Art Änderung, die [Rub·c] ausschließen soll, muss der Vergleich sehen.
  // Das Feld nennt FHIR_IPS_MAPPING (fMedikation), nicht ein Literal an dieser Stelle.
  const stelle = '_codeEintraege(g[fMedikation], ipsBereich, fMedikation).map(';
  assert.equal(KERN.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const jetzt = await notfallAusgaben();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-rubrik-med-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, KERN.replace(stelle, '_codeEintraege([]).map('));
    const ohne = await notfallAusgaben({ htmlPfad: kopie, backen: true }, alteGruppierung);
    assert.notEqual(jetzt, ohne);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Rubrik·Template] die Karten des Abschnitts kommen aus dem Template, die Tabelle des Kerns nennt ihn nicht', () => {
  const { V } = ladeKern(ZUSATZ);
  assert.equal(Object.prototype.hasOwnProperty.call(V.__zusatz.SEKTION_STATUSKARTEN_CLUSTER, 'notfall-aerzte'), false);
  const ids = gruppen(V).map((k) => k.id);
  assert.ok(ids.includes('fg-gesundheit-notfall') && ids.includes('fg-gesundheit-medikation'), 'die Karten des Templates stehen im Kern: ' + ids.join(', '));
  if (OHNE_TEMPLATES) return;   // öffentlich fehlt die Template-Datei; der Vergleich mit ihr läuft im privaten Repo
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'bereich-templates', 'vivodepot-health.json'), 'utf8'));   // zuschnitt-privat: Teil-Probe springt öffentlich auf skip
  const roh = tpl.bereiche.health.sektionen.find((s) => s.id === 'notfall-aerzte').karten;
  assert.deepEqual(JSON.parse(JSON.stringify(gruppen(V))), roh, 'der Kern zeigt genau die Karten des Templates');
});

test('[Rubrik·Template] ein Template legt eine Rubrik an, ohne Eingriff in den Kern; Ungültiges fällt', () => {
  const { V } = ladeKern(ZUSATZ);
  const modul = { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'probe', sprache: 'de', bereiche: { 'erfundene-rubriken': {
    label: 'Erfundene Rubriken', icon: 'folder',
    sektionen: [{ id: 'teil', label: 'Teil', felder: [{ id: 'a', typ: 'text', label: 'A' }, { id: 'b', typ: 'text', label: 'B' }],
      karten: [{ id: 'k-eins', felder: ['a', 'gibtsnicht'], verweise: ['b', 'a'] }, { id: 'k-zwei', felder: ['b'] },
        { id: 'k-eins', felder: ['b'] }, { id: 'Gross', felder: ['a'] }, { id: 'k-leer', felder: ['x'] }] }] } } };
  const r = V.bereichsModulPruefen(modul);
  assert.equal(r.gueltig, true);
  const sek = r.bereiche[0].sektionen[0];
  assert.deepEqual(JSON.parse(JSON.stringify(sek.karten)), [{ id: 'k-eins', felder: ['a'], verweise: ['b'] }, { id: 'k-zwei', felder: ['b'] }]);
  assert.deepEqual(r.verworfene.filter((v) => /^karte/.test(v.grund)).map((v) => v.grund + ':' + v.was), ['karte-id:k-eins', 'karte-id:Gross', 'karte-ohne-feld:k-leer']);
});

test('[Rubrik·Template·Rot-Beweis] ohne das Lesen der Template-Karten fällt der Abschnitt auf eine einzige Karte zurück', () => {
  const a = 'return (sek && Array.isArray(sek.karten) && sek.karten.length) ? sek.karten : null;';
  assert.equal(KERN.split(a).length, 2, 'die Zeile steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rubrik-template-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, KERN.replace(a, 'return null;'));
    const { V } = ladeKern(Object.assign({}, ZUSATZ, { htmlPfad: datei, backen: true }));
    const sek = V.SEKTOR_BY_ID.health.sektionen.find((s) => s.id === 'notfall-aerzte');
    const html = V.__zusatz.feldgruppenKarteHTML(V._sektionKartenListe ? V._sektionKartenListe(sek) : [{ name: sek.label, felder: sek.felder.map((f) => f.id) }], sek.felder, 'health', {}, true, {});
    assert.equal(html.includes('data-karte="health|fg-gesundheit-medikation"'), false, 'ohne Template-Karten keine Rubrik Medikation');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Die Rubriken kommen aus den Daten des Templates, nicht aus dem Kern: eine fremde Bereichsdatei, die im Depot mitreist und selbst
   Rubriken trägt, zeigt sie genauso; dieselbe Datei ohne Rubriken zeigt eine Karte je Abschnitt. Erfundener Bereich, erfundene Felder. */
function fremdesModul(mitKarten) {
  const sek = { id: 'teil', label: 'Teil', felder: [{ id: 'a', typ: 'text', label: 'A' }, { id: 'b', typ: 'text', label: 'B' }] };
  if (mitKarten) sek.karten = [{ id: 'k-eins', felder: ['a'] }, { id: 'k-zwei', felder: ['b'] }];
  return { modulTyp: 'bereich', moduleVersion: 1, herkunft: 'fremd-probe', sprache: 'de',
    bereiche: { 'fremde-rubriken': { label: 'Fremde Rubriken', icon: 'folder', sektionen: [sek] } } };
}
function fremdeKarten(mitKarten) {
  const { V } = ladeKern({ zusatzBindungen: ZUSATZ.zusatzBindungen.concat(['_sektionKartenListe']) });
  const d = V.leeresDepot();
  d.bereichsModule = [fremdesModul(mitKarten)];
  V.setData(d);
  V._bereichsModuleAusDepotAnmelden(d);
  V.depotNormalisieren(d);
  const sek = V._sektorIndexHalter()['fremde-rubriken'].sektionen[0];
  const html = V.__zusatz.feldgruppenKarteHTML(V.__zusatz._sektionKartenListe(sek), sek.felder, 'fremde-rubriken', {}, true, {});
  return html.match(/data-karte="[^"]*"/g) || [];
}

test('[Rubrik·Fremd] eine fremde Bereichsdatei mit Rubriken zeigt ihre Rubriken; ohne Rubriken eine Karte je Abschnitt', () => {
  assert.deepEqual(fremdeKarten(true), ['data-karte="fremde-rubriken|k-eins"', 'data-karte="fremde-rubriken|k-zwei"']);
  assert.equal(fremdeKarten(false).length, 1, 'ohne Rubriken: eine Karte für den Abschnitt');
});
