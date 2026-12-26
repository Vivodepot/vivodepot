'use strict';
/* Pod-Brücke — was die Standards um den Pod über Speicherort, Ordner und Zugriffsregeln sagen. Liest und baut nur Text, kein Netz.
   Standard: Web Access Control 1.0.0, Solid Community Group, Entwurf 12.05.2024 (https://solidproject.org/TR/wac)
   Standard: Solid WebID Profile 1.0.0, Solid Community Group, Entwurf 28.01.2026 (https://solid.github.io/webid-profile/)
   Standard: Linked Data Platform 1.0, W3C Recommendation 26.02.2015 (https://www.w3.org/TR/2015/REC-ldp-20150226/)

   DREI REGELN, mehr schreibt die Brücke nicht: `<#eigen>` für die Person selbst (lesen, schreiben, steuern), `<#stelle>` für genau eine
   WebID (nur lesen) und `<#link>` für jeden mit der Adresse (nur lesen). regelnGelten() nimmt nur Text aus genau diesen Zeilen an; die
   Außenablage fragt es vor jedem Schreiben (aussenablage.js). Die Adressen der Standards stehen fest hier, damit keine Konfiguration
   ändern kann, was angenommen wird. */

(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik();
  else wurzel.vdPodSpeicher = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  var MEDIENTYP = 'text/turtle';
  var LDP = 'http://www.w3.org/ns/ldp#';
  var LDP_ENTHAELT = [LDP + 'contains', 'ldp:contains', 'contains'];

  function iri(s) {
    var u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('webid-form');
    if (/[<>"{}|\\^`\s]/.test(u.href)) throw new Error('webid-form');
    return '<' + u.href + '>';
  }

  /* Speicherort aus dem WebID-Dokument (pim:storage); sonst der Ordner über /profile/. */
  function speicherOrt(profil, webid) {
    var m = profil.match(/(?:pim:storage|<http:\/\/www\.w3\.org\/ns\/pim\/space#storage>)\s+<([^>]+)>/);
    return m ? new URL(m[1], webid).href : new URL('../', webid.split('#')[0]).href;
  }

  /* Die Adresse der Regel einer Ressource aus ihrem Link-Kopf (rel="acl"), sonst die Ressource mit der Endung .acl. */
  function regelAdresse(linkKopf, adresse) {
    var m = String(linkKopf || '').match(/<([^>]+)>\s*;\s*rel="?acl"?/);
    return m ? new URL(m[1], adresse).href : adresse + '.acl';
  }

  /* o: { person, ziel, vererbt?, stelle?, link? }. Die Regel der Person steht immer darin, die für andere nur auf Verlangen. */
  function regeln(o) {
    var t = '@prefix acl: <http://www.w3.org/ns/auth/acl#>.\n@prefix foaf: <http://xmlns.com/foaf/0.1/>.\n' +
      '<#eigen> a acl:Authorization; acl:agent ' + iri(o.person) + '; acl:accessTo <' + o.ziel + '>;' +
      (o.vererbt ? ' acl:default <' + o.ziel + '>;' : '') + ' acl:mode acl:Read, acl:Write, acl:Control.\n';
    if (o.link) t += '<#link> a acl:Authorization; acl:agentClass foaf:Agent; acl:accessTo <' + o.ziel + '>; acl:mode acl:Read.\n';
    if (o.stelle) t += '<#stelle> a acl:Authorization; acl:agent ' + iri(o.stelle) + '; acl:accessTo <' + o.ziel + '>; acl:mode acl:Read.\n';
    return t;
  }

  var IRI = '<[^<>"{}|\\\\^`\\s]+>';
  var ZEILEN = [
    /^@prefix acl: <http:\/\/www\.w3\.org\/ns\/auth\/acl#>\.$/,
    /^@prefix foaf: <http:\/\/xmlns\.com\/foaf\/0\.1\/>\.$/,
    new RegExp('^<#eigen> a acl:Authorization; acl:agent ' + IRI + '; acl:accessTo ' + IRI + ';( acl:default ' + IRI + ';)? acl:mode acl:Read, acl:Write, acl:Control\\.$'),
    new RegExp('^<#link> a acl:Authorization; acl:agentClass foaf:Agent; acl:accessTo ' + IRI + '; acl:mode acl:Read\\.$'),
    new RegExp('^<#stelle> a acl:Authorization; acl:agent ' + IRI + '; acl:accessTo ' + IRI + '; acl:mode acl:Read\\.$'),
  ];
  function regelnGelten(text) {
    if (typeof text !== 'string' || !text) return false;
    var zeilen = text.split('\n').filter(function (z) { return z !== ''; });
    return zeilen.length > 0 && zeilen.every(function (z) { return ZEILEN.some(function (re) { return re.test(z); }); });
  }

  /* Die Kinder genau dieses Containers (Subjekt der Ordner, Prädikat ldp:contains), die `gilt` annimmt; höchstens `deckel`. */
  function kinder(liste, ordner, gilt, deckel) {
    var aus = [];
    [].concat(liste && liste['@graph'] ? liste['@graph'] : liste).forEach(function (k) {
      if (!k || typeof k !== 'object' || typeof k['@id'] !== 'string') return;
      var id; try { id = new URL(k['@id'], ordner).href; } catch (_) { return; }
      if (id !== ordner) return;
      LDP_ENTHAELT.forEach(function (p) {
        [].concat(k[p] || []).forEach(function (c) {
          var roh = c && typeof c === 'object' ? c['@id'] : c;
          if (typeof roh !== 'string' || aus.length >= deckel) return;
          var a; try { a = new URL(roh, ordner).href; } catch (_) { return; }
          if (gilt(a) && aus.indexOf(a) < 0) aus.push(a);
        });
      });
    });
    return aus;
  }

  return { iri: iri, speicherOrt: speicherOrt, regelAdresse: regelAdresse, regeln: regeln, regelnGelten: regelnGelten, kinder: kinder, MEDIENTYP: MEDIENTYP };
});
