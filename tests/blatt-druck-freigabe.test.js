'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Befund FREIGABE-PERSON-STUMM, Blatt-Weg: Eine geschützte Angabe auf einem Blatt fehlte in Druck und PDF, ohne Weg, sie freizugeben.
   Jetzt steht am Bildschirm neben jeder geschützten Zeile ein Schalter „auch im Druck“, aus. Sensible Angaben sind nie
   vorausgewählt (Entscheidung 17.11.2026, Punkt 4). Vor Druck und PDF sagt ein Satz am Bildschirm, wie viele geschützte Angaben
   nicht mitgehen; auf dem Blatt und im PDF steht er nie. Die Wahl gilt, solange dieses Depot offen ist, und wird nie gespeichert.
   Proben: Schalter da und aus; aus: die Angabe fehlt in Druck und PDF gleich, und kein Hinweis steht dort; an: sie steht in
   Druck und PDF gleich; die Wahl landet nicht im Depot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'pw';
const BINDUNGEN = ['blattDruckFreigabeSetzen', 'blattDruckFrei'];
const SIT = () => ({
  id: 'tsit', titel: 'Test-Situation', icon: 'star', modus: 'eigen', einfuehrung: 'Eine Probe.',
  bloecke: [
    { titel: 'Aus Ihren Bereichen', eintraege: [{ quelle: 'identity', feld: 'givenName' }] },
    { titel: 'Für diese Situation', eintraege: [
      { feld: { id: 'tsit_eigen', label: 'Eigenes Feld', typ: 'text' } },
      { feld: { id: 'tsit_geheim', label: 'Geheim', typ: 'text', sensibel: true } },
    ] },
  ],
});
const ADR = 'sit:tsit.tsit_geheim';

async function offen() {
  const k = ladeKern({ zusatzBindungen: BINDUNGEN });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  k.V.situationFeldSetzen('tsit', 'tsit_eigen', 'Offen');
  k.V.situationFeldSetzen('tsit', 'tsit_geheim', 'Streng vertraulich');
  k.Z = k.V.__zusatz || {};
  return k;
}
const bildschirm = (k) => { k.V.renderSituation(SIT()); return k.document.getElementById('content').innerHTML; };
const druck = (k) => { k.V.renderSituation(SIT(), { druck: true }); return k.document.getElementById('content').innerHTML; };
const pdfText = (k) => JSON.stringify(k.V.situationModell(SIT()));
const hinweise = (k) => [k.V.STRINGS.situationNichtGedrucktEinzahl, k.V.STRINGS.situationNichtGedruckt.replace('{n}', '')];

test('[Blatt·Schalter] die geschützte Zeile trägt am Bildschirm den Schalter „auch im Druck“, aus, und der Satz vor dem Druck nennt sie', async () => {
  const k = await offen();
  const html = bildschirm(k);
  assert.ok(html.includes('data-blatt-druck="' + ADR + '"'), 'Schalter für die geschützte Zeile');
  assert.ok(html.includes(k.V.STRINGS.situationAuchImDruck), 'Wortlaut des Schalters');
  assert.equal((html.match(/data-blatt-druck=/g) || []).length, 1, 'nur die geschützte Zeile trägt einen Schalter');
  assert.ok(!/data-blatt-druck="[^"]*" checked/.test(html), 'nie vorausgewählt');
  assert.ok(html.includes('id="blatt-druck-hinweis"') && html.includes(k.V.STRINGS.situationNichtGedrucktEinzahl), 'Satz am Bildschirm vor Druck und PDF');
});

test('[Blatt·Aus] ohne Schalter fehlt die geschützte Angabe in Druck und PDF gleich, und dort steht kein Hinweis auf sie', async () => {
  const k = await offen();
  const d = druck(k);
  const p = pdfText(k);
  for (const [weg, text] of [['Druck', d], ['PDF', p]]) {
    assert.ok(text.includes('Offen'), weg + ': die offene Angabe steht');
    assert.ok(!text.includes('Streng vertraulich'), weg + ': die geschützte fehlt');
    assert.ok(!text.includes('Geheim'), weg + ': auch ihre Beschriftung fehlt');
    for (const h of hinweise(k)) assert.ok(!text.includes(h), weg + ': kein Hinweis auf geschützte Angaben');
    assert.ok(!text.includes('data-blatt-druck') && !text.includes('blatt-druck-hinweis'), weg + ': kein Schalter, kein Satz');
  }
});

