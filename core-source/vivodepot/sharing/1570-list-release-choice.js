// Renderer für die Sub-Inputs eines Listen-Eintrags. Wird im Eintrag-Editor (Modal) verwendet:
// pro Sub-Feld eine kleine Zeile mit Label, pflicht-Marker, rekursivem feldInputHTML und optionalem
// hint. Sektor-agnostisch — operiert nur über die Sub-Felddefinitionen.
/* Wahl zuerst (Abnahme v998, Fund 7 der Gestaltungsleitung): trägt ein Unterfeld ein Tor „verborgen solange Feld X leer“
   (`verborgenWenn` mit dem Wert ''), ist X die Wahl, die den Eintrag aufschließt. Sie steht vorn und als Chips, die übrigen
   Angaben erscheinen nach der Wahl (feldSichtbar). Die Reihenfolge der Definition bleibt für Zusammenfassung, Ausgabe und Export
   wie sie ist; nur der Eintrag am Bildschirm stellt die Wahl voran. Ohne ein solches Tor ändert sich nichts. */
function listeFreigabeWahl(feld) {
  const uf = (feld && Array.isArray(feld.unterFelder)) ? feld.unterFelder : [];
  for (const u of uf) {
    const g = u && u.verborgenWenn;
    if (!g || typeof g !== 'object' || !(Array.isArray(g.wert) ? g.wert.includes('') : g.wert === '')) continue;
    const l = uf.find((x) => x && x.id === g.feld);
    if (l && l.typ === 'auswahl' && Array.isArray(l.optionen) && l.optionen.length) return l;
  }
  return null;
}
function listeUnterfelderGeordnet(feld) {
  const uf = (feld && Array.isArray(feld.unterFelder)) ? feld.unterFelder : [];
  const wahl = listeFreigabeWahl(feld);
  return wahl ? [wahl].concat(uf.filter((x) => x !== wahl)) : uf;
}
/* Die Wahl als Chips: derselbe Baustein wie die Mehrfachauswahl (`feld-mehrfach-pill`), Knöpfe mit aria-pressed in einer Gruppe.
   Genau eine ist gewählt; der Wert liegt in einem verborgenen Eingabeelement mit data-edit, damit liesEintragAusDOM und die
   Bedingungen ihn wie bisher lesen. Gewählt wird per Klick (`_wahlChipKlick`). Liefert den ganzen Wert-Behälter der Zeile. */
function _wahlChipsHTML(feld, roh) {
  const aktuell = (roh == null) ? '' : String(roh);
  let h = '<div class="feld-wert"><div class="feld-mehrfach" role="group" aria-label="' + escapeAttr(feld.label) + '">' +
    '<input type="hidden" data-edit="' + escapeAttr(feld.id) + '" data-typ="auswahl" value="' + escapeAttr(aktuell) + '">';
  for (const o of feld.optionen) {
    const aktiv = o.wert === aktuell;
    h += '<button type="button" class="' + escapeAttr(['feld-mehrfach-pill'].concat(aktiv ? ['aktiv'] : []).join(' ')) + '" data-wahl-chip="' +
      escapeAttr(feld.id) + '" value="' + escapeAttr(o.wert) + '" aria-pressed="' + escapeAttr(aktiv ? 'true' : 'false') + '">' + escapeHTML(String(o.label)) + '</button>';
  }
  return h + '</div></div>';
}
/* Ist die Zeile eines Unterfelds sichtbar? Wie `feldSichtbar`, mit einer Ausnahme (Abnahme v998, Fund 7): „Alle Angaben“ öffnet den
   Dialog ohne gewählte Art mit ALLEN Unterfeldern, damit nichts unerreichbar bleibt; die Wahl der Art schaltet danach wieder nach den
   Bedingungen. `alleAngaben` ist im Dialog gesetzt, nie im ersten Eintrag im Bereich, der zeigt solange nur die Wahl. */
