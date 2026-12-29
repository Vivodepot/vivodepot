
// `verweis`-Adresse zur ANZEIGE freigeben — nur `https:`, sonst null. Läuft am RENDER-Ort noch
// einmal, obwohl `validateTemplate` dieselbe Prüfung schon beim Einlass fährt: ein Renderer, der
// einer gespeicherten Definition blind vertraut, ist der falsche Ort, die einzige Prüfung zu
// lassen (Verteidigung in der Tiefe — dieselbe Haltung wie bei `_brandingTopbarKontrastText`,
// das die AA-Probe ebenfalls am Anzeige-Ort noch einmal fährt, nicht nur beim Einlass).
function _verweisZielGeprueft(ziel) {
  if (typeof ziel !== 'string' || ziel === '') return null;
  let url;
  try { url = new URL(ziel); } catch (e) { return null; }
  return url.protocol === 'https:' ? ziel : null;
}
function feldWertHTML(feld, roh) {
  if (!feldEingetragen(feld, roh)) return '<span class="leer">' + STRINGS.leerZustand + '</span>';
  if (feld.typ === 'checkbox') return escapeHTML(STRINGS.jaHaekchen);   // B07: wie _wertTextMenschlich, nie „true“
  if (rechtsraumCodeWertIst(roh)) return escapeHTML(rechtsraumCodeWertText(roh));   // U2-ADR-482
  // Paket 3 (F-5): codierter Wert → der Anzeige-Name. Der Code steht seit 07.10.2026 nicht mehr daneben (Entscheidung „keine
  // technischen Markierungen in der Benutzersicht“); er bleibt im Wert und in jedem maschinenlesbaren Export.
  if (istCodierterWert(roh)) {
    // Ein Altwert (Einzelwert statt Chip) aus einer Liste mit herkunftPflicht geht durch dieselbe Anzeigestelle wie ein Chip.
    const herkunft = roh.systemId ? liesCodeListe(roh.systemId) : null;
    if (herkunft && herkunft.herkunftPflicht) return codeChipInhaltHTML(herkunft, { text: roh.anzeigeName, code: { code: roh.code } });
    return escapeHTML(roh.anzeigeName);
  }
  if (feld.codeListe) {
    // Chip-Mechanik (E1 Option C): jeder Chip mit Code trägt sein eigenes dezentes Code-Label.
    const liste = liesCodeListe(feld.codeListe);
    const arr = Array.isArray(roh) ? roh : [];
    return listedHTML(arr.map(c => {
      if (!c || typeof c.text !== 'string') return '';
      return codeChipInhaltHTML(liste, c, feld.chipAngaben);
    }).filter(Boolean));
  }
  if (feld.typ === 'ref') {
    // ref:mappe (U2-ADR-013) → Thumbnail + Beschriftung; Person/Institution → Name.
    if ((feld.entitaet || 'person') === 'mappe') return mappeRefAnzeigeHTML(roh);
    // {ref, override} → Entität (Person oder Institution, je nach feld.entitaet) auflösen;
    // override (String) hat Vorrang vor dem Lookup. U2-ADR-008-Propagation.
    const name = entitaetAnzeige(roh, feld.entitaet || 'person', true);
    // A210 (Auftragskette 14.08.2026, Glied 9): NICHT hier klickbar gemacht — feldWertHTML läuft
    // laut feldZeileHTML nur, wenn darf===false (Notfall/Angehörige, reiner Schreibschutz-Pfad).
    // Ein Klick-Ziel zu institutionAktualisieren wäre dort ein Rechte-Loch (eine Person mit nur
    // Lesezugriff könnte fremde Institutionsdaten ändern). Der Zugang sitzt stattdessen in
    // feldInputHTML (nur wenn darf===true gerendert wird).
    return name ? escapeHTML(name) : '<span class="leer">' + STRINGS.leerZustand + '</span>';
  }
  if (feld.typ === 'refMehrfach') {
    // U2-ADR-065: Array von {ref,override} → Namen escaped; nie das rohe Array. Ab zwei Einträgen
    // sichtbar nummeriert (<ol>) statt nur kommagetrennt — die gespeicherte Reihenfolge ist im
    // Bearbeiten-Zustand längst bedienbar (↑/↓, U2-ADR-065-Familie), war in der reinen Anzeige aber
    // nicht erkennbar (Fund: Krisenvorsorge-Bestandsaufnahme 02.08.2026). Betrifft z. B.
    // `hauptpflegeperson` — im Notfall ist erkennbar, WER an erster Stelle steht. Bei genau einem
    // Eintrag ist eine Reihenfolge bedeutungslos, bleibt beim schlichten Namen (keine „1."-Zier).
    const arr = Array.isArray(roh) ? roh : [];
    const namen = arr.map(e => entitaetAnzeige(e, feld.entitaet || 'person', true)).filter(Boolean);
    if (!namen.length) return '<span class="leer">' + STRINGS.leerZustand + '</span>';
    if (namen.length === 1) return escapeHTML(namen[0]);
    return '<ol class="refm-anzeige-liste">' + namen.map(n => '<li>' + escapeHTML(n) + '</li>').join('') + '</ol>';
  }
  if (feld.typ === 'auswahl') {
    // Wert ist der maschinelle Schlüssel; im Render zeigen wir das Label der gewählten Option.
    const opt = (Array.isArray(feld.optionen) ? feld.optionen : []).find(o => o.wert === roh);
    return escapeHTML((opt && opt.label) || String(roh));
  }
  if (feld.typ === 'mehrfachauswahl') {
    // Array → Labels, „, "-getrennt und escaped. Nie das rohe Array (Auflage 1).
    const werte = Array.isArray(roh) ? roh : [roh];
    const opts = Array.isArray(feld.optionen) ? feld.optionen : [];
    return escapeHTML(_aufzaehlungVerbinden(werte.map(w => { const o = opts.find(x => x.wert === w); return (o && o.label) || String(w); })));
  }
  if (feld.typ === 'datum') return escapeHTML(_datumDeutsch(roh));
  if (feld.typ === 'zahl') { const z = zahlAnzeigen(roh); return escapeHTML(z != null ? z : String(roh)); }
  if (feld.typ === 'textarea') {
    // Zeilenumbrüche erhalten — escapeHTML wandelt sie nicht, CSS white-space:pre-wrap zeigt sie.
    return '<span class="feld-mehrzeilig">' + escapeHTML(String(roh)) + '</span>';
  }
  if (feld.typ === 'liste') {
    if (!Array.isArray(roh) || roh.length === 0) return '<span class="leer">' + STRINGS.leerZustand + '</span>';
    // Mit unterFelder: pro Eintrag eine Zusammenfassungs-Zeile aus den eingetragenen Sub-Werten.
    // Ohne unterFelder: die Anzahl (Listen-UI ohne Schema).
    if (!Array.isArray(feld.unterFelder) || !feld.unterFelder.length) {
      return escapeHTML(satzMit(nachZahl(roh.length, STRINGS.listenEintragSg, STRINGS.listenEintragPl), { n: roh.length }));
    }
    let h = '<ul class="liste-eintraege">';
    for (let i = 0; i < roh.length; i++) {
      // Am Bildschirm Beschriftung über Wert (Nachtrag U2-ADR-497, 01.11.2026); der Text-Weg bleibt bei der Zusammenfassung.
      const zeileHTML = listenEintragZeileHTML(feld, roh[i]);
      // Record-Anker (rec-<id>) für den Cross-Sektor-Verweis-Feinsprung (U2-ADR-071-Nachtrag); nur bei stabiler id.
      const ankerAttr = (roh[i] && roh[i].id) ? (' id="rec-' + escapeHTML(String(roh[i].id)) + '"') : '';
      h += '<li data-eintrag="' + escapeAttr(i) + '"' + ankerAttr + '>' +
        (zeileHTML ? '<span class="liste-eintrag-zusammenfassung">' + zeileHTML + '</span>' : '<span class="leer">' + STRINGS.leerZustand + '</span>') +
        '</li>';
    }
    return h + '</ul>';
  }
  if (feld.typ === 'verweis') {
    // Fixer Definitions-Wert (`feld.ziel`), KEIN Bürgerin-Eintrag — `roh` bleibt unbenutzt,
    // wie bei `hinweis`. Sichtbares Ziel statt eines blossen "hier klicken": auf einem
    // gedruckten Blatt ist ein Link ohne sichtbare Adresse wertlos (Auftrag).
    const ziel = _verweisZielGeprueft(feld.ziel);
    if (!ziel) return '<span class="leer">' + STRINGS.leerZustand + '</span>';
    return '<a href="' + escapeHTML(ziel) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(ziel) + '</a>';
  }
  return escapeHTML(String(roh));
}

/* Ein Datum in einer Listen-Zusammenfassung trägt seine Beschriftung und steht deutsch (Befund 28.09.2026, Demo-Prüfung):
   „… · 2026-08-10 · 2026-10-15“ sagte nicht, welches Datum die Frist ist, und stand als ISO da. Ohne Beschriftung bleibt
   wenigstens das deutsche Datum. Dieselbe Regel in der Lese-App; Wächter: tests/listen-zusammenfassung-datum.test.js. */
function _datumMitBeschriftung(label, iso, named = labelled) {
  const d = _datumDeutsch(iso);
  return label ? named(label, d) : d;
}

// Pure Zusammenfassung der eingetragenen Sub-Werte eines Listen-Eintrags. Trennzeichen ' · '.
// Skalare Sub-Werte als String; ref-Sub-Werte über entitaetAnzeige aufgelöst. Auswahl-Sub-Werte
// als Optionen-Label (nicht der maschinelle Schlüssel). Leere Sub-Werte werden übersprungen.
// Block-1-Nachtrag (17.07.2026): `uf.unterdrueckeInZusammenfassungWennGesetzt` (Geschwister-Feld-
// id) lässt ein Unterfeld hier aus, wenn dieses Geschwisterfeld im selben Eintrag gesetzt ist —
// generisches Schema-Flag gegen Sammelbegriff+genauere-Art-Dopplung (z. B. Instrument-Typ neben
// Vollmacht-Art), keine Feld-id-Sonderbehandlung im Code.
// Nachbesserung (20.07.2026): `feld.zusammenfassungFelder` (Array von Unterfeld-ids, deklariert
// auf der liste selbst) ist eine Positivliste — ist sie gesetzt, erscheinen NUR ihre Felder, egal
// wie viele weitere Unterfelder gefüllt sind (Geräte-Befund: eine lange Zeile aus allen gefüllten
// Feldern wurde unlesbar). Fehlt das Array, bleibt das alte „alles zeigen"-Verhalten unverändert —
// die anderen liste-Felder der App brauchen dafür keine Änderung.
// `opt.sektorId` gesetzt UND `opt.inklSensibel` nicht true: Listen-Unterfelder mit
// `unterfeldIstSensibel` werden ausgelassen (Export-Pfad, Zug 1 Sensibel-Architektur).
// Ohne `opt` (die meisten Aufrufer — Bildschirm-Lese-/Bearbeiten-Sicht, Lösch-Rückfrage):
// unverändertes Verhalten, die Bürgerin sieht ihre eigenen Daten immer vollständig.
/* Die Beschriftung eines (Unter-)Felds in einer Ausgabe (Notfallblatt, PDF, Lese-App, Zusammenfassung, Prüftermine): die eigene
   Ausgabe-Beschriftung aus dem Textsatz, sonst die Eingabe-Beschriftung. Die Ausgabewege nehmen die Beschriftung von hier, nie direkt
   vom Feld (Wächter: tests/ausgabe-beschriftung-statt-eingabehinweis.test.js). */
