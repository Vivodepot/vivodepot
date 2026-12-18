'use strict';
/* E2E: ein Modul so einlassen, wie die Anwendung es seit „Einlass nur signiert“ (U2-ADR-145 und U2-ADR-499, Nachträge
   29.11.2026) allein annimmt: als Bündel mit Zertifikat, Modulsignatur und dem Vermerk der Signierstelle.

   Das Bündel baut derselbe Helfer wie in den Einheitsproben (tests/helfer/modul-signiert-einlassen.js), mit Wegwerf-Schlüsseln
   im Arbeitsspeicher dieses Prozesses; kein Schlüssel steht in einer Datei. Der Test-Anker und die Kennung der
   Proben-Signierstelle reisen nur über die opts von `modulEinlassenGeprueft` an den Kern. Die ausgelieferte Anwendung kennt
   beides nicht: über den Dateiwähler weist sie dasselbe Bündel ab. Darum läuft der Einlass hier über den geprüften Weg im
   offenen Depot und danach über `_moduleEinlassWirken`, den Schritt, den der Dateiwähler nach dem Einlass selbst geht.

   Nach dem Öffnen einer gesicherten Datei prüft der Kern jeden Modul-Beleg erneut. Ein mit diesem Helfer eingelassenes Modul
   wirkt dann nur, wenn auch das Öffnen den Test-Anker kennt: `depotLaden(umschlag, pw, probeOpts())`. */
const { ladeKern } = require('../load-kern.js');
const H = require('../helfer/modul-signiert-einlassen.js');

let _V = null;
const kern = () => (_V || (_V = ladeKern().V));

/* { text, opts, bundle } für ein Modul; `wahl` wie bei signiertesBuendel (stufe, anbieterId, ohneSignierstelle, jetzt). */
function signiertesBuendel(modul, wahl) {
  return H.signiertesBuendel(kern(), modul, wahl);
}

/* Für Proben, die ihr Bündel selbst bauen (eigener Test-Anker): hängt den Vermerk der Proben-Signierstelle an. Die opts
   der Probe brauchen dazu `signierstelleKennungen` und `ankerSatz` aus SIGNIERSTELLE_OPTS. */
function vermerkAnhaengen(bundle, ankerPrivJwk, wahl) {
  return H.vermerkAnhaengen(kern(), bundle, ankerPrivJwk, wahl);
}

/* Lässt ein oder mehrere Module in das gerade offene Depot ein (ohne Ziel, wie der Dateiwähler: im Sub-Kontext das Sub-Depot)
   und wirkt wie der Dateiwähler. → je Modul { angenommen, grund, typ }. */
async function signiertEinlassen(page, module, wahl) {
  const liste = Array.isArray(module) ? module : [module];
  const w = wahl || {};
  const ergebnisse = [];
  for (const m of liste) {
    const b = await signiertesBuendel(m, w);
    ergebnisse.push(await page.evaluate(async ({ text, opts }) => {
      const V = window.__vdOeffentlich;
      const r = await V.modulEinlassenGeprueft(text, undefined, opts);
      V._moduleEinlassWirken(r);
      return { angenommen: !!r.angenommen, grund: r.grund || null, typ: r.typ || null };
    }, { text: b.text, opts: b.opts }));
  }
  return Array.isArray(module) ? ergebnisse : ergebnisse[0];
}

/* Die opts für den Ladeweg (depotLaden(umschlag, pw, opts)): derselbe Test-Anker wie beim Einlass. */
function probeOpts(wahl) {
  return H.probeOpts(wahl);
}

module.exports = { signiertesBuendel, vermerkAnhaengen, signiertEinlassen, probeOpts, SIGNIERSTELLE_OPTS: H.SIGNIERSTELLE_OPTS };