function _listeZeileSichtbar(feld, uf, werte, alleAngaben) {
  if (alleAngaben === true) {
    const wahl = listeFreigabeWahl(feld);
    if (wahl && !String((werte && werte[wahl.id]) || '')) return true;
  }
  return feldSichtbar(uf, werte || {}, (feld && feld.unterFelder) || []);
}
/* Unterfelder, deren Hinweis hinter einem Info-Zeichen steht (Muster 26). Welche das sind, nennt das Modul `bereich-ablauf`
   (`hintBehindInfo`: Liste und Unterfeld). Heute eines: die Erklärung der elterlichen Sorge in der Liste Kinder und Schutzbefohlene. Sie
   ist ein erklärender Satz zum Begriff, kein Pflichtwissen, und wird nur gebraucht, wenn man den Begriff nicht kennt; die übrigen Hinweise der Liste sind kurze Anleitungen und bleiben unter dem Feld. Eine weitere Stelle kommt mit eigener Begründung dazu. */
function _hintBehindInfo(listId, subfieldId) {
  return (_BEREICH_ABLAUF.hintBehindInfo || []).some((h) => h && h.liste === listId && h.unterfeld === subfieldId);
}
/* E3 (19.12.2026, U2-ADR-135 Nr. 3): in einem bestehenden Eintrag, der als Eingaben in der Ansicht steht (`bestehend`), steht jeder lange
   Feldhinweis mit unverändertem Wortlaut hinter dem Info-Zeichen (Muster 26). Beim neuen Eintrag und im Dialog steht er offen; macht die
   Person das Feld erst durch eine Wahl sichtbar, öffnet sich das Blatt (_listenEintragBedingungVerdrahten). Lang ist, was am Bildschirm mehr
   Zeichen zeigt als ein kurzer Satz. Probe: tests/e3-eintrag-direkte-felder.test.js [E3·Hinweis]. */
const HINWEIS_OFFEN_HOECHSTENS = 66;
function _hinweisLang(uf) {
  const teile = uf.hinweisAufklapper === true ? feldHinweisTeilen(uf.hint) : null;
  return String(teile ? teile.sichtbar : uf.hint || '').length > HINWEIS_OFFEN_HOECHSTENS;
}
function listenEintragInputsHTML(feld, eintrag, optionen) {
  // `ab` (Muster 12): nur die Unterfelder ab dieser Stelle der Reihenfolge am Bildschirm, für den Aufklapper unter dem Kopf des Eintrags.
  const unterFelder = (optionen && Number.isInteger(optionen.ab)) ? listeUnterfelderGeordnet(feld).slice(optionen.ab) : listeUnterfelderGeordnet(feld);
  const wahl = listeFreigabeWahl(feld);
  const alleAngaben = !!(optionen && optionen.alleAngaben === true);
  let h = '<div class="liste-eintrag-form"' + (alleAngaben ? ' data-alle-angaben="1"' : '') + '>';
  for (const uf of unterFelder) {
    const pflichtMarker = uf.pflicht
      ? ' <span class="feld-pflicht-marker" aria-label="' + escapeAttr(STRINGS.pflichtMarker) + '">*</span>'
      : '';
    // U2-ADR-064 „das if": Unterfelder tragen dieselbe sichtbarWenn-Bedingung wie Sektorfelder,
    // ausgewertet gegen den EINTRAG. Anfangs-Sichtbarkeit aus dem geladenen Eintrag; das
    // Live-Umschalten beim Bearbeiten übernimmt _listenEintragBedingungVerdrahten. data-sub-zeile
    // ist der Anker fürs Umschalten. Ausgeblendete Zeilen bleiben im DOM (Werte gehen nicht
    // verloren); liesEintragAusDOM sammelt sie bewusst NICHT (nicht zutreffend → kein Wert).
    const aus = !_listeZeileSichtbar(feld, uf, eintrag || {}, alleAngaben);
    const lang = !!(optionen && optionen.bestehend === true && uf.hint && !_hintBehindInfo(feld.id, uf.id) && _hinweisLang(uf));
    h += '<div class="feld-zeile feld-zeile-sub" data-sub-zeile="' + escapeHTML(uf.id) + '"' + (lang ? ' data-hinweis-lang="1"' : '') + (aus ? ATTR_HIDDEN : '') + '>';
    // Muster 26 (Hilfe): die Erklärung der elterlichen Sorge steht hinter einem Info-Zeichen nach der Beschriftung, nicht als Absatz unter dem Feld.
    const infoId = (uf.hint && (lang || _hintBehindInfo(feld.id, uf.id))) ? infoKennung() : null;
    // Hinter dem Info-Zeichen trägt der Hinweis nur die Kennung seines Textes (aria-describedby); sein Absatz entfällt.
    const ufHinweis = infoId ? { id: infoId + '-text', html: '' } : (uf.hint ? feldHinweisHTML(uf.hint, { aufklapper: uf.hinweisAufklapper === true }) : null);
    const beschriftung = '<div class="feld-label">' + escapeHTML(uf.label) + pflichtMarker + '</div>';
    h += infoId ? infoBeschriftungHTML(infoId, beschriftung, uf.label, uf.hint) : beschriftung;
    // `nurAnzeige` (U2-ADR-440/-467) gilt auch in der Listenzeile: angezeigt, nicht bearbeitbar — und darum von
    // liesEintragAusDOM nicht gesammelt (kein Eingabeelement), der gespeicherte Wert bleibt unberührt.
    if (uf === wahl) h += _wahlChipsHTML(uf, eintrag ? eintrag[uf.id] : undefined);   // die Wahl als Chips, samt ihrem Wert-Behälter
    else h += '<div class="feld-wert">' + (uf.nurAnzeige === true
      ? feldWertHTML(uf, eintrag ? eintrag[uf.id] : undefined)
      : _eingabenBeschreiben(feldInputHTML(uf, eintrag ? eintrag[uf.id] : undefined, feld.id, undefined, eintrag), ufHinweis && ufHinweis.id)) + '</div>';
    if (ufHinweis) h += ufHinweis.html;
    h += '</div>';
  }
  return h + '</div>';
}