function feldAusgabeBeschriftung(uf) {
  if (!uf) return '';
  if (typeof uf.ausgabeLabel === 'string' && uf.ausgabeLabel.trim()) return uf.ausgabeLabel;
  return typeof uf.label === 'string' ? uf.label : '';
}
function listenEintragZusammenfassung(feld, eintrag, opt) {
  const voll = !opt || optFreigabe(opt);   // ohne opt: Bildschirm; mit opt ist es eine Ausgabe
  if (!eintrag || typeof eintrag !== 'object') return '';
  const o = opt || {}, join = o.data ? listedAsData : listed, named = o.data ? labelledAsData : labelled;
  const erlaubt = Array.isArray(feld.zusammenfassungFelder) ? new Set(feld.zusammenfassungFelder) : null;
  const teile = [];
  for (const uf of (feld.unterFelder || [])) {
    // Ein Anhang aus der Mappe gehört immer in die sprechende Zeile (Gestaltungsleitung 31.10.2026): sie sagt, dass er da ist.
    if (erlaubt && !erlaubt.has(uf.id) && !(uf.typ === 'ref' && uf.entitaet === 'mappe')) continue;
    // `o.feldFreigabe` (AUSGABE-LISTE-UNTERFELDER): die Freigabe des Felds trägt die Unterfelder, s. feldFreigabeTraegtUnterfelder.
    if (o.sektorId && !o.inklSensibel && unterfeldAusgabeSensibel(o.sektorId, feld.id, eintrag, uf, o.feldFreigabe)) continue;
    const w = eintrag[uf.id];
    if (!feldEingetragen(uf, w)) continue;
    // SICHTBARKEIT-KASKADE (Wort vom 02.11.2026): ein verborgenes Unterfeld — auch eines, dessen Torfeld selbst verborgen ist —
    // steht nicht in der Zeile. Die Lese-App hat ihre eigene Zusammenfassung (U2-ADR-102) und bleibt davon unberührt.
    if (!feldSichtbar(uf, eintrag, feld.unterFelder)) continue;
    if (feldDurchTeileErsetzt(uf, (k) => eintrag[k])) continue;   // U2-ADR-467: die Teile stehen schon da
    if (uf.unterdrueckeInZusammenfassungWennGesetzt) {
      const sib = eintrag[uf.unterdrueckeInZusammenfassungWennGesetzt];
      if (sib != null && sib !== '') continue;
    }
    /* Jedes Unterfeld trägt seine Beschriftung (Befund LESE-APP-UNTERFELD-OHNE-BESCHRIFTUNG, 02.10.2026; Kern und Lese-App
       gleich, wie bisher bei ja/nein und Datum). Ohne Beschriftung („Beispielbank · Frau Muster“) war in Notfallblatt, PDF und
       Lese-App nicht zu sehen, was Institut und was Vollmacht-Inhaber ist. Die Beschriftung kommt aus feldAusgabeBeschriftung
       (Ausgabe- vor Eingabe-Beschriftung, beide schon hydriert aus dem Textsatz).
       Ohne Beschriftung bleibt der Wert allein.
       Zwei Ausnahmen: Das Steuer-Unterfeld `instrument` nennt die Zeile selbst („Testament“), es bekommt keine Beschriftung.
       Und eine kuratierte Zeile (`zusammenfassungFelder`, die „sprechende Zeile“ der Vorsorge-Instrumente, U2-ADR-089) bleibt
       im Kern, wie sie ist: Daneben steht die Detailansicht, und „Bankvollmacht · Commerzbank“ ist dort gewollt. Dort tragen nur Datum und Häkchen ihre Beschriftung, ja/nein und die übrigen Werte stehen allein.
       Die Lese-App hat keine Detailansicht und beschriftet auch dort. */
    const kuratiert = !!erlaubt;
    const beschriftung = (uf.id === instrumentTypeField()) ? '' : (feldAusgabeBeschriftung(uf) || '');
    let text = '';
    if (uf.typ === 'checkbox') {
      // Ein Häkchen ist eine Aussage über sich selbst: die Beschriftung genügt, „true“ stünde roh da.
      if (beschriftung) teile.push(beschriftung);
      continue;
    } else if (uf.typ === 'ref') {
      if (kuratiert && uf.entitaet === 'mappe') { teile.push(STRINGS.anhangMitDokument); continue; }
      text = entitaetAnzeige(w, uf.entitaet || 'person', voll);
    } else if (uf.typ === 'refMehrfach') {
      text = join((Array.isArray(w) ? w : []).map(e => entitaetAnzeige(e, uf.entitaet || 'person', voll)).filter(Boolean));
    } else if (uf.typ === 'mehrfachauswahl') {
      // Wie die Lese-App: Klartext der Optionen, nie die rohen Schlüssel.
      const opts = Array.isArray(uf.optionen) ? uf.optionen : [];
      text = join((Array.isArray(w) ? w : [w]).map((x) => { const o = opts.find((y) => y.wert === x); return (o && o.label) || String(x); }).filter(Boolean));
    } else if (uf.typ === 'auswahl') {
      const opt = (Array.isArray(uf.optionen) ? uf.optionen : []).find(o => o.wert === w);
      text = (opt && opt.label) || String(w);
      if (kuratiert && text !== 'ja' && text !== 'nein') { teile.push(text); continue; }
    } else if (uf.typ === 'datum') {
      teile.push(_datumMitBeschriftung(beschriftung, w, named));
      continue;
    } else {
      text = String(w);
    }
    if (!text) continue;
    teile.push(beschriftung && !kuratiert ? named(beschriftung, text) : text);
  }
  return teile.join(' · ');
}

/* Die Bildschirm-Zeile eines Listen-Eintrags (Nachtrag U2-ADR-497, 01.11.2026): dieselben Unterfelder, Ausnahmen und Formen wie
   listenEintragZusammenfassung, aber als Teile `{ label, text }`. Am Bildschirm steht jede Beschriftung über ihrem Wert, ohne
   Doppelpunkt und ohne Trennpunkt; die Text-Ausgaben (PDF, Notfallblatt, Export, Löschrückfrage) behalten den String.
   `label` leer: der Wert steht allein (kuratierte Zeile, `instrument`, keine Beschriftung). `text` leer: ein Häkchen, die
   Beschriftung ist die Aussage. Verbunden ergeben die Teile genau die Zusammenfassung:
   label ? (text ? labelled(label, text) : label) : text, getrennt durch ' · '.
   Wächter: tests/eintragszeilen-beschriftung-ueber-wert.test.js (Gleichheit je Eintrag des Katalogs). */
function listenEintragTeile(feld, eintrag, opt) {
  const voll = !opt || optFreigabe(opt);   // ohne opt: Bildschirm; mit opt ist es eine Ausgabe
  if (!eintrag || typeof eintrag !== 'object') return [];
  const o = opt || {};
  const erlaubt = Array.isArray(feld.zusammenfassungFelder) ? new Set(feld.zusammenfassungFelder) : null;
  const teile = [];
  for (const uf of (feld.unterFelder || [])) {
    if (erlaubt && !erlaubt.has(uf.id) && !(uf.typ === 'ref' && uf.entitaet === 'mappe')) continue;
    if (o.sektorId && !o.inklSensibel && unterfeldAusgabeSensibel(o.sektorId, feld.id, eintrag, uf, o.feldFreigabe)) continue;
    const w = eintrag[uf.id];
    if (!feldEingetragen(uf, w)) continue;
    if (!feldSichtbar(uf, eintrag, feld.unterFelder)) continue;   // wie listenEintragZusammenfassung (SICHTBARKEIT-KASKADE)
    if (feldDurchTeileErsetzt(uf, (k) => eintrag[k])) continue;
    if (uf.unterdrueckeInZusammenfassungWennGesetzt) {
      const sib = eintrag[uf.unterdrueckeInZusammenfassungWennGesetzt];
      if (sib != null && sib !== '') continue;
    }
    const kuratiert = !!erlaubt;
    const beschriftung = (uf.id === instrumentTypeField()) ? '' : (feldAusgabeBeschriftung(uf) || '');
    let text = '';
    if (uf.typ === 'checkbox') {
      if (beschriftung) teile.push({ label: beschriftung, text: '' });
      continue;
    } else if (uf.typ === 'ref') {
      if (kuratiert && uf.entitaet === 'mappe') { teile.push({ label: '', text: STRINGS.anhangMitDokument }); continue; }
      text = entitaetAnzeige(w, uf.entitaet || 'person', voll);
    } else if (uf.typ === 'refMehrfach') {
      text = listed((Array.isArray(w) ? w : []).map(e => entitaetAnzeige(e, uf.entitaet || 'person', voll)).filter(Boolean));
    } else if (uf.typ === 'mehrfachauswahl') {
      const opts = Array.isArray(uf.optionen) ? uf.optionen : [];
      text = listed((Array.isArray(w) ? w : [w]).map((x) => { const oo = opts.find((y) => y.wert === x); return (oo && oo.label) || String(x); }).filter(Boolean));
    } else if (uf.typ === 'auswahl') {
      const op = (Array.isArray(uf.optionen) ? uf.optionen : []).find(x => x.wert === w);
      text = (op && op.label) || String(w);
      if (kuratiert && text !== 'ja' && text !== 'nein') { teile.push({ label: '', text }); continue; }
    } else if (uf.typ === 'datum') {
      // Wie _datumMitBeschriftung: das Datum trägt seine Beschriftung auch in der kuratierten Zeile.
      teile.push({ label: beschriftung, text: _datumDeutsch(w), datum: true });
      continue;
    } else {
      text = String(w);
    }
    if (!text) continue;
    teile.push({ label: beschriftung && !kuratiert ? beschriftung : '', text });
  }
  return teile;
}
/* HTML der Bildschirm-Zeile: je Teil ein `.liste-eintrag-feld`, darin die Beschriftung (`.liste-eintrag-label`) über dem Wert
   (`.liste-eintrag-wert`). Ein Teil ohne Beschriftung trägt nur den Wert, ein Häkchen seine Beschriftung als Wert. Alles maskiert.
   Leer, wenn der Eintrag nichts Anzeigbares trägt (die Aufrufer setzen dann den Leer-Zustand). */
function listenEintragZeileHTML(feld, eintrag) {
  let h = '';
  for (const t of listenEintragTeile(feld, eintrag)) {
    h += (t.datum ? '<span class="liste-eintrag-feld liste-eintrag-feld--datum">' : '<span class="liste-eintrag-feld">') +
      (t.label && t.text ? '<span class="liste-eintrag-label">' + escapeHTML(t.label) + '</span>' : '') +
      '<span class="liste-eintrag-wert">' + escapeHTML(t.text || t.label) + '</span></span>';
  }
  return h;
}

// Statuskarten (Klick-Dummy-validiert, Spezifikation der Informationsarchitektur vom 26.08.2026
// + Rollout Teilprojekt 3, ebenfalls vom 26.08.2026).
// Sektion-id -> Array von {name, felder: [Feld-IDs]}. NUR die hier gelisteten Sektionen rendern als
// Karten — jede Sektion, die hier NICHT auftaucht, rendert weiterhin flach wie bisher (renderSektor
// prüft das per Lookup, kein Fallback-Cluster nötig, weil eine fehlende Sektion einfach den alten
// Codepfad nimmt).
//
// Die Zuordnung steht im Inhalts-Modul `statuskarten`; ein Abschnitt kann seine Karten auch im Bereichs-Template tragen (`karten`).
// Ein Feld, das keine Karte nennt, erscheint in einer Karte „Weiteres“ (`feldgruppenKarteHTML`).
const SEKTION_STATUSKARTEN_CLUSTER = inhaltAusModul('statuskarten', 'objekt');

