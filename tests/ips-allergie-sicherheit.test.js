'use strict';
/* SICHERHEIT AN DER ALLERGIE (Variante C, Entscheid 18.11.2026; Vorgabe nach Entscheid 10.11.2026). Die Person gibt an einer Allergie
   „sicher“ oder „vermutet“ an (Chip-Schlüssel certainty, Schema 109). Standard: FHIR R4 CodeSystem allergyintolerance-verification 4.0.1;
   die Zuordnung steht im Ausgabemodul der Patientenkurzakte, nicht im Kern.
   - [Sicherheit·1] sicher geht als confirmed hinaus.
   - [Sicherheit·2] vermutet geht als unconfirmed hinaus.
   - [Sicherheit·3] ohne Angabe geht confirmed hinaus: selbst Erfasstes bleibt bestätigt, die Herkunft trägt der asserter.
   - [Sicherheit·4] ein eingelesener Eintrag behält den Status seiner Quelle (unconfirmed bleibt vermutet, confirmed bleibt bestätigt).
   - [Sicherheit·5] Notfallkarte und PDF-Zeile zeigen „vermutet“ genau an den Einträgen, die im IPS unconfirmed tragen.
   - [Sicherheit·Rot-Beweis] je Probe ein verfälschtes Ergebnis, das die Prüfung derselben Probe meldet.
   - [Sicherheit·Beschriftung] fehlt einer Angabe oder einer Wahl die Beschriftung, zeigen Pille, Gruppe und Zeile den Sammelnamen, nie
     „undefined“ oder eine leere Pille; jede Beschriftung der Unterangaben läuft über anzeigeName. Rot-Beweis: eine Pille mit String(o.label). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = new Date('2026-10-01T12:00:00Z');
const FELD = 'allergiesMedicationFoodOther';
const CHIPS = [{ text: 'Erdnuss', certainty: 'confirmed' }, { text: 'Pollen', certainty: 'suspected' }, { text: 'Latex' }];
const ERWARTET = { 'Erdnuss': 'confirmed', 'Pollen': 'unconfirmed', 'Latex': 'confirmed' };

async function frisch() {
  const k = ladeKern();
  await k.V.depotAnlegen('sicherheit-pw-2026');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
const klar = (w) => JSON.parse(JSON.stringify(w));
function ausgabe(k, chips) {
  k.V.sektorFeldSetzen('health', FELD, klar(chips));
  return k.V.fhirIpsBundle(JETZT, { sensibel: true });
}
/* Status je Allergie-Text aus einem Bundle. */
function statusJeText(bundle) {
  const aus = {};
  for (const e of bundle.entry) {
    const r = e.resource;
    if (r.resourceType !== 'AllergyIntolerance' || !r.code) continue;
    aus[r.code.text] = r.verificationStatus && r.verificationStatus.coding ? r.verificationStatus.coding[0].code : null;
  }
  return aus;
}
/* Die Prüfung für [Sicherheit·1–3]: Abweichungen des Status je Eintrag gegen die Erwartung. */
function statusAbweichungen(ist, erwartet) {
  return Object.keys(erwartet).filter((t) => ist[t] !== erwartet[t]).map((t) => t + ': ' + ist[t] + ' statt ' + erwartet[t]);
}
/* Die Prüfung für [Sicherheit·5]: je Eintrag, ob „vermutet“ in der Zeile steht, gegen unconfirmed im IPS. */
function vermutetAbweichungen(zeile, status) {
  return Object.keys(status).filter((t) => {
    const abschnitt = (zeile.split(/[,;] /).find((z) => z.startsWith(t)) || '');
    return /vermutet/.test(abschnitt) !== (status[t] === 'unconfirmed');
  });
}

test('[Sicherheit·1·2·3] sicher → confirmed, vermutet → unconfirmed, ohne Angabe → confirmed', async () => {
  const k = await frisch();
  assert.deepEqual(statusAbweichungen(statusJeText(ausgabe(k, CHIPS)), ERWARTET), []);
});

test('[Sicherheit·4] eingelesen: der Status der Quelle bleibt, auch nach erneutem Export', async () => {
  const quelle = await frisch();
  const bundle = ausgabe(quelle, CHIPS);
  const ziel = await frisch();
  const eingelesen = ziel.V._fhirIpsFelder(bundle).find((f) => f.feldId === FELD).wert;
  assert.deepEqual(statusAbweichungen(statusJeText(ausgabe(ziel, eingelesen)), ERWARTET), []);
});