// Conditional Fields (UX-Spec V/Spec 30.05.) — ein Feld kann eine `sichtbarWenn`-Bedingung
// tragen. Form: { feld: '<feldId>', wert: '<wert>' | ['<wert>', …] }  (Gleichheit mit einem
// anderen Feld im selben Kontext; ein Array trifft, wenn EINER der Werte gleich ist). Fehlt
// sichtbarWenn, ist das Feld immer sichtbar. Renderer nutzt das, um conditional Felder
// auszublenden (z. B. KI-Verfügung Fragen 2–4 nur, wenn Grundsatz = ja). U2-ADR-064: dieselbe
// Prädikat-Funktion wertet auch Listen-Unterfelder aus — dann ist der Datenkontext (sektorDaten)
// der EINTRAG, nicht der Sektor. So blendet z. B. eine Vollmacht das Feld „beurkundende Stelle"
// nur bei notarieller/beglaubigter Form ein (Array-Wert). U2-ADR-065: zusätzlich `minAnzahl` —
// sichtbar nur, wenn das referenzierte Feld ein Array mit ≥ minAnzahl Einträgen ist (z. B. der
// Vertretungs-Modus nur bei mehr als einer bevollmächtigten Person).
/* Abnahme 17.09.2026 (G-6): Felder, die eine MIGRATION angelegt hat, um eine alte Angabe aufzufangen
   („— frühere Angabe", „(noch nicht übernommen)"). Sie sind Auffangbecken, keine Eingabefelder: ohne Wert
   stehen sie nirgends — nicht im Bereich, nicht im Situationsblatt, nicht in einer Statuskarte. Mit Wert
   bleiben sie sichtbar, damit die alte Angabe nicht verschwindet. Die Liste steht im Modul `altbestand-stufen`
   (nurMitWert), Kennungen ohne Bereich, weil
   `feldSichtbar` den Bereich nicht kennt; sie sind über alle Bereiche eindeutig.
   Wächter: tests/abgeloeste-felder-nur-mit-wert.test.js hält die Liste gegen die Beschriftungen im
   deutschen Textsatz — ein neues „frühere Angabe"-Feld ohne Eintrag hier wird rot. */