/* Jede Gruppe steht als Karte (Abnahme v998, M07). Ein Abschnitt ohne Eintrag in SEKTION_STATUSKARTEN_CLUSTER bekommt EINE Karte
   mit allen seinen Feldern, benannt nach dem Abschnitt (`_sektionKartenListe`): so steht keine Gruppe mehr als lose Zeilenfolge
   („Beschriftung links, Kasten rechts“) neben den Karten, und das gilt für jeden Bereich, auch für einen aus einer Vorlage.
   Eine Karte kann außerdem einen ganzen Abschnitt aufnehmen (`vereint: [Abschnitt-Kennung]`): die Felder des aufgenommenen Abschnitts
   stehen in dieser Karte, sein eigener Abschnitt entfällt. So steht „Frühere Namen“ einmal da und nicht als Karte und als Abschnitt.
   `anker` hält den Sprungpunkt des entfallenen Abschnitts (Suche, Inhaltsverzeichnis). */
function _vereinteAbschnittIds(sektionId) {
  const liste = _eigenerWert(SEKTION_STATUSKARTEN_CLUSTER, sektionId);
  return Array.isArray(liste) ? liste.flatMap((c) => c.vereint || []) : [];
}
// Nimmt ein anderer Abschnitt dieses Bereichs den Abschnitt `sekId` in eine Karte auf?
function _abschnittIstVereint(sektor, sekId) {
  return (sektor.sektionen || []).some((x) => x.id !== sekId && _vereinteAbschnittIds(x.id).includes(sekId));
}
// Die aufgenommenen Abschnitte eines Abschnitts, soweit der Bereich sie anbietet.
function _vereinteAbschnitte(sektor, sek, sektorDaten) {
  return _vereinteAbschnittIds(sek.id).map((id) => (sektor.sektionen || []).find((x) => x.id === id))
    .filter((x) => x && !sektionNichtAngeboten(x, sektorDaten));
}
// Die Karten eines Abschnitts: sein Eintrag in der Tabelle, sonst eine Karte mit allen seinen Feldern.
function _sektionKartenListe(sek) {
  return _sektionKartenAusTemplate(sek) || _eigenerWert(SEKTION_STATUSKARTEN_CLUSTER, sek.id) || [{ name: sek.label, felder: (sek.felder || []).map((f) => f.id) }];
}
// Die Karten, die ein Abschnitt selbst trägt (`karten` aus dem Bereichs-Template, geprüft in _templateKartenPruefen); sonst null.
function _sektionKartenAusTemplate(sek) {
  return (sek && Array.isArray(sek.karten) && sek.karten.length) ? sek.karten : null;
}

// Zählt eingetragene Felder eines Clusters aus den vollen Feld-Definitionen (nicht nur IDs) —
// gibt {eingetragen, gesamt} zurück. `alleFelder` ist die vollständige felder[]-Liste der Sektion
// (inkl. Definition, nicht nur IDs; sie ist bereits nach sichtbarWenn gefiltert — s. Aufrufer),
// `sektorId`/`sektorDaten` wie in renderSektor().
//
// FUND AUS DEM REVIEW (26.08.2026): `gesamt` zählte früher `clusterFelderIds.length` — die rohe
// Länge der KONFIGURIERTEN Cluster-Liste, unabhängig davon, ob ein Feld gerade sichtbar ist.
// `eingetragen` zählte dagegen nur IDs, die in `alleFelder` (bereits sichtbarWenn-gefiltert)
// auflösen. Ein ausgeblendetes Feld (z. B. `gueterstand`/`trennungsdatum`, die an
// `familienstand` gegated sind) senkte damit NIE `gesamt` — die Karte konnte bei jedem
// familienstand ausser 'verh'/'elp' nie „vollständig ausgefüllt" erreichen, selbst wenn
// buchstäblich jedes sichtbare Feld gefüllt war. `gesamt` zählt jetzt dieselbe Menge, die
// `eingetragen` schon zählte: nur IDs, die tatsächlich in `alleFelder` auflösen.
function _clusterZaehlung(clusterFelderIds, alleFelder, sektorId, sektorDaten) {
  let eingetragen = 0, gesamt = 0;
  for (const id of clusterFelderIds) {
    const feld = alleFelder.find(f => f.id === id);
    if (!feld) continue;
    gesamt++;
    if (feldEingetragen(feld, feldRohwert(sektorId, id, sektorDaten))) eingetragen++;
  }
  return { eingetragen, gesamt };
}

// Klartext-Status statt Zahl (Transplantat 1 aus dem Konzept-Dokument): „Ausweisnummer offen"
// statt „3 von 4 Angaben" — eine Zahl sagt nicht, WAS fehlt.
function feldgruppenStatusText(eingetragen, gesamt) {
  if (eingetragen === 0) return STRINGS.statuskarteLeer;
  if (eingetragen === gesamt) return STRINGS.statuskarteVollstaendig;
  return STRINGS.statuskarteTeilweise;
}

/* Die eingeklappte Karte sagt, dass sie aufgeht und was in ihr steckt (Abnahme v998, Fund 11): der Pfeil am Rand, darunter eine
   Zeile aus den ersten Beschriftungen („Hausärztin, Fachärzte, Termine u. a.“) und die Zahl der gefüllten von allen sichtbaren Feldern
   („0 von 5“). Die ganze Kopfzeile ist der Knopf (aria-expanded; die Kopfzeile folgt dem Zustand der Karte über `toggle`). Ist die Karte
   offen, stehen die Felder da, und die zweite Zeile entfällt. Texte: feldgruppeZahl, feldgruppeInhaltMehr. Eine eigene Probe
   hält das fest.
   Die Zeile steht ganz, ohne „…“ (Zielbild 05): je Feld nur der Name vor „ — “ („Aufenthaltstitel — gültig bis“ heißt hier
   „Aufenthaltstitel“), jeder Name einmal, und weitere Namen nur, solange die Zeile FELDGRUPPE_INHALT_ZEICHEN nicht überschreitet. */
const FELDGRUPPE_INHALT_ANZAHL = 3;
const FELDGRUPPE_INHALT_ZEICHEN = 30;
function feldgruppeInhaltText(sichtbareFelder, titel) {
  const alle = [];
  for (const f of sichtbareFelder) { const n = String(f.label || '').split(' — ')[0].trim(); if (n && !alle.includes(n)) alle.push(n); }
  if (!alle.length) return '';
  // Eine Zeile, die nur den Titel der Karte wiederholt („Frühere Namen u. a.“ unter „Frühere Namen“), sagt nichts: sie entfällt.
  if (titel && _titelGleich(alle[0], titel)) return '';
  const namen = [alle[0]];
  for (const n of alle.slice(1, FELDGRUPPE_INHALT_ANZAHL)) { if (listed(namen.concat(n)).length > FELDGRUPPE_INHALT_ZEICHEN) break; namen.push(n); }
  return listed(namen) + (alle.length > namen.length ? ' ' + STRINGS.feldgruppeInhaltMehr : '');
}
/* Ruhezustand eines Bereichs (Zielbild 05 „Identität & Person“, eine Seite statt vier): ab Werk stehen die ersten
   FELDGRUPPE_OFFEN_AB_WERK Gruppenkarten eines Bereichs offen, alle weiteren sind zu und zeigen in der Kopfzeile, was in ihnen
   steckt. Ein Eintrag in einer Karte öffnet sie nicht mehr: sonst stünde ein gefülltes Depot wieder ganz offen da. Was die
   Nutzerin auf- oder zuklappt, merkt sich die Sitzung je Karte (`_kartenZustand`, Schlüssel Bereich und Karte), damit eine Karte
   nach dem Speichern so bleibt, wie sie war. Offen bleibt außerdem eine Karte, deren Liste einen frisch angelegten, noch leeren
   Eintrag trägt. Gilt für jeden Bereich mit Gruppenkarten. */
const FELDGRUPPE_OFFEN_AB_WERK = 2;
const _kartenZustand = new Map();
let _kartenAbWerkOffenRest = FELDGRUPPE_OFFEN_AB_WERK;   // renderSektor setzt ihn je Bereich zurück
function _feldgruppenRuhezustandZuruecksetzen() { _kartenAbWerkOffenRest = FELDGRUPPE_OFFEN_AB_WERK; }
/* ══ EINTRAGEBEREICH (S.4c, 16.11.2026) — Liste | Detail nach dem Desktop-Dummy ═══════════════════════════════════════════════════
   Ein Bereich zeigt links die Liste seiner Rubriken und rechts das Detail der offenen Rubrik, statt einer langen Formularseite. Rubrik ist
   die Feldgruppe (Gruppenkarte); ein Abschnitt ohne Gruppenkarte, der etwas zeigt (ein Register), ist selbst eine Rubrik (`sek:<id>`).
   Die Felder, ihr Markup und das Speichern bleiben, wie sie sind: renderSektor baut die Abschnitte wie bisher, sammelt dabei die Rubriken
   (`_eintragRubriken`, feldgruppenKarteHTML trägt ein) und legt Liste und Detail darum. Das Detail zeigt nur die offene Rubrik
   (`data-rubrik-offen` an der Karte und an ihrem Abschnitt; die übrigen blendet der Stil aus — ein Attribut statt einer Klasse,
   damit Markup und Klassen der Karten bleiben, wie die Proben sie kennen). Ab Werk ist die erste Rubrik offen;
   die Wahl gilt je Bereich und überdauert das Neuzeichnen (`_eintragRubrikWahl`). Probe: tests/s4c-eintragebereich-geruest.test.js */
const _eintragRubrikWahl = new Map();
/* U-4 (D46/H04): am Handy zeigt der Bereich erst die Liste, dann das Detail; true = das Detail ist offen. Ab Werk nicht gesetzt (Liste zuerst). */
const _eintragDetailOffen = new Map();
let _eintragRubriken = null;            // nur während renderSektor ein Array
let _eintragSektionAktuell = null;
function eintragebereichRubrikSetzen(sektorId, schluessel) { _eintragRubrikWahl.set(String(sektorId), String(schluessel)); }
function eintragebereichDetailSetzen(sektorId, an) { _eintragDetailOffen.set(String(sektorId), !!an); }
function _eintragKarteMarkieren(d, schluessel) {
  const anfang = '<details class="feldgruppen-karte" data-karte="' + escapeAttr(schluessel) + '"';
  const i = d.indexOf(anfang);
  if (i < 0) return d;
  const ende = d.indexOf('>', i + anfang.length);
  const rest = d.slice(i + anfang.length, ende).replace(/ open(?=\s|$)/, '');
  // Nur die eigene Kopfzeile der Karte folgt dem Aufklappen, keine spätere Karte.
  const nach = d.slice(ende);
  const zuRest = /^><summary role="button" aria-expanded="false">/.test(nach) ? nach.replace('aria-expanded="false"', 'aria-expanded="true"') : nach;
  return d.slice(0, i) + anfang + rest + ' open data-rubrik-offen' + zuRest;
}
function _eintragSektionMarkieren(d, sektionId) {
  // Gesucht wird der Wert der Abschnitts-Kennung; davor muss das Attribut stehen.
  const marke = '"sek-' + escapeHTML(sektionId) + '"';
  const i = d.indexOf(marke);
  if (i < 4 || d.slice(i - 4, i) !== ' id=') return d;
  const a = d.lastIndexOf('<div', i);
  if (a < 0 || d.slice(a, i).indexOf('>') >= 0 || d.slice(a, i).indexOf('sektion--eingabe') < 0) return d;
  return d.slice(0, i + marke.length) + ' ' + 'data-rubrik-offen' + d.slice(i + marke.length);
}
/* AP 3 Bereichsseite, Variante 1 (Entscheidung 24.11.2026): die Rubriken eines Bereichs stehen in der Seitenleiste unter dem offenen Bereich, jede
   mit ihrem Stand („4/10“, „leer“); rechts steht die gewählte Rubrik in voller Breite. Die Liste im Inhalt und das Inhaltsverzeichnis darüber
   blendet der Stil ab 768 px aus; am Handy bleibt die Liste der Einstieg (mit Stand), die Unterliste der Seitenleiste entfällt dort.
   Der Zustand entsteht beim Zeichnen des Bereichs (eintragebereichHTML) und gilt bis zum nächsten Zeichnen des Inhalts. */
