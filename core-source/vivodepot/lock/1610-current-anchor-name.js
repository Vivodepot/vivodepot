
// Name des aktuellen Ankers (= Eigentümer*in der gerade gezeigten Daten). Im Sub-Kontext der
// Inhaber des Sub-Depots, sonst der/die 'selbst'-Akteur*in, Fallback der Identitäts-Name.
function aktuellerAnkerName() {
  if (imSubKontext()) return aktiverSubName();
  if (sitzungsAkteur && sitzungsAkteur.eigenschaft === 'selbst') {
    const n = akteurName(sitzungsAkteur.personId);
    if (n) return n;
  }
  const id = _personDaten();
  return identitaetAnzeigename(id);
}
