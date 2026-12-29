/* SPRACHWAHL VOR DEM DEPOT AUS DEN VORLIEGENDEN MODULEN (29.10.2026, Entscheid 21.10.2026 „Französisch als signiertes Sprachmodul“).
   Bis hierher kippte der Schalter fest zwischen 'de' und 'en'. Jetzt bietet er jede Sprache an, für die die Registry vor dem Depot
   ein Fach führt (die Sprachangebot-Module des Rezepts, AB_WERK_SPRACHANGEBOT_QUELLEN), außer der Sprache des Produkts selbst. Ohne
   französisches Modul bleibt es bei Englisch, mit ihm ist Französisch wählbar. `_vorDepotSprache` bleibt 'de' für „nicht
   umgeschaltet“ (der echte Modul-Zustand bleibt getrennt, s. Fund oben); sonst steht dort die gewählte Sprache.
   Probe: tests/vor-depot-sprachwahl-module.test.js. */
function vorDepotSprachenAngebot() {
  const basis = _sprachBasisSprache();
  return Object.keys(_TEXTSATZ_MODUL_REGISTRY || {}).filter((s) => s !== basis && s !== TEXTSATZ_SPRACHE_EINGEBAUT).sort();
}
function _vorDepotUmgeschaltet() {
  return _vorDepotSprache !== TEXTSATZ_SPRACHE_EINGEBAUT && vorDepotSprachenAngebot().indexOf(_vorDepotSprache) >= 0;
}
/* Wie textLesen(), aber FEST auf die gewählte Registry-Sprache gepinnt — unabhaengig davon, welche Sprache
   textsatzSpracheAktiv() gerade meldet. Das ist die Leseseite des Schalters: er GEWINNT ueber ein echtes, andersartiges
   Vor-Depot-Modul (s. Kommentar oben), ohne dessen Registrierung zu loeschen. */
function _vorDepotTextErzwingen(sprache, kennung) {
  const nachSprache = _TEXTSATZ_MODUL_REGISTRY[sprache];
  const rechtsraum = nachSprache ? textsatzRechtsraumAktiv() : '';
  const satz = nachSprache && ((rechtsraum && nachSprache[rechtsraum]) || nachSprache['']);
  return (satz && typeof satz[kennung] === 'string') ? satz[kennung] : null;
}
function vorDepotText(schluessel) {
  if (_vorDepotUmgeschaltet()) {
    const kennung = 'strings:' + schluessel + '.text';
    const aus = _vorDepotTextErzwingen(_vorDepotSprache, kennung);
    // Nach dem Sprachschalter liest der Schirm am Modul vorbei; die Marke wird hier aufgelöst wie in textLesen (sonst „{marke} Pro …“).
    return (aus !== null) ? _markePlatzhalterAufloesen(aus, kennung) : kennung;
  }
  return STRINGS[schluessel];
}
/* WELCHE SPRACHE DEKLARIERT DER VOR-DEPOT-SCHIRM? — U2-ADR-260 (04.09.2026, Auftrag)
   ────────────────────────────────────────────────────────────────────────────────────────
   Dieselbe Drei-Stufen-Aufloesung wie seit U2-ADR-260, nur die erste Stufe liest jetzt aus der
   Registry statt aus einem festen Literal:
     1. Schalter auf eine angebotene Sprache — der Schirm traegt sie, unabhaengig von einem echten Modul.
     2. Sonst ein echtes, geladenes Vor-Depot-Modul (_vorDepotSpracheAktiv) — SEINE Kennung.
     3. Sonst die Sprache des Produkts.
   Die Kennung kommt in jeder Stufe aus regeln.sprachkennung des Moduls (02.12.2026: en-GB, de-DE), eine Quelle mit Depot und
   Lese-App; nur ein Modul ohne diese Regel liefert den blossen Sprachcode. */
function vorDepotSprachkennung() {
  // Umgeschaltet: die Kennung aus den Regeln des Moduls der gewählten Sprache (regeln.sprachkennung, z. B. en-GB), wie im Depot
  // und in der Lese-App; nur ohne Modul im Fach der bloße Sprachcode (02.12.2026, Probe tests/u2-adr-260-sprachkennung-folgt-modul.test.js).
  if (_vorDepotUmgeschaltet()) {
    const k = textsatzRegeln(_vorDepotSprache).sprachkennung;
    return k === TEXTSATZ_REGELN_EINGEBAUT.sprachkennung ? _vorDepotSprache : k;
  }
  // Sonst die Regeln der aktiven Sprache: ein geladenes Vor-Depot-Modul oder die des Produkts (de-DE), wie im Depot.
  return textsatzRegeln().sprachkennung;
}
function vorDepotSprachkennungAnwenden(dok) {
  const d = dok || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.documentElement) return null;
  const kennung = vorDepotSprachkennung();
  d.documentElement.lang = kennung;
  return kennung;
}
/* Der eine Knopf schaltet der Reihe nach weiter: Sprache des Produkts → jede angebotene Sprache → zurück. Bei genau einer angebotenen
   Sprache ist das das Hin und Zurück von bisher. Mit Sprache: diese, oder zurück auf die des Produkts, wenn sie nicht angeboten ist. */