function eintragRubrikZahlText(r) {
  if (!r || typeof r.gesamt !== 'number' || !r.gesamt) return '';
  return r.eingetragen > 0 ? String(STRINGS.eintragRubrikZahl).replace('{n}', String(r.eingetragen)).replace('{m}', String(r.gesamt)) : STRINGS.eintragRubrikLeer;
}
function _seitenleisteRubrikenZeichnen() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  document.querySelectorAll('#sidebar .nav-rubriken').forEach((e) => e.remove());
  const z = _seitenleisteRubriken;
  if (!z || !z.zeilen || z.zeilen.length < 2 || aktiveAnsicht !== 'sektor') return;
  const leiste = document.getElementById('sidebar');
  const knopf = leiste && leiste.querySelector('[data-sektor="' + z.sektorId.replace(/"/g, '') + '"]');
  if (!knopf) return;
  // Mit Elementen gebaut, nicht als Text: die Liste trägt nur Klassen und Daten, keinen Satz.
  const neuEl = (tag, klasse) => { const e = document.createElement(tag); if (klasse) e.className = klasse; return e; };
  const liste = neuEl('ul', 'nav-rubriken');
  liste.setAttribute('aria-label', z.label);
  for (const r of z.zeilen) {
    const li = neuEl('li');
    const b = neuEl('button', 'nav-rubrik');
    b.type = 'button';
    b.setAttribute('data-nav-rubrik', r.schluessel);
    if (r.aktiv) b.setAttribute('aria-current', 'true');
    const titel = neuEl('span', 'nav-rubrik-titel'); titel.textContent = r.titel; b.appendChild(titel);
    if (r.stand) { const st = neuEl('span', 'nav-rubrik-stand'); st.textContent = r.stand; b.appendChild(st); }
    li.appendChild(b); liste.appendChild(li);
  }
  knopf.after(liste);
  liste.querySelectorAll('[data-nav-rubrik]').forEach((b) => {
    b.onclick = () => {
      const schluessel = b.getAttribute('data-nav-rubrik');
      eintragebereichRubrikSetzen(z.sektorId, schluessel);
      eintragebereichDetailSetzen(z.sektorId, true);
      renderContent(false);
      const l2 = document.getElementById('sidebar');
      const neu = l2 && l2.querySelector('[data-nav-rubrik="' + String(schluessel).replace(/"/g, '') + '"]');
      if (neu && neu.focus) neu.focus();
    };
  });
}
function eintragebereichHTML(s, rubriken, detail) {
  const gewaehlt = _eintragRubrikWahl.get(String(s.id));
  const aktiv = rubriken.find((r) => r.schluessel === gewaehlt) || rubriken[0];
  const n = sektorAngabenZahl(s);
  let liste = '<nav class="bereich-liste" aria-label="' + escapeAttr(s.label) + '"><div class="bereich-liste-kopf">' +
    '<span class="bereich-liste-name">' + escapeHTML(s.label) + '</span> · <span class="bereich-liste-zahl">' +
    escapeHTML(nachZahl(n, STRINGS.eintragListeZahlEins, STRINGS.eintragListeZahl).replace('{n}', String(n))) + '</span></div><ul class="bereich-liste-zeilen">';
  for (const r of rubriken) {
    liste += '<li><button type="button" class="bereich-liste-zeile" data-rubrik="' + escapeAttr(r.schluessel) + '" data-rubrik-sektion="' + escapeAttr(r.sektion) + '"' +
      (r === aktiv ? ' aria-current="true"' : '') + '><span class="bereich-liste-titel">' + escapeHTML(r.titel) + '</span>';
    if (r.inhalt) liste += '<span class="bereich-liste-inhalt">' + escapeHTML(r.inhalt) + '</span>';
    const _stand = eintragRubrikZahlText(r);
    if (_stand) liste += '<span class="bereich-liste-stand">' + escapeHTML(_stand) + '</span>';
    liste += '</button></li>';
  }
  liste += '</ul></nav>';
  // AP 3 (Variante 1, Entscheidung 24.11.2026): dieselben Rubriken stehen in der Seitenleiste unter dem offenen Bereich, mit Stand.
  _seitenleisteRubriken = { sektorId: String(s.id), label: s.label, zeilen: rubriken.map((r) => ({ schluessel: r.schluessel, titel: r.titel, stand: eintragRubrikZahlText(r), aktiv: r === aktiv })) };
  let d = detail;
  if (!aktiv.schluessel.startsWith('sek:')) d = _eintragKarteMarkieren(d, aktiv.schluessel);
  d = _eintragSektionMarkieren(d, aktiv.sektion);
  /* U-4 Schritt 2, D37: „Herausgeben“ im Kopf des Details. Der Knopf löst den vorhandenen Herausgeben-Weg des Bereichs aus
     (data-herausgeben unter dem Inhalt, flowHerausgeben); kein neuer Ausgabeweg. Wie dort erst, wenn der Bereich Daten trägt.
     Der alte Platz bleibt, bis U-5 ihn ersetzt. */
  const sektorDaten = (typeof data !== 'undefined' && data && data.sektoren && data.sektoren[s.id]) || {};
  const kopf = sektorHatDaten(s, sektorDaten)
    ? '<div class="bereich-detail-kopf"><button type="button" class="btn btn-sek" data-eintrag-herausgeben><span class="ico" aria-hidden="true"></span> ' +
      escapeHTML(STRINGS.herausgebenKnopf) + '</button></div>'
    : '';
  const zurueck = '<button type="button" class="bereich-detail-zurueck" aria-label="' + escapeAttr(STRINGS.eintragZurueckListe) +
    '" ' + 'data-eintrag-zurueck' + '><span class="ico" aria-hidden="true"></span> ' + escapeHTML(s.label) + '</button>';   /* nur am Handy sichtbar (Stil), führt zur Liste zurück */
  d = zurueck + kopf + d;   /* das Zeichen setzt eintragebereichVerdrahten, wie bei der Leiste (bt-herausgeben) */
  return '<div class="eintragebereich" data-baustein="eintragebereich" data-eintragebereich="' + escapeAttr(s.id) + '"' +
    (_eintragDetailOffen.get(String(s.id)) ? ' ' + 'data-detail-offen' : '') + '>' + liste + '<div class="bereich-detail">' + d + '</div></div>';
}
/* Eine Zeile der Liste öffnet ihre Rubrik; ein Sprung des Inhaltsverzeichnisses auf einen Abschnitt oder eine Karte ebenso. Neu gezeichnet
   wird wie nach dem Speichern, danach steht der Fokus auf der offenen Zeile. */
function eintragebereichVerdrahten(c, sektorId) {
  const eb = c.querySelector && c.querySelector('.eintragebereich');
  if (!eb) return;
  const oeffnen = (schluessel, ziel) => {
    eintragebereichRubrikSetzen(sektorId, schluessel);
    eintragebereichDetailSetzen(sektorId, true);
    renderContent(false);
    const z = document.querySelector('.bereich-liste-zeile[aria-current="true"]');
    if (ziel) { const e = document.getElementById(ziel); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'start' }); }
    else if (z && z.focus) z.focus();
  };
  eb.querySelectorAll('[data-rubrik]').forEach((b) => { b.onclick = () => oeffnen(b.getAttribute('data-rubrik')); });
  // Kurzzeile in einer anderen Rubrik (_feldVerweisZeileHTML): derselbe Weg wie ein Klick in der Liste.
  eb.querySelectorAll('[data-rubrik-sprung]').forEach((b) => { b.onclick = () => oeffnen(b.getAttribute('data-rubrik-sprung')); });
  const zk = eb.querySelector('[data-eintrag-zurueck]');
  if (zk) {
    const ico = zk.querySelector('.ico');
    if (ico) ico.innerHTML = svgIcon(ICONS.chevronRight);   // der Stil spiegelt es nach links; kein zweites Symbol
    zk.onclick = () => {
      eintragebereichDetailSetzen(sektorId, false);
      renderContent(false);
      const z = document.querySelector('.bereich-liste-zeile[aria-current="true"]');
      if (z && z.focus) z.focus();
    };
  }
  const hk = eb.querySelector('[data-eintrag-herausgeben]');
  if (hk) {
    const ico = hk.querySelector('.ico');
    if (ico) ico.innerHTML = svgIcon(ICONS.fileDown);
    hk.onclick = () => { const b = c.querySelector('[data-herausgeben]'); if (b) b.click(); };
  }
  c.querySelectorAll('.toc a[href^="#"]').forEach((a) => {
    a.onclick = (ev) => {
      const id = String(a.getAttribute('href') || '').slice(1);
      const ziel = id && document.getElementById(id);
      if (!ziel) return;
      let schluessel = ziel.getAttribute && ziel.getAttribute('data-karte');
      if (!schluessel && id.startsWith('sek-')) {
        const zeile = eb.querySelector('[data-rubrik-sektion="' + id.slice(4).replace(/"/g, '') + '"]');
        schluessel = zeile && zeile.getAttribute('data-rubrik');
      }
      if (!schluessel) return;
      if (ev && ev.preventDefault) ev.preventDefault();
      oeffnen(schluessel, id);
    };
  });
}
// Was listenEintragHinzufuegen still in einen neuen Eintrag stempelt (Kennung, Rechtsraum eines Instruments), zählt nicht als Eingabe.
const _LISTEN_EINTRAG_STEMPEL = new Set(['id', 'rechtsraum', 'rechtsraumAngenommen', 'katalogStand']);
function _listenEintragLeer(e) {
  if (!e || typeof e !== 'object') return !_wertGiltAlsBefuellt(e);
  return !Object.keys(e).some((k) => !_LISTEN_EINTRAG_STEMPEL.has(k) && _wertGiltAlsBefuellt(e[k]));
}
// Die Kopfzeilen der Gruppenkarten in `wurzel` folgen dem Zustand ihrer Karte (aria-expanded), wie immer er sich ändert; `toggle` bubbelt nicht.
function _kartenKoepfeVerdrahten(wurzel) {
  wurzel.querySelectorAll('details.feldgruppen-karte').forEach((karte) => {
    const kopf = karte.querySelector('summary');   // der erste Kopf in der Karte ist ihr eigener
    const schluessel = karte.getAttribute && karte.getAttribute('data-karte');
    if (kopf && karte.addEventListener) karte.addEventListener('toggle', () => {
      kopf.setAttribute('aria-expanded', karte.open ? 'true' : 'false');
      if (schluessel) _kartenZustand.set(schluessel, !!karte.open);
    });
  });
}
function feldgruppeZahlText(eingetragen, gesamt) {
  return String(STRINGS.feldgruppeZahl).replace('{n}', String(eingetragen)).replace('{m}', String(gesamt));
}
// Rendert EINE Sektion als Statuskarten statt als flache Liste. `alleFelder` = sichtbareFelder der
// Sektion (kern+modul zusammen, renderSektor hat sie schon nach sichtbarWenn gefiltert). Felder, die
// in KEINEM Cluster der Tabelle auftauchen, werden am Ende in einem letzten Cluster "Weiteres"
// nachgereicht — Sicherheitsnetz gegen künftig neu hinzukommende Felder, die im Cluster-Vorschlag
// noch nicht bedacht wurden (kein stiller Datenverlust im Render).
/* Ein Titel, nicht drei (Zielbild S4, Abnahme v979 Nr. 14; Mängel M11 „Kinder und Schutzbefohlene“ stand als Abschnitt, Gruppe und
   Feldbeschriftung untereinander): Was derselbe Text schon an höherer Stelle sagt, entfällt optisch — im Markup bleibt es für
   Screenreader und Sprungmarken (Stil an den Attributen data-titel-doppelt und data-label-doppelt).
   – Steht eine Gruppe allein im Abschnitt und heißt wie er, trägt die Gruppe den Titel (sie hat Zustand und Auf-/Zuklappen); die
     Abschnittsüberschrift ist nur noch für Screenreader da.
   – Hat die Gruppe nur ein sichtbares Feld, das heißt wie die Gruppe, entfällt dessen Beschriftung.
   Die Wörter werden ohne Groß-/Kleinschreibung, Leerraum und Satzzeichen am Ende verglichen. */
