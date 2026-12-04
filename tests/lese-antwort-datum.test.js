'use strict';
/* Die Lese-App zeigt ein Datum in der Antwort so wie überall sonst: über die eine Formatstelle `_datumDeutsch`, gewählt nach
   der Felddefinition (typ 'datum'), nicht nach der Form des Werts. Das gilt für den Kopf („geboren …“) und für die Zeile des
   Felds. Der Datensatz selbst bleibt unverändert: was gesichert oder als QR weitergegeben wird, trägt den gespeicherten Tag.
   Die Form kommt aus den Regeln eines Sprachmoduls. Die Antwortdatei trägt keine; ohne Modul gilt ISO, das deutsche Format kommt
   allein aus dem deutschen Sprachmodul (Entscheid F1, rbb-sprachregeln-anwenden 05.10.2026, Probe der angewendeten Sprachregeln).
   Darum zeigt die Lese-App ohne Depot den Tag als 1984-03-12. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeLesen } = require('./load-lesen.js');

const DS = () => ({
  felder: [
    { kennung: 'identity.givenName', wert: 'Lena' },
    { kennung: 'identity.familyName', wert: 'Muster' },
    { kennung: 'identity.birthDate', wert: '1984-03-12' },
    { kennung: 'contact.email', wert: '1984-03-12' },
  ],
});

test('[Antwort·Datum] Geburtsdatum im Kopf und in der Zeile über die Formatstelle der Lese-App', () => {
  const { V } = ladeLesen();
  const m = V.antwortAnzeigeModell(DS(), {});
  assert.equal(m.person.geboren, '1984-03-12', 'ohne Regeln ISO');
  assert.equal(m.felder.find((f) => f.kennung === 'identity.birthDate').wert, '1984-03-12');
  assert.equal(m.felder.find((f) => f.kennung === 'identity.birthDate').wert, V._datumDeutsch('1984-03-12'));
});

test('[Antwort·Datum·Gegenprobe] ein Feld ohne typ datum bleibt, wie es steht, auch wenn der Wert wie ein Datum aussieht', () => {
  const { V } = ladeLesen();
  const m = V.antwortAnzeigeModell(DS(), {});
  assert.equal(m.felder.find((f) => f.kennung === 'contact.email').wert, '1984-03-12');
});

test('[Antwort·Datum] der Datensatz bleibt zeichengleich: gesichert wird der gespeicherte Tag', () => {
  const { V } = ladeLesen();
  const ds = DS();
  const vorher = JSON.stringify(ds);
  V.antwortAnzeigeModell(ds, {});
  assert.equal(JSON.stringify(ds), vorher, 'die Anzeige ändert den Datensatz nicht');
  assert.equal(ds.felder.find((f) => f.kennung === 'identity.birthDate').wert, '1984-03-12');
});
