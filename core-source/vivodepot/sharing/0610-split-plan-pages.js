/* Verteilt die Einträge der Liste `seiten.liste` des Baums auf Seiten: je Seite höchstens `zeilen` Zeilen (nach Gewicht) und höchstens
   `zeichenJeTraeger` Zeichen im XML der Seite. Gemessen wird mit dem breitesten Wert der Seitenattribute, damit das Setzen danach nichts
   sprengt. Ein Eintrag, der allein nicht auf eine Seite passt, oder mehr Seiten als `seitenHoechstens`: keine Seiten, sondern ein Grund mit
   dem Eintrag (nie der Wert). Bei mehr als einer Seite trägt die Wurzel je Seite Nummer und Zahl. REIN: der Baum bleibt unverändert. */
function planSeitenAufteilen(kanal, baum) {
  const s = kanal && kanal.seiten;
  if (!s) return { ok: true, seiten: [baum] };
  const wurzel = Object.keys(baum || {})[0];
  if (!wurzel || s.liste[0] !== wurzel) return { ok: false, grund: 'seiten-liste' };
  const eltern = (b) => { let o = b; for (const t of s.liste.slice(0, -1)) { if (!o || typeof o !== 'object') return null; o = o[t]; } return o; };
  const blatt = s.liste[s.liste.length - 1];
  const halter = eltern(baum);
  const eintraege = (halter && Array.isArray(halter[blatt])) ? halter[blatt] : [];
  const breit = String(_PLAN_SEITEN_HOECHSTENS);
  // Der Baum ohne die Liste wird einmal kopiert; je Messung kommt nur die Gruppe dazu (Auflage Krypto A1: nie der ganze Baum je Eintrag).
  const gerippe = JSON.parse(JSON.stringify(baum));
  eltern(gerippe)[blatt] = [];
  const gerippeText = JSON.stringify(gerippe);
  const seite = (teil, a, z) => {
    const b = JSON.parse(gerippeText);
    const h = eltern(b);
    h[blatt] = JSON.parse(JSON.stringify(teil));
    if (z > 1) { b[wurzel]['@' + s.attrSeite] = String(a); b[wurzel]['@' + s.attrSeiten] = String(z); }
    return b;
  };
  const laenge = (teil) => { const x = planXmlOhneProlog(seite(teil, breit, breit)); return x === null ? Infinity : Array.from(x).length; };
  const gruppen = [];
  let jetzt = [], zeilen = 0;
  for (let i = 0; i < eintraege.length; i++) {
    const e = eintraege[i], g = _planGewicht(e, s.gewicht);
    if (g > s.zeilen || laenge([e]) > s.zeichenJeTraeger) return { ok: false, grund: 'seite-eintrag-zu-gross', eintrag: i + 1 };
    if (jetzt.length && (zeilen + g > s.zeilen || laenge(jetzt.concat([e])) > s.zeichenJeTraeger)) {
      gruppen.push(jetzt); jetzt = []; zeilen = 0;
      if (gruppen.length >= s.seitenHoechstens) return { ok: false, grund: 'zu-viele-seiten' };   // eine weitere Seite fängt an: Abbruch sofort
    }
    jetzt.push(e); zeilen += g;
  }
  if (jetzt.length || !gruppen.length) gruppen.push(jetzt);
  if (gruppen.length > s.seitenHoechstens) return { ok: false, grund: 'zu-viele-seiten' };
  return { ok: true, seiten: gruppen.map((t, i) => seite(t, i + 1, gruppen.length)) };
}