function _titelGleich(a, b) {
  const n = (x) => String(x == null ? '' : x).toLowerCase().replace(/\s+/g, ' ').replace(/[\s.:;,!?…]+$/, '').trim();
  return !!n(a) && n(a) === n(b);
}
function _feldZeileOhneDoppelLabel(zeile) {
  return zeile.replace('"><div class="feld-label">', '" data-label-doppelt="1"><div class="feld-label">');
}
// Steht genau eine Gruppe mit sichtbaren Feldern im Abschnitt, und heißt sie wie der Abschnitt? (Dann ist ihr Titel der Titel.)
function _abschnittTitelDoppelt(clusterListe, alleFelder, abschnittTitel) {
  const zugeordnete = new Set(clusterListe.flatMap(c => c.felder));
  const nachreichen = alleFelder.filter(f => !zugeordnete.has(f.id));
  const voll = nachreichen.length ? clusterListe.concat([{ name: STRINGS.statuskarteWeiteres, felder: nachreichen.map(f => f.id) }]) : clusterListe;
  const sichtbar = voll.filter(c => c.felder.some(id => alleFelder.some(f => f.id === id)));
  return sichtbar.length === 1 && _titelGleich(_feldgruppeLabelText(sichtbar[0].id, sichtbar[0].name), abschnittTitel);
}
/* Kurzzeile eines Feldes, das in einer anderen Rubrik steht (`verweise` an der Gruppe): Beschriftung und Wert als Klartext, ein Klick
   öffnet die Rubrik des Feldes. Anzeige, kein zweites Feld: geändert wird nur in der eigenen Rubrik. Fehlt die Rubrik oder ist das Feld leer, entfällt die Zeile. */
function _feldVerweisZeileHTML(feldId, clusterListe, alleFelder, sektorId, sektorDaten) {
  const feld = alleFelder.find((f) => f.id === feldId);
  const ziel = clusterListe.find((c) => (c.felder || []).includes(feldId));
  if (!feld || !ziel) return '';
  const text = feldWertText(feld, feldRohwert(sektorId, feldId, sektorDaten), { leer: '' });
  if (!text) return '';   // leer: das Feld steht leer in seiner eigenen Rubrik, hier keine Zeile
  let h = '<div class="feld-zeile feld-verweis" data-feld-verweis="' + escapeAttr(feldId) + '"><div class="feld-label">';
  h += escapeHTML(feld.label);
  h += '</div><div class="feld-wert"><button type="button" class="feld-verweis-sprung" data-rubrik-sprung="'
    + escapeAttr(String(sektorId || '') + '|' + String(ziel.id || ziel.name || '')) + '">';
  h += escapeHTML(text);
  h += '</button></div></div>';
  return h;
}
function feldgruppenKarteHTML(clusterListe, alleFelder, sektorId, sektorDaten, darf, hinweise) {
  const zugeordnete = new Set(clusterListe.flatMap(c => c.felder));
  const nachreichen = alleFelder.filter(f => !zugeordnete.has(f.id));
  const vollListe = nachreichen.length
    ? clusterListe.concat([{ name: STRINGS.statuskarteWeiteres, felder: nachreichen.map(f => f.id) }])
    : clusterListe;
  let html = '';
  for (const c of vollListe) {
    const { eingetragen, gesamt } = _clusterZaehlung(c.felder, alleFelder, sektorId, sektorDaten);
    const _kartenTitel = _feldgruppeLabelText(c.id, c.name);
    const _ids = c.felder.filter((id) => alleFelder.some((f) => f.id === id));
    // Offen oder zu: Ruhezustand des Bereichs, sonst das Gedächtnis der Sitzung (s. FELDGRUPPE_OFFEN_AB_WERK). renderSektor baut
    // die Sektion bei jedem Aufruf neu auf; ohne Gedächtnis klappte jede Karte nach dem Speichern in ihren Ruhezustand zurück.
    // G-6: eine Karte, deren Felder alle unsichtbar sind (z. B. nur Auffangfelder ohne Wert), wird
    // `hidden` gerendert statt weggelassen — der Status-Nachzug findet Karten über ihre POSITION.
    const _keinSichtbaresFeld = !c.felder.some((id) => alleFelder.some((f) => f.id === id));
    // Auch eine Liste mit einem frisch angelegten, noch leeren Eintrag hält ihre Karte offen — sonst stünde der neue
    // Eintrag samt „Weiteres … hinzufügen“ in einer zugeklappten Karte (Bürgerweg-Durchstich, Vorsorgedokumente).
    const _schluessel = String(sektorId || '') + '|' + String(c.id || c.name || '');
    let _abWerk = false;
    if (!_keinSichtbaresFeld && _kartenAbWerkOffenRest > 0) { _abWerk = true; _kartenAbWerkOffenRest--; }
    const _gemerkt = _kartenZustand.has(_schluessel) ? _kartenZustand.get(_schluessel) : null;
    const _offen = (_gemerkt === null ? _abWerk : _gemerkt) ||
      _ids.some((id) => { const w = feldRohwert(sektorId, id, sektorDaten); return Array.isArray(w) && w.some(_listenEintragLeer); });
    const _sicht = c.felder.map((id) => alleFelder.find((f) => f.id === id)).filter(Boolean);
    const _inhalt = feldgruppeInhaltText(_sicht, _kartenTitel);
    const _hinweis = hinweise && (c.id || c.name) && _eigenerWert(hinweise, c.id || c.name);
    if (_eintragRubriken && !_keinSichtbaresFeld) _eintragRubriken.push({ schluessel: _schluessel, titel: _kartenTitel, inhalt: _inhalt, sektion: _eintragSektionAktuell, eingetragen, gesamt });   // S.4c; Stand für Seitenleiste und Liste (AP 3)
    html += '<details class="feldgruppen-karte" data-karte="' + escapeAttr(_schluessel) + '"' + (c.anker ? ' id="' + escapeAttr(c.anker) + '"' : '') + (_offen ? ' open' : '') + (_keinSichtbaresFeld ? ATTR_HIDDEN : '') +
      '><summary role="button" aria-expanded="' + escapeAttr(_offen ? 'true' : 'false') + '"><span class="feldgruppen-karte-titel">' +
      escapeHTML(_feldgruppeLabelText(c.id, c.name)) + '</span><span class="feldgruppen-karte-status">' +
      escapeHTML(feldgruppenStatusText(eingetragen, gesamt)) + '</span>' +
      '<span class="feldgruppen-karte-zeile"><span class="feldgruppen-karte-inhalt">' + escapeHTML(_inhalt) + '</span>' +
      '<span class="feldgruppen-karte-zahl">' + escapeHTML(feldgruppeZahlText(eingetragen, gesamt)) + '</span></span></summary>' +
      '<div class="feldgruppen-karte-koerper">';
    if (_hinweis) html += '<p class="sektion-hint">' + escapeHTML(_hinweis) + '</p>';   // der Hinweis eines aufgenommenen Abschnitts
    for (const id of c.felder) {
      const feld = alleFelder.find(f => f.id === id);
      if (!feld) continue;
      let zeileHTML = feldZeileHTML(feld, feldRohwert(sektorId, id, sektorDaten), sektorId, darf, true);
      if (_ids.length === 1 && _titelGleich(feld.label, _kartenTitel)) zeileHTML = _feldZeileOhneDoppelLabel(zeileHTML);
      html += zeileHTML;
      if (_eintragRubriken) html += feldHerkunftZeileHTML(sektorId, id);   // E3: Herkunft klein unter dem Feld, nur im Eintragebereich
      // Review-Fund (27.08.2026, ADR-175-Rollout Task 1): dieser Aufruf fehlte hier komplett —
      // der flache Pfad hängt seinen berechneten Fristhinweis (z. B. "Vorschlag: gültig bis …")
      // direkt ans Feld (s. renderSektor oben, W-7 Zug 3), die Statuskarte tat das nie. Latent,
      // solange kein geclustertes Feld `gueltigkeitVorschlag`/`fristRegel` trug — Mobilität &
      // Reise (`reisepass_gueltig`) war der erste betroffene Fall und verlor den Hinweis
      // stillschweigend beim Umzug in die Karte.
      const fristHinweis = _fristHinweisFuerFeld(feld, null, sektorDaten, new Date(), sektorId + '.' + feld.id);
      if (fristHinweis) html += '<p class="vd-stand">' + escapeHTML(fristHinweis) + '</p>';
    }
    for (const vid of (c.verweise || [])) html += _feldVerweisZeileHTML(vid, vollListe, alleFelder, sektorId, sektorDaten);
    html += '</div></details>';
  }
  return html;
}