function _vorDepotNaechsteSprache() {
  const reihe = [TEXTSATZ_SPRACHE_EINGEBAUT].concat(vorDepotSprachenAngebot());
  const jetzt = _vorDepotUmgeschaltet() ? _vorDepotSprache : TEXTSATZ_SPRACHE_EINGEBAUT;
  return reihe[(reihe.indexOf(jetzt) + 1) % reihe.length];
}
function vorDepotSpracheUmschalten(sprache) {
  if (typeof sprache === 'string') _vorDepotSprache = vorDepotSprachenAngebot().indexOf(sprache) >= 0 ? sprache : TEXTSATZ_SPRACHE_EINGEBAUT;
  else _vorDepotSprache = _vorDepotNaechsteSprache();
  vorDepotSprachkennungAnwenden();
  textsatzSchreibrichtungAnwenden(null, _vorDepotUmgeschaltet() ? _vorDepotSprache : undefined);
}
/* Bietet dieses Produkt vor dem Depot eine zweite Sprache an? (U2-ADR-428, Abnahme: „ein Produkt ohne zweite Sprache zeigt den Knopf nicht“.)
   Ja, wenn die Registry eine Sprache neben der des Produkts führt (das Sprachangebot des Produkts, AB_WERK_SPRACHANGEBOT_QUELLEN). Das nackte
   Gerüst führt keine, ein englisches Produkt hat Englisch schon als seine Sprache — beide zeigen den Knopf nicht. */
function vorDepotSprachangebotVorhanden() {
  return vorDepotSprachenAngebot().length > 0;
}
/* Der Knopf vor dem Depot trägt den Namen der Sprache, zu der er schaltet (Intl.DisplayNames, je in der eigenen Sprache — keine
   Wörter im Gerüst); zurück zur Sprache des Produkts heißt er nach ihr. */
function vorDepotSprachKnopfHTML() {
  if (!vorDepotSprachangebotVorhanden()) return '';
  const ziel = _vorDepotNaechsteSprache();
  const name = textsatzSprachnameEigen(ziel === TEXTSATZ_SPRACHE_EINGEBAUT ? _sprachBasisSprache() : ziel);
  return '<button type="button" class="btn-dezent vor-depot-sprache" id="vor-depot-sprache" data-sprache="' + escapeAttr(ziel) + '">' +
    svgIcon(ICONS.globe, 'iconLanguage') + ' <span>' + escapeHTML(name) + '</span></button>';
}

/* Sprache vor dem Depot ohne volles Modul (Befund VOR-DEPOT-SPRACHE-OHNE-VOLLES-MODUL, 14.12.2026): ein Depot in dieser Sprache entsteht
   hier nicht, darum sagt es der Schirm in dieser Sprache und führt zur Adresse der Marke. Der Text kommt aus dem Angebot (Modul).
   Probe: tests/vor-depot-sprache-ohne-volles-modul.test.js. */
function vorDepotSpracheOhneModulHTML() {
  if (!_vorDepotUmgeschaltet() || textsatzVolleSprachen().indexOf(_vorDepotSprache) >= 0) return '';
  return '<p class="welcome-hinweis">' + escapeHTML(vorDepotText('vorDepotSpracheOhneModul')) + ' '
    + _aktualisierungsKnopfHTML(' id="w-sprache-fassung"', 'vorDepotSpracheOhneModulLink') + '</p>';
}

/* Trägt die Texte in EINEN Knoten ein. Feldweise still: was schon inline dasteht, bleibt.
   `pflichtLabel` sagt, ob ein fehlendes `label` eine Fehlstelle ist — bei Sektoren,
   Sektionen und Feldern ja, bei Unterfeldern ebenfalls (auch sie werden beschriftet).

   U2-ADR-363 (Zug 2, 07.09.2026): seit textLesen() nicht mehr auf AB_WERK_TEXTSATZ_DE
   zurückfällt, zeigt eine Kennung, die WEDER das aktive Modul noch (für Deutsch/Englisch) das
   Ab-Werk-Modul führt, sich selbst statt eines Textes — dieselbe Regel wie am STRINGS-Proxy,
   hier für Sektor-/Situations-/Wizard-/Dokument-Text. GEMESSEN, NICHT VERMUTET: ein bereits
   bestehender Test (`tests/textsatz-mechanismus.test.js`, Zeile ~424) erwartete bis hierher,
   dass ein FREMDES Modul (z. B. Französisch) für eine von ihm nicht getragene Kennung den
   DEUTSCHEN Text zeigt — genau der Rückfall, den dieser Umbau entfernt. Die Probe wurde
   entsprechend aktualisiert (Kennung statt Deutsch), nicht das Verhalten zurückgedreht.

   DER FALLBACK GILT NUR FÜR ARTEN, DIE AB_WERK_TEXTSATZ_DE AN DIESER KENNUNG TATSÄCHLICH FÜHRT
   — zweiter Fund derselben Messung: ein Optionswert (z. B. `identitaet.familienstand/ledig`)
   trägt NUR `label`, nie `beispiel`/`hint`/`titel`/… Ohne diese Wächter-Zeile bekäme JEDER
   Optionsknoten sechs neue, nie vorher vorhandene Eigenschaften mit ihrer eigenen Kennung als
   Wert — eine Verunreinigung, die vorher (aus demselben Grund wie bei einem Feld ohne diese
   Art) unsichtbar blieb, weil `textLesen` dort schon immer `null` lieferte und `null` nie
   geschrieben wurde. AB_WERK_TEXTSATZ_DE bleibt dafür genau das, was der Kopf-Kommentar an
   ihrer Definition festhält: die Landkarte, WELCHE Art-Slots an welcher Kennung existieren —
   ihr WERT wird hier nicht mehr gelesen, nur ihre Existenz geprüft.

   DIE FEHLSTELLEN-MESSUNG BLEIBT BYTE-GLEICH ZUR ALTEN: `typeof AB_WERK_TEXTSATZ_DE.texte[…] !==
   'string'` ist GENAU die Bedingung, unter der das alte textLesen() für `label` ebenfalls
   `null` geliefert hätte (sein einziger Rückfall WAR AB_WERK_TEXTSATZ_DE.texte) — dieselbe Auslösung,
   unabhängig davon, was am Knoten seit diesem Umbau zusätzlich landet. */
