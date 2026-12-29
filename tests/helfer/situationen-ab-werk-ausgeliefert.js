'use strict';
/* Nur für Proben. Die Situationen-Quelle ab Werk (buergermodul-situationen-ab-werk (intern)) trägt seit dem 29.11.2026 den
   Wortlaut aus Texte sachlich. Ausgeliefert war bis dahin der frühere Wortlaut; eine Datei aus dieser Zeit trägt ihn in ihrer
   Mitschrift, und der Kern erkennt sie über den Fingerabdruck der früheren Fassung. Proben, die ein früheres Produkt bauen, setzen
   darum diese Zeilen zurück: je Paar die Zeile von heute und die ausgelieferte. */
/* Rechtstexte (22.12.2026): die Hinweise zur Ausschlagungsfrist, zu den Heimkosten, zur Vaterschaft und zur Vorsorge ab 18 sind berichtigt; ausgeliefert waren die früheren
   Sätze. Der Wortlaut kommt über die Kennung aus den Paaren für „Texte sachlich“; ohne die Paare der Vorlagen bleibt die Liste leer. */
const RECHTSTEXT_ZEILEN = Object.freeze(['situation:erbfall.erb_schulden_kenntnis.hint', 'situation:pflegeheim.ph_kosten.hint',
  'situation:geburt.geburt_vaterschaft.hint', 'situation:volljaehrig.vj_vorsorge.hint']
  .map((k) => require('./texte-sachlich-heben.js').PAARE.schluessel.de[k]).filter(Boolean)
  .map(([frueher, heute]) => Object.freeze([heute, frueher].map((s) => '"hint": ' + JSON.stringify(s)))));
const LABEL_ZEILEN = Object.freeze([
  ...RECHTSTEXT_ZEILEN,
  ["\"titel\": \"Ohne besonderen Anlass\"",
   "\"titel\": \"Einfach so — weil es Zeit wird\""],
  ["\"titel\": \"Persönliche Angaben\"",
   "\"titel\": \"Wer Sie sind\""],
  ["\"titel\": \"Zu regelnde Punkte\"",
   "\"titel\": \"Was geregelt sein sollte\""],
  ["\"titel\": \"Ablageort der Originale\"",
   "\"titel\": \"Wo die Originale liegen\""],
  ["\"label\": \"Zu informierende Personen\"",
   "\"label\": \"Wer ist zu informieren\""],
  ["\"label\": \"Ehevertrag vorhanden\"",
   "\"label\": \"Ehevertrag vorhanden?\""],
  ["\"label\": \"Mitzunehmende Gegenstände\"",
   "\"label\": \"Was mitkommt\""]
]);
const HINWEIS_ZEILE = Object.freeze(["\"hint\": \"Sie führen selbst ein Sub-Depot, das jetzt an eine bevollmächtigte Person gehen soll? Dann gibt es in „Sub-Depots“ zwei Wege mit unterschiedlicher Folge. „Verschlüsselte Datei exportieren“ erstellt eine Kopie. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen, aus der Verwaltung entfernen“ mit der Wahl „Abgeben“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder aufnehmen.\"",
  "\"hint\": \"Sie führen selbst ein Sub-Depot, das jetzt an eine bevollmächtigte Person gehen soll? Dann gibt es in „Sub-Depots“ zwei Wege mit unterschiedlicher Folge. „Verschlüsselte Datei exportieren“ gibt eine Kopie heraus. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen — aus meiner Verwaltung entfernen“ mit der Wahl „Ich gebe es ab.“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder aufnehmen.\""]);
/* Suchwörter aus dem Sprachmodul (05.12.2026, Launch-Liste Z. 906): die Situationen tragen keine `suchbegriffe` mehr; die Wörter
   stehen im Textsatz (suche:alltag.<id>). Ausgeliefert trugen Notar und Erbfall sie im Template, der Arzttermin nicht (seine kamen
   am 02.12.2026 dazu und gingen mit diesem Umzug ins Sprachmodul). Die Paare fügen Schlüssel hinzu, keinen Text, darum stehen sie
   nicht in WERTE. Der Anker ist je Situation das Ende ihres `anlass`-Blocks. */