/* ══ BEREICHSGERÜST v2 — der gemeinsame Renderer ═══════════════════════════════════════════════════
   Jeder Bereich gliedert sich in dieselben Gruppen; welche es gibt und in welcher Reihenfolge, sagt das Inhalts-Modul `bereich-ablauf`
   (`geruestPlaetze`). Eine Gruppe ohne Inhalt entfällt. Der Renderer ist
   datengetrieben: ein Bereich trägt seine Deklaration in `BEREICH_GERUEST` ein und ändert am Renderer nichts. Er baut auf dem
   Muster der Statuskarten (`feldgruppenKarteHTML`) auf, nimmt aber den ganzen Bereich statt einer Sektion, weil das Gerüst
   die Felder quer über die früheren Sektionen neu ordnet. Felder, die keine Gruppe nennt, landen am Ende in „Weiteres“
   (kein stiller Verlust, wie bei den Statuskarten).

   DEKLARATION (ein Eintrag in BEREICH_GERUEST je Bereich):
     gruppen: [{ id: '<Kennung eines Platzes>',
                 titel: '<STRINGS-Schlüssel>'      // nur Fachgruppen; die übrigen tragen den Festtitel (geruestFesttitel)
                 abschnitte: [{ zwischentitel?: '<Schlüssel>', info?: '<Schlüssel>',
                                felder: [feldId…],   // sichtbar
                                weitere: [feldId…]   // hinter „Weitere Angaben“, zugeklappt
                              }],
                 felder?/weitere?: wie ein Abschnitt ohne Zwischentitel,
                 abgeleitet?: [{ feld, datum?, gegenstand?, art? }]   // nur am Platz der Fristen: Zeilen „Gegenstand · Art Datum“
              }]
     info:  { feldId: '<STRINGS-Schlüssel>' }     // Info-Zeichen am Feld mit Erklärtext
     keine: [listenFeldId…]                        // Chip „Keine“ an der Liste
     listen: { listenFeldId: { titel: unterfeldId, person?: unterfeldId, kern?: [unterfeldId…], weitere?: [unterfeldId…] } }
                                                   // aufklappbare Einträge: Eintrag (Titel) vor Person
   Der Zähler an der Gruppe zählt nur Felder, die sichtbar sind (`feldSichtbar`, also `sichtbarWenn`/`verborgenWenn` beachtet). */
// Die Plätze der Bereichsseite in der Reihenfolge des Inhalts-Moduls `bereich-ablauf` (`geruestPlaetze`, seit 23.12.2026): je Platz `id`, dann
// `fachgruppe: true` (die Deklaration bringt den Titel mit) oder `satz` (Textsatz-Schlüssel des festen Titels), dazu `darstellung`
// ('dokumente' | 'fristen') und `hoechstensFelder`. Ohne das Modul gibt es keinen Platz; das Produkt baut dann nicht.
function _geruestPlaetze() { return Array.isArray(_BEREICH_ABLAUF.geruestPlaetze) ? _BEREICH_ABLAUF.geruestPlaetze : []; }
function _geruestPlatz(gruppenId) { return _geruestPlaetze().find((p) => p.id === gruppenId) || {}; }
function geruestFesttitel(gruppenId) { return _geruestText(_geruestPlatz(gruppenId).satz) || null; }
const BEREICH_GERUEST = Object.freeze({});

function bereichGeruestFuer(sektorId) {
  const d = _eigenerWert(BEREICH_GERUEST, sektorId);
  // Eine Deklaration, die gegen die Gerüst-Regeln verstößt, wird nicht angewendet: der Bereich rendert dann wie bisher.
  return (d && Array.isArray(d.gruppen) && geruestDeklarationPruefen(d).length === 0) ? d : null;
}
// Alle Felder des Bereichs, die gerade sichtbar sind (sichtbarWenn/verborgenWenn beachtet), ohne das Foto des Deckblatts.
function _geruestSichtbareFelder(sektionen, sektorId, sektorDaten, fotoId) {
  return sektionen.flatMap((sek) => (sek.felder || []))
    .filter((feld) => feld.id !== fotoId && feldSichtbar(feld, sektorDaten, bereichFelder(sektorId)) && _feldImRuhendenBereichAngeboten(sektorId, feld, sektorDaten));
}
function geruestKeineDeklariert(sektorId, feldId) {
  const d = bereichGeruestFuer(sektorId);
  return !!(d && Array.isArray(d.keine) && d.keine.indexOf(feldId) >= 0);
}
function _geruestText(schluessel, ersatz) {
  const t = schluessel ? STRINGS[schluessel] : null;
  return (typeof t === 'string' && t) ? t : (ersatz || '');
}
function _geruestAbschnitte(gruppe) {
  const liste = Array.isArray(gruppe.abschnitte) ? gruppe.abschnitte.slice() : [];
  if ((gruppe.felder && gruppe.felder.length) || (gruppe.weitere && gruppe.weitere.length)) {
    liste.unshift({ felder: gruppe.felder || [], weitere: gruppe.weitere || [] });
  }
  return liste;
}
// Alle Feld-ids, die eine Gruppe nennt (Reihenfolge der Deklaration, ohne Doppelte).
function _geruestGruppeIds(gruppe) {
  const ids = [];
  for (const a of _geruestAbschnitte(gruppe)) for (const id of [].concat(a.felder || [], a.weitere || [])) if (ids.indexOf(id) < 0) ids.push(id);
  return ids;
}
/* Prüft eine Deklaration gegen die Felder des Bereichs und gegen die Gerüst-Regeln. Liefert eine Liste von Meldungen
   (leer = in Ordnung). Die Bereichssitzungen rufen sie in ihrer Probe auf. */
function geruestDeklarationPruefen(dekl, feldIds) {
  const meldungen = [];
  if (!dekl || !Array.isArray(dekl.gruppen)) return ['gruppen-fehlen'];
  const bekannt = new Set(feldIds || []);
  const gesehen = new Set(), ids = [];
  let letzterIndex = -1;
  const abgeleitetIds = [];
  for (const g of dekl.gruppen) {
    const idx = _geruestPlaetze().findIndex((p) => p.id === (g && g.id));
    if (idx < 0) { meldungen.push('gruppe-unbekannt:' + (g && g.id)); continue; }
    if (idx <= letzterIndex) meldungen.push('reihenfolge:' + g.id);
    letzterIndex = idx;
    const platz = _geruestPlaetze()[idx], fristen = platz.darstellung === 'fristen';
    if (platz.fachgruppe && !g.titel) meldungen.push('titel-fehlt:' + g.id);
    if (fristen) for (const a of _geruestAbschnitte(g)) if ((a.felder || []).length || (a.weitere || []).length) meldungen.push('fristen-ohne-eingabefelder');
    if (!fristen && (g.abgeleitet || []).length) meldungen.push('abgeleitet-nur-bei-fristen');
    for (const ab of (g.abgeleitet || [])) { if (bekannt.size && !bekannt.has(ab.feld)) meldungen.push('feld-unbekannt:' + ab.feld); abgeleitetIds.push(ab.feld); }
    const gIds = _geruestGruppeIds(g);
    if (platz.hoechstensFelder && gIds.length > platz.hoechstensFelder) meldungen.push('zu-viele-felder:' + g.id);
    for (const id of gIds) {
      if (bekannt.size && !bekannt.has(id)) meldungen.push('feld-unbekannt:' + id);
      if (!fristen) { if (gesehen.has(id)) meldungen.push('feld-doppelt:' + id); gesehen.add(id); }
      ids.push(id);
    }
  }
  for (const id of abgeleitetIds) if (!gesehen.has(id)) meldungen.push('frist-feld-ohne-heimat:' + id);
  for (const k of (dekl.keine || [])) if (bekannt.size && !bekannt.has(k)) meldungen.push('keine-feld-unbekannt:' + k);
  return meldungen;
}

// Feld mit Gerüst-Eigenschaften (Erklärtext, Eintragsform) — eine Kopie, die Felddefinition selbst bleibt unberührt.
function _geruestFeldAngereichert(feld, dekl) {
  const infoText = _geruestText(_eigenerWert(dekl.info || {}, feld.id));
  const listenCfg = feld.typ === 'liste' ? _eigenerWert(dekl.listen || {}, feld.id) : null;
  if (!infoText && !listenCfg) return feld;
  const kopie = Object.assign({}, feld);
  if (infoText) kopie.geruestInfo = infoText;
  if (listenCfg) kopie.geruestEintrag = listenCfg;
  return kopie;
}
let _geruestInfoZaehler = 0;
function geruestInfoKnopfHTML(text, feldLabel) {
  const id = 'gi-' + (++_geruestInfoZaehler);
  const knopf = '<button type="button" class="geruest-info" data-geruest-info="' + escapeAttr(id) + '" aria-expanded="false" aria-controls="' + escapeAttr(id) +
    '" aria-label="' + escapeAttr(STRINGS.geruestInfoKnopf.replace('{feld}', feldLabel || '')) + '">' +
    svgIcon(ICONS.info, 'iconText') + '</button>';
  return { id, knopf, text: '<p class="geruest-info-text" id="' + escapeAttr(id) + '" ' + 'hidden>' + escapeHTML(text) + '</p>' };
}
function geruestKeineChipHTML(sektorId, feld, roh, darf) {
  if (_wertGiltAlsBefuellt(roh)) return '';
  const gesetzt = ausdruecklichKeineGesetzt(sektorId, feld.id);
  if (!gesetzt && !darf) return '';
  const bezug = sektorId + '.' + feld.id;
  if (gesetzt) {
    const datum = (ausdruecklichKeineDatum(sektorId, feld.id) || '').slice(0, 10);
    return '<div class="geruest-keine"><button type="button" class="geruest-chip geruest-chip--an" aria-pressed="true" title="' +
      escapeAttr(STRINGS.geruestKeineErklaert.replace('{datum}', datum)) + '"' +
      (darf ? ' data-ausdruecklich-keine-zuruecknehmen="' + escapeAttr(bezug) + '"' : ' ' + 'disabled') + '>' + escapeHTML(STRINGS.geruestKeine) + '</button></div>';
  }
  return '<div class="geruest-keine"><button type="button" class="geruest-chip" aria-pressed="false" data-ausdruecklich-keine-setzen="' + escapeAttr(bezug) + '">' +
    escapeHTML(STRINGS.geruestKeine) + '</button></div>';
}
// Ein Listeneintrag als aufklappbare Zeile: erst der Eintrag (Titel), dann die Person, darunter die Angaben; Fachdetail zugeklappt.
function geruestEintragHTML(feld, eintrag, index, attrs, aktionen) {
  const cfg = feld.geruestEintrag || {};
  const ufs = feld.unterFelder || [];
  const ufMap = (id) => ufs.find((u) => u.id === id);
  const titelUf = ufMap(cfg.titel), personUf = ufMap(cfg.person);
  const titelRoh = titelUf && eintrag ? eintrag[titelUf.id] : null;
  const titel = (titelUf && feldEingetragen(titelUf, titelRoh)) ? feldWertText(titelUf, titelRoh) : STRINGS.geruestEintragOhneTitel.replace('{n}', String(index + 1));
  const personRoh = personUf && eintrag ? eintrag[personUf.id] : null;
  const person = (personUf && feldEingetragen(personUf, personRoh)) ? feldWertText(personUf, personRoh) : '';
  const zeile = (uf) => {
    const w = eintrag ? eintrag[uf.id] : undefined;
    if (!feldEingetragen(uf, w)) return '';
    return '<div class="geruest-eintrag-zeile"><span class="geruest-eintrag-label">' + escapeHTML(feldAusgabeBeschriftung(uf)) + '</span><span class="geruest-eintrag-wert">' + feldWertHTML(uf, w) + '</span></div>';
  };
  const kernIds = Array.isArray(cfg.kern) ? cfg.kern : ufs.map((u) => u.id).filter((id) => id !== cfg.titel && id !== cfg.person && !(cfg.weitere || []).includes(id));
  let koerper = '';
  if (personUf && person) koerper += zeile(personUf);
  for (const id of kernIds) { const uf = ufMap(id); if (uf && uf !== personUf && uf !== titelUf) koerper += zeile(uf); }
  const weitereZeilen = (cfg.weitere || []).map((id) => { const uf = ufMap(id); return uf ? zeile(uf) : ''; }).join('');
  if (weitereZeilen) {
    koerper += '<details class="geruest-weitere"><summary>' + escapeHTML(STRINGS.geruestWeitereAngaben) + '</summary>' + weitereZeilen + '</details>';
  }
  if (!koerper) koerper = '<span class="leer">' + STRINGS.leerZustand + '</span>';
  return '<li class="geruest-eintrag-punkt" ' + attrs + '><details class="geruest-eintrag"><summary><span class="geruest-eintrag-titel">' + escapeHTML(titel) + '</span>' +
    (person ? '<span class="geruest-eintrag-person">' + escapeHTML(person) + '</span>' : '') + '</summary><div class="geruest-eintrag-koerper">' + koerper +
    '<div class="geruest-eintrag-aktionen">' + aktionen.join('') + '</div></div></details></li>';
}

