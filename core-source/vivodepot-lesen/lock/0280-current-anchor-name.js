/* ── Provenienz (Teil 5.2) — dezente „von [Name]"-Anzeige nur bei Abweichung ── */
function aktuellerAnkerName() {
  if (leseModus === 'sub' && subInfo) return (subInfo.inhaberin || subInfo.bezeichnung || '');
  const id = (data && data.sektoren && data.sektoren[_VORSORGE_ORTE_LESEN.person]) || {};
  return identitaetAnzeigename(id);
}
