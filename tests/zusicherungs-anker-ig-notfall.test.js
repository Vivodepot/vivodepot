'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   zusicherungs-anker-ig-notfall  ·  Zusicherungs-Anker (30.11.2026)
   _documentCheckHTML steht im Anker ZUSTAND_FUNKTIONEN_KERN (tools/zusicherungs-schluessel-erheben.js); operationsHTML steht
   benannt in der Kandidaten-Grundlinie, damit leerZustand für Sprachmodule frei bleibt. Diese Probe hält fest, was die beiden
   Funktionen der Person zusichern:
   (1) _documentCheckHTML zeigt „geprüft“ nur bei 0 Fehlern; der Abschnitt „Nicht geprüft“ steht immer da.
   (2) operationsHTML zeigt bei einem gesetzten Wert nie „nicht hinterlegt“, auch nicht bei „0“ oder 0 (im Pro-Produkt geprüft).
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

// ── (1) _documentCheckHTML ────────────────────────────────────────────────────
const IG_AUFRUF = 'const b = c.result;';
function befund(fehler) {
  const f = (i) => ({ pfad: 'Composition.f' + i, regel: 'min' });
  return { aussage: true, ig: 'eu-lab', version: '1.0', ballot: false, profil: 'x',
    fehler: Array.from({ length: fehler }, (_, i) => f(i)), hinweise: [], ohneRegel: [] };
}
// A document that the check knows: the copy puts the given result in its place.
const CHECKED = fs.readFileSync(path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', 'laborbefund-hba1c.json'), 'utf8');
function igHTML(fehler, weitere) {
  const k = kopie([[IG_AUFRUF, 'const b = ' + JSON.stringify(befund(fehler)) + ';'], ...(weitere || [])]);
  try {
    const K = ladeKern({ htmlPfad: k.datei, backen: true });
    return { h: K.V._igBefundHTML(CHECKED), S: K.V.STRINGS };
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
  assert.ok(igZusage([0], [["escapeHTML(c.texts.notChecked)", "''"]]).length > 0, 'ohne Abschnitt müsste rot sein');
});

// ── (2) operationsHTML ───────────────────────────────────────────────
// Die Betriebs-Seite füllen die Vorlagen des Pro-Rezepts (Rolle notfallBetrieb, 18.12.2026); die Probe dazu läuft im Pro-Produkt
// und bleibt mit dessen Vorlagen drinnen.

// ── Anker ────────────────────────────────────────────────────────────────
test('[Anker] _documentCheckHTML steht in ZUSTAND_FUNKTIONEN_KERN; operationsHTML ist benannt in der Kandidaten-Grundlinie', () => {
  assert.ok(E.ZUSTAND_FUNKTIONEN_KERN.includes('_documentCheckHTML'));
  assert.ok(!E.ZUSTAND_FUNKTIONEN_KERN.includes('operationsHTML'), 'im Anker wäre leerZustand für jedes Sprachmodul gesperrt');
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'zusicherungs-kandidaten-kern-grundlinie.json'), 'utf8'));
  assert.equal(g.funktionen.operationsHTML && g.funktionen.operationsHTML.entscheidung, 'kein-zusicherungssatz');
});

/* The rejections of a check stand in the format module (24.12.2026): `importUngueltigNachricht` reads them there, and they stay sealed. */
test('[Anker·Ablehnungen] jeder Ablehnungssatz des Format-Moduls ist gesperrt, und ohne den Leser im Anker fiele er heraus', () => {
  const quelle = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(KERN);
  const erheben = (q) => E.erhebenAusFunktionen(q, E.ZUSTAND_FUNKTIONEN_KERN, E.ZUSTAND_SCHLUESSEL_KERN_EXPLIZIT);
  const ids = [...E.ablehnungenAusFormaten()];
  assert.ok(ids.length > 0, 'Vorbedingung: das Modul nennt Ablehnungen');
  assert.deepEqual(ids.filter((k) => !erheben(quelle).schluessel.includes(k)), []);
  const ohne = quelle.replace('_rejectionSentence(plan.grund)', 'null');
  assert.notEqual(ohne, quelle, 'Vorbedingung: der Leser steht in der Funktion');
  assert.ok(ids.some((k) => !erheben(ohne).schluessel.includes(k)), 'ohne den Leser müsste ein Satz fehlen');
});
test('[Anker·Format-Sätze] ein namentlich geführter Schlüssel gilt als gelesen, wenn ein Format ihn im Modul nennt', () => {
  assert.ok(E.satzSchluesselAusFormaten().has('ipsSprachwahlUngeprueft'));
  assert.deepEqual(E.erhebenAusFunktionen('', [], ['ipsSprachwahlUngeprueft', 'gibtEsNirgends']).explizitFehlend, ['gibtEsNirgends']);
});

/* The supplies of the flow module name their wording there, not in the kernel (24.12.2026): the lock reads them as read, a name at no place stays red. */
test('[Zusicherung·Vorräte] die Herkunft des Vorrats-Bedarfs steht im Modul der Abläufe und bleibt in der Sperre', () => {
  const names = ['krisenvorsorgeBedarfHerkunftAbgeleitet', 'krisenvorsorgeBedarfHerkunftUeberschrieben'];
  const r = E.erhebenAusFunktionen('', [], names.concat('gibtEsNirgends'));
  assert.deepEqual(r.explizitFehlend, ['gibtEsNirgends'], 'nur ein Name an keinem Ort fehlt');
  assert.deepEqual(r.schluessel, names);
  const file = path.join(os.tmpdir(), 'zusicherung-vorraete-' + process.pid + '.json');
  fs.writeFileSync(file, JSON.stringify({ eintraege: { supplies: [{ texts: { derived: 'andererName' } }] } }));
  try { assert.deepEqual([...E.satzSchluesselAusVorraeten(file)], ['andererName'], 'Rot-Beweis: gelesen wird das Modul, keine feste Liste'); } finally { fs.rmSync(file, { force: true }); }
});
