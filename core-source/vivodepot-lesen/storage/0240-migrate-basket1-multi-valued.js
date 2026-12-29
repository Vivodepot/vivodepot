function _korb1MehrwertigMigrieren(d) {
  if (!d || typeof d !== 'object' || !d.sektoren || typeof d.sektoren !== 'object') return d;
  for (const g of _KORB1_GRUPPEN) {
    const sd = d.sektoren[g.sektor];
    if (!sd || typeof sd !== 'object') continue;
    if (g.neu in sd) continue;                    // schon migriert ODER nativ mit neuer Struktur angelegt
    const eintrag = { system: '' };
    let hatWert = false;
    for (const [unterfeld, altId] of Object.entries(g.alt)) {
      const roh = sd[altId];
      if (roh !== undefined && roh !== null && roh !== '') { eintrag[unterfeld] = roh; hatWert = true; }
      if (altId in sd) delete sd[altId];
    }
    if (hatWert) sd[g.neu] = [eintrag];
  }
  return d;
}