// Als Funktion, nicht als Konstante: `feldSichtbar` kann vor dieser Zeile laufen (Funktionen sind gehoben,
// `const` nicht) — die Menge entsteht beim ersten Aufruf.
function felderNurMitWert() {
  if (!felderNurMitWert.menge) felderNurMitWert.menge = Object.freeze(new Set(_eigenerWert(_ALTBESTAND_STUFEN, 'nurMitWert') || []));
  return felderNurMitWert.menge;
}
/* RUHENDE FELDER (23.10.2026, Pro P2, Entscheidung „ein ganzes Produkt“): das Spiegelbild der ruhenden Bereiche eine Ebene tiefer.
   Ein Produkt, das eingebaute Bereiche ersetzt (`_BEREICH_IDS_ERSETZT`, heute Pro), führt die privaten Bereiche nicht — und bietet
   darum auch die privaten Felder der eingebauten Bereiche, die es führt, nicht an (Marke `privat` an der Felddefinition, z. B. der
   Familienstand in identity). Die Definition bleibt in beiden Produkten dieselbe (Daten-Antworten gleich, Entscheidung 16.09.2026);
   nur die Sichtbarkeit unterscheidet sich. Trägt die Datei einen Wert, ist das Feld sichtbar: geweckt, wie ein ruhender Bereich.
   Keine Bereichs- oder Produktkennung hier. Eine nicht öffentliche Probe hält es fest (pro-de mit und ohne Wert).
   Ausnahme (29.10.2026): ein privates Feld, das eine Vorlage des Produkts liest, öffnet „ergänzen“ an ihrer Karte
   (`_FELDER_GEOEFFNET_SITZUNG`, s. VORLAGEN ERGÄNZEN). */
function feldNichtAngeboten(feld) {
  return !!(feld && feld.privat === true && _BEREICH_IDS_ERSETZT.length && !_FELDER_GEOEFFNET_SITZUNG.includes(feld.id));
}
function feldNurMitWert(feld) {
  // `feld.nurMitWert` (U2-ADR-440): die abgeleiteten Festlegungen der Patientenverfügung — nur sichtbar, wenn der Assistent sie schrieb.
  return !!(feld && (felderNurMitWert().has(feld.id) || feld.nurMitWert === true || feldNichtAngeboten(feld)));
}
function feldNurMitWertUndLeer(feld, wert) { return feldNurMitWert(feld) && !feldEingetragen(feld, wert); }
/* Eine Sektion, deren Felder alle nicht angeboten und leer sind, erscheint nicht (RUHENDE FELDER, s. dort) — weder als Überschrift
   noch im Inhaltsverzeichnis. Eine Sektion mit nur verborgenen Feldern anderer Art bleibt wie bisher. */
function sektionNichtAngeboten(sek, sektorDaten) {
  const felder = (sek && sek.felder) || [];
  return felder.length > 0 && felder.every((f) => feldNichtAngeboten(f) && !feldEingetragen(f, sektorDaten ? sektorDaten[f.id] : undefined));
}

/* Option je Zeile (18.10.2026): eine Auswahl-Option darf ein `sichtbarWenn` tragen, in derselben Form wie ein Feld; ausgewertet wird
   gegen die Zeile (Listen-Unterfelder) bzw. die Sektor-Daten. Ohne `sichtbarWenn` ist jede Option sichtbar. Gerüst-Mechanismus:
   welche Option wo gilt, steht im Template. Die Probe dazu liest die Bereichs-Templates und läuft im Kanon. */
