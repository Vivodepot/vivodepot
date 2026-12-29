// Die Herkunft eines Messwerts (Datei, Gerät, App, Zeitpunkt des Imports) wird nur abgeschrieben; sie verleiht keinem Wert Vertrauen.
function _messwertHerkunft(h) {
  if (!h || typeof h !== 'object' || typeof h.importiert !== 'string' || !_MESSWERT_ZEIT.test(h.importiert)) return null;
  const hk = { importiert: h.importiert };
  for (const n of ['geraet', 'app']) if (typeof h[n] === 'string' && h[n]) hk[n] = h[n];
  if (h.datei && typeof h.datei === 'object') {
    const dt = {};
    if (typeof h.datei.name === 'string') dt.name = h.datei.name;
    if (typeof h.datei.sha256 === 'string' && /^[0-9a-f]{64}$/.test(h.datei.sha256)) dt.sha256 = h.datei.sha256;
    if (Object.keys(dt).length) hk.datei = dt;
  }
  return hk;
}
