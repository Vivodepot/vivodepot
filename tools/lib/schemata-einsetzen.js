'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   schemata-einsetzen.js — Studio und Aussteller bekommen ihre Schemata aus docs/template-generator/, nicht aus der Quelldatei
   ───────────────────────────────────────────────────────────────────────────────────────────────
   Quelle ist je Schema genau eine Datei. In vivodepot-studio.html und vivodepot-vc-issuer.html steht an ihrer Stelle eine leere
   Region; tools/lib/studio-fertigen.js und tools/lib/issuer-fertigen.js rufen diesen Schritt beim Bau auf und rechnen danach die
   CSP-Hashes nach. Die Datei wird wortgleich eingesetzt; so tragen beide Anwendungen denselben Vertrag, auch ohne Netz.

   Regeln:
   - Leer heißt { "not": {} }: Dieses Schema nimmt nichts an. Eine nicht gefertigte Datei weist jede Einreichung und jede Anfrage ab.
   - Fehlt zu einer leeren Region die Schemadatei oder ist sie kein Schema mit $id, bricht der Schritt ab, auch ohne `pflicht`.
   - Eine Datei ohne Region (ältere Fassung) oder mit gefüllter Region geht unverändert durch.
   - `ordner` ist der Schema-Ordner DESSELBEN Stands wie die Quelldatei; ohne Angabe der dieses Baums.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const SCHEMA_PFAD = 'docs/template-generator';   // relativ zur Wurzel eines Stands
const SCHEMA_ORDNER = path.join(__dirname, '..', '..', ...SCHEMA_PFAD.split('/'));
const SCHEMATA = Object.freeze([
  { konstante: 'SUBMISSION_SCHEMA', datei: 'submission-schema.json' },
  { konstante: 'ANFRAGE_SCHEMA', datei: 'anfrage-schema.json' },
].map((s) => Object.freeze(Object.assign(s, {
  begin: '/* ' + s.konstante + ':BEGIN — eingesetzt von tools/lib/schemata-einsetzen.js aus ' + SCHEMA_PFAD + '/' + s.datei + '; in der Quelldatei leer */',
  ende: '/* ' + s.konstante + ':END */',
  leer: 'const ' + s.konstante + ' = { "not": {} };',
}))));

function _spanne(text, s) {
  const a = text.indexOf(s.begin), e = text.indexOf(s.ende);
  return a < 0 || e < a ? null : [a + s.begin.length, e];
}
/** Die Schemata, deren Region in diesem Text leer steht. */
function leereSchemata(text) {
  return SCHEMATA.filter((s) => { const r = _spanne(text, s); return !!r && text.slice(...r).trim() === s.leer; });
}

/* Der Text der Schemadatei, wie er im Skriptblock steht: wortgleich; nur `</`, `<!--` und die Zeilentrenner, die JavaScript als
   Zeilenende liest, sind maskiert (in JSON stehen sie nur in Zeichenketten). */
function _schemaText(ordner, s) {
  const pfad = path.join(ordner, s.datei);
  if (!fs.existsSync(pfad)) throw new Error('schemata-einsetzen: ' + SCHEMA_PFAD + '/' + s.datei + ' fehlt im Stand — ohne sie nimmt die Anwendung nichts an.');
  const roh = fs.readFileSync(pfad, 'utf8').trim();
  let wert; try { wert = JSON.parse(roh); } catch (e) { throw new Error('schemata-einsetzen: ' + s.datei + ' ist kein JSON (' + e.message + ').'); }
  if (!wert || typeof wert !== 'object' || typeof wert.$id !== 'string' || !wert.properties) throw new Error('schemata-einsetzen: ' + s.datei + ' ist kein Schema mit $id und properties.');
  return roh.replace(/<(?=\/|!--)/g, '\\u003c').replace(/[\u2028\u2029]/g, (z) => '\\u' + z.charCodeAt(0).toString(16));
}

/**
 * Setzt die Schemadateien in die leeren Regionen. Die CSP rechnet der Aufrufer nach.
 * @param {string} text Quelltext von Studio oder Aussteller
 * @param {string} [ordner] Schema-Ordner des Stands, aus dem der Text stammt
 */
function schemataEinsetzen(text, ordner = SCHEMA_ORDNER) {
  let neu = text;
  for (const s of leereSchemata(text)) {
    const [a, e] = _spanne(neu, s);
    neu = neu.slice(0, a) + '\nconst ' + s.konstante + ' = ' + _schemaText(ordner, s) + ';\n' + neu.slice(e);
  }
  return neu;
}

module.exports = { schemataEinsetzen, leereSchemata, SCHEMATA, SCHEMA_ORDNER, SCHEMA_PFAD };