function optionSichtbar(o, daten) {
  if (!o || typeof o !== 'object' || !o.sichtbarWenn) return true;
  return feldSichtbar({ sichtbarWenn: o.sichtbarWenn }, daten || {});
}
/* SICHTBARKEIT-KASKADE (Befund 02.11.2026, Fix mit Wort vom 02.11.2026). Ein Tor wird gegen den WIRKSAMEN Wert seines Torfelds
   ausgewertet: Ist das Torfeld T selbst verborgen (rekursiv, über dieselbe Regel), gilt sein Wert als `undefined` — der
   gespeicherte Wert bleibt liegen (es wird nichts gelöscht), er steuert nur nichts mehr. Vorher blieb ein Folgefeld F sichtbar,
   solange T seinen Wert behielt, und der Listendialog speicherte F ohne T (Beispiel: `whatRestriction` hängt an `organDonation`,
   das nur bei der Patientenverfügung gilt).
   - `geschwister` (dritter Parameter) ist der GELTUNGSBEREICH: die Felddefinitionen, unter denen die Torfelder gesucht werden —
     bei einem Abschnittsfeld alle Felder des Bereichs (`bereichFelder(s)`), bei einem Listen-Unterfeld die Unterfelder der Liste.
     Steht das Torfeld nicht darin, gilt sein Rohwert (wie bisher). Ohne dritten Parameter wertet die Funktion wie bisher nur den
     Rohwert aus; ein Wächter der Suite verlangt ihn an jedem Aufruf im Kern (Positivliste mit Grund).
   - Semantik „wirksamer Wert“, nicht „Torfeld muss sichtbar sein“: bei `sichtbarWenn` und `minAnzahl` ist das dasselbe; bei
     `verborgenWenn` gilt U2-ADR-109 — fehlt die Unterscheidung (Torfeld verborgen), bleibt das Feld sichtbar.
   - Zyklusschutz: `besucht` trägt die Felder des laufenden Pfads; trifft die Rekursion eines davon wieder, gilt dort der Rohwert.
   Befund SICHTBARKEIT-KASKADE, mit Probe und Wächter in der Suite. */