function _textsatzKnotenFuellen(knoten, kennung, arten) {
  const artenListe = Array.isArray(arten) ? arten : TEXTSATZ_ARTEN;
  const labelSchonInline = typeof knoten.label === 'string' && knoten.label.trim() !== '';
  const labelFehlt = !labelSchonInline && typeof _sprachBasis()[kennung + '.label'] !== 'string';
  for (const art of artenListe) {
    if (TEXTSATZ_ARTEN_NUR_GELESEN.includes(art)) continue;   // nur beim Zeichnen gelesen, s. dort
    if (typeof knoten[art] === 'string' && knoten[art].trim() !== '') {   // inline, noch nicht umgezogen
      const gelesen = _markePlatzhalterAufloesen(knoten[art]);   // Rohzeile aus der Mitschrift: unter der HEUTIGEN Marke lesen
      if (gelesen !== knoten[art]) knoten[art] = gelesen;
      continue;
    }
    const k = kennung + '.' + art;
    // Ein ab Werk bekannter Bereich (AB_WERK_BEREICHE_BEKANNT) bringt seine Texte über das Rezept mit, nicht über den Satz.
    const bekannt = (typeof _sprachBasis()[k] !== 'string') ? _bereicheBekanntText(k) : null;
    if (typeof _sprachBasis()[k] !== 'string' && !bekannt) continue;   // dieser Art-Slot existiert an dieser Kennung gar nicht
    const text = textLesen(k);
    knoten[art] = (text !== null) ? text : (bekannt || _textsatzRueckfall(k));
  }
  if (labelFehlt && !_bereicheBekanntText(kennung + '.label')) TEXTSATZ_FEHLSTELLEN.push(kennung + '.label');
}

/* Wie oben, aber ohne die Pflicht auf `label`: ein Situations-BLOCK trägt `titel`, kein
   `label` — ihn als Fehlstelle zu melden wäre eine erfundene Anforderung. Derselbe
   Kennung-statt-Text-Rückfall wie oben, und derselbe Existenz-Wächter gegen
   AB_WERK_TEXTSATZ_DE (U2-ADR-363, s. Kopf-Kommentar an _textsatzKnotenFuellen). */
function _textsatzKnotenFuellenOhnePflicht(knoten, kennung, arten) {
  for (const art of (Array.isArray(arten) ? arten : TEXTSATZ_ARTEN)) {
    if (TEXTSATZ_ARTEN_NUR_GELESEN.includes(art)) continue;   // nur beim Zeichnen gelesen, s. dort
    if (typeof knoten[art] === 'string' && knoten[art].trim() !== '') continue;
    const k = kennung + '.' + art;
    if (typeof _sprachBasis()[k] !== 'string') continue;
    const text = textLesen(k);
    knoten[art] = (text !== null) ? text : _textsatzRueckfall(k);
  }
}

/* EIN LAUF UEBER EINEN ORT IST ENTWEDER EIN FUELLEN ODER EIN ZURUECKNEHMEN, und
   beides begeht denselben Baum. Darum ist der Lauf ein ARGUMENT und nicht ein
   zweiter, nachgefuehrter Weg.

   GENAU DAS war die Luecke des ersten Baus, und sie war still: `textsatzNeuAnwenden`
   lief nur ueber `SEKTOREN`. Ein angedockter Satz liess die Situations-Titel deutsch
   stehen — kein Wurf, keine Meldung, nur ein halb uebersetztes Register. Mit dem
   Argument kann ein Ort nicht mehr im einen Lauf vorkommen und im anderen fehlen:
   es gibt nur noch eine Liste der Orte (`_textsatzOrteBegehen`). */
/* EIN FELD HAT KEINE FRAGE (Glied 11, Tranche 1, 18.08.2026). `frage`, `hilfetext`,
   `einleitung` und `toast` gehören dem SCHRITT bzw. dem Assistenten, nicht dem Feld, das er
   zeigt — beide tragen aber dieselbe Kennung, weil es derselbe Ort auf dem Bildschirm ist
   (der Kommentar in `_textsatzAufWizardsAnwenden` sagt das ausdrücklich).

   OHNE DIESE TRENNUNG FÜLLT DER SATZ DENSELBEN TEXT AN ZWEI KNOTEN. Solange die Texte inline
   am Schritt stehen, fällt das nicht auf: der Füller setzt nur, was fehlt. Beim HEBEN fällt es
   sofort auf — der Baum bekäme Eigenschaften, die er vorher nicht hatte. Gefunden hat es die
   Sicherung des Umstell-Werkzeugs, die den Baum vorher/nachher vergleicht und zurücksetzte.
   Deklaration selbst steht jetzt vor `_MODULFELD_KENNUNG` (10.09.2026) — s. dort. */

