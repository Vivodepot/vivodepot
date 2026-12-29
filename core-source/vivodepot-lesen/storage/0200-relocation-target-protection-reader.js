/* Der heutige Schutz einer umgezogenen Angabe, nachgeschlagen am Ziel (auch `ausweich`): `geschuetzt`, wenn ein Ziel es nach Vorgabe oder
   Entscheidung der Person ist; `bekannt`, wenn jedes Ziel eine Definition hat, der die Lese-App traut. Ohne Eintrag in der Tabelle null.
   Mit `unterfeld` dasselbe für ein Unterfeld der Liste. */
function _umzugZielSchutzLesen(sektorId, feldId, unterfeldId, typWert) {
  const u = FELD_UMZUEGE.find((x) => x.von === sektorId + '.' + feldId);
  if (!u) return null;
  let bekannt = true, geschuetzt = false;
  for (const z of [u.nach, u.ausweich].filter((x) => typeof x === 'string')) {
    const [b, f] = z.split('.');
    const eigen = _feldDefLesen(b, f), liste = eigen || _zielDefLesen(b, f);
    const def = unterfeldId === undefined ? liste : ((liste && liste.unterFelder) || []).find((x) => x && x.id === unterfeldId);
    const adresse = unterfeldId === undefined ? f : LISTEN_UNTERFELD_PRAEFIX + f + ':' + (typWert || '*') + ':' + unterfeldId;
    if (!def || (eigen && (_FELDER_UNGEPRUEFT_LESEN.has(b + '.' + f) || !(BEREICH_IDS_EINGEBAUT_LESEN.indexOf(b) >= 0 || _BEREICHE_GEPRUEFT_LESEN.has(b))))) bekannt = false;
    if ((def && def.sensibel) || feldSensibelUeberschreibung(b, adresse) === true) geschuetzt = true;
  }
  return { bekannt, geschuetzt };
}
