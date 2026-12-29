/* FREIGABE IN DER DATEI (31.10.2026, Befund UX-NOTFALLPAKET-OHNE-MEDIKAMENTE): eine Datei an Angehörige nennt die geschützten
   Angaben, die die Inhaberin für sie hineingelegt hat (`empfaengerFreigabe`, nur Adressen), und die, die sie für sie abgewählt hat
   (`empfaengerZurueckgehalten`). Gezeigt wird eine Angabe nur mit Adresse UND Wert: die Aufrufer prüfen den Wert ohnehin
   (`feldEingetragen`). Eine Datei ohne die Listen (vor v976) liest sich wie bisher. */
function _empfaengerListeHat(name, adresse) {
  const liste = data && data.empfaengerAusschnitt && data[name];
  return Array.isArray(liste) && liste.indexOf(adresse) >= 0;
}
/* The earlier line of an address holds the same details as the parts that replace it: is one of the parts held back, the line is too, as in the core
   (`ersetztDurch`). The two lines and their parts come from the module `bereich-ablauf`. */
function _earlierAddressLineParts(area, field) {
  const { orte = {}, addressFields: A = {} } = _BEREICH_ABLAUF_LESEN, line = area && area === orte.person ? (orte.anschriftAlt || []).indexOf(field) : -1;
  return (line === 0 ? [A.street, A.number] : line === 1 ? [A.postcode, A.town] : []).filter(Boolean);
}
/* Street and house number of the person are one line of the address: is one held back, the other is too (U2-ADR-467, addendum to no. 7), as in the core. */
function _addressLinePartner(area, field) {
  const { street, number } = _BEREICH_ABLAUF_LESEN.addressFields || {};
  if (!area || !street || !number || area !== (_BEREICH_ABLAUF_LESEN.orte || {}).person) return '';
  return field === street ? number : field === number ? street : '';
}
function feldIstSensibel(feld, sektorId, alone) {
  if (!feld) return false;
  if (sektorId && _empfaengerListeHat('empfaengerFreigabe', sektorId + '.' + feld.id)) return false;
  const other = alone ? '' : _addressLinePartner(sektorId, feld.id);
  if (other && feldIstSensibel(_feldDefLesen(sektorId, other) || { id: other }, sektorId, true)) return true;
  if (_earlierAddressLineParts(sektorId, feld.id).some((k) => feldIstSensibel(_feldDefLesen(sektorId, k) || { id: k }, sektorId))) return true;
  const ueberschreibung = sektorId ? feldSensibelUeberschreibung(sektorId, feld.id) : undefined;
  if (typeof ueberschreibung === 'boolean') return ueberschreibung;
  // Der strengere Schutz aus der eigenen Definition und dem heutigen Ziel eines Umzugs. Ohne bekanntes Ziel gilt der Schutz am alten Ort.
  const ziel = sektorId ? _umzugZielSchutzLesen(sektorId, feld.id) : null;
  return !!feld.sensibel || !!(ziel && ziel.geschuetzt);
}
function umzugQuelleDef(sektorId, feldId) {
  const def = _umzugQuelleDef(sektorId, feldId, _zielDefLesen, (d, b, f) => feldIstSensibel(d) || feldSensibelUeberschreibung(b, f) === true);
  return (def && !_umzugZielSchutzLesen(sektorId, feldId).bekannt) ? Object.assign(def, { sensibel: true }) : def;
}