/* ══ DIE ARTEN DER DOKUMENT-MODULE (U2-ADR-333, 06.09.2026) ═════════════════
   Die vier Dokument-Module, die zwei Schritt-Kataloge und die Vorlagen tragen
   ihre Anzeigetexte unter EIGENEN Eigenschaften — kein `label`, kein `hint`,
   sondern `satz`, `text`, `texte`, `sektion` und sieben weitere. Der Fuellweg
   sah sie darum nie: er setzt nur, was in seiner Artenliste steht.

   GEMESSEN, BEVOR SIE HINZUKAM: von den Knoten, die `_textsatzOrteBegehen`
   heute begeht, traegt KEIN EINZIGER eine dieser Arten. Das Vokabular waechst
   also, ohne an einem bestehenden Knoten etwas zu aendern — nachgeprueft ueber
   den Spion-Aufruf, den der Gang selbst anbietet, nicht ueberlegt.

   `texte` ist die einzige ARRAY-Art. Der Fueller setzt sonst nur Skalare; ohne
   eine indizierte Kennung fiele ein ganzer Block still durch (`texte[1]` waere
   nicht erreichbar, obwohl `texte[0]` es ist). */
/* DIE VOLLE MENGE, nicht nur die neuen neun. Ein Dokument-Modul traegt AUCH
   `titel`, `einleitung`, `label` und `platzhalter` — dieselben Arten wie ein
   Sektorfeld, nur an anderen Knoten. Der erste Bau listete hier nur die neun
   neuen; gemessen im Rundlauf fiel auf, dass ein Abschnitts-`titel` daraufhin
   nicht uebersetzt wurde, obwohl seine Kennung im Satz stand: der Fueller sah
   die Art nicht. Ein Vokabular, das den halben Knoten kennt, uebersetzt den
   halben Knoten — und die Luecke sieht aus wie ein fehlender Satz-Eintrag. */
const TEXTSATZ_ARTEN_DOKUMENT = Object.freeze([].concat(
  TEXTSATZ_ARTEN, TEXTSATZ_ARTEN_ASSISTENT,
  ['prefix', 'satz', 'text', 'sektion', 'besprochenEinleitung', 'rollenLabel',
    'abschluss', 'wortlaut', 'feldname',
    // U2-ADR-353 (07.09.2026): `frageAntwortOderLuecke`-Blöcke (Erbschein-Vorbereitung,
    // Beratungshilfe) tragen einen Lücken-Text, wenn die Frage unbeantwortet bleibt — dieselbe
    // Art Anzeigetext wie `frage` daneben, bisher im Vokabular schlicht vergessen. Ein
    // Vokabular, das den halben Knoten kennt, übersetzt den halben Knoten (Kommentar oben).
    'luecke',
    // 26.10.2026 (Formangabe beim Testament): der Prüfhinweis, wenn der gespeicherte Wert in seiner Zeile nicht vorgesehen ist.
    'pruefen']));
const TEXTSATZ_ARTEN_DOKUMENT_LISTE = Object.freeze(['texte']);

/* WAS AUSDRUECKLICH NICHT AUFGENOMMEN WURDE, und warum das zum Vokabular gehoert:

     templateJws   eine SIGNATUR. Ein Filter ueber die FORM einer Zeichenkette
                   faengt sie — ein JWS traegt Punkte und sieht fuer einen
                   Satzzeichen-Filter wie ein Satz aus. Weil dieses Vokabular
                   ART-basiert ist, faellt sie strukturell heraus, statt
                   ausgenommen werden zu muessen. Ein struktureller Ausschluss
                   traegt weiter als eine Ausnahmeliste.
     url behoerde
     lizenz stand  HERKUNFTSANGABEN eines amtlichen Werks — Aussagen UEBER den
                   Gegenstand, nicht Text darin. Ein Modul, das sie ueberschreiben
                   koennte, aenderte die angegebene Quelle eines amtlichen
                   Formulars: eine Vollmacht, die sagt, sie stamme vom BMJ,
                   Stand Januar 2023, und beides ist gesetzt worden.
     bulletPrefix  eine KONVENTION, kein Satz. Konventionen haben ihren Ort im
                   Modulkopf (`TEXTSATZ_REGELN_EINGEBAUT`: Schreibrichtung,
                   Datumsformat, Dezimaltrenner, Waehrung, Sprachkennung), nicht
                   in der Textliste. Wer das Aufzaehlungszeichen je aendern will,
                   sucht dort. */

const _TEXTSATZ_FUELLEN_DOKUMENT = (knoten, kennung) =>
  _textsatzKnotenFuellenOhnePflicht(knoten, kennung, TEXTSATZ_ARTEN_DOKUMENT);
const _TEXTSATZ_ZURUECK_DOKUMENT = (knoten, kennung) =>
  _TEXTSATZ_ZURUECK(knoten, kennung, TEXTSATZ_ARTEN_DOKUMENT);
/* BEIDE Richtungen werden abgebildet, nicht nur die Ruecknahme. Der erste Bau
   bildete `_TEXTSATZ_ZURUECK` ab und liess `_TEXTSATZ_FUELLEN` durch — der
   Fueller lief dann mit der VOLLEN Artenliste, die `satz`/`text`/`sektion` nicht
   kennt. Ergebnis, gemessen: der Rueckweg nahm den inline stehenden Satz weg
   (seine Kennung stand ja im Satz), und der Fuellweg setzte ihn nicht neu —
   `satz` wurde `undefined`, mitten in einem Betreuungsverfuegungs-Dokument.
   Dieselbe Grenze, die `_textsatzTunAssistent` fuer die Assistenten zieht, und
   aus demselben Grund: damit kein Aufrufer sie versehentlich umgeht. */
const _textsatzTunDokument = (tun) => (tun === _TEXTSATZ_ZURUECK) ? _TEXTSATZ_ZURUECK_DOKUMENT
  : (tun === _TEXTSATZ_FUELLEN) ? _TEXTSATZ_FUELLEN_DOKUMENT
  : (tun ? tun : _TEXTSATZ_FUELLEN_DOKUMENT);