// E: abgeleitete Zeilen „Gegenstand · Art Datum“. Jedes Datum bleibt ein Feld seines Gegenstands; hier steht nur der Blick darauf.
function geruestFristenZeilen(gruppe, alleFelder, sektorId, sektorDaten) {
  const zeilen = [];
  for (const ab of (gruppe.abgeleitet || [])) {
    const feld = alleFelder.find((f) => f.id === ab.feld);
    if (!feld) continue;
    const roh = feldRohwert(sektorId, feld.id, sektorDaten);
    const artText = _geruestText(ab.art, ab.datum ? '' : feld.label);
    const eintraege = (ab.datum && Array.isArray(roh)) ? roh : [null];
    eintraege.forEach((e) => {
      const wert = ab.datum ? (e ? e[ab.datum] : null) : roh;
      if (wert == null || wert === '') return;
      const gUf = ab.gegenstand && e ? (feld.unterFelder || []).find((u) => u.id === ab.gegenstand) : null;
      const gegenstand = gUf && feldEingetragen(gUf, e[gUf.id]) ? feldWertText(gUf, e[gUf.id]) : feld.label;
      const art = artText || ((feld.unterFelder || []).find((u) => u.id === ab.datum) || {}).label || '';
      zeilen.push({ feld: feld.id, text: gegenstand + (art ? ' · ' + art : ''), datum: _datumDeutsch(wert) });
    });
  }
  return zeilen;
}

function bereichGeruestHTML(dekl, alleFelder, sektorId, sektorDaten, darf) {
  const gruppen = dekl.gruppen.map((g) => g);
  // Felder, die keine Gruppe nennt, in „Weiteres“ nachreichen (kein stiller Verlust).
  const genannt = new Set();
  for (const g of gruppen) for (const id of _geruestGruppeIds(g)) genannt.add(id);
  const nachreichen = alleFelder.filter((f) => !genannt.has(f.id)).map((f) => f.id);
  if (nachreichen.length) gruppen.push({ id: 'W', _weiteres: true, felder: nachreichen });
  const fertigFeld = (id) => {
    const f = alleFelder.find((x) => x.id === id);
    if (!f) return '';
    const fa = _geruestFeldAngereichert(f, dekl);
    const roh = feldRohwert(sektorId, id, sektorDaten);
    let h = feldZeileHTML(fa, roh, sektorId, darf, true);
    const frist = _fristHinweisFuerFeld(f, null, sektorDaten, new Date(), sektorId + '.' + f.id);
    if (frist) h += feldHinweisHTML(frist, { tag: 'p' }).html;
    if (f.typ === 'liste' && geruestKeineDeklariert(sektorId, id)) h += geruestKeineChipHTML(sektorId, f, roh, darf);
    return h;
  };
  let html = '<div class="geruest">', erste = true;
  for (const g of gruppen) {
    const ids = _geruestGruppeIds(g);
    const sichtbar = ids.filter((id) => alleFelder.some((f) => f.id === id));
    const darstellung = _geruestPlatz(g.id).darstellung, istFristen = darstellung === 'fristen';
    const fristen = istFristen ? geruestFristenZeilen(g, alleFelder, sektorId, sektorDaten) : [];
    const eigeneSichtbar = istFristen ? [] : sichtbar;
    if (!eigeneSichtbar.length && !fristen.length) continue;       // eine Gruppe ohne Inhalt entfällt
    const zaehl = istFristen ? fristen.length : eigeneSichtbar.length;
    const eingetragen = eigeneSichtbar.filter((id) => { const f = alleFelder.find((x) => x.id === id); return feldEingetragen(f, feldRohwert(sektorId, id, sektorDaten)); }).length + fristen.length;
    const titel = g._weiteres ? STRINGS.statuskarteWeiteres : (geruestFesttitel(g.id) || _geruestText(g.titel, g.id));
    html += '<details' + ' ' + 'class="geruest-gruppe' + ' ' + 'geruest-gruppe--' + escapeAttr(g.id.charAt(0)) + '" data-geruest-gruppe="' + escapeAttr(g.id) + '"' +
      ((erste || eingetragen > 0) ? ' open' : '') + '><summary class="geruest-gruppe-kopf"><span class="geruest-gruppe-titel">' + escapeHTML(titel) +
      '</span><span class="geruest-zaehler" aria-label="' + escapeAttr(STRINGS.geruestZaehlerLabel.replace('{n}', String(zaehl))) + '">' + zaehl + '</span></summary>' +
      '<div class="geruest-gruppe-koerper">';
    erste = false;
    if (istFristen) {
      html += '<ul class="geruest-fristen">' + fristen.map((z) => '<li class="geruest-frist"><button type="button" class="geruest-frist-zeile" data-geruest-gehe-zu="' + escapeAttr(z.feld) + '">' +
        '<span class="geruest-frist-text">' + escapeHTML(z.text) + '</span><span class="geruest-frist-datum">' + escapeHTML(z.datum) + '</span>' + svgIcon(ICONS.chevronRight, 'iconText') + '</button></li>').join('') + '</ul>';
    } else {
      const abschnitte = g._weiteres ? [{ felder: g.felder }] : _geruestAbschnitte(g);
      for (const a of abschnitte) {
        const felder = (a.felder || []).filter((id) => alleFelder.some((f) => f.id === id));
        const weitere = (a.weitere || []).filter((id) => alleFelder.some((f) => f.id === id));
        if (!felder.length && !weitere.length) continue;
        html += '<div class="geruest-abschnitt">';
        const zt = a.zwischentitel ? _geruestText(a.zwischentitel) : '';
        if (zt) {
          const info = a.info ? _geruestText(a.info) : '';
          const ik = info ? geruestInfoKnopfHTML(info, zt) : null;
          html += '<h3 class="geruest-zwischentitel"><span>' + escapeHTML(zt) + '</span>' + (ik ? ik.knopf : '') + '</h3>' + (ik ? ik.text : '');
        }
        const dokumente = darstellung === 'dokumente';
        if (dokumente) html += '<div class="geruest-dokumente">';
        for (const id of felder) html += dokumente ? '<div class="geruest-dokument">' + fertigFeld(id) + '</div>' : fertigFeld(id);
        if (dokumente) html += '</div>';
        if (weitere.length) {
          const mitWert = weitere.filter((id) => feldEingetragen(alleFelder.find((x) => x.id === id), feldRohwert(sektorId, id, sektorDaten))).length;
          html += '<details class="geruest-weitere"' + (mitWert ? ' open' : '') + '><summary>' + escapeHTML(STRINGS.geruestWeitereAngaben) +
            (mitWert ? ' <span class="geruest-weitere-zahl">' + mitWert + '</span>' : '') + '</summary>';
          for (const id of weitere) html += fertigFeld(id);
          html += '</details>';
        }
        html += '</div>';
      }
    }
    html += '</div></details>';
  }
  return html + '</div>';
}

// Kette „Anzeige erfährt Zustandsänderung" (01.09.2026, U2-ADR-186, Bericht „Statuskarte veraltet
// nach Feld-Autosave"): dieselbe Lehre wie `_ausdruecklichKeineDomNachziehen` oben — chirurgischer
// DOM-Nachzug NUR des Status-Texts EINER Karte, kein feldgruppenKarteHTML()/renderContent(). Ein
// Rebuild der ganzen Sektion würde die bewusste „nur falten"-Entscheidung des Autosave-Listeners
// (Fokus-Klau vermeiden, s. Kommentar an `_autoSaveWennFeld`) aufheben und Befund 1 (ein Klick
// verliert sein Ziel, weil der Knoten darunter währenddessen ersetzt wird) auf jeden
// Feld-zu-Feld-Wechsel verallgemeinern statt nur auf den Sichern-Knopf.
//
// Der Cluster wird über die POSITION der Karte gefunden, nicht über ein neues DOM-Attribut:
// `feldgruppenKarteHTML()` rendert `vollListe` (SEKTION_STATUSKARTEN_CLUSTER[sektionId], ggf. +
// die synthetische „Weiteres"-Karte am Ende) in genau dieser Reihenfolge, IMMER eine Karte pro
// Cluster-Eintrag (auch bei `gesamt === 0`) — der Index einer `.feldgruppen-karte` unter ihren
// Geschwistern entspricht darum immer dem Index in `vollListe`. Ein zusätzliches
// `data-cluster-id` wäre eine einfachere Suche gewesen, hätte aber das gerenderte Markup JEDER
// Statuskarte geändert (24 Charakterisierungs-Fixtures) für einen Gewinn, den die Position schon
// umsonst liefert — verworfen zugunsten des kleineren Fußabdrucks. Kein Treffer (falscher Sektor,
// Feld nicht in einer Statuskarte, mehr Karten als erwartet) ist der Normalfall für die meisten
// Sektoren — reines No-op, kein Fehlerpfad.
function _statuskarteNachziehen(t) {
  const zeile = t && t.closest ? t.closest('.feld-zeile') : null;
  const karte = zeile && zeile.closest ? zeile.closest('.feldgruppen-karte') : null;
  const sektionEl = karte && karte.closest ? karte.closest('.sektion--eingabe') : null;
  const sektionId = sektionEl && sektionEl.id ? sektionEl.id.replace(/^sek-/, '') : null;
  const statusEl = karte && karte.querySelector ? karte.querySelector('.feldgruppen-karte-status') : null;
  if (!statusEl || !sektionEl || !sektionId || !aktiverSektorId) return;
  const karten = Array.from(sektionEl.children).filter(el => el.classList && el.classList.contains('feldgruppen-karte'));
  const index = karten.indexOf(karte);
  if (index < 0) return;
  const s = SEKTOR_BY_ID[aktiverSektorId];
  const sek = s && (s.sektionen || []).find(x => x.id === sektionId);
  if (!s || !sek || !data || !data.sektoren) return;
  const clusterListe = _sektionKartenListe(sek);   // ohne Eintrag in der Tabelle: die eine Karte des Abschnitts
  const sektorDaten = data.sektoren[aktiverSektorId] || {};
  const _dbFoto = s.deckblatt && s.deckblatt.fotoFeld;
  const alleFelder = (sek.felder || []).concat(_vereinteAbschnitte(s, sek, sektorDaten).flatMap(x => x.felder || []))
    .filter(f => feldSichtbar(f, sektorDaten, bereichFelder(s)) && f.id !== _dbFoto);
  let clusterFelder;
  if (index < clusterListe.length) {
    clusterFelder = clusterListe[index].felder;
  } else if (index === clusterListe.length) {
    // Die synthetische „Weiteres"-Auffangkarte — dieselbe Berechnung wie in feldgruppenKarteHTML().
    const zugeordnete = new Set(clusterListe.flatMap(c => c.felder));
    clusterFelder = alleFelder.filter(f => !zugeordnete.has(f.id)).map(f => f.id);
  } else {
    return;   // mehr Karten als erwartet — Struktur passt nicht zur Annahme, lieber nichts anfassen
  }
  const { eingetragen, gesamt } = _clusterZaehlung(clusterFelder, alleFelder, aktiverSektorId, sektorDaten);
  const neuerText = feldgruppenStatusText(eingetragen, gesamt);
  if (statusEl.textContent !== neuerText) statusEl.textContent = neuerText;
  const zahlEl = karte.querySelector ? karte.querySelector('.feldgruppen-karte-zahl') : null;   // Fund 11: die Zahl in der Kopfzeile geht mit
  const neueZahl = feldgruppeZahlText(eingetragen, gesamt);
  if (zahlEl && zahlEl.textContent !== neueZahl) zahlEl.textContent = neueZahl;
  if (eingetragen > 0 && !karte.open) karte.open = true;   // gleiche Offen-Regel wie im vollen Render
  _rubrikStandNachziehen(karte.getAttribute ? karte.getAttribute('data-karte') : null, eingetragen, gesamt);
}
/* Der Stand einer Rubrik („1/1“, „leer“) in der Seitenleiste und in der Liste des Bereichs geht mit der Karte: ein Eintrag, der ohne
   neues Zeichnen gespeichert wird (Chip, Medikationszeile, Feld), stand sonst bis zum nächsten Zeichnen als „leer“ daneben. Der
   gemerkte Zustand der Seitenleiste geht mit, damit ein Neuzeichnen der Leiste denselben Stand zeigt. Gehalten von
   tests/e2e/medikation-seite.spec.js („Seitenleiste“). */
