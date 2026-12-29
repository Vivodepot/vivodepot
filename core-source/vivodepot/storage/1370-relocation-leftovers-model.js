/* UMZUGS-RESTE (F5, 30.11.2026). Zieht ein Feld in einen anderen Bereich um (`FELD_UMZUEGE`) und steht
   am Ziel schon ein ANDERER Wert, überschreibt `_feldUmzuegeAnwenden` nichts: der alte Wert bleibt an der Quelle. Die Definition des
   alten Bereichs führt das Feld nicht mehr. Damit nichts still verschwindet, zeigt die Ansicht des alten Bereichs diese Werte oben,
   beschriftet wie das Feld am neuen Ort, mit dem Namen des neuen Bereichs. Gilt für jeden Umzug, nicht je Produkt. */
function umzugsResteModell(sektorId, sektorDaten) {
  const raus = [];
  if (!sektorDaten || typeof sektorDaten !== 'object') return raus;
  for (const u of FELD_UMZUEGE) {
    const [vb, vf] = u.von.split('.'); const [nb, nf] = u.nach.split('.');
    if (vb !== sektorId || !Object.prototype.hasOwnProperty.call(sektorDaten, vf)) continue;
    const w = sektorDaten[vf];
    if (w === undefined || w === null || w === '' || (Array.isArray(w) && !w.length)) continue;
    if (_feldDef(vb, vf)) continue;                                 // hier noch definiert: das Feld zeigt sich selbst
    const ziel = _feldDef(nb, nf);
    const zielBereich = _sektorAusKatalog(nb);
    raus.push({ feld: vf, nachBereich: nb, label: (ziel && ziel.label) || vf, bereichLabel: (zielBereich && zielBereich.label) || nb,
      text: ziel ? feldWertText(ziel, w, { leer: '' }) : (typeof w === 'string' ? w : JSON.stringify(w)) });
  }
  return raus;
}
function umzugsResteHTML(sektorId, sektorDaten) {
  const reste = umzugsResteModell(sektorId, sektorDaten);
  if (!reste.length) return '';
  return '<div class="hinweis-box umzugs-reste" data-umzugs-reste="' + escapeHTML(sektorId) + '"><strong>' + escapeHTML(STRINGS.umzugsResteTitel) +
    '</strong><p>' + escapeHTML(STRINGS.umzugsResteHinweis) + '</p><dl>' +
    reste.map((r) => '<dt>' + escapeHTML(r.label) + '</dt><dd>' + escapeHTML(r.text) + ' <span class="umzugs-reste-ziel">' +
      escapeHTML(STRINGS.umzugsResteZiel.replace('{bereich}', r.bereichLabel)) + '</span></dd>').join('') +
    '</dl></div>';
}
