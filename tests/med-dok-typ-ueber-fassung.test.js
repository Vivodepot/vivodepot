'use strict';
/* EIN TYP ÜBER DIE FASSUNG HINWEG (02.12.2026). Am Mappe-Eintrag eines eingelesenen Gesundheitsdokuments steht `gepruefteIG`
   so, wie die Kennung beim Einlesen galt („paket#fassung“). Kommt eine neue Fassung des Pakets (IPS 2.0.0 → 2.0.1), darf ein
   früher eingelesenes Original weder seinen Typ noch das Kennzeichen „sensibel“ verlieren (DSGVO Art. 9; Migration in
   depotNormalisieren, tests/mappe-gesundheit-sensibel-migration.test.js). Der Kern vergleicht darum den Paketnamen.
   Die Fassung steht nicht im Kern, sondern im eingeschalteten Prüfmodul (Neuschnitt FHIR-Prüfer, Schritt 0).
   Gehalten: ein neu eingelesenes IPS-Original trägt „paket#fassung“ aus dem Prüfmodul; ein Eintrag mit einer anderen Fassung
   (Altbestand) öffnet, bleibt IPS (PDF-Vorlage, Gesundheitszeichen) und sensibel, und behält seine Kennung unverändert.
   Rot-Beweis: mit dem früheren Vergleich der ganzen Kennung verliert dasselbe Original Typ und Kennzeichen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const IPS = fs.readFileSync(path.join(__dirname, 'fixtures', 'fhir-struktur-eigenprobe-ips.json'), 'utf8');
const PW = 'Fassung-Probe-2026!';
const MODUL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'ig-regelauszug.json'), 'utf8'));
const IPS_IM_MODUL = MODUL.dokumente.find((d) => d.ig === 'hl7.fhir.uv.ips').paket;
const ANDERE_FASSUNG = 'hl7.fhir.uv.ips#' + (IPS_IM_MODUL.endsWith('#9.9.9') ? '9.9.8' : '9.9.9');
const VERGLEICH_NEU = 'function originalTypeOf(kind) { return originalTypes().find((d) => _samePackage(d.package, kind)) || null; }';
const VERGLEICH_ALT = 'function originalTypeOf(kind) { return originalTypes().find((d) => d.package === kind) || null; }';

function frischerLader() {
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern;
}

function kernMit(t, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'med-dok-fassung-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  return frischerLader()({ htmlPfad: pfad, backen: true }).V;   // gebacken wie privat-de: das Prüfmodul ist eingeschaltet
}

// Der heutige Kern; mit `vergleich: 'alt'` der frühere Vergleich der ganzen Kennung (Rot-Beweis).
function kernText(vergleich) {
  assert.equal(KERN.split(VERGLEICH_NEU).length, 2, 'Vorbedingung: der Vergleich über den Paketnamen steht genau einmal im Kern');
  return vergleich === 'alt' ? KERN.replace(VERGLEICH_NEU, VERGLEICH_ALT) : KERN;
}

async function depotMitIpsOriginal() {
  const { V } = frischerLader()();
  await V.depotAnlegen(PW);
  const id = V.importAutoritativDokument(IPS);
  assert.ok(id, 'Vorbedingung: das IPS-Original ist eingelesen');
  const e = V.getData().mappe.find((m) => m.id === id);
  assert.equal(e.gepruefteIG, IPS_IM_MODUL, 'neu eingelesen: die Kennung trägt die Fassung des Prüfmoduls');
  e.gepruefteIG = ANDERE_FASSUNG;   // Altbestand aus einer anderen Fassung
  e.sensibel = false;               // und aus der Zeit vor der Voreinstellung im Import: die Migration muss ihn heben
  return { id, kennung: e.gepruefteIG, umschlag: await V.depotSerialisieren() };
}

async function oeffnen(t, alt, vergleich) {
  const V = kernMit(t, kernText(vergleich));
  await V.depotLaden(alt.umschlag, PW);
  const e = V.getData().mappe.find((m) => m.id === alt.id);
  return { V, e };
}

test('[Mappe·Fassung] ein IPS-Original aus einer anderen Paketfassung bleibt IPS und sensibel, die Kennung bleibt unverändert', async (t) => {
  const alt = await depotMitIpsOriginal();
  const { V, e } = await oeffnen(t, alt, 'neu');
  assert.ok(e, 'das Original ist noch da');
  assert.equal(e.gepruefteIG, alt.kennung, 'die Kennung am Eintrag wird nicht umgeschrieben');
  assert.equal(e.sensibel, true, 'das Gesundheitsdokument ist sensibel');
  assert.equal(V.ybGesundheitStandard(e), true, 'das Gesundheitszeichen bleibt');
  assert.ok(V.originalPdfTemplate(e), 'die PDF-Vorlage des Typs bleibt');
});

test('[Mappe·Fassung·Rot-Beweis] mit dem Vergleich der ganzen Kennung verliert dasselbe Original Typ und Kennzeichen', async (t) => {
  const alt = await depotMitIpsOriginal();
  const { V, e } = await oeffnen(t, alt, 'alt');
  assert.equal(e.sensibel, false, 'ohne den Paketvergleich hebt die Migration das Original nicht');
  assert.equal(V.ybGesundheitStandard(e), false, 'ohne den Paketvergleich fällt das Gesundheitszeichen');
  assert.equal(V.originalPdfTemplate(e), null, 'ohne den Paketvergleich fällt die PDF-Vorlage');
});

test('[Mappe·Fassung·Paket] verschiedene Pakete bleiben verschieden, leere Kennungen treffen nichts', () => {
  const { V } = frischerLader()();
  assert.equal(V.ybGesundheitStandard({ gepruefteIG: 'hl7.fhir.uv.ips#1.1.0' }), true);
  assert.equal(V.ybGesundheitStandard({ gepruefteIG: 'hl7.fhir.uv.ips' }), true, 'auch ohne Fassung');
  assert.equal(V.ybGesundheitStandard({ gepruefteIG: 'hl7.fhir.uv.ipsx#2.0.1' }), false, 'ein anderes Paket mit gleichem Anfang trifft nicht');
  assert.equal(V.ybGesundheitStandard({ gepruefteIG: '#2.0.1' }), false, 'ohne Paketnamen kein Treffer');
});

test('[Mappe·Fassung·Typen] alle Gesundheitstypen tragen einen Paketnamen ohne Fassung und erkennen jede Fassung ihres Pakets', () => {
  const { V } = frischerLader()();
  const typen = V.MED_DOK_TYPEN.map((d) => d.typ);
  assert.deepEqual(typen.slice(0, 4), ['lab', 'lab-myhealth', 'hdr', 'ips'], 'die vier Typen der Gesundheit stehen vor denen anderer Module');
  for (const d of V.MED_DOK_TYPEN) {
    assert.ok(typeof d.package === 'string' && d.package !== '' && !d.package.includes('#'), d.typ + ': Paketname ohne Fassung');
    for (const kennung of [d.package, d.package + '#1.0.0', d.package + '#9.9.9-ballot']) {
      assert.equal(V.ybGesundheitStandard({ gepruefteIG: kennung }), true, d.typ + ' erkennt ' + kennung);
    }
  }
});