const SUCHBEGRIFFE_ZEILEN = Object.freeze([
  ['"position": 3\n      },\n      "bloecke": [',
    '"position": 3\n      },\n      "suchbegriffe": [\n        "Testament"\n      ],\n      "bloecke": ['],
  ['"position": 13\n      },\n      "bloecke": [',
    '"position": 13\n      },\n      "suchbegriffe": [\n        "Erbe",\n        "Nachlass"\n      ],\n      "bloecke": [']
].map(Object.freeze));
/* Importieren/Exportieren (13.12.2026): die Einführung der Volljährigkeit sagt „exportieren“ statt „geben … heraus“. */
const VOLLJAEHRIG_ZEILE = Object.freeze(["\"einfuehrung\": \"Mit 18 oder beim ersten eigenen Zuhause regeln Sie vieles zum ersten Mal selbst. Hier sammeln Sie, was ansteht und wo die Unterlagen liegen. Das Kind kann sein eigenes Depot mit der Volljährigkeit selbst mitnehmen. Dazu exportieren die Eltern die verschlüsselte Datei und geben sie weiter. Das Kind öffnet sie über „Schon ein Depot? Datei öffnen“ und legt in den Einstellungen ein eigenes Passwort fest. Die Eltern müssen dabei nicht mehr mithelfen. Die Kopie bei den Eltern lässt sich weiter mit dem alten Passwort öffnen. Das Mitnehmen macht diese Kopie nicht unbrauchbar.\"",
  "\"einfuehrung\": \"Mit 18 oder beim ersten eigenen Zuhause regeln Sie vieles zum ersten Mal selbst. Hier sammeln Sie, was ansteht und wo die Unterlagen liegen. Das Kind kann sein eigenes Depot mit der Volljährigkeit selbst mitnehmen. Dazu geben die Eltern die verschlüsselte Datei heraus. Das Kind öffnet sie über „Schon ein Depot? Datei öffnen“ und legt in den Einstellungen ein eigenes Passwort fest. Die Eltern müssen dabei nicht mehr mithelfen. Die Kopie bei den Eltern lässt sich weiter mit dem alten Passwort öffnen. Das Mitnehmen macht diese Kopie nicht unbrauchbar.\""]);
/* „Institution“ statt „Stelle“ (26.12.2026): der Hinweis zur Rente im Todesfall. */
const RENTE_ZEILE = Object.freeze(["Informieren Sie deshalb bald die Institutionen, die die Rente zahlen.", "Informieren Sie deshalb bald die Stellen, die die Rente zahlen."]
  .map((satz) => "\"hint\": \"Rente, die nach dem Sterbemonat noch gezahlt wird, wird oft zurückgefordert. " + satz + "\""));
/* Register der Urkunden (22.12.2026): der Hinweis zur notariellen Urkunde nennt je Urkunde ihr Register. Der Wortlaut kommt über die
   Kennung aus den Paaren für „Texte sachlich“; ohne die Paare der Vorlagen bleibt die Liste leer. */
const NOTAR_PAAR = require('./texte-sachlich-heben.js').PAARE.schluessel.de['situation:notar.notar_urkunde.hint'];
const NOTAR_ZEILEN = Object.freeze(NOTAR_PAAR ? [Object.freeze([NOTAR_PAAR[1], NOTAR_PAAR[0]].map((s) => '"hint": ' + JSON.stringify(s)))] : []);
/* Kürzere Texte (27.12.2026, Freigabe 25.12.2026): je Paar die Stelle von heute und die davor, alle zusammen ergeben genau die Quelle vor der
   Kürzung. Sie gehen zuerst zurück, danach greifen die Paare der früheren Pflege. Wo derselbe Satz mehrfach steht, trägt das Paar die Beschriftung davor. */