// TEXTSATZ_ARTEN_FELD: Deklaration jetzt vor `_MODULFELD_KENNUNG` (10.09.2026) — s. dort.

const _TEXTSATZ_FUELLEN = (knoten, kennung, pflichtLabel) =>
  (pflichtLabel ? _textsatzKnotenFuellen : _textsatzKnotenFuellenOhnePflicht)(knoten, kennung);
const _TEXTSATZ_FUELLEN_FELD = (knoten, kennung, pflichtLabel) =>
  (pflichtLabel ? _textsatzKnotenFuellen : _textsatzKnotenFuellenOhnePflicht)(knoten, kennung, TEXTSATZ_ARTEN_FELD);

const _TEXTSATZ_FUELLEN_STILL = (knoten, kennung) => _textsatzKnotenFuellenOhnePflicht(knoten, kennung);

const _TEXTSATZ_ZURUECK = (knoten, kennung, arten) => {
  /* `Array.isArray`, nicht `||`: der dritte Platz trägt bei den anderen `tun`-Fassungen ein
     `pflichtLabel` (ein BOOLEAN), und ein `true` wäre hier nicht iterierbar. Gemessen, nicht
     vermutet — der erste Anlauf warf „boolean true is not iterable" an sechs Proben. */
  for (const art of (Array.isArray(arten) ? arten : TEXTSATZ_ARTEN)) {
    if (TEXTSATZ_ARTEN_NUR_GELESEN.includes(art)) continue;   // nur beim Zeichnen gelesen, s. dort
    if (typeof _sprachBasis()[kennung + '.' + art] === 'string') {
      // Klicktest-Fund (19.09.2026, DoD-Punkt 1): an einem ANGEDOCKTEN, eingefrorenen
      // Bereich (bereichsModulPruefen — "Einfrieren härtet gegen Mutation durch fremden Code")
      // ist `label`/`einfuehrungstext` ein LIVE-GETTER (`configurable:false`, Teil des Freeze)
      // — ein `delete` darauf ist ein TypeError. NUR das wird hier übersprungen: ein Getter
      // an einem NICHT eingefrorenen Feld (z. B. über `_textGetterAnhaengen`/
      // `_bereichsErsatzFelderLebendigMachen`, `configurable:true`) muss weiter gelöscht werden
      // können — genau dieser `delete` ist der Übergang, über den `_TEXTSATZ_FUELLEN`
      // anschließend einen PLATTEN Wert (den Kennung-Rückfall, `_textsatzRueckfall`) an dessen
      // Stelle setzt. Ein erster, zu weiter Fix (jeder Getter übersprungen, unabhängig vom
      // Frieren) hätte genau diesen Übergang für alle nicht-angedockten Felder unterbunden —
      // `[Textsatz·Modul] ein angedockter Satz ersetzt den Text` (tests/textsatz-mechanismus.
      // test.js) wurde rot, GEMESSEN beim Verifizieren, nicht angenommen. Die Bedingung ist
      // darum ausdrücklich `configurable === false`, nicht „ist ein Getter".
      const deskriptor = Object.getOwnPropertyDescriptor(knoten, art);
      if (deskriptor && deskriptor.configurable === false) continue;
      delete knoten[art];
    }
  }
};
/* Der Rückweg mit derselben Grenze wie der Hinweg — sonst nähme er an einem Feld zurück,
   was er dort nie gesetzt hat, und löschte einen inline stehenden Wert. */
const _TEXTSATZ_ZURUECK_FELD = (knoten, kennung) => _TEXTSATZ_ZURUECK(knoten, kennung, TEXTSATZ_ARTEN_FELD);

/* DIE ANDERE HÄLFTE DERSELBEN TRENNUNG (Laufzettel Nacht 19.08.2026, Strang 3).
   `TEXTSATZ_ARTEN_ASSISTENT` stand seit dem 18.08. da, aber nur der FELD-Weg hatte seine
   beschränkte Fassung — der Schritt-Weg lief weiter über die volle Artenliste. Solange die
   Texte inline am Schritt standen, fiel das nicht auf (der Füller setzt nur, was fehlt).
   BEIM HEBEN fiel es sofort auf: der Satz trug `wizard:heirwiz.familienstand.label`, und
   der Schritt-Füller schrieb dieses `label` an den SCHRITT — ein Knoten bekam eine
   Eigenschaft, die er nie hatte. Gefunden hat es die Sicherung des Umstell-Werkzeugs, die
   den Baum vorher/nachher vergleicht und zurücksetzte; nicht die Aufmerksamkeit. */
const _TEXTSATZ_FUELLEN_ASSISTENT = (knoten, kennung) =>
  _textsatzKnotenFuellenOhnePflicht(knoten, kennung, TEXTSATZ_ARTEN_ASSISTENT);
const _TEXTSATZ_ZURUECK_ASSISTENT = (knoten, kennung) => _TEXTSATZ_ZURUECK(knoten, kennung, TEXTSATZ_ARTEN_ASSISTENT);
// Bildet ein übergebenes `tun` auf seine assistenten-beschränkte Fassung ab — dieselbe
// Disziplin wie `_textsatzFeldFuellen`, damit kein Aufrufer die Grenze umgeht.
const _textsatzTunAssistent = (tun) => (tun === _TEXTSATZ_ZURUECK) ? _TEXTSATZ_ZURUECK_ASSISTENT
  : (tun ? tun : _TEXTSATZ_FUELLEN_ASSISTENT);

