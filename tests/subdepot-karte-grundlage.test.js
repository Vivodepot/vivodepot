'use strict';
/* ════════════════════════════════════════════════════════════════════════
   SUBDEPOT-KARTE-GRUNDLAGE-WIDERSPRUCH (MITTEL, 03.11.2026) — die Karte eines verwalteten Depots
   sagte verschlossen „Grundlage: hinter dem Passwort dieses Depots“ und geöffnet „Grundlage: nicht
   hinterlegt“. Zwei Aussagen zur selben Grundlage. Entschieden (Weg A): verschlossen steht keine
   Grundlage-Zeile, das Schloss sagt genug; geöffnet steht der Wert oder „nicht hinterlegt“. Die
   Grundlage bleibt hinter dem Sub-Passwort.
   ABNAHME: in beiden Zuständen zusammen höchstens eine Aussage zur Grundlage.
   KLASSE: mit und ohne Grundlage, und geöffnet über ein Fach, dessen Grundlage der Vertretungs-Export
   nennt — dort darf die Karte nicht „nicht hinterlegt“ sagen.
   ROT-BEWEIS: die Prüfung zählt zwei verschiedene Aussagen als Fund (Positivkontrolle unten).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'subdepot-karte-grundlage-anker-2026';
const SUB_PW = 'subdepot-karte-grundlage-sub-2026';

const sichtbarerText = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/* Die Aussage der Karte zur Grundlage: der Text nach dem Feld-Label „Grundlage“, oder null ohne Zeile. */
function grundlageAussage(V, document, uuid) {
  V.oeffneVerwaltung();
  // Die Testumgebung führt das HTML nur an #content; die Karte wird darum aus dem Text geschnitten.
  const html = document.getElementById('content').innerHTML;
  const start = html.indexOf('data-sub="' + uuid + '"');
  assert.ok(start >= 0, 'Vorbedingung: die Karte ist da');
  const ende = html.indexOf('class="sektion"', start);
  const karte = html.slice(start, ende < 0 ? undefined : ende);
  const muster = new RegExp('<div class="feld-label">' + V.STRINGS.grundlageLabel + '</div><div class="feld-wert">(.*?)</div></div>', 'g');
  const treffer = Array.from(karte.matchAll(muster));
  if (!treffer.length) return null;
  assert.equal(treffer.length, 1, 'höchstens eine Grundlage-Zeile je Karte');
  return sichtbarerText(treffer[0][1]);
}
/* Fund, wenn die Karte über beide Zustände zwei verschiedene Aussagen zur Grundlage macht. */
function widerspruch(aussagen) {
  const da = aussagen.filter((a) => a != null);
  return new Set(da).size > 1 ? 'zwei Aussagen zur Grundlage: ' + JSON.stringify(da) : null;
}

async function subAnlegen(V, grundlage) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Inhaberin');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Klara', inhaberin: 'Klara', verwaltungsTyp: 'verwaltet',
    vertretungsGrundlage: grundlage || null }, SUB_PW);
  return e.depotUUID;
}

test('[Karte·Grundlage] ohne Grundlage: verschlossen keine Zeile, geöffnet „nicht hinterlegt“ — keine zwei Aussagen', async () => {
  const { V, document } = ladeKern();
  const uuid = await subAnlegen(V, null);
  const zu = grundlageAussage(V, document, uuid);
  assert.equal(zu, null, 'verschlossen steht keine Grundlage-Zeile');
  const text = sichtbarerText(document.getElementById('content').innerHTML);
  assert.ok(!text.includes(V.STRINGS.grundlageHinterPasswort), 'kein Satz „hinter dem Passwort“ an der Karte');
  await V.subDepotVertrauenOeffnen(uuid, SUB_PW);
  const auf = grundlageAussage(V, document, uuid);
  assert.equal(auf, V.STRINGS.grundlageNichtHinterlegt, 'geöffnet steht „nicht hinterlegt“');
  assert.equal(widerspruch([zu, auf]), null);
});

test('[Karte·Grundlage·Klasse] mit Grundlage und über ein Fach geöffnet: die Karte sagt, was der Export sagt', async () => {
  const { V, document } = ladeKern();
  const uuid = await subAnlegen(V, 'vorsorge');
  const zu = grundlageAussage(V, document, uuid);
  assert.equal(zu, null, 'verschlossen steht auch mit Grundlage keine Zeile');
  await V.subDepotVertrauenOeffnen(uuid, SUB_PW);
  const auf = grundlageAussage(V, document, uuid);
  assert.equal(auf, V.vertretungsGrundlageLabel({ vertretungsGrundlage: 'vorsorge' }), 'geöffnet steht die Grundlage aus dem Inhalt');
  assert.equal(widerspruch([zu, auf]), null);

  // Über ein Fach geöffnet: der Inhalt trägt keine Grundlage, das Fach nennt eine (U2-ADR-452, RAM).
  const { V: V2, document: d2 } = ladeKern();
  const uuid2 = await subAnlegen(V2, null);
  await V2.subDepotVertrauenOeffnen(uuid2, SUB_PW);
  const sitz = V2.sessionSubKeys.get(uuid2);
  assert.ok(sitz, 'Vorbedingung: das Sub ist offen');
  sitz.vertretung = 'bank';
  const ueberFach = grundlageAussage(V2, d2, uuid2);
  assert.equal(ueberFach, V2.vertretungsGrundlageLabel({ vertretungsGrundlage: 'bank' }),
    'die Karte nennt die Grundlage des Fachs, wie der Vertretungs-Export — nicht „nicht hinterlegt“');
});

test('[Karte·Grundlage·Rot-Beweis] die Prüfung findet zwei verschiedene Aussagen', () => {
  assert.ok(widerspruch(['hinter dem Passwort dieses Depots', 'nicht hinterlegt']), 'die alte Fassung ist ein Fund');
  assert.equal(widerspruch([null, 'nicht hinterlegt']), null);
  assert.equal(widerspruch(['Vorsorgevollmacht', 'Vorsorgevollmacht']), null);
});
