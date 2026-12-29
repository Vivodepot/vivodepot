
// Zug 3: Vorschlag, KEIN Automatismus — kein vorausgefülltes Passwort, kein Weiterspringen ohne
// Zutun. Nutzt den vorhandenen Weg (flowKindSubDepotAnlegen), keinen zweiten. Wer ablehnt (das
// Abbrechen-Standardverhalten von ui.modal), wird nicht erneut gefragt; der Weg über die
// Kind-Zeile selbst (derselbe Knopf, den es heute schon gibt) bleibt jederzeit offen.
// „Drei Reste an der Listen- und Eintragsmechanik" (12.08.2026), Befund 1 — der
// Satz oben stand hier UND in U2-ADR-133 schon immer, wurde aber nie gebaut: kein Zustand
// hielt die Ablehnung fest, der Vorschlag kam bei jedem erneuten Lauf zurück. U2-ADR-133 nennt
// „wird nicht erneut gefragt" ohne Befristung — dauerhaft, wie hier umgesetzt.
// Die Produktentscheidung („Regel 2 und D7", 13.08.2026), damit endgültig, nicht mehr
// als Vorlage offen: eine wiederholte Frage wäre Bevormundung, wörtlich „das grenzt für mich an
// Bevormundung" — auch wenn ein mit zwei Jahren abgelehntes Sub-Depot mit vierzehn wieder
// passend wäre, fragt die App nicht erneut. Der Weg über die Kind-Zeile selbst (derselbe Knopf,
// den es heute schon gibt) bleibt jederzeit offen — wer für sein Kind ein Depot will, legt es
// an, ohne dass die App danach fragen müsste. `eintrag.subDepotAbgelehnt` lebt an der Kind-
// ZEILE (nicht an der Person) — dieselbe Granularität wie `art`/`vertretung_art` an dieser Zeile.
function _gebwizSubDepotVorschlagen(idx) {
  // Katalog, nicht Anzeige (16.09.2026): in Pro ruht people ohne Werte, und der Anzeige-Index kennt ihn nicht — das Anlegen eines Kindes schreibt, weckt den Bereich aber nicht in derselben Sitzung, und hier warf ein TypeError. Probe: tests/pro-ruhende-bereiche-werfen-nicht.test.js.
  const feld = ((_sektorAusKatalog(_BEREICH_ORTE.menschen) || {}).sektionen || []).flatMap(s => s.felder || []).find(f => f.id === _BEREICH_ORTE.kinder);
  if (!feld) return;
  const eintrag = _bereichOrtKinder()[idx];
  if (!eintrag || eintrag.subDepotAbgelehnt) return;
  const name = personName(eintrag.person, true) || STRINGS.dokumentErkanntTitel;
  ui.modal({
    titel: STRINGS.gebwizSubDepotVorschlagTitel,
    koerperHTML: '<p>' + escapeHTML(STRINGS.gebwizSubDepotVorschlagText.replace('{name}', name)) + '</p>',
    primaerLabel: STRINGS.gebwizSubDepotVorschlagJa,
    onPrimaer: (schliessen) => { schliessen(); flowKindSubDepotAnlegen(_BEREICH_ORTE.menschen, feld, idx); },
    onAbbrechen: () => _gebwizSubDepotAblehnen(idx),
  });
}
function _gebwizSubDepotAblehnen(idx) {
  const eintrag = _bereichOrtKinder()[idx];
  if (!eintrag) return;
  eintrag.subDepotAbgelehnt = true;
  markiereUngespeichert(1);
}