/* OPTIONSWERTE SIND KNOTEN IM BAUM, und darum braucht der Satz fuer sie KEINE neue
   Form (Zug 2, 17.08.2026). Eine Option hat keine `id`, aber sie hat einen `wert` —
   und der ist innerhalb ihrer Liste eindeutig. Damit ist die Kennung derselbe Weg wie
   ueberall: `identitaet.familienstand/ledig.label`. Derselbe Trenner wie bei
   Unterfeldern, dieselbe Art `label`, derselbe Fuell- und Ruecknahme-Lauf.

   WARUM DAS DIE GANZE ANTWORT AUF DEN GROESSTEN EINZELPOSTEN IST: die Erhebung aus
   Zug 1 zaehlt 281 Optionswerte im Kern und 290 in der Lese-App. Sie galten als der
   Posten, fuer den die Form erweitert werden muesste. Sie muss es nicht — sie musste
   nur eine Ebene tiefer laufen. */
function _textsatzFeldFuellen(feld, kennung, tun) {
  // Die Feld-Grenze gilt für den Hin- UND den Rückweg; ein übergebenes `tun` wird auf seine
  // feld-beschränkte Fassung abgebildet, damit kein Aufrufer sie versehentlich umgeht.
  const tunFeld = (tun === _TEXTSATZ_ZURUECK) ? _TEXTSATZ_ZURUECK_FELD
    : (tun ? tun : _TEXTSATZ_FUELLEN_FELD);
  tunFeld(feld, kennung, true);
  for (const uf of (Array.isArray(feld.unterFelder) ? feld.unterFelder : [])) {
    _textsatzFeldFuellen(uf, kennung + '/' + uf.id, tun);
  }
  // Unterangaben am Chip (chipAngaben, 02.12.2026): wie ein Unterfeld, mit dem Vorsatz „chip-“, damit keine Kennung eines Unterfelds getroffen wird.
  for (const a of (Array.isArray(feld.chipAngaben) ? feld.chipAngaben : [])) {
    if (a && typeof a.id === 'string') _textsatzFeldFuellen(a, kennung + '/chip-' + a.id, tun);
  }
  for (const o of (Array.isArray(feld.optionen) ? feld.optionen : [])) {
    if (o && typeof o.wert === 'string') {
      tunFeld(o, kennung + '/' + o.wert, false);
    }
  }
  return feld;
}

/* Wird beim Bau der Sektorenliste angewandt UND erneut, sobald ein Depot seine
   Textsatz-Module angemeldet hat (`textsatzNeuAnwenden`). Zweimal Anwenden ist
   unschädlich: der erste Lauf setzt den eingebauten Text, der zweite überschreibt
   ihn NICHT — darum entfernt `textsatzNeuAnwenden` die gesetzten Werte vorher wieder.
   Reine Struktur-Arbeit, kein DOM, kein `data`-Schreiben. */
function _textsatzAufSektorenAnwenden(liste, tun) {
  // Nur der Bau-Lauf (ohne `tun`) leert die Fehlstellen; `textsatzNeuAnwenden` leert
  // sie selbst genau einmal zwischen Zuruecknehmen und Fuellen.
  if (!tun) TEXTSATZ_FEHLSTELLEN.length = 0;
  const lauf = tun || _TEXTSATZ_FUELLEN;
  for (const sektor of liste) {
    lauf(sektor, sektor.id, true);
    for (const sektion of (sektor.sektionen || [])) {
      lauf(sektion, sektor.id + '#' + sektion.id, true);
      for (const feld of (sektion.felder || [])) _textsatzFeldFuellen(feld, sektor.id + '.' + feld.id, tun);
    }
  }
  return liste;
}

/* Dieselbe Mechanik über `SITUATIONEN` (U2-ADR-141). Zwei Ebenen, ein Weg.

   DIE SCHWIERIGKEIT, DIE ES ZU LÖSEN GALT: `bloecke` ist bei neun Situationen ein
   Array und bei `todesfall-uebernahme` ein GETTER, der `data` befragt (der
   KI-Block erscheint nur, wenn eine KI-Verfügung hinterlegt ist). Beim Bau des
   Registers gibt es kein `data`; ein Zugriff dort wirft. In der Nacht zum 17.08.
   sind darum nur `titel` und `einfuehrung` gehoben worden.

   DER EINHEITLICHE GRIFF: `bloecke` wird bei ALLEN ZEHN durch einen Getter
   ersetzt, der die rohen Blöcke holt (aus dem Array oder aus dem vorhandenen
   Getter — beides hinter derselben Funktion) und sie DANN aus dem Satz füllt.
   Der Unterschied zwischen Array und Getter verschwindet hinter einer Regel;
   es gibt keinen Sonderweg für die eine Situation.

   WARUM DIE BLÖCKE EINE `id` BEKOMMEN HABEN: die Kennung ist der Weg im Baum,
   und eine Position taugt hier nicht als Weg. Bei `todesfall-uebernahme` wächst
   die Liste je nach Depot-Inhalt um einen Block IN DER MITTE — derselbe Block
   läge mal an Stelle 5, mal an Stelle 6. Eine positionsbasierte Kennung wäre
   genau der Sonderweg, den es zu vermeiden gilt. `id` ist additiv, für alle
   dreiunddreissig Blöcke gleich, und dieselbe Art stabiler Kennung, die
   Listenzeilen seit U2-ADR-071 tragen.

   FÜLLEN BEI JEDEM ZUGRIFF, NICHT EINMAL: der dynamische Getter baut seine
   Blöcke bei jedem Aufruf neu — für ihn wäre einmaliges Füllen wirkungslos.
   Für die anderen neun ist das zweite Füllen ein No-op (was schon dasteht,
   bleibt), also kostet die Einheitlichkeit nichts. */
