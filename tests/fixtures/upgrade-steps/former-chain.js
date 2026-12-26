'use strict';
/* Puts the upgrade chain of an earlier kernel, with its module table, into a built product of today: everything else stays the same, so a difference
   in a result can only come from the chain. `former`: the text of the earlier vivodepot.html, `table`: the entries of its module altbestand-stufen. */
const PLACE = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n)/;
function cut(text, name) {
  const start = text.indexOf('\nfunction ' + name + '(');
  const end = text.indexOf('\n}\n', start);
  if (start < 0 || end < 0) throw new Error('not found: ' + name);
  return text.slice(start + 1, end + 3);
}
function withFormerChain(product, former, table) {
  let text = product;
  for (const name of ['depotNormalisieren', '_altbestandVollstaendig']) text = text.replace(cut(text, name), () => cut(former, name) + (name === 'depotNormalisieren' ? cut(former, '_formerInstrumentTypeKey') : ''));
  return text.replace(PLACE, (_, a, modules, c) => a + JSON.stringify(JSON.parse(modules).map((m) => (m.inhalt === 'altbestand-stufen' ? { ...m, eintraege: table } : m))) + c);
}
module.exports = { withFormerChain, PLACE };
