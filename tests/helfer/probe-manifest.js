'use strict';
/* Probe-Manifest (21.12.2026, E1′ mit eingefrorener Fingerabdruck-Liste) — KEIN ECHTES SCHLÜSSELMATERIAL.
   Seit die Liste REZEPT_FINGERABDRUECKE im Kern eingefroren ist, gilt eine Modul-Fassung von heute ab Werk nur über ein gezeichnetes
   Release-Manifest im eigenen Platz der Datei. Ein Probe-Produkt ist nicht gezeichnet, sein Platz ist leer. Eine Probe, die ein Modul
   „ab Werk“ braucht, geht darum denselben Weg wie das ausgelieferte Produkt: ein Testanker und eine Test-Ausgabestelle
   (tests/helfer/release-manifest-test.js, je Aufruf frisch) zeichnen ein Manifest über genau die Module, die die Probe nutzt. Kern und
   Lese-App bekommen Anker und Platz nur über opts (`ankerJwk`, `releaseManifestPlatz`), wie jede Test-Injektion; ausgeliefert wird
   davon nichts (Probe [Probe-Manifest·Zuschnitt]). Die Fingerabdrücke rechnet die geladene
   Anwendung selbst (`_modulRezeptFingerabdruck`), nicht ein Werkzeug von außen. */
const { testManifest } = require('./release-manifest-test.js');

/* Die Module eines Depots, die ab Werk sein können: jedes Fach mit Modulen und jedes Fach der Mitschrift. */
function depotModule(d) {
  const raus = [];
  for (const [k, v] of Object.entries(d || {})) {
    if (k === 'abWerkMitschrift' && v && typeof v === 'object') {
      for (const w of Object.values(v)) for (const m of (Array.isArray(w) ? w : [w])) if (m && typeof m === 'object') raus.push(m);
    } else if (Array.isArray(v)) {
      for (const m of v) if (m && typeof m === 'object' && !Array.isArray(m) && (typeof m.modulTyp === 'string' || /Module$/.test(k))) raus.push(m);
    }
  }
  return raus;
}

/* opts für Kern und Lese-App: { ankerJwk, releaseManifestPlatz } über die Fingerabdrücke von `module`, gerechnet von `V`. */
async function probeManifestOpts(V, module) {
  const fps = new Set();
  for (const m of module) fps.add(await V._modulRezeptFingerabdruck(m));
  const t = await testManifest({ module: [...fps].sort() });
  return Object.freeze({ ankerJwk: t.ankerJwk, releaseManifestPlatz: Object.freeze({ manifestJws: t.manifestJws, zertifikatJws: t.zertifikatJws }) });
}

/* Die Lese-App im Browser auf dem Weg des ausgelieferten Produkts: Eine Kopie der gefertigten Datei trägt ein gezeichnetes Manifest über
   genau die Module dieses Depots im eigenen Platz. Gezeichnet ist es unter dem Testanker (oben); nur diese Kopie führt ihn anstelle des
   echten, die Prüfung selbst ist die der Datei. Jedes andere Modul bleibt fremd. Rückgabe: file://-Adresse der Kopie. */
async function leseUrlNachAuslieferung(depot) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { V } = require('../load-lesen.js').ladeLesen();
  const o = await probeManifestOpts(V, depotModule(depot));
  let text = fs.readFileSync(require('../../tools/lib/lese-fertigen.js').leseGefertigtPfad(), 'utf8');
  const setzen = (alt, neu) => {
    if (text.split(alt).length !== 2) throw new Error('leseUrlNachAuslieferung: steht nicht genau einmal: ' + alt);
    text = text.replace(alt, () => neu);
  };
  const platz = '<script type="application/json" id="vd-release-manifest">';
  setzen(platz + '</script>', platz + JSON.stringify(o.releaseManifestPlatz) + '</script>');
  setzen("alg: 'EdDSA', jwk: TRUST_AUTHORITY_PUBLIC_JWK,", "alg: 'EdDSA', jwk: Object.freeze(" + JSON.stringify(o.ankerJwk) + '),');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-nach-auslieferung-'));
  process.on('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
  const ziel = path.join(ordner, 'vivodepot-lesen.html');
  fs.writeFileSync(ziel, require('../../tools/lib/csp-nach-bau.js').cspNachBau(text));
  return 'file://' + ziel;
}

module.exports = { probeManifestOpts, depotModule, leseUrlNachAuslieferung };