function _textsatzBloeckeFuellen(bloecke, sitKennung, tun) {
  const lauf = tun || _TEXTSATZ_FUELLEN;
  for (const blk of (Array.isArray(bloecke) ? bloecke : [])) {
    if (blk && blk.id) lauf(blk, sitKennung + '#' + blk.id, false);
    for (const e of (blk && blk.eintraege) || []) {
      if (e && e.feld && e.feld.id) _textsatzFeldFuellen(e.feld, sitKennung + '.' + e.feld.id, tun);
    }
  }
  return bloecke;
}

/* Dient Registern mit derselben Form: `SITUATIONEN` (Vorprefix `situation:`) und — bis ANG1 —
   `_ANG_SITUATIONEN` (`angSituation:`). Der Vorprefix ist ein Argument, weil die Register
   eigene Kennungsraeume brauchten — `beerdigung` gab es in beiden.

   DER GETTER WIRD GENAU EINMAL GELEGT. Ein zweiter Aufruf mit `tun` wuerde sonst den
   vorigen Getter einwickeln, und die Kette waechst mit jedem Anmelden eines Moduls.
   Die rohe Quelle bleibt darum als nicht aufzaehlbares `_textsatzRoh` am Eintrag stehen. */
/* EINE ANGEDOCKTE SITUATION BLEIBT EINGEFROREN (13.10.2026). situationsModulPruefen friert sie ein, ihr Titel ist
   schon ein Getter, der die aktive Sprache liest. Der Lauf schrieb trotzdem in sie (Füllen wie Zurücknehmen), das warf,
   und weil der Lauf alle Beschriftungen in einem Stück trägt, blieb die ganze Anwendung halb zurückgenommen — dieselbe
   Bauart wie bei den Bereichen am 09.09.2026. Hier wird sie nicht beschrieben; ihre Blöcke gehören dem Modul und werden
   gefüllt wie die einer eingebauten Situation (tests/textsatz-lauf-mit-angedocktem-modul.test.js). */
function _textsatzAufSituationenAnwenden(liste, tun, vorprefix) {
  for (const sit of liste) {
    const kennung = (vorprefix || 'situation:') + sit.id;
    if (!Object.isExtensible(sit)) { _textsatzBloeckeFuellen(sit.bloecke, kennung, tun); continue; }
    (tun || _TEXTSATZ_FUELLEN)(sit, kennung, false);
    if (sit._textsatzRoh) { _textsatzBloeckeFuellen(sit._textsatzRoh(), kennung, tun); continue; }
    const beschreibung = Object.getOwnPropertyDescriptor(sit, 'bloecke');
    if (!beschreibung) continue;
    const roh = beschreibung.get ? beschreibung.get.bind(sit) : () => beschreibung.value;
    Object.defineProperty(sit, '_textsatzRoh', { value: roh, enumerable: false, configurable: true });
    Object.defineProperty(sit, 'bloecke', {
      configurable: true, enumerable: true,
      get() { return _textsatzBloeckeFuellen(roh(), kennung); },
    });
  }
  return liste;
}

/* WIZARDS: der Titel am Assistenten, die Beschriftungen an den Feldern seiner Schritte.
   Die Kennung fuehrt ueber die FELD-Kennung, nicht ueber die Schritt-Nummer — ein
   Schritt hat keine `id`, und eine Position taugt aus demselben Grund nicht als Weg wie
   bei den Situations-Bloecken (U2-ADR-141). Gemessen: alle achtundsiebzig Schritte
   tragen ein Feld; einer ohne Feld haette ohnehin keinen der sieben Texte.

   NICHT GEHOBEN, und das ist eine Entscheidung, keine Auslassung: `frage`, `hilfetext`,
   `einleitung`, `abschluss`. Vier Textarten, die der Satz nicht fuehrt. Sie aufzunehmen
   aendert den Zaehlgegenstand der Ratsche — s. Bericht „Die Empfaengerseite" (17.08.). */
function _textsatzAufWizardsAnwenden(liste, tun) {
  /* NUR DER SCHRITT ist beschränkt, nicht der Assistent selbst: der Wizard-Knoten trägt
     `titel` und `einleitung` unter seiner EIGENEN Kennung (`wizard:<id>`), die mit keiner
     Feld-Kennung zusammenfällt. Ihn mitzubeschränken nähme dem Rückweg den `titel` — gemessen
     an `tests/textsatz-mechanismus.test.js`, das genau diesen Rückweg prüft. */
  const tunSchritt = _textsatzTunAssistent(tun);
  for (const w of liste) {
    (tun || _TEXTSATZ_FUELLEN)(w, 'wizard:' + w.id, false);
    // Nachtrag 17.08.: der Abschluss-Zuruf. Er ist ein eigener Knoten (`{toast}`),
    // darum bekommt er auch einen eigenen Kennungs-Weg statt einer Sonderregel im
    // Füller — `wizard:<id>.abschluss.toast`.
    if (w.abschluss && typeof w.abschluss === 'object') {
      (tun || _TEXTSATZ_FUELLEN)(w.abschluss, 'wizard:' + w.id + '.abschluss', false);
    }
    for (const schritt of (w.schritte || [])) {
      if (!schritt) continue;
      if (schritt.feld && schritt.feld.id) {
        // Nachtrag 17.08.: `frage` und `hilfetext` sitzen am SCHRITT, tragen aber
        // die Kennung SEINES Feldes — es ist derselbe Ort in der Oberfläche, und
        // zwei Kennungsräume für eine Bildschirmseite wären eine Erfindung.
        tunSchritt(schritt, 'wizard:' + w.id + '.' + schritt.feld.id, false);
        _textsatzFeldFuellen(schritt.feld, 'wizard:' + w.id + '.' + schritt.feld.id, tun);
      }
    }
  }
  return liste;
}