const KUERZER_ZEILEN = Object.freeze([
  ["\"einfuehrung\": \"Für das Kind können Sie ein eigenes, getrennt verschlüsseltes Depot anlegen: unter „Meine Menschen“ bei den Kindern, sobald das Kind eingetragen ist.\",",
    "\"einfuehrung\": \"Was rund um die Geburt zu regeln ist — und wo die Unterlagen hingehören. Für das Kind lässt sich ein eigenes, getrennt verschlüsseltes Depot anlegen — der Knopf dafür sitzt im Bereich „Meine Menschen“ bei der Kinder-Liste, sobald das Kind dort eingetragen ist.\","],
  ["\"label\": \"Krankenversicherung des Kindes — frühere Angabe\",\n                \"hint\": \"Aus einer früheren Fassung übernommen.\"",
    "\"label\": \"Krankenversicherung des Kindes — frühere Angabe\",\n                \"hint\": \"Automatisch übernommen, weil die alte Angabe keinem Katalogwert eindeutig entsprach.\""],
  ["\"einfuehrung\": \"Mit der Volljährigkeit kann das Kind sein Depot übernehmen: Die Eltern exportieren die verschlüsselte Datei und geben sie weiter. Das Kind öffnet sie über „Schon ein Depot? Datei öffnen“ und legt in den Einstellungen ein eigenes Passwort fest. Die Kopie bei den Eltern bleibt mit dem alten Passwort lesbar.\",",
    "\"einfuehrung\": \"Mit 18 oder beim ersten eigenen Zuhause regeln Sie vieles zum ersten Mal selbst. Hier sammeln Sie, was ansteht und wo die Unterlagen liegen. Das Kind kann sein eigenes Depot mit der Volljährigkeit selbst mitnehmen. Dazu exportieren die Eltern die verschlüsselte Datei und geben sie weiter. Das Kind öffnet sie über „Schon ein Depot? Datei öffnen“ und legt in den Einstellungen ein eigenes Passwort fest. Die Eltern müssen dabei nicht mehr mithelfen. Die Kopie bei den Eltern lässt sich weiter mit dem alten Passwort öffnen. Das Mitnehmen macht diese Kopie nicht unbrauchbar.\","],
  ["\"label\": \"Krankenversicherung — frühere Angabe\",\n                \"hint\": \"Aus einer früheren Fassung übernommen.\"",
    "\"label\": \"Krankenversicherung — frühere Angabe\",\n                \"hint\": \"Automatisch übernommen, weil die alte Angabe keinem Katalogwert eindeutig entsprach.\""],
  ["\"einfuehrung\": \"Hauskauf und Heirat: was bei Notar, Standesamt und Bank zu regeln ist.\",",
    "\"einfuehrung\": \"Zwei große Schritte, die oft zusammenfallen — ein eigenes Zuhause und eine Heirat. Hier sammeln Sie, was beim Notar, beim Standesamt und bei der Bank zu regeln ist.\","],
  ["\"hint\": \"Aus einer früheren Fassung übernommen. Einen Namen tragen Sie unter Identität bei „Frühere Namen“ ein.\"",
    "\"hint\": \"Automatisch übernommen aus einem entfallenen Feld. Die aktuelle Namenswahl steht jetzt unter Identität (oben gezogen). Steht hier ein tatsächlicher Name, gehört er unter Identität in die Liste „Frühere Namen“ — dieses Feld ist ein Verweis, kein zweiter Namens-Ort.\""],
  ["\"hint\": \"Aus einer früheren Fassung übernommen. Den Güterstand tragen Sie unter Identität ein.\"",
    "\"hint\": \"Automatisch übernommen. Nennt die alte Angabe einen Güterstand: er steht bereits im Bereich Identität — dorthin wird verwiesen, nicht kopiert.\""],
  ["\"einfuehrung\": \"Termin bei Notar oder Bank: vorhandene Angaben, Unterlagen zum Mitnehmen, offene Punkte.\",",
    "\"einfuehrung\": \"Ein Termin beim Notar oder bei der Bank steht an — für eine Vollmacht, ein Testament oder den Zugang zu Ihren Konten. Hier sehen Sie, was schon hinterlegt ist, und sammeln, was Sie mitnehmen und regeln müssen.\","],
  ["\"einfuehrung\": \"Ihre Fragen, Unterlagen, Medikamente, Diagnosen und Versicherung.\",",
    "\"einfuehrung\": \"Vor dem Termin alles beisammen: was Sie fragen wollen, was Sie mitnehmen — und was schon hinterlegt ist: Medikamente, Diagnosen, Versicherung.\","],
  ["\"label\": \"Begleitung\",\n                \"beispiel\": \"Tochter Anna kommt mit\"",
    "\"label\": \"Begleitung\",\n                \"hint\": \"Eine Begleitperson hilft, sich an alles zu erinnern — gerade bei wichtigen Gesprächen.\",\n                \"beispiel\": \"Tochter Anna kommt mit\""],
  ["\"einfuehrung\": \"Die wichtigsten Punkte aus allen Bereichen.\",",
    "\"einfuehrung\": \"Kein besonderer Anlass — einfach, weil es Zeit wird. Das Wichtigste auf einen Blick; fangen Sie an, wo Sie möchten — jede Zeile bringt Sie in den passenden Bereich.\","],
  ["\"einfuehrung\": \"Was die Klinik wissen muss und was vorher zu regeln ist: Tasche, Zuhause, Ansprechpartner.\",",
    "\"einfuehrung\": \"Ein Klinik-Aufenthalt steht an. Hier liegt beisammen, was die Klinik wissen muss — und was Sie regeln, bevor Sie gehen: Tasche, Zuhause, Ansprechpartner.\","],
  ["\"einfuehrung\": \"Was Pflegeheim und Pflegekasse brauchen: Vertrag, Kosten, bisherige Wohnung.\",",
    "\"einfuehrung\": \"Der Einzug ins Pflegeheim ist ein großer Schritt. Hier liegt beisammen, was die Einrichtung und die Pflegekasse brauchen — und was rund um den Umzug zu regeln ist: Vertrag, Kosten, die alte Wohnung.\","],
  ["\"einfuehrung\": \"Für Ihre Angehörigen: Entscheidungen, Ablageorte, laufende Verträge, zu informierende Personen.\",",
    "\"einfuehrung\": \"Im Erbfall müssen Angehörige vieles zugleich regeln — und finden oft nicht, was sie brauchen. Hier legen Sie es ihnen geordnet hin: was schon entschieden ist, wo die Papiere liegen, welche Verträge enden und wen man informieren muss.\","],
  ["\"label\": \"Erbschein — frühere Angabe\",\n                \"hint\": \"Aus einer früheren Fassung übernommen.\"",
    "\"label\": \"Erbschein — frühere Angabe\",\n                \"hint\": \"Automatisch übernommen, weil die alte Angabe keinem Katalogwert eindeutig entsprach.\""],
  ["\"einfuehrung\": \"Depot einer verstorbenen Person übernehmen: Unterlagen, Zugang zu den Daten, Rechtliches.\",",
    "\"einfuehrung\": \"Nach einem Todesfall müssen Sie oft ein Depot übernehmen, das eine andere Person angelegt hat. Hier finden Sie die nötigen Schritte geordnet — was zu besorgen ist, wie Sie an die Daten kommen und was rechtlich zu beachten ist.\","],
  ["\"hint\": \"Ein Sub-Depot erhalten Sie als verschlüsselte Datei. Fügen Sie es so hinzu: In der Seitenleiste „Sub-Depots“ öffnen und „Depot-Datei hinzufügen“ wählen.\",",
    "\"hint\": \"Ein Sub-Depot bekommen Sie als verschlüsselte Datei. Sie können es in Ihr eigenes Depot aufnehmen. Die Datei muss dafür nicht neu verschlüsselt werden. Öffnen Sie dazu in Ihrem Depot die Übersicht „Sub-Depots“ in der Seitenleiste. Wählen Sie dort „Depot-Datei aufnehmen“.\","],
  ["\"hint\": \"Sie führen ein Sub-Depot, das an eine bevollmächtigte Person gehen soll? In „Sub-Depots“ haben Sie zwei Wege. „Verschlüsselte Datei exportieren“ erstellt eine Kopie. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen, aus der Verwaltung entfernen“ mit der Wahl „Abgeben“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder hinzufügen.\",",
    "\"hint\": \"Sie führen selbst ein Sub-Depot, das jetzt an eine bevollmächtigte Person gehen soll? Dann gibt es in „Sub-Depots“ zwei Wege mit unterschiedlicher Folge. „Verschlüsselte Datei exportieren“ erstellt eine Kopie. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen, aus der Verwaltung entfernen“ mit der Wahl „Abgeben“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder aufnehmen.\","]
].map(Object.freeze));
const ZEILEN = Object.freeze(LABEL_ZEILEN.concat([HINWEIS_ZEILE, VOLLJAEHRIG_ZEILE, RENTE_ZEILE], NOTAR_ZEILEN));
const STRUKTUR_ZEILEN = SUCHBEGRIFFE_ZEILEN;