test('[Sicherheit·5] Notfallkarte und PDF-Zeile zeigen „vermutet“ genau bei unconfirmed', async () => {
  const k = await frisch();
  const status = statusJeText(ausgabe(k, CHIPS));
  const pdfZeile = k.V.feldWertText(k.V.feldDefFuer('health', FELD), k.V.getData().sektoren.health[FELD]);
  assert.deepEqual(vermutetAbweichungen(pdfZeile, status), [], 'PDF: ' + pdfZeile);
  const karte = k.V.cardModel().map((z) => JSON.stringify(z)).find((z) => z.includes('Pollen')) || '';
  assert.ok(karte, 'Vorbedingung: die Allergien stehen auf der Notfallkarte');
  assert.deepEqual(vermutetAbweichungen(JSON.parse(karte).wert || '', status), [], 'Notfallkarte: ' + karte);
});

test('[Sicherheit·Rot-Beweis] jede Prüfung meldet ein verfälschtes Ergebnis', async () => {
  // 1–3: der frühere feste Wert (jede Allergie confirmed) und ein fehlender Status fallen auf.
  const fest = { 'Erdnuss': 'confirmed', 'Pollen': 'confirmed', 'Latex': 'confirmed' };
  assert.deepEqual(statusAbweichungen(fest, ERWARTET), ['Pollen: confirmed statt unconfirmed']);
  const ohneStatus = { 'Erdnuss': 'confirmed', 'Pollen': 'unconfirmed', 'Latex': null };
  assert.deepEqual(statusAbweichungen(ohneStatus, ERWARTET), ['Latex: null statt confirmed']);
  // 4: ein Leser, der die Sicherheit beim Einlesen verliert, fällt durch dieselbe Prüfung.
  const quelle = await frisch();
  const ziel = await frisch();
  const verloren = ziel.V._fhirIpsFelder(ausgabe(quelle, CHIPS)).find((f) => f.feldId === FELD).wert.map((c) => { const o = { ...c }; delete o.certainty; return o; });
  assert.deepEqual(statusAbweichungen(statusJeText(ausgabe(ziel, verloren)), ERWARTET), ['Pollen: confirmed statt unconfirmed']);
  // 5: eine Zeile ohne „vermutet“ und eine mit „vermutet“ am falschen Eintrag fallen auf.
  assert.deepEqual(vermutetAbweichungen('Erdnuss, Pollen, Latex', ERWARTET), ['Pollen']);
  assert.deepEqual(vermutetAbweichungen('Erdnuss · vermutet, Pollen · vermutet, Latex', ERWARTET), ['Erdnuss']);
});

/* Die Prüfung für [Sicherheit·Beschriftung]: im Dialog der Unterangaben (_wireChipDetails, Chip und Eintragsliste) jede Textstelle (Zeile, Gruppe, Pille), die
   eine Beschriftung (a.label, o.label) zeigt, ohne anzeigeName. Gibt die Fundstellen zurück. */
function beschriftungOhneSammelname(quelle) {
  const start = quelle.indexOf('function _wireChipDetails(');
  const ende = quelle.indexOf('\nfunction ', start + 1);
  const rumpf = quelle.slice(start, ende);
  return rumpf.split('\n').filter((z) => /\b[ao]\.label\b/.test(z) && /(textContent|aria-label)/.test(z) && !/anzeigeName\([ao]\.label,/.test(z)).map((z) => z.trim());
}
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
/* anzeigeName ist eine reine Funktion des Kerns; sie wird aus dem Quelltext gelesen und für sich ausgeführt. */
function anzeigeNameAusKern() {
  const m = KERN.match(/function anzeigeName\(name, sammel\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'Vorbedingung: anzeigeName steht im Kern');
  return new Function('return (' + m[0] + ')')();
}

test('[Sicherheit·Beschriftung] fehlende Beschriftung zeigt den Sammelnamen, nie „undefined“', () => {
  const anzeigeName = anzeigeNameAusKern();
  const sammel = ladeKern().V.STRINGS.anzeigeSammelFeld;
  assert.ok(sammel && sammel.trim(), 'Vorbedingung: der Sammelname steht im Textsatz');
  for (const fehlt of [undefined, null, '', '   ', 7]) assert.equal(String(anzeigeName(fehlt, sammel)), sammel, 'Beschriftung ' + JSON.stringify(fehlt));
  assert.equal(anzeigeName('sicher', sammel), 'sicher');
  assert.deepEqual(beschriftungOhneSammelname(KERN), []);
});

test('[Sicherheit·Beschriftung·Rot-Beweis] eine Pille mit String(o.label) fällt durch dieselbe Prüfung', () => {
  const alt = "pille.textContent = String(anzeigeName(o.label, STRINGS.anzeigeSammelFeld));";
  assert.ok(KERN.includes(alt), 'Vorbedingung: die Pille steht im Kern');
  const verfaelscht = KERN.replace(alt, 'pille.textContent = String(o.label);');
  assert.deepEqual(beschriftungOhneSammelname(verfaelscht), ['pille.textContent = String(o.label);']);
  assert.equal(String(undefined), 'undefined', 'so sähe die Pille ohne Beschriftung aus');
});
