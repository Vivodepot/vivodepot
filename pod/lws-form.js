'use strict';
/* Pod-Brücke — welche Form ein Access Grant haben muss, damit er das Gerät verlässt. Gebaut wird er in lws.js; hier wird nur geprüft, ohne
   Konfiguration, damit keine ändern kann, was angenommen wird. Die Außenablage fragt es vor jedem Schreiben (aussenablage.js).
   Standard: Linked Web Storage Protocol 1.0, W3C Working Draft 15.10.2026 (https://www.w3.org/TR/2026/WD-lws10-core-20261015/) */

(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik();
  else wurzel.vdPodLwsForm = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  var GRANT_FELDER = ['@context', 'type', 'storage', 'access', 'inbox'];
  var POLICY_FELDER = ['type', 'action', 'assignee', 'target', 'constraint'];
  var CONSTRAINT_FELDER = ['leftOperand', 'operator', 'rightOperand'];

  function nurFelder(o, erlaubt) {
    return !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(function (k) { return erlaubt.indexOf(k) >= 0; });
  }
  function https(s) {
    if (typeof s !== 'string' || /[\s<>"]/.test(s)) return false;
    try { var u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password && !u.hash; } catch (_) { return false; }
  }
  /* Ein Zweck ist eine Kennung aus einem Vokabular, keine Adresse zum Abrufen. Solche Kennungen tragen oft ein Fragment
     (https://w3id.org/dpv#ServiceProvision). Darum ist hier ein Fragment erlaubt, aber nur als Bezeichner, nicht als freier Text
     (Befund POD-ABLAGE-MIT-ZWECK-SCHEITERT). Sonst gilt dasselbe wie für eine Adresse. */
  function zweckIri(s) {
    if (typeof s !== 'string' || /[\s<>"]/.test(s)) return false;
    var i = s.indexOf('#');
    if (i < 0) return https(s);
    return /^#[A-Za-z0-9._~-]{1,128}$/.test(s.slice(i)) && https(s.slice(0, i));
  }

  function grantGilt(g) {
    if (!nurFelder(g, GRANT_FELDER) || !Array.isArray(g.access) || !g.access.length) return false;
    if (g.inbox !== undefined && !https(g.inbox)) return false;
    return g.access.every(function (p) {
      if (!nurFelder(p, POLICY_FELDER)) return false;
      if (p.constraint === undefined) return true;
      return Array.isArray(p.constraint) && p.constraint.every(function (c) {
        if (!nurFelder(c, CONSTRAINT_FELDER)) return false;
        if (c.leftOperand === 'dateTime') return c.operator === 'lteq' && typeof c.rightOperand === 'string' && !isNaN(Date.parse(c.rightOperand));
        if (c.leftOperand === 'purpose') return c.operator === 'eq' && zweckIri(c.rightOperand);
        return false;
      });
    });
  }

  return { grantGilt: grantGilt, nurFelder: nurFelder, https: https };
});