function _rubrikStandNachziehen(schluessel, eingetragen, gesamt) {
  if (!schluessel || typeof document === 'undefined' || !document.querySelectorAll) return;
  const stand = eintragRubrikZahlText({ eingetragen, gesamt });
  const z = _seitenleisteRubriken;
  const zeile = z && z.zeilen ? z.zeilen.find((r) => r.schluessel === schluessel) : null;
  if (zeile) zeile.stand = stand;
  const setzen = (knopf, klasse) => {
    let st = knopf.querySelector('.' + klasse);
    if (!stand) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement('span'); st.className = klasse; knopf.appendChild(st); }
    if (st.textContent !== stand) st.textContent = stand;
  };
  const leiste = document.getElementById('sidebar'), inhalt = document.getElementById('content');
  if (leiste) leiste.querySelectorAll('[data-nav-rubrik]').forEach((b) => { if (b.getAttribute('data-nav-rubrik') === schluessel) setzen(b, 'nav-rubrik-stand'); });
  if (inhalt) inhalt.querySelectorAll('[data-rubrik]').forEach((b) => { if (b.getAttribute('data-rubrik') === schluessel) setzen(b, 'bereich-liste-stand'); });
}

// Eingetragen? — Pure Prüfung, ob ein Feldwert nicht-leer ist. Generisch für alle Typen.
function feldEingetragen(feld, wert) {
  // `verweis` (12.09.2026): „eingetragen" heißt hier „die Definition trägt ein Ziel" — die
  // externe Adresse ist ein fixer Definitions-Wert, kein Bürgerin-Eintrag (`wert`/`roh` bleibt
  // für diesen Typ immer leer). VOR dem `wert == null`-Kurzschluss darunter, sonst würde jeder
  // verweis-Aufruf fälschlich als "nicht eingetragen" gelten.
  if (feld && feld.typ === 'verweis') return typeof feld.ziel === 'string' && feld.ziel.trim() !== '';
  if (wert == null) return false;
  if (feld && feld.typ === 'refMehrfach') {
    // U2-ADR-065: Array von {ref,override} — eingetragen, wenn mindestens EINE Person ref oder override trägt.
    return Array.isArray(wert) && wert.some(e => e && ((typeof e.ref === 'string' && e.ref !== '') || (typeof e.override === 'string' && e.override.trim() !== '')));
  }
  if (typeof wert === 'string') return wert.trim() !== '';
  if (typeof wert === 'number') return Number.isFinite(wert);          // 0 zählt als eingetragen
  if (typeof wert === 'boolean') return wert === true;
  if (Array.isArray(wert)) {
    // Liste: eingetragen, wenn mindestens ein Eintrag mindestens ein eingetragenes Sub-Feld hat
    // (bei deklarierten unterFelder); ohne unterFelder genügt ein nicht-leerer Eintrag.
    if (feld && Array.isArray(feld.unterFelder) && feld.unterFelder.length) {
      return wert.some(eintrag =>
        feld.unterFelder.some(uf => feldEingetragen(uf, eintrag && eintrag[uf.id])));
    }
    return wert.length > 0;
  }
  if (typeof wert === 'object') {
    // Ref: {ref, override} — eingetragen, wenn entweder ref oder override nicht-leer
    if ('ref' in wert || 'override' in wert) {
      const refOk = typeof wert.ref === 'string' && wert.ref !== '';
      const ovOk  = typeof wert.override === 'string' && wert.override !== '';
      return refOk || ovOk;
    }
    return Object.keys(wert).length > 0;
  }
  return false;
}

// Datums-Plausibilität (CC-02, Befund 13.07.: "0111-01-01" lief durch Feld/Speichern/Generator
// durch — keine Stelle prüfte den Jahresbereich). Format UND Jahr, nicht nur "ist ein Datum".
// `keineZukunft` gilt für Geburtsdaten (ein Geburtsdatum in der Zukunft ist nie plausibel);
// Fristen/Termine (Ausweis gültig bis, Nachprüfung, Dokument gültig ab …) dürfen in der Zukunft
// liegen und bekommen dieses Flag NICHT.
// Untergrenze ist NICHT global (Befund 13.07.: Testament-Verweise auf Belege Dritter, Grundbuch-
// Eintragungsdaten können weit vor 1900 liegen) — sie ist pro Feld: `feld.datumJahrMin`. Geburtsdatum
// hat eine engere (niemand lebt davor); alle anderen Felder fallen auf DATUM_JAHR_MIN_WEIT zurück.
// The numbers come from the content module (bereich-ablauf, `dateYears`: born, earliest, yearsAhead). Without them no date is plausible.
const DATE_YEARS = _BEREICH_ABLAUF.dateYears || Object.freeze({});
const DATUM_JAHR_MIN_GEBURT = DATE_YEARS.born;
const DATUM_JAHR_MIN_WEIT = DATE_YEARS.earliest;
function _datumJahrMaxZukunft() { return new Date().getUTCFullYear() + DATE_YEARS.yearsAhead; }
// B1-Fix (25.07.2026, Geräte-Befund): die „heute"-Grenze der Datums-Eingabe-Plausibilität wird in
// LOKALER Zeit gerechnet, nicht UTC. Zuvor rechnete getUTC* die Grenze in UTC — zwischen lokal 00:00
// und ~02:00 (CEST) war der lokale Tag dem UTC-Tag voraus, sodass ein heute gewählter Tag als Zukunft
// galt und `keineZukunft` ihn ablehnte (generischer feldFehlerDatum-Toast meldete fälschlich „Format").
// Nur die Eingabe-„heute"-Grenze betroffen; gespeicherte Zeitstempel laufen unverändert über
// new Date().toISOString() (UTC, bewusst). Alle drei Aufrufer (_datumPlausibel keineZukunft, die zwei
// nativen date-max-Attribute) wollen „heute" so, wie die Nutzerin ihn lokal sieht.
function _datumHeuteIso() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}
function _datumPlausibel(iso, keineZukunft, jahrMin) {
  const min = jahrMin != null ? jahrMin : DATUM_JAHR_MIN_WEIT;
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const jahr = Number(iso.slice(0, 4));
  if (!(jahr >= min && jahr <= _datumJahrMaxZukunft())) return false;
  if (!_kalenderDatum(iso)) return false;   // `new Date` would turn 30 February into 1 March
  if (keineZukunft && iso > _datumHeuteIso()) return false;
  return true;
}

/* ── `_ibanPlausibel` — dasselbe Muster wie `_datumPlausibel` (A250, 16.08.2026) ──
   DER FUND (Fuzzing, 15.08.2026, A239): eine abgeschnittene CAMT.053-Datei liefert
   kein `null`, sondern ein Objekt mit `"DE00"` als IBAN — ein valide AUSSEHENDER
   Treffer. Der damalige Leser prüfte nur auf Nicht-Leere.

   PRODUKTENTSCHEIDUNG (15.08.2026): „Das ist derselbe Fall wie CC-02. Es gilt die
   dortige Entscheidung — unplausibel importiert nichts, die Datei wird nicht
   abgelehnt. U2-ADR-076 ist nicht berührt, es regelt den Parser-Modus, nicht die
   Feldübernahme."

   DIE UNTERSCHEIDUNG, um die es geht: **tolerant lesen, streng übernehmen.** Der
   leniente XML-Modus bleibt unangetastet — wer eine unsaubere Bank-Datei mitbringt,
   bekommt weiterhin alles Plausible daraus. Nur das eine unplausible Feld kommt
   nicht mit, genau wie ein unplausibles Geburtsdatum bei CC-02.

   ISO 13616, zwei Stufen: Länge nach Ländercode, dann Prüfsumme mod-97. Beide
   gehören zusammen — die Prüfsumme allein ließe `"DE00"` nicht durch, aber eine
   zu kurze IBAN mit zufällig passender Summe schon.

   BEWUSST HIER UND NICHT IM PARSER: Der Leser liest, was dasteht. Ob ein
   gelesener Wert übernommen wird, ist eine andere Frage — dieselbe Trennung, die
   `_datumPlausibel` neben dem XML-Datumsleser stehen lässt. */
// Length of a number per country, for each check procedure, from the module `number-lengths`; the core only calculates. Without the table no
// number is taken over.
const _NUMBER_LENGTHS = inhaltAusModul('number-lengths', 'objekt');
const IBAN_LAENGE = Object.freeze({ ..._NUMBER_LENGTHS.iso13616 });

function _ibanPlausibel(roh) {
  if (typeof roh !== 'string') return false;
  const iban = roh.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) return false;
  if (!Object.keys(IBAN_LAENGE).length) return false;
  const soll = _eigenerWert(IBAN_LAENGE, iban.slice(0, 2));
  /* Ein unbekannter Ländercode ist KEIN Grund zur Ablehnung — die Tabelle deckt
     den SEPA-Raum, nicht die Welt. Dann trägt allein die Prüfsumme, und die
     Mindestlänge nach ISO 13616 (15) hält den offensichtlichen Müll ab. */
  if (soll ? iban.length !== soll : (iban.length < 15 || iban.length > 34)) return false;
  /* mod-97 nach ISO 7064: die ersten vier Zeichen ans Ende, Buchstaben zu Zahlen
     (A=10 … Z=35), Rest gegen 97 — stückweise, weil die Zahl sonst die
     Genauigkeit von Number überschreitet. */
  const umgestellt = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const zeichen of umgestellt) {
    const wert = zeichen >= '0' && zeichen <= '9'
      ? zeichen
      : String(zeichen.charCodeAt(0) - 55);
    for (const ziffer of wert) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest === 1;
}