test('[Blatt·An] mit Schalter steht die geschützte Angabe in Druck und PDF gleich; der Satz am Bildschirm entfällt', async () => {
  const k = await offen();
  assert.equal(k.Z.blattDruckFreigabeSetzen('tsit', ADR, true), true);
  assert.ok(druck(k).includes('Streng vertraulich'), 'Druck');
  assert.ok(pdfText(k).includes('Streng vertraulich'), 'PDF');
  const html = bildschirm(k);
  for (const h of hinweise(k)) assert.ok(!html.includes(h), 'nichts bleibt hier, kein Satz');
  k.Z.blattDruckFreigabeSetzen('tsit', ADR, false);
  assert.ok(!druck(k).includes('Streng vertraulich') && !pdfText(k).includes('Streng vertraulich'), 'zurückgenommen: wieder nicht in Druck und PDF');
});

test('[Blatt·Nicht gemerkt] die Wahl landet nicht im Depot, gilt nur für dieses Blatt und nicht in einem anderen offenen Depot', async () => {
  const k = await offen();
  const vorher = JSON.stringify(k.V.getData());
  k.Z.blattDruckFreigabeSetzen('tsit', ADR, true);
  assert.equal(JSON.stringify(k.V.getData()), vorher, 'kein Datenpunkt im Depot');
  assert.equal(k.Z.blattDruckFrei('tsit', ADR), true);
  assert.equal(k.Z.blattDruckFrei('anders', ADR), false, 'gilt nur für dieses Blatt');
  const k2 = await offen();
  assert.equal(k2.Z.blattDruckFrei('tsit', ADR), false, 'ein anderes offenes Depot kennt die Wahl nicht');
  assert.ok(!druck(k2).includes('Streng vertraulich'));
});

/* Zähler im Satz vor Druck und PDF: nur geschützte Zeilen MIT Wert zählen. Eine leere geschützte Zeile ist keine Angabe,
   die zurückbleibt. */
const SIT_MIT_LEERER = () => {
  const s = SIT();
  s.bloecke[1].eintraege.push({ feld: { id: 'tsit_leer', label: 'Leer geschützt', typ: 'text', sensibel: true } });
  return s;
};
const bildschirmMitLeerer = (k) => { k.V.renderSituation(SIT_MIT_LEERER()); return k.document.getElementById('content').innerHTML; };
const hinweisAbsatz = (html) => (html.match(/<p class="einst-hint" id="blatt-druck-hinweis"[^>]*>[^<]*<\/p>/) || [''])[0];

test('[Blatt·Zähler] eine geschützte Zeile mit Wert und eine leere: der Satz nennt genau eine (Einzahl)', async () => {
  const k = await offen();
  const p = hinweisAbsatz(bildschirmMitLeerer(k));
  assert.ok(p.includes(k.V.STRINGS.situationNichtGedrucktEinzahl), 'Einzahl: ' + p);
  assert.ok(!p.includes(k.V.STRINGS.situationNichtGedruckt.replace('{n}', '2')), 'nicht zwei');
});

test('[Blatt·Zähler] nur eine leere geschützte Zeile: kein Satz', async () => {
  const k = await offen();
  k.V.situationFeldSetzen('tsit', 'tsit_geheim', '');
  const html = bildschirmMitLeerer(k);
  const p = hinweisAbsatz(html);
  assert.ok(p === '' || /<p [^>]*\bhidden\b[^>]*><\/p>/.test(p), 'kein sichtbarer Satz: ' + p);
  for (const h of hinweise(k)) assert.ok(!html.includes(h), 'kein Hinweis-Text');
});

test('[Blatt·Zähler·Rot-Beweis] mit dem alten Zähler (ohne Wertprüfung) nennt der Satz die leere Zeile mit', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const kernPfad = path.join(__dirname, '..', 'vivodepot.html');
  const original = fs.readFileSync(kernPfad, 'utf8');
  const anker = "if (feldEingetragen(f, eigeneDaten[f.id])) geschuetzteAdressen.push(eigeneAdr);";
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: der Anker kommt genau einmal vor');
  const tmp = path.join(os.tmpdir(), 'blatt-druck-zaehler-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, 'geschuetzteAdressen.push(eigeneAdr);   // Rot-Probe: alter Zähler'));
  try {
    const k = await (async () => {
      const kk = ladeKern({ htmlPfad: tmp, zusatzBindungen: BINDUNGEN, backen: true });   // die Kopie als volles Produkt
      await kk.V.depotAnlegen(PW);
      kk.V.akteurSelbstErklaeren('B');
      kk.V.situationFeldSetzen('tsit', 'tsit_geheim', 'Streng vertraulich');
      return kk;
    })();
    const p = hinweisAbsatz(bildschirmMitLeerer(k));
    assert.ok(p.includes(k.V.STRINGS.situationNichtGedruckt.replace('{n}', '2')), 'alter Zähler: „2“ statt „1“ — die Probe oben fiele: ' + p);
  } finally {
    fs.unlinkSync(tmp);
    assert.equal(fs.readFileSync(kernPfad, 'utf8'), original, 'das Original ist unberührt');
  }
});