/* Schreibt die Quelle mit dem ausgelieferten Wortlaut nach <ordner> und gibt den Pfad zurück. Fehlt eine Zeile von heute, ist die
   Quelle weitergegangen, und die Liste muss nachgezogen werden. */
function alsAusgeliefert(quelle, ordner) {
  const fs = require('node:fs');
  const path = require('node:path');
  let text = fs.readFileSync(quelle, 'utf8');
  for (const [heute, frueher] of KUERZER_ZEILEN.concat(ZEILEN, STRUKTUR_ZEILEN)) {
    if (text.split(heute).length !== 2) throw new Error('die Situationen-Quelle trägt die Zeile nicht genau einmal: ' + heute.slice(0, 60));
    text = text.replace(heute, frueher);
  }
  fs.mkdirSync(ordner, { recursive: true });
  const ziel = path.join(ordner, path.basename(quelle));
  fs.writeFileSync(ziel, text);
  return ziel;
}
/* Dieselben Paare als Textwerte (früher → heute), für Proben, die einen Schnappschuss der früheren Situationen auf den heutigen
   Wortlaut heben. */
const letzterWert = (zeilen) => Object.values(JSON.parse('{' + zeilen.replace(/,\s*$/, '') + '}')).pop();
const WERTE = Object.freeze(ZEILEN.map(([heute, frueher]) => [letzterWert(frueher), letzterWert(heute)]));
/* Die Kürzung vom 27.12.2026 als Textwerte (davor → heute, null: entfallen), in der Reihenfolge der Quelle; derselbe Satz darf mehrfach stehen. */
const KUERZER_WERTE = Object.freeze(KUERZER_ZEILEN.map(([heute, frueher]) => {
  const zeilen = frueher.split('\n');
  return zeilen.length > heute.split('\n').length ? [letzterWert(zeilen[1]), null] : [letzterWert(frueher), letzterWert(heute)];
}));
module.exports = { KUERZER_ZEILEN, KUERZER_WERTE, LABEL_ZEILEN, NOTAR_ZEILEN, SUCHBEGRIFFE_ZEILEN, ZEILEN, WERTE, alsAusgeliefert };
