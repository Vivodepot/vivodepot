'use strict';
/* Das Register des Studios (tools/lib/studio-register.js) in einer Kopie der Quelle, für Proben, die einen Bereich, ein Feld oder eine
   Sprache darin ändern. Die gefüllte Region lässt der Fertigungsschritt stehen; Schemata und Module setzt er danach wie sonst ein. */
const SR = require('../../tools/lib/studio-register.js');

/** Die Quelle mit dem Register dieses Baums; `aendern(register)` darf es vorher ändern oder ein neues zurückgeben. */
function mitRegister(html, aendern) {
  const register = JSON.parse(JSON.stringify(SR.registerLesen()));
  return SR.registerSetzen(html, (aendern && aendern(register)) || register);
}
/** Die Region allein als Text (für Bereiche des Studios, die eine Probe für sich ausführt). */
function registerRegion() { return SR.registerSetzen(SR.BEGIN + '\n' + SR.LEER + '\n' + SR.ENDE, SR.registerLesen()) + '\n'; }

module.exports = { mitRegister, registerRegion };