function _textsatzAufAnlaessenAnwenden(liste, tun) {
  for (const anlass of liste) (tun || _TEXTSATZ_FUELLEN)(anlass, 'anlass:' + anlass.id, true);
  return liste;
}

/* STEP_SETS.vm (U2-ADR-112-Nachtrag, 27.08.2026, Zug 2). Anders als die Schrittsätze der Assistenten wird
   `STEP_SETS.vm.steps` in KEINEN Wizard gespreizt (vvwiz ist entfallen, U2-ADR-096) — ohne
   einen eigenen Ort in `_textsatzOrteBegehen` erreichte `_textsatzFeldFuellen` diese Feld-
   Objekte nie, ihre `optionen[].label` waren für ein angedocktes Sprachmodul unerreichbar.
   Kennung `'vollmacht:' + feldId` — eigener Namensraum, weil dieselbe (feldId, wert)-Kombination
   in `vorsorge.vorsorge_instrumente/<feldId>/<wert>.label` einen ANDEREN Text trägt (generisches
   UI-Label wie „nein" vs. hier die amtliche Dokument-Wortlaut-Klausel wie „(nicht erteilt)") —
   eine geteilte Kennung würde den falschen Text an die falsche Stelle liefern. */
/* ══ DIE DOKUMENT-MODULE (U2-ADR-333) ═══════════════════════════════════════
   Vier Module teilen einen Kontrakt (`id datenLesen optLabel istSentinel
   refmNamen rolleLabel eingangsformel abschnitte` — gemessen, alle 8/8), darum
   genuegt EIN Laeufer fuer sie. Die Schrittsätze teilen ihn NICHT und
   bekommen ihren eigenen.

   DIE KENNUNG TRAEGT EINEN INDEX, WEIL ES NICHTS BESSERES GIBT: null von 35
   Abschnitten und null von 75 Bloecken tragen eine `id`. Wo ein Block eine
   `feldId` hat, wird sie genommen — sie ueberlebt eine Einfuegung davor, ein
   Index nicht. Gemischt ist unschoen, aber ehrlicher als ein durchgaengiger
   Index, der mehr Stabilitaet vortaeuscht, als da ist.

   DIE TRAGFAEHIGE LOESUNG WAEREN `id`s an Abschnitten und Bloecken — dann
   braeuchte keine Kennung einen Index. Das ist ein eigener Zug am Bestand und
   ausdruecklich NICHT Teil dieses hier; die Grenze steht hier, damit sie
   benannt ist und nicht als Wunsch verlorengeht.

   GEGEN DAS VERSCHIEBEN steht `tools/dokumentmodul-folge-fingerabdruck.js`:
   nicht die ZAHL der Abschnitte, sondern ihre FOLGE. Eine Zahl uebersieht einen
   Tausch — und ein Tausch ist genau der Fall, der still den falschen Text an die
   falsche Stelle liefert, in einem Vollmachtsdokument. */

/* Ein Array von Anzeigetexten, elementweise mit indizierter Kennung. Der
   gewoehnliche Fueller setzt nur Skalare; ohne diesen Weg waere `texte[1]`
   unerreichbar, waehrend `texte[0]` erreichbar aussaehe. */
/* U2-ADR-363 (Zug 2) — VIERTE FUNDSTELLE derselben Klasse (nach _textsatzKnotenFuellen,
   _textsatzKnotenFuellenOhnePflicht und dem STRINGS-Proxy): der ZURUECK-Zweig setzt `liste[i]`
   auf `null`, in der sicheren Annahme, dass der FUELLEN-Zweig sie gleich danach wieder besetzt —
   eine Annahme, die nur galt, SOLANGE textLesen() bei fehlender Uebersetzung auf
   AB_WERK_TEXTSATZ_DE zurueckfiel. Ohne diesen Rueckfall blieb ein Listenelement, das das aktive
   Modul nicht traegt, bei `null` haengen (gefunden ueber tests/textsatz-dokumentmodule-u2-adr-333
   .test.js: „das erste bleibt unberuehrt" erwartete den deutschen Satz, bekam `null`). Derselbe
   Existenz-Wächter und derselbe Kennung-statt-Text-Rückfall wie an den anderen drei Stellen. */
function _textsatzListeFuellen(knoten, kennung, tun) {
  for (const art of TEXTSATZ_ARTEN_DOKUMENT_LISTE) {
    const liste = knoten[art];
    if (!Array.isArray(liste)) continue;
    for (let i = 0; i < liste.length; i++) {
      const k = kennung + '.' + art + '[' + i + ']';
      if (tun === _TEXTSATZ_ZURUECK) {
        if (typeof _sprachBasis()[k] === 'string') liste[i] = null;
        continue;
      }
      if (typeof liste[i] === 'string' && liste[i].trim() !== '') continue;
      if (typeof _sprachBasis()[k] !== 'string') continue;
      const text = textLesen(k);
      liste[i] = (text !== null) ? text : _textsatzRueckfall(k);
    }
  }
}