// Die Zwischenspeicher hängen an der Funktion, nicht an einer `const` daneben: `feldSichtbar` kann schon beim Laden laufen, bevor
// eine Bindung weiter unten im Skript initialisiert ist.
function _feldKarte(geschwister) {
  const speicher = _feldKarte.speicher || (_feldKarte.speicher = new WeakMap());
  let k = speicher.get(geschwister);
  if (!k || k.n !== geschwister.length) {
    const m = new Map();
    for (const f of geschwister) if (f && typeof f.id === 'string' && !m.has(f.id)) m.set(f.id, f);
    k = { n: geschwister.length, m };
    speicher.set(geschwister, k);
  }
  return k.m;
}
// Alle Felder eines Bereichs über die Abschnitte hinweg — der Geltungsbereich eines Abschnittsfelds. Nimmt das Bereichsobjekt
// oder seine Kennung; zwischengespeichert am Bereichsobjekt, neu gebaut, wenn sich Abschnitte oder Feldzahl ändern.
function bereichFelder(sOderId) {
  const speicher = bereichFelder.speicher || (bereichFelder.speicher = new WeakMap());
  const s = (typeof sOderId === 'string') ? SEKTOR_BY_ID[sOderId] : sOderId;
  if (!s || !Array.isArray(s.sektionen)) return [];
  let n = 0;
  for (const sek of s.sektionen) n += (sek && Array.isArray(sek.felder)) ? sek.felder.length : 0;
  const alt = speicher.get(s);
  if (alt && alt.sektionen === s.sektionen && alt.n === n) return alt.felder;
  const felder = s.sektionen.flatMap((sek) => (sek && Array.isArray(sek.felder)) ? sek.felder : []);
  speicher.set(s, { sektionen: s.sektionen, n, felder });
  return felder;
}
function _wirksamerWert(torId, daten, geschwister, karte, besucht) {
  const roh = daten ? daten[torId] : undefined;
  if (!karte) return roh;
  const t = karte.get(torId);
  if (!t || besucht.has(torId)) return roh;
  return _feldSichtbarIntern(t, daten, geschwister, besucht) ? roh : undefined;
}
function feldSichtbar(feld, sektorDaten, geschwister) {
  return _feldSichtbarIntern(feld, sektorDaten, geschwister, null);
}
function _feldSichtbarIntern(feld, sektorDaten, geschwister, besuchtVorher) {
  if (!feld) return true;
  if (feldNurMitWertUndLeer(feld, sektorDaten ? sektorDaten[feld.id] : undefined)) return false;
  const karte = Array.isArray(geschwister) && geschwister.length ? _feldKarte(geschwister) : null;
  const besucht = new Set(besuchtVorher || []);
  if (typeof feld.id === 'string') besucht.add(feld.id);
  const wertVon = (id) => _wirksamerWert(id, sektorDaten, geschwister, karte, besucht);
  /* U2-ADR-109 — NEGATIVES Gate, nach der Form von U2-ADR-102: `verborgenWenn` versteckt ein Feld
     NUR, wenn die Diskriminante einen der genannten Werte trägt. Fehlt sie, bleibt alles sichtbar.
     Warum nicht `sichtbarWenn` (das positive Gate, das es hier schon gibt): eine Zeile OHNE `art`
     — die es nach der Migration des Alt-Freitextes ausdrücklich gibt — würde damit ALLE
     art-abhängigen Felder verstecken. Die Bürgerin sähe eine fast leere Zeile und keinen Weg
     hinein. Genau dieser Fall war am 26.07. der Grund, U2-ADR-102 negativ zu bauen.
     Beide Formen dürfen nebeneinander stehen; ist keine gesetzt, ist das Feld sichtbar. */
  /* „Verborgen solange Feld X leer“ (Abnahme v998, Fund 7 der Gestaltungsleitung): trägt `wert` den leeren Wert (''), trifft das Tor
     auch dann, wenn die Diskriminante fehlt oder leer ist — so zeigt der Eintrag der Kinder und Schutzbefohlenen erst die Art und
     danach die übrigen Angaben. Was die Zeile schon trägt, bleibt sichtbar (der Alt-Freitext ohne Art, U2-ADR-109): nichts, was
     eingetragen ist, verschwindet hinter dem Tor. */
  if (feld.verborgenWenn) {
    const v = feld.verborgenWenn;
    if (v && typeof v === 'object') {
      const istV = wertVon(v.feld);   // wirksamer Wert: ein verborgenes Torfeld zählt als leer (SICHTBARKEIT-KASKADE)
      const liste = Array.isArray(v.wert);
      const trifft = (liste ? v.wert.includes(istV) : istV === v.wert)
        || (!verborgenWennWertBelegt(istV) && (liste ? v.wert.includes('') : v.wert === ''));   // fehlend und leer treffen den Wert ''
      // Die Ausnahme „nur wegen leer“ fragt den ROHEN Wert: ein Torfeld, das nur leer zählt, weil es selbst verborgen ist, öffnet nichts.
      const nurWegenLeer = !verborgenWennWertBelegt(sektorDaten ? sektorDaten[v.feld] : undefined);
      if (trifft && !(nurWegenLeer && feldEingetragen(feld, sektorDaten ? sektorDaten[feld.id] : undefined))) return false;
    }
  }
  if (!feld.sichtbarWenn) return true;
  const b = feld.sichtbarWenn;
  if (!b || typeof b !== 'object') return true;
  const ist = wertVon(b.feld);
  if (typeof b.minAnzahl === 'number') return Array.isArray(ist) && ist.length >= b.minAnzahl;
  return Array.isArray(b.wert) ? b.wert.includes(ist) : ist === b.wert;
}

