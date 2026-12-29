// Übernimmt den aktuellen Schritt (Auto-Save). Liefert das Resultat von wizardSchrittSetzen.
function wizardSchrittSpeichern() {
  if (!aktiverWizardId) return null;
  // U-AS: auf der Assistenten-Seite stehen alle sichtbaren Fragen zugleich — jeder Ausstieg sichert sie alle.
  const _c = document.getElementById('content');
  const _def = wizardDefAktiv();
  if (_def && _c && _c.querySelector && _c.querySelector('[data-wiz-idx]')) {
    let erst = null, eins = null;
    for (const i of wizardSichtbareIndizes(_def)) {
      const r = _wizardZeileSpeichern(_def, i);
      if (r && r.ok === false && !erst) erst = r;
      if (r && r.ok !== false) eins = r;
    }
    return erst || eins;
  }
  const wert = _wizardAktuellerWert();
  if (wert === undefined) return null;
  return wizardSchrittSetzen(aktiverWizardId, wizardSchrittIndex, wert, true);
}
