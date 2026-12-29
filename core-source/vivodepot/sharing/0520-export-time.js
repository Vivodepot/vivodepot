/* WHAT A PATIENT SUMMARY GETS (U2-ADR-146, addendum 2026-12-23). The kernel decides about release, the format file only writes. `opt` as every way out hands
   it over: `sensibel` (the person released the sensitive details), `anlass` (the record of an occasion: only its fields go out), `anker` (who exports for
   the person, U2-ADR-079), `sprache`, `jetzt`. Which fields, contacts and targets there are, say the modules; without one the detail stays out. */
function _exportTime(now) { return (now && typeof now.getTime === 'function' && !isNaN(now) ? now : new Date()).toISOString(); }
