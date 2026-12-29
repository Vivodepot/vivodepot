// Fragen, deren Eintrag es nicht mehr gibt — sichtbar, nie still entfernt.
function fragenVerwaist() {
  return _fragenRegister().filter((f) => f && f.ziel && f.ziel.eintragId && !_frageEintragDa(f.ziel.bereich, f.ziel.feld, f.ziel.eintragId));
}
// Für einen Ausschnitt (U2-ADR-156): nur Fragen, deren Feld (und Eintrag) im Ausschnitt steht. Rein, ohne `data`.
function fragenImAusschnitt(fragen, subset) {
  const sek = (subset && subset.sektoren) || {};
  return (Array.isArray(fragen) ? fragen : []).filter((f) => {
    const z = f && f.ziel;
    if (!z || !sek[z.bereich] || typeof sek[z.bereich][z.feld] === 'undefined') return false;
    if (!z.eintragId) return true;
    const liste = sek[z.bereich][z.feld];
    return Array.isArray(liste) && liste.some((e) => e && e.id === z.eintragId);
  }).map((f) => tiefKopie(f));
}
// Wovon die Frage handelt, lesbar: Bereich › Feld › Eintrag. Der Eintrag nennt ein sensibles Unterfeld (IBAN) nur mit
// `opt.sensibel` — dieselbe Regel wie für die Angaben eines Blatts (Befund vom 08.11.2026).
function frageZielText(f, opt) { return uiPath(_questionTargetParts(f, opt)); }
function _questionTargetParts(f, opt) {
  const z = (f && f.ziel) || {};
  const def = _feldDef(z.bereich, z.feld);
  const teile = [z.bereich ? _bereichNameFuerFeld(z.bereich) : '', def && def.label].filter(Boolean);   // Katalog, nicht Anzeige
  if (z.eintragId && def) {
    const liste = (data && data.sektoren && data.sektoren[z.bereich] && data.sektoren[z.bereich][z.feld]) || [];
    const e = Array.isArray(liste) ? liste.find((x) => x && x.id === z.eintragId) : null;
    teile.push(e ? listenEintragZusammenfassung(def, e, { sektorId: z.bereich, inklSensibel: !!(opt && opt.sensibel) }) : STRINGS.frageEintragEntfernt);
  }
  return teile;
}
// What the sheet carries besides the questions (U2-ADR-523): the fields of the open questions to this recipient, plus the fields the module names for
// this kind of recipient. That is the default; fields handed over replace it.
function questionSheetFields(ref) {
  const fields = new Set(fragenOffen({ an: ref }).map((f) => f.ziel.bereich + '.' + f.ziel.feld));
  const place = (data && Array.isArray(data.institutionen) ? data.institutionen : []).find((i) => i && i.id === ref);
  const extra = place && place.art ? _eigenerWert(_QUESTION_SHEET.fieldsByRecipient || {}, place.art) : null;
  (Array.isArray(extra) ? extra : []).forEach((z) => fields.add(z));
  return [...fields];
}
// Eine UUID der Fassung 4 (RFC 9562, Abschnitt 5.4): crypto.randomUUID, sonst aus crypto.getRandomValues gebildet; nie eine Zeitzahl.
function _uuidV4(c) {
  const k = c || (typeof crypto !== 'undefined' ? crypto : null);
  if (k && typeof k.randomUUID === 'function') return k.randomUUID();
  const b = k.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
