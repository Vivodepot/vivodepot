/* VOR_DEPOT_NACHLADEN:BEGIN */
function _vorDepotSkriptNachladen() {
  return new Promise((resolve) => {
    try {
      if (typeof document === 'undefined' || !document.createElement) { resolve(undefined); return; }
      if (typeof location !== 'undefined' && location && location.protocol === 'file:') { resolve(undefined); return; }
      const s = document.createElement('script');
      let erledigt = false;
      const fertig = () => {
        if (erledigt) return;
        erledigt = true;
        try { if (s.remove) s.remove(); } catch (_) {}
        try { resolve((typeof window !== 'undefined') ? window[VOR_DEPOT_KONFIGURATION_GLOBAL] : undefined); }
        catch (_) { resolve(undefined); }
      };
      s.src = VOR_DEPOT_KONFIGURATION_PFAD;
      s.onload = fertig;
      s.onerror = fertig;
      setTimeout(fertig, VOR_DEPOT_NACHLADEN_DECKEL_MS);
      (document.head || document.documentElement).appendChild(s);
    } catch (e) { resolve(undefined); }
  });
}
/* VOR_DEPOT_NACHLADEN:END */
