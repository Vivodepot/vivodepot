'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Fach einrichten: der freigegebene Wortlaut mit Achtung-Satz (Entscheidung 23.08.2026, „wortgleich zu übernehmen“;
   Zahl der Zeichen nach der Passwortregel vom 08.10.2026, PW_MIN_EIGEN = 12; seit 14.12.2026 nennt der Passwort-Satz die Stufe
   „stark“ beim Setzen, Entscheidung der Geschäftsführung 14.12.2026, tests/passwort-weitergabe-stark.test.js — der übrige
   Wortlaut bleibt wortgleich; seit 25.12.2026 die freigegebene kürzere Fassung, der Achtung-Satz bleibt; seit 29.12.2026 „ausgewählt“ statt „angekreuzt“; die Knopf-Beschriftung steht seit 14.12.2026 als {beschriftung:pwVorschlagKnopf} im Modul,
   tools/zitierte-beschriftung-pruefen.js — verglichen wird der Text, wie er angezeigt wird)
   ────────────────────────────────────────────────────────────────────────
   Die Bürgerin erfährt beim Geben, dass sie eine weitergegebene Datei nicht zurückholen kann (Entscheidung 22.08.2026,
   Zugang und Herausgabe), nicht erst beim Entfernen. Der Text steht im deutschen Modul als Quelle und im englischen
   Zwilling.

   ROT-BEWEIS, GEMESSEN (22.10.2026, u2-kanon a8243ba7e): kreiseFachText trug die frühere Fassung („Ihre eigene … genau
   das …“) ohne Achtung-Satz; beide Proben unten waren rot.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const DE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-de-modul.json'), 'utf8'));
const EN = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-en-modul.json'), 'utf8'));
const KENNUNG = 'strings:kreiseFachText.text';

const FREIGEGEBEN = 'Diese Person kann Ihre {marke}-Datei öffnen und sieht die Angaben, die Sie ausgewählt haben. '
  + 'Vergeben Sie ein starkes Passwort für sie: über „Passwort vorschlagen“ oder mindestens 16 Zeichen mit drei Zeichenarten. Es gilt ab dem nächsten Speichern. '
  + 'Achtung: Eine weitergegebene Datei können Sie nicht zurückholen.';

const KNOPF = '{beschriftung:pwVorschlagKnopf}';
const angezeigt = (modul) => String(modul.texte[KENNUNG]).split(KNOPF).join(modul.texte['strings:pwVorschlagKnopf.text']);

test('[Fach·Achtung] der deutsche Text ist der freigegebene Wortlaut, wortgleich', () => {
  assert.ok(DE.texte[KENNUNG].includes(KNOPF), 'die Knopf-Beschriftung kommt aus dem echten Knopf, nicht als Kopie');
  assert.equal(angezeigt(DE), FREIGEGEBEN);
});

test('[Fach·Achtung] der englische Zwilling trägt den Achtung-Satz und dieselbe Zeichenzahl', () => {
  const en = angezeigt(EN);
  assert.ok(EN.texte[KENNUNG].includes(KNOPF));
  assert.match(en, /cannot get it back/);
  assert.match(en, /at least 16 characters with three character types/);
});
