'use strict';
/* Befristete Brücke zum Gateway-Nachzug der Region AB_WERK_FORMATMODUL_QUELLEN (07.12.2026, U2-ADR-530; Muster der Brücke zur
   Rechtsraum-Textsatz-Region vom 04.12.2026, entfernt mit 42036f3fd).
   Der gepinnte Abschnitt von produktTextErzeugen kennt seit dem Geräte-Wagen die Region AB_WERK_FORMATMODUL_QUELLEN (modulTyp format,
   Listentyp). Die Kopie im Download-Gateway zieht sie nach (NACHZUG_REGIONEN), darf aber erst landen, wenn der Kanon das Original
   trägt: der pre-push des Gateways weist eine Kopie vor dem Original ab. Bis dahin trägt Gateway-main GENAU den Abschnitt davor,
   erkannt an seiner Prüfsumme, dem früheren Pin. Nur dieser eine Zustand ist überbrückt; jede andere Abweichung bleibt rot. Und nur
   bis zur FRIST: danach ist die Brücke von selbst rot. Ist das Gateway nachgezogen, ist die Brücke tot: dann verlangt die Cross-Repo-
   Probe, diese Datei zu entfernen. Eigentümer der Brücke: der Strang Geräte-Import; Eigentümer des Nachzugs: das Gateway.
   Befund KERN-GATEWAY-FORMATMODUL-QUELLEN. */
const { codePruefsumme } = require('./produkt-text-erzeugen-pruefsumme.js');

const ABSCHNITT_VOR_FORMATMODUL_QUELLEN = 'bed3ed95b3bbbd0bd5170ff282606bc00fa8ca3d5f5daefde5972fd9fe358cef';
const NACHZUG_REGIONEN = Object.freeze(['AB_WERK_FORMATMODUL_QUELLEN']);
const FRIST = '2026-12-10';

function brueckenZustand({ eigen, gateway, abschnittVor = ABSCHNITT_VOR_FORMATMODUL_QUELLEN, heute = new Date().toISOString().slice(0, 10), frist = FRIST }) {
  if (gateway === null || gateway === undefined) return 'ungemessen';
  if (gateway === eigen) return 'gleich';
  if (codePruefsumme(gateway) === abschnittVor) return heute <= frist ? 'bruecke' : 'abgelaufen';
  return 'abweichung';
}

module.exports = { brueckenZustand, ABSCHNITT_VOR_FORMATMODUL_QUELLEN, NACHZUG_REGIONEN, FRIST };
