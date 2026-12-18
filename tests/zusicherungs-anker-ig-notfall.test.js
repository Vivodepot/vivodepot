'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   zusicherungs-anker-ig-notfall  ·  Zusicherungs-Anker (30.11.2026)
   _igBefundHTML steht im Anker ZUSTAND_FUNKTIONEN_KERN (tools/zusicherungs-schluessel-erheben.js); notfallBetriebHTML steht
   benannt in der Kandidaten-Grundlinie, damit leerZustand für Sprachmodule frei bleibt. Diese Probe hält fest, was die beiden
   Funktionen der Person zusichern:
   (1) _igBefundHTML zeigt „geprüft“ nur bei 0 Fehlern; der Abschnitt „Nicht geprüft“ steht immer da.
   (2) notfallBetriebHTML zeigt bei einem gesetzten Wert nie „nicht hinterlegt“, auch nicht bei „0“ oder 0 (im Pro-Produkt geprüft).
   Rot-Beweis je Satz an einer Kopie des Kerns, in der die Zusage gebrochen ist.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const E = require('../tools/zusicherungs-schluessel-erheben.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');

function kopie(ersetzen) {
  let kern = fs.readFileSync(KERN, 'utf8');
  for (const [alt, neu] of ersetzen) {
    assert.ok(kern.includes(alt), 'Vorbedingung: Stelle im Kern gefunden: ' + alt);
    kern = kern.replace(alt, neu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-anker-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, kern);
  return { datei, weg: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

// ── (1) _igBefundHTML ────────────────────────────────────────────────────
const IG_AUFRUF = 'const b = _igStrukturBefund(text);';
function befund(fehler) {
  const f = (i) => ({ pfad: 'Composition.f' + i, regel: 'min' });
  return { aussage: true, ig: 'eu-lab', version: '1.0', ballot: false, profil: 'x',
    fehler: Array.from({ length: fehler }, (_, i) => f(i)), hinweise: [], ohneRegel: [] };
}
function igHTML(fehler, weitere) {
  const k = kopie([[IG_AUFRUF, 'const b = ' + JSON.stringify(befund(fehler)) + ';'], ...(weitere || [])]);
  try {
    const K = ladeKern({ htmlPfad: k.datei, backen: true });
    return { h: K.V._igBefundHTML('{}'), S: K.V.STRINGS };
  } finally { k.weg(); }
}
const geprueftSatz = (S) => String(S.igChipGeprueft).split('{')[0].trim();

function igZusage(fehlerZahlen, weitere) {
  const fund = [];
  for (const n of fehlerZahlen) {
    const { h, S } = igHTML(n, weitere);
    const zeigtGeprueft = h.includes(geprueftSatz(S));
    if (n === 0 && !zeigtGeprueft) fund.push(n + ' Fehler: „geprüft“ fehlt');
    if (n > 0 && zeigtGeprueft) fund.push(n + ' Fehler: zeigt „geprüft“');
    if (!h.includes(String(S.igAbschnittUngeprueft))) fund.push(n + ' Fehler: „Nicht geprüft“ fehlt');
  }
  return fund;
}

test('[Anker·IG-Befund] „geprüft“ nur bei 0 Fehlern; „Nicht geprüft“ steht immer da', () => {
  assert.deepEqual(igZusage([0, 1, 3]), []);
});

test('[Anker·IG-Befund·Rot-Beweis] „geprüft“ schon bei einem Fehler, oder ohne „Nicht geprüft“, fällt auf', () => {
  assert.ok(igZusage([1], [['const vorlage = n === 0 ?', 'const vorlage = n <= 1 ?']]).length > 0, 'n <= 1 müsste rot sein');
  assert.ok(igZusage([0], [["escapeHTML(STRINGS.igAbschnittUngeprueft)", "''"]]).length > 0, 'ohne Abschnitt müsste rot sein');
});

// ── (2) notfallBetriebHTML ───────────────────────────────────────────────
// Die Betriebs-Seite füllen die Vorlagen des Pro-Rezepts (Rolle notfallBetrieb, 18.12.2026); die Probe dazu läuft im Pro-Produkt
// und bleibt mit dessen Vorlagen drinnen.

// ── Anker ────────────────────────────────────────────────────────────────
test('[Anker] _igBefundHTML steht in ZUSTAND_FUNKTIONEN_KERN; notfallBetriebHTML ist benannt in der Kandidaten-Grundlinie', () => {
  assert.ok(E.ZUSTAND_FUNKTIONEN_KERN.includes('_igBefundHTML'));
  assert.ok(!E.ZUSTAND_FUNKTIONEN_KERN.includes('notfallBetriebHTML'), 'im Anker wäre leerZustand für jedes Sprachmodul gesperrt');
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'zusicherungs-kandidaten-kern-grundlinie.json'), 'utf8'));
  assert.equal(g.funktionen.notfallBetriebHTML && g.funktionen.notfallBetriebHTML.entscheidung, 'kein-zusicherungssatz');
});
