'use strict';
/* Der erfundene Rechtsraum für die Proben der Passregel (U2-ADR-531), in jeder Fassung gleich (Kanon, öffentlicher Zuschnitt, Rezept).
   Das Feld aus tests/fixtures/rechtsraum-gueltigkeit/erfundener-rechtsraum-passfeld.json geht durch denselben Übersetzer wie ein
   Bereich-Template von außen (`_templateFeldZuModell`); seine Regel ersetzt am geladenen Kern die Regel am Feld `mobility.passportValidUntil`.
   Geprüft wird damit der Mechanismus (die Zahl kommt vom Feld, der Kern rechnet), nicht der Inhalt eines bestimmten Rechtsraums. */
const fs = require('node:fs');
const path = require('node:path');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'rechtsraum-gueltigkeit', 'erfundener-rechtsraum-passfeld.json');
const ERFUNDEN = Object.freeze(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')));

function erfundenePassregelAndocken(V) {
  const r = V._templateFeldZuModell(ERFUNDEN.feld, 23);
  if (!r || r.verworfen || !r.def || !r.def.gueltigkeitVorschlag) throw new Error('Vorbedingung: der Übersetzer nimmt das erfundene Feld an (' + (r && r.grund) + ')');
  const def = V.feldDefFuer('mobility', 'passportValidUntil');
  if (!def) throw new Error('Vorbedingung: der Kern kennt das Feld mobility.passportValidUntil');
  const vorher = def.gueltigkeitVorschlag;
  def.gueltigkeitVorschlag = r.def.gueltigkeitVorschlag;
  return { regel: r.def.gueltigkeitVorschlag, zurueck: () => { def.gueltigkeitVorschlag = vorher; } };
}

module.exports = { FIXTURE, ERFUNDEN, erfundenePassregelAndocken };
