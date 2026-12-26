'use strict';
/* pdf-fuss-ohne-namen.test.js — Wählt die vertretende Person „ohne meinen Namen“, nennt auch der Fuß des PDF sie nicht
   (U2-ADR-079, Entscheid 03.12.2026, AN-16).
   ─────────────────────────────────────────────────────────────────
   Anlass: Im Bereichs-Weg aus einem Sub-Depot trug das IPS-Bündel bei „ohne Namen“ eine RelatedPerson ohne Namen, der Fuß des PDF
   aus demselben Export aber „Erstellt von [Name] unter Vollmacht für [Inhaberin]“: vollDepotPdfMeta las die handelnde Person immer
   aus dem Sitzungs-Akteur, die Wahl ging nur an das Bündel (documentPdfOutput → vollDepotPdfMeta ohne Wahl).
   Geprüft im Sub-Kontext: mit der Wahl „ohne Namen“ (anker ohne name) ist `generierer` leer und der Fuß nennt die Person nirgends;
   mit Namen bleibt der Fuß wie bisher. Ohne Wahl nennt er seit dem 22.12.2026 niemanden (Befund VERTRETUNGSNAME-OHNE-FRAGE). Dazu die Stelle, an der der Bereichs-Weg die Wahl an die Fuß-Angaben gibt.
   Rot-Beweis: auf dem Stand ohne den Fix (c5bc9c4ad) trägt der Fuß den Namen auch bei „ohne Namen“. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const HANDELND = 'Berta Bevollmächtigte';

async function imSubKontext() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw-an16');
  V.akteurSelbstErklaeren(HANDELND);
  const e = await V.subDepotAnlegen({ bezeichnung: 'Depot von Anna', inhaberin: 'Anna Inhaber', verwaltungsTyp: 'verwaltet' }, 'subpw-an16');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'subpw-an16');
  V.subKontextBetreten(e.depotUUID);
  assert.equal(V.imSubKontext(), true, 'Vorbedingung: Sub-Kontext aktiv');
  return V;
}

test('[AN-16·PDF-Fuß] „ohne Namen“: der Fuß nennt die vertretende Person nicht', async () => {
  const V = await imSubKontext();
  const meta = V.vollDepotPdfMeta({ beziehungCode: 'OTH', grundlage: 'vorsorge' });
  assert.equal(meta.generierer, '', 'keine handelnde Person in den Fuß-Angaben');
  const fuss = V.pdfFussText(meta);
  assert.ok(!fuss.includes(HANDELND), 'der Name steht nicht im Fuß: ' + fuss);
  assert.ok(!fuss.includes(V.STRINGS.pdfFussErstelltVon.replace('{name}', '').trim()), 'kein „Erstellt von“ ohne Person: ' + fuss);
});

test('[AN-16·PDF-Fuß] mit Namen: der Fuß bleibt „Erstellt von [Name] … für [Inhaberin]“; ohne Wahl nennt er die Person nicht', async () => {
  const V = await imSubKontext();
  const fuss = V.pdfFussText(V.vollDepotPdfMeta({ name: HANDELND, beziehungCode: 'CHILD' }));
  assert.ok(fuss.includes(V.STRINGS.pdfFussErstelltVon.replace('{name}', HANDELND)), 'Name im Fuß: ' + fuss);
  assert.ok(fuss.includes('Anna Inhaber'), 'Inhaberin im Fuß: ' + fuss);
  assert.ok(!V.pdfFussText(V.vollDepotPdfMeta(undefined)).includes(HANDELND), 'ohne Wahl steht der Name nicht im Fuß');
});

test('[AN-16·PDF-Fuß] der Bereichs-Weg gibt die Wahl an die Fuß-Angaben des PDF', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  // Seit 18.12.2026 baut documentPdfBlob das PDF, documentPdfOutput gibt es nur hinaus.
  const start = kern.indexOf('async function documentPdfBlob(');
  assert.ok(start > 0, 'Vorbedingung: documentPdfBlob steht im Kern');
  const rumpf = kern.slice(start, kern.indexOf('\n}\n', start));
  assert.match(rumpf, /vollDepotPdfMeta\(\s*opt\s*&&\s*opt\.anker\s*[,)]/, 'documentPdfBlob reicht opt.anker an vollDepotPdfMeta');
});