// Render einer Feld-Zeile (Label + Wert/Input + optionaler Hint + Urheberschafts-Beleg).
// Sektor-agnostisch — operiert ausschließlich über die Felddefinition.
// „Die Herausgabe kommt ohne Kästchen aus" (12.08.2026), Zug 5: der Sensibel-Knopf
// an der Feldzeile (A64, 30.07.2026, Beleg U2-ADR-012 §4) ist entfernt — die einzige
// verbleibende Bedienstelle für Sensibilität ist jetzt der Herausgabe-Dialog
// (`flowExportUebersicht`). Was UNVERÄNDERT bleibt: die Schema-Vorgabe `feld.sensibel`, die
// Zurückhaltung im Export, `feldIstSensibel` als der eine Prüfpfad. `sensibelKnopfHTML` war
// allein sein Erzeuger — mit ihm entfernt.
/* SCHREIBWEG-ANGABE (Produktentscheidung, 18.08.2026 — A320, Nebenbefund N1 aus A317).

   DIE REGEL: Die Gültigkeits-EINGABE wird nur dort gerendert, wo der Schreibweg sie erreicht.

   Sie ist ausdrücklich KEINE Ausnahme für den Situations-Renderweg. Der Fehler, aus dem sie
   kommt, war allgemein: Sichtbarkeit und Schreibbarkeit sind zwei verschiedene Dinge — der
   Renderer zeigte die Zeile an jedem Datumsfeld, der Schreibweg (`verdrahteSektorEingaben`) ist
   aber CONTAINER-gebunden und greift nur, wo er gerufen wird. Am Situationsblatt stand darum eine
   Eingabe, die nichts speicherte. Wer nur diesen einen Pfad ausnähme, hätte den Sonderfall behoben
   und die Ursache stehengelassen — ein künftiger dritter Renderweg machte denselben Fehler wieder.

   WARUM EINE ANGABE AM AUFRUF und keine Prüfung auf den Bereichsnamen: eine Verzweigung auf
   `sektorId.startsWith('sit:')` wäre Namenswissen im Kern — genau die Häufung, die A294 aufgelöst
   hat und die der dortige Wächter fängt. Der Aufrufer dagegen WEISS, ob er gleich verdrahtet;
   er sagt es, statt dass der Kern es errät.

   VOREINSTELLUNG IST `false`: ein neuer Renderweg bekommt keine stumme Eingabe, sondern muss sich
   ausdrücklich dazu bekennen. Die Behauptung wird geprüft — `tests/m1-gueltigkeit-schreibweg-angabe.test.js`
   und die E2E-Probe am echten Situations-Schirm.

   DIE ANZEIGE einer bereits gesetzten Gültigkeit bleibt davon unberührt (Lesemodus): sie ist Text,
   kein Bedienelement, und behauptet nichts über einen Schreibweg. */
/* FELD-HINWEIS-NICHT-VERKNUEPFT (Audit 06.09.2026, WCAG 1.3.1): ein Hinweis an einem Eingabefeld entsteht nur hier, mit einer je
   Seite eindeutigen id, und jedes Eingabeelement des Felds verweist per aria-describedby darauf. Ein Vorleseprogramm liest den
   Hinweis dann mit dem Feld vor, nicht als loses Element danach. Wächter: tests/feld-hinweis-verknuepft.test.js. */
let _feldHinweisZaehler = 0;
/* HINWEIS MIT AUFKLAPPER (Gestaltungsleitung zu U2-ADR-518, 02.11.2026): ein Feld mit `hinweisAufklapper: true` zeigt von seinem Hinweis
   nur den ersten Satz; der Rest steht hinter dem Aufklapper „Mehr zur Rechtslage“ (STRINGS.feldHinweisMehr). Der Wortlaut bleibt EIN Text
   unter `.hint`, unverändert in jeder Sprache und in jedem Produkt; geteilt wird erst beim Zeichnen. Satzende ist ein Punkt, Frage- oder
   Ausrufezeichen, dem Leerraum und ein Großbuchstabe folgen und das nicht hinter einem einzelnen Buchstaben steht — „Abs. 3“ und
   „z. B. Kliniken“ trennen darum nicht, ein Titel wie „Dr. Muster“ schon (ein solcher Hinweis braucht die Eigenschaft nicht). Findet sich kein Satzende, steht der Hinweis
   ganz da. Das aria-describedby des Felds zeigt auf den ersten Satz; der Rest ist mit dem Aufklapper erreichbar. Der Aufklapper trägt
   die Klasse des Hinweises mit (Schrift und Platz wie der Hinweis) und nur ohne id, damit genau ein Element den verknüpften Text trägt.
   Probe: tests/feld-hinweis-aufklapper.test.js. */
function feldHinweisTeilen(text) {
  const t = String(text == null ? '' : text);
  // Ohne Lookbehind (ältere Browser starten sonst das Skript nicht): der Text vor dem Satzzeichen wird am Ende geprüft.
  const satzende = /[.!?](\s+)(?=\p{Lu})/gu;
  let m;
  while ((m = satzende.exec(t)) && /(?:^|[\s(])\p{L}$/u.test(t.slice(0, m.index))) satzende.lastIndex = m.index + 1;
  if (!m) return null;
  const ende = m.index + 1;
  return { sichtbar: t.slice(0, ende), trenner: m[1], mehr: t.slice(ende + m[1].length) };
}
