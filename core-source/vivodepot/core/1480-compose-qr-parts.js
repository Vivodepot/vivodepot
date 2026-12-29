/* ══ ENDE EMPFÄNGER-JWE SCHREIBEN UND ANNEHMEN ══ */

/* ══ DER QR-ZUSAMMENSETZER KOMMT ZURÜCK (U2-ADR-085 §4 Punkt 3, zweiter Ast) ═══════════════
   Er wurde am 14.07.2026 nicht aus fachlichen Gründen gestrichen, sondern als TOTER CODE:
   „null Aufrufer im Produktivcode … streichen ODER BEGRÜNDEN". Die Bedingung ist entfallen —
   eine Anfrage kann mehrteilig ankommen (Auftrag 7, Zug 6 liest heute nur einen Teil), und
   die mehrteilige Ausgabe mit „Teil i von n" ist seit dem Produktkonzept vom 19./20.08.
   REGELFALL, nicht Notlösung. Eine mehrteilige Ausgabe ohne Gegenstück wäre eine Ausgabe,
   die niemand lesen kann.

   Freigabe: Produktentscheidung vom 20.08.2026 (Wiederaufnahme QR-Zusammensetzer).
   U2-ADR-085 bleibt im Übrigen in Kraft; Entscheidung 1 und der offene EUDIW-Punkt sind
   nicht berührt.

   REIN und ZUSTANDSLOS — die Reihenfolge der Teile ist gleichgültig, und ein FEHLENDER Teil
   wird BENANNT statt als Teilergebnis ausgegeben. Genau das ist der Fehlschlag, gegen den
   dieser Zug steht: eine stumme Teilausgabe sieht aus wie ein Ergebnis. */
function qrTeileZusammensetzen(rahmenListe) {
  const liste = Array.isArray(rahmenListe) ? rahmenListe : [];
  if (!liste.length) return { fertig: false, grund: 'leer', fehlend: [] };
  let gruppe = null, gesamt = 0;
  const stuecke = new Map();
  for (const r of liste) {
    const p = _qrRahmenParsen(typeof r === 'string' ? r : (r && r.rahmen));
    if (!p) return { fertig: false, grund: 'kein-rahmen', fehlend: [] };
    if (gruppe === null) { gruppe = p.gruppe; gesamt = p.gesamt; }
    // Teile aus ZWEI Serien ergeben keinen halben Text, sondern einen Befund.
    else if (p.gruppe !== gruppe || p.gesamt !== gesamt) return { fertig: false, grund: 'fremde-gruppe', fehlend: [] };
    if (p.index < 1 || p.index > gesamt) return { fertig: false, grund: 'index', fehlend: [] };
    stuecke.set(p.index, p.nutzlast);
  }
  const fehlend = [];
  for (let k = 1; k <= gesamt; k++) if (!stuecke.has(k)) fehlend.push(k);
  if (fehlend.length) return { fertig: false, grund: 'unvollstaendig', gruppe, gesamt, empfangen: stuecke.size, fehlend };
  let text = '';
  for (let k = 1; k <= gesamt; k++) text += stuecke.get(k);
  return { fertig: true, grund: null, gruppe, gesamt, empfangen: gesamt, fehlend: [], text };
}

/* ══ DER BILDSCHIRM ZUR ANFRAGE (Zug 2, 4 und 6) ══════════════════════════════════════════
   KEIN NEUER MENÜPUNKT — er wird aus „Wer hat Sie gefragt" geöffnet, dem Ort, den Auftrag 4
   gebaut hat. Er zeigt zuerst, WER fragt und AUF WELCHER GRUNDLAGE, und erst darunter, was
   das für die eigenen Daten heisst: Die Grundlage steht VOR der Antwort, nicht daneben. */
let _anfrageAktivId = null;
function anfrageEintragFuerId(id) {
  return anfragenListe().find(a => a && a.id === id) || null;
}
function oeffneAnfrage(id) {
  bearbeitungSpeichern();
  _anfrageAktivId = id;
  aktiveAnsicht = 'anfrage';
  renderContent(true);
  _anfrageAnzeigePruefen(id);
}
/* Nur für die ANZEIGE der Anfrage: die Prüfung am Umschlag, beim Öffnen frisch gerechnet. Was hinausgeht, entscheidet allein
   `anfrageAntwortDatensatzGeprueft` mit eigener Prüfung im selben Aufruf. Bis die Prüfung da ist, stehen Vorlagenfelder als unbekannt. */
let _anfrageAnzeigePruef = { id: null, pruef: null };
async function _anfrageAnzeigePruefen(id) {
  const e = anfrageEintragFuerId(id);
  if (!e || !e.umschlag) return;
  let p = null;
  try { p = await anfragePruefenMitVorlagen(_anfrageUmschlagAusEintrag(e)); } catch (err) { p = null; }
  _keepRequestCheck(e, p);
  _anfrageAnzeigePruef = { id, pruef: p };
  if (_anfrageAktivId === id && aktiveAnsicht === 'anfrage' && typeof renderContent === 'function') renderContent();
}
/* Der Name einer erfragten Angabe in der Sprache der Oberfläche — auch wenn dieses Depot ihren Bereich nicht führt (Pro ohne
   „Gesundheit“): erst das Feld, dann der Textsatz unter derselben Kennung, sonst ein Name ohne Kennung. Nie die Kennung selbst
   (Befund ANFRAGE-ANSICHT-KENNUNGEN). */
function _anfrageKennungName(kennung) {
  let def = null;
  try { def = kennungFeldDef(kennung); } catch (e) { def = null; }
  if (def && typeof def.label === 'string' && def.label) return def.label;
  const z = kennungZerlegen(kennung);
  if (z && !z.anbieter && z.sektor && z.feld) {
    let t = null;
    try { t = textLesen(z.sektor + '.' + z.feld + '.label'); } catch (e) { t = null; }
    if (typeof t === 'string' && t) return t;
  }
  return STRINGS.anfrageAngabeOhneNamen;
}
/* Die ausgeschalteten Angaben der gerade offenen Anfrage (U-9). Nur im Speicher: eine andere Anfrage beginnt wieder mit allem an. */
const _anfrageAbwahl = { id: null, aus: new Set(), ein: new Set() };
function _anfrageAbwahlFuer(id) { if (_anfrageAbwahl.id !== id) { _anfrageAbwahl.id = id; _anfrageAbwahl.aus = new Set(); _anfrageAbwahl.ein = new Set(); } }
/* Häkchen in Gruppen, Punkt 4: in der Anfrage-Ansicht ist angehakt, was die Stelle verlangt, sensible Angaben nicht
   (dieselbe Regel wie im Dialog, herausgabeVorausgewaehlt). `aus` = abgehakt, `ein` = sensibel und angehakt. */
function _anfrageHaken(sk, sensibel) {
  if (_anfrageAbwahl.aus.has(sk)) return false;
  return _anfrageAbwahl.ein.has(sk) || herausgabeVorausgewaehlt(sensibel, false, null);
}
function _anfrageSensibel(f) {
  return _kennungSensibel(f.fuellKennung || f.kennung, f.bereich);
}
/* Die vier Zahlen an einer Anfrage (U2-ADR-152, Nachtrag 11.10.2026: Zeigen ist nicht Bewerten). Immer alle vier, auch die 0, ohne Schwelle
   und ohne wertendes Wort; an ihnen hängt nichts. „Bisher gefragt“ zählt die anderen Anfragen derselben Stellenkennung: Geprüfte und ungeprüfte
   Anfragen sind verschiedene Kennungen, ein bloß gleicher Name zählt nicht mit. Gehalten von tests/anfrage-zahlen.test.js. */
function _anfrageStellenKennung(e) {
  return antwortAudKennung(e && e.anfrage, { geprueft: !!(e && e.geprueft), anbieterId: e && e.anbieterId });
}
function anfrageZahlen(eintrag, ab) {
  if (!ab || !ab.ok) return null;
  const felder = Array.isArray(ab.anfrage.felder) ? ab.anfrage.felder : [];
  const stelle = _anfrageStellenKennung(eintrag);
  return {
    verlangt: felder.length,
    noetig: felder.filter(f => f.pflicht !== false).length,
    markiert: ab.vorhanden.concat(ab.fehlend).filter(_anfrageSensibel).length,
    bisher: stelle ? anfragenListe().map(_requestNow).filter(x => x && x.id !== eintrag.id && _anfrageStellenKennung(x) === stelle).length : 0,
  };
}
function anfrageZahlenHTML(z) {
  if (!z) return '';
  return '<p id="anfrage-zahlen">' +
    '<span class="doku-std-badge" data-anfrage-zahl="verlangt">' + escapeHTML(STRINGS.anfrageZahlVerlangt.replace('{n}', String(z.verlangt))) + '</span> ' +
    '<span class="doku-std-badge" data-anfrage-zahl="noetig">' + escapeHTML(STRINGS.anfrageZahlNoetig.replace('{n}', String(z.noetig))) + '</span> ' +
    '<span class="doku-std-badge" data-anfrage-zahl="sensibel">' + escapeHTML(STRINGS.anfrageZahlSensibel.replace('{n}', String(z.markiert))) + '</span> ' +
    '<span class="doku-std-badge" data-anfrage-zahl="bisher">' + escapeHTML(STRINGS.anfrageZahlBisher.replace('{n}', String(z.bisher))) + '</span></p>';
}
function renderAnfrage() {
  const c = document.getElementById('content');
  const eintrag = _requestNow(anfrageEintragFuerId(_anfrageAktivId));
  if (!eintrag) { aktiveAnsicht = 'uebergabe-protokoll'; renderUebergabeProtokoll(); return; }
  const zustand = anfrageZustand(eintrag);
  const ab = anfrageAbgleich(eintrag.anfrage, undefined, _anfrageAnzeigePruef.id === _anfrageAktivId ? _anfrageAnzeigePruef.pruef : null);
  const a = (ab.ok && ab.anfrage) || eintrag.anfrage || {};
  /* U-9 (Desktop-Dummy, 16.11.2026): über dem Titel der Weg zurück zur Übersicht, der Titel nennt die anfragende Stelle. */
  const vonName = String(eintrag.von || a.von || '');
  _anfrageAbwahlFuer(_anfrageAktivId);
  let html = '<div class="content-narrow">' +
    '<nav class="anfrage-brotkrume fs-sm"><button type="button" class="btn-mini" id="anfrage-zur-uebersicht">' +
    escapeHTML(STRINGS.anfrageBrotkrumeUebersicht) + '</button></nav>' +
    '<div class="bereich-kopf"><span class="ico">' + svgIcon(ICONS.fileDown, 'iconHeading') + '</span>' +
    '<h2>' + escapeHTML(vonName ? STRINGS.anfrageTitelVon.replace('{von}', vonName) : STRINGS.anfrageTitel) + '</h2></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.anfrageEinfuehrung);

  // 1 · Wer fragt, wozu, auf welcher Grundlage — VOR allem anderen.
  html += '<div class="sektion anfrage-karte" id="anfrage-kopf">' +
    '<h3 class="sektion-titel">' + escapeHTML(String(eintrag.von || a.von || '')) +
    ' <span class="doku-std-badge" data-anfrage-geprueft="' + (eintrag.geprueft ? '1' : '0') + '">' +
    escapeHTML(eintrag.geprueft ? STRINGS.anfrageGeprueftBadge : STRINGS.anfrageUngeprueftBadge) + '</span></h3>' +
    '<p><strong>' + escapeHTML(STRINGS.anfrageZweckLabel) + '</strong> ' + escapeHTML(String(a.zweck || '')) + '</p>' +
    '<p id="anfrage-grundlage"><strong>' + escapeHTML(STRINGS.anfrageGrundlageLabel) + '</strong> ' + escapeHTML(String(a.grundlage || '')) + '</p>' +
    anfrageZahlenHTML(anfrageZahlen(eintrag, ab)) +
    /* Klartext statt Aktenzeile (Kalt-Lesetest 26.09.2026): „Anfrage vom … · gilt bis …", das Datum wie überall; der Zustand nur,
       wenn er etwas sagt (beantwortet, abgelaufen) — „offen" ist der Normalfall. Das Aktenzeichen der Stelle bleibt, am Ende. */
    '<p class="fs-sm" id="anfrage-meta">' +
    (a.gestelltAm ? escapeHTML(satzMit(STRINGS.anfrageVomLabel, { datum: _datumDeutsch(a.gestelltAm) })) + ' · ' : '') +
    escapeHTML(satzMit(STRINGS.anfrageGueltigBisLabel, { datum: _datumDeutsch(a.gueltigBis) })) +
    (zustand !== 'offen' ? ' · ' + escapeHTML(anfrageZustandText(zustand)) : '') +
    (a.vorgang ? ' · ' + escapeHTML(STRINGS.anfrageVorgangLabel) + ' ' + escapeHTML(String(a.vorgang)) : '') + '</p></div>';

  if (zustand === 'abgelehnt') {
    html += '<div class="hinweis-box" id="anfrage-abgelehnt">' +
      escapeHTML(STRINGS.anfrageAbgelehntHinweis.replace('{datum}', _datumDeutsch(eintrag.abgelehntAm))) +
      ' <button type="button" class="btn btn-sek" id="anfrage-wieder-oeffnen">' + escapeHTML(STRINGS.anfrageWiederOeffnen) + '</button></div>';
  }
  if (zustand === 'abgelaufen') {
    html += '<div class="hinweis-box" id="anfrage-abgelaufen">' +
      escapeHTML(STRINGS.anfrageAbgelaufenHinweis.replace('{datum}', _datumDeutsch(a.gueltigBis || ''))) + '</div>';
  }
  /* Zug 3 an der Oberfläche: eine unbekannte Kennung wird BENANNT. Sie verschwindet nicht aus der Liste, und die Anfrage gilt
     nicht als vollständig beantwortbar. Befund ANFRAGE-ANSICHT-KENNUNGEN (03.11.2026): benannt mit ihrem NAMEN, nie mit der
     Kennung, und unter „Das fehlt noch“ mitgezählt (s. _anfrageKennungName; Probe tests/anfrage-ansicht-kennungen.test.js). */
  const unbekanntZeilen = ab.ok ? ab.unbekannt.map((u) => {
    const f = (Array.isArray(a.felder) ? a.felder : []).find((x) => x && x.kennung === u.kennung) || {};
    return { kennung: u.kennung, label: _anfrageKennungName(u.kennung), zweck: f.zweck || '' };
  }) : [];

  if (ab.ok) {
    // 2 · Was habe ich
    html += '<div class="sektion anfrage-karte"><h3 class="sektion-titel">' + escapeHTML(STRINGS.anfrageVorhandenTitel) + ' (' + ab.vorhanden.length + ')</h3>';
    if (!ab.vorhanden.length) { html += '<p class="einst-hint">—</p>'; }
    else {
      html += '<ul class="export-geht-liste" id="anfrage-vorhanden">';
      for (const f of ab.vorhanden) {
        // Angabe und Zweck sichtbar getrennt (26.09.2026): der Zweck steht in eigener Zeile unter der Angabe, nicht angeklebt.
        /* U-9 mit Häkchen (Entscheidung 17.11.2026, P2/P4): je Angabe ihr Wert und ein Häkchen mit Label. Ohne Häkchen geht sie nicht
           mit; die Übersicht vor dem Herausgeben übernimmt die Wahl (flowExportUebersicht, opt.abwahl/opt.zuwahl). Gespeichert wird sie nicht. */
        const sk = f.fuellKennung || f.kennung;
        const sens = _anfrageSensibel(f);
        const an = _anfrageHaken(sk, sens);
        const hid = 'anfrage-haken-' + escapeAttr(String(sk).replace(/[^A-Za-z0-9_-]/g, '_'));
        html += '<li class="anfrage-zeile" data-anfrage-kennung="' + escapeHTML(f.kennung) + '">' +
          '<input type="checkbox" class="export-haken anfrage-haken" id="' + escapeAttr(hid) + '" data-anfrage-haken="' + escapeHTML(sk) + '"' +
          (sens ? ' data-sensibel="1"' : '') + (an ? ' ' + 'checked' : '') + '>' +
          '<label class="anfrage-zeile-text" for="' + escapeAttr(hid) + '">' +
          '<span class="anfrage-angabe">' + escapeHTML(f.label) + '</span>' +
          (f.wert ? '<span class="anfrage-wert">' + escapeHTML(String(f.wert)) + '</span>' : '') +
          '<span class="fs-sm anfrage-wozu">' + escapeHTML(satzMit(STRINGS.anfrageFeldZweckLabel, { zweck: f.zweck })) + '</span></label></li>';
      }
      html += '</ul>';
    }
    html += '</div>';

    // 3 · Was fehlt — AN ORT UND STELLE nachtragbar, ohne den Weg zu verlassen
    html += '<div class="sektion anfrage-karte"><h3 class="sektion-titel">' + escapeHTML(STRINGS.anfrageFehlendTitel) + ' (' + (ab.fehlend.length + unbekanntZeilen.length) + ')</h3>';
    if (!ab.fehlend.length && !unbekanntZeilen.length) { html += '<p class="einst-hint">—</p>'; }
    else {
      html += '<div class="export-rueckhalte-liste" id="anfrage-fehlend">';
      // Was dieses Depot nicht führt: Name, Marke, Zweck — kein Eingabefeld, denn es gibt hier keinen Ort dafür.
      for (const u of unbekanntZeilen) {
        html += '<div class="export-zz export-zz-gehalten" data-anfrage-unbekannt="' + escapeHTML(u.kennung) + '">' +
          '<span class="export-zz-lab">' + escapeHTML(u.label) +
          ' <span class="export-zz-zustand">' + escapeHTML(STRINGS.anfrageUnbekanntHinweis) + '</span>' +
          (u.zweck ? '<span class="fs-sm anfrage-wozu">' + escapeHTML(satzMit(STRINGS.anfrageFeldZweckLabel, { zweck: u.zweck })) + '</span>' : '') +
          '</span></div>';
      }
      for (const f of ab.fehlend) {
        html += '<div class="export-zz export-zz-gehalten" data-anfrage-fehlt="' + escapeHTML(f.kennung) + '">' +
          '<span class="export-zz-lab">' + escapeHTML(f.label) +
          ' <span class="export-zz-zustand">' + escapeHTML(f.pflicht ? STRINGS.anfragePflichtFehlt : STRINGS.anfrageFreigestellt) + '</span>' +
          '<span class="fs-sm anfrage-wozu">' + escapeHTML(satzMit(STRINGS.anfrageFeldZweckLabel, { zweck: f.zweck })) + '</span></span>' +
          // S7: nachtragen nur, wo bearbeitet werden darf — im über ein Fach geöffneten Depot steht „fehlt“ ohne Eingabefeld.
          // Befund ANFRAGE-NACHTRAGEN-CODELISTE: der Editor des Feldtyps, nicht ein Textfeld für alle (s. _nachtragEditorHTML).
          (Modus.darfBearbeiten()
            ? _nachtragEditorHTML(f.fuellKennung || f.kennung, 'anfrage-fuellen', f.label)
            : '') + '</div>';
      }
      html += '</div>';
    }
    html += '</div>';
    // Something to add in the next step there is only when a needed detail is on file; otherwise the general sentence stands here.
    const canBeAdded = ab.vorhanden.some((f) => f.pflicht && _anfrageSensibel(f));
    if (!ab.vollstaendig || (!ab.vollstaendigMitVorgaben && !canBeAdded)) {
      html += '<div class="hinweis-box" id="anfrage-teilantwort">' + escapeHTML(STRINGS.anfrageNichtVollstaendig) + '</div>';
    } else if (!ab.vollstaendigMitVorgaben && STRINGS.anfrageTeilantwortMitVorgaben) {
      // Befund ANFRAGE-SENSIBEL-ERST-IM-EINZELSCHRITT: vorhanden ist alles, aber mit den Voreinstellungen bliebe Nötiges zurück.
      html += '<div class="hinweis-box" id="anfrage-teilantwort-vorgaben">' + escapeHTML(STRINGS.anfrageTeilantwortMitVorgaben) + '</div>';
    }
    if (zustand !== 'abgelaufen' && zustand !== 'abgelehnt') {
      html += '<div class="bereich-aktionen anfrage-aktionen"><button class="btn" id="anfrage-antworten">' +
        escapeHTML(STRINGS.anfrageAntwortSenden) + '</button>' +
        '<button type="button" class="btn btn-sek" id="anfrage-ablehnen">' + escapeHTML(STRINGS.anfrageAblehnen) + '</button>' +
        '</div>';
    }
  }
  html += '</div>';
  const offeneZeilen = _nachtragOffene(c, 'anfrage-fuellen');
  c.innerHTML = html;

  _nachtragVerdrahten(c, 'anfrage-fuellen', (k, wert) => {
    const r = anfrageFeldNachtragen(k, wert, true);
    if (!r.ok && r.grund === 'mehrdeutig') { renderAnfrage(); return r; }   // die Zeile zeigt dann, wo zu ergänzen ist
    if (!r.ok && ui && ui.toast) ui.toast(STRINGS.zusFuellenFehler, 'warn');
    return r;
  }, () => renderAnfrage());
  _nachtragZurueckstellen(c, 'anfrage-fuellen', offeneZeilen);
  const antw = document.getElementById('anfrage-antworten');
  if (antw) antw.onclick = () => flowAnfrageAntworten(eintrag);
  c.querySelectorAll('[data-anfrage-haken]').forEach((b) => {
    b.onchange = () => {
      const k = b.getAttribute('data-anfrage-haken');
      _anfrageAbwahl.aus.delete(k); _anfrageAbwahl.ein.delete(k);
      if (!b.checked) _anfrageAbwahl.aus.add(k);
      else if (b.getAttribute('data-sensibel') === '1') _anfrageAbwahl.ein.add(k);
    };
  });
  // Die Brotkrume führt zurück zur Übersicht. „Ablehnen“ sendet nichts und vermerkt den Zustand mit Datum (Schema 102).
  const zurueck = () => { _anfrageAbwahl.aus.clear(); _anfrageAbwahl.ein.clear(); oeffneEintragenUebersicht(); };
  const krume = document.getElementById('anfrage-zur-uebersicht');
  if (krume) krume.onclick = zurueck;
  const abl = document.getElementById('anfrage-ablehnen');
  if (abl) abl.onclick = () => { _anfrageAbwahl.aus.clear(); _anfrageAbwahl.ein.clear(); anfrageAblehnen(eintrag.id); renderAnfrage(); };
  const wieder = document.getElementById('anfrage-wieder-oeffnen');
  if (wieder) wieder.onclick = () => { anfrageWiederOeffnen(eintrag.id); renderAnfrage(); };
}

/* ══ STUDIO W3 — DER ENDBILDSCHIRM NACH DER ANTWORT ═══════════════════════════════════════
   Durchgang von außen: der Toast „als Datei gespeichert“ verschwand, und die Person wusste nicht, ob es erledigt war. Jetzt
   steht da, dass die Antwort NOCH NICHT bei der Stelle ist, wohin die Datei geht und wo die Angaben im eigenen Depot liegen.
   Dazu „Depot absichern“, solange kein Wiederherstellungs-Code eingerichtet ist (whcCodeZeigen ohne Passwort fragt es neu ab).
   Er kommt erst, wenn die Datei geschrieben ist, also nach Signieren und Verschlüsseln; er kennt weder das Einmalpasswort
   noch einen Schlüssel. Rein: anfrageEndeModell; der Bildschirm setzt nur Text (escapeHTML). */
function anfrageEndeModell(eintrag, dateiname, ds) {
  const e = eintrag || {}, a = e.anfrage || {};
  const von = String(e.von || a.von || '');
  const an = String((a.antwort && a.antwort.an) || '');
  // Die Bereiche der Angaben, die hinausgingen: `ds` ist der Datensatz der Antwort und kam durch die eine Prüfung
  // (_anfrageZusammenstellung). Hier wird keine Kennung noch einmal aufgelöst.
  const bereiche = [];
  for (const f of ((ds && Array.isArray(ds.felder)) ? ds.felder : [])) {
    const name = f && f.bereich ? _bereichNameFuerFeld(f.bereich) : '';
    if (name && bereiche.indexOf(name) < 0) bereiche.push(name);
  }
  const datei = String(dateiname || '');
  return {
    titel: STRINGS.anfrageAntwortFertig,
    nichtDa: STRINGS.anfrageEndeNichtDa.replace('{von}', von),
    schicken: an ? STRINGS.anfrageEndeSchicken.replace('{name}', datei).replace('{an}', an)
      : STRINGS.anfrageEndeSchickenOhneAn.replace('{name}', datei).replace('{von}', von),
    depot: bereiche.length ? STRINGS.anfrageEndeDepot.replace('{bereiche}', listed(bereiche)) : '',
    absichern: !(typeof whcHuelleVorhanden === 'function' && whcHuelleVorhanden()),
  };
}
// `danach` (optional): läuft, wenn die Person mit „Fertig“ schließt — dort fragt die Antwort nach „Herausgegeben“.
/* Die ersten sechs Zeichen der zufälligen Kennung im Kopf einer Antwort-JWE, für den Dateinamen; ohne Kennung (alter Kopf) 'antwort'. */
function _antwortDateinameKennung(jwe) {
  try {
    const k = JSON.parse(_jwsB64uToString(String(jwe || '').split('.')[0]));
    if (k && typeof k.kennung === 'string' && /^[A-Za-z0-9_-]{6,}$/.test(k.kennung)) return k.kennung.slice(0, 6);
  } catch (_) { /* kein lesbarer Kopf */ }
  return 'antwort';
}
/* L8 (11.11.2026): die Kopie der Person. Die Stelle bekommt weiter nur die verschlüsselte Antwort. Die Person bekommt auf Wunsch
   ein lesbares PDF darüber, was hinausging: Stelle, Zweck, Grundlage, Aktenzeichen, Datum, je Angabe Name und Wert, dazu der
   Datensatz als Anhang. Das PDF ist unverschlüsselt (der PDF-Baustein kann nur RC4 mit 40 Bit); der Knopf zeigt darum das
   offene Schloss. Es ist ihr eigener Beleg, kein Weg zur Stelle. */
function _antwortWertText(w) {
  if (w == null) return '';
  if (typeof w === 'string') return w;
  if (Array.isArray(w)) return listed(w.map(_antwortWertText).filter(Boolean));
  if (typeof w === 'object') return _antwortWertText(w.text != null ? w.text : (w.wert != null ? w.wert : JSON.stringify(w)));
  return String(w);
}
function antwortKopieModell(eintrag, ds) {
  const e = eintrag || {}, a = e.anfrage || {};
  return {
    titel: STRINGS.anfrageKopieTitel.replace('{von}', () => String(e.von || a.von || '')),
    kopf: [[STRINGS.anfrageZweckLabel, a.zweck], [STRINGS.anfrageGrundlageLabel, a.grundlage], [STRINGS.anfrageVorgangLabel, a.vorgang]]
      .filter((z) => z[1]).map((z) => ({ label: String(z[0]), wert: String(z[1]) })),
    stand: STRINGS.anfrageKopieStand.replace('{datum}', () => datumAnzeigenAusDate(new Date())),
    felder: (() => {
      const fs = (ds && Array.isArray(ds.felder)) ? ds.felder : [];
      const namen = anzeigeNamenListe(fs.map((f) => f && f.label), STRINGS.anzeigeSammelFeld);
      return fs.map((f, i) => ({ label: String(namen[i]), wert: _antwortWertText(f && f.wert) }));
    })(),
  };
}
/* TODESFALL B (20.11.2026, schließt ANTWORT-OHNE-PDF): die Antwort als PDF an die Stelle. Es entsteht aus demselben Datensatz wie die
   verschlüsselte Antwort und mit derselben Zeichnung wie die Kopie: Stelle, Zweck, Aktenzeichen, Grundlage, je Angabe der Wert und
   seine Herkunft. Im Anhang liegen der Klartext der Antwort, byte-gleich zu dem, was verschlüsselt hinausging, und die Zieldatei des
   Kanals, wenn es eine gibt. Das PDF ist unverschlüsselt; die Person wählt es ausdrücklich, die Wahl sagt es in einem Satz.
   Ins PDF kommt nur, was die Antwort trägt: jede Angabe aus `ds.felder`, nichts aus dem Depot daneben. Auch die Abschnitte
   eines Formats lesen eine Angabe nur, wenn die Stelle danach gefragt hat und die Person sie freigab.
   Welche Unterlagen ein Format nennt, steht mit seiner Rechtsgrundlage im Format-Modul (`answer.sections`). */
function _antwortPdfFeld(ds, feldId) {
  return ((ds && Array.isArray(ds.felder)) ? ds.felder : []).find((f) => f && f.feld === feldId && f.wert != null && f.wert !== '') || null;
}
/* Sections of a format in the PDF of an answer, from its module: `sections` with title, sentences and rows. `when` names a field of the answer: it
   must be there, with one of the values `in`, or without one of `notIn` (also if the answer does not carry it). A sentence with `value` puts the
   detail of the answer into its placeholder; `note` stands under a row only if the answer carries the detail. */
function _answerSections(format, ds) {
  const holds = (w) => {
    if (!w) return true;
    const f = _antwortPdfFeld(ds, w.field), v = f ? String(f.roh || '') : '';
    return w.in ? w.in.includes(v) : w.notIn ? !w.notIn.includes(v) : !!f;
  };
  const say = (t) => {
    if (!t || !t.value) return t ? STRINGS[t.text] : '';
    const f = _antwortPdfFeld(ds, t.value.field);
    return f ? STRINGS[t.text].replace('{' + t.value.name + '}', () => _antwortWertText(f.wert)) : '';
  };
  return ((formatAngaben(format).answer || {}).sections || []).filter((x) => holds(x.when)).map((x) => ({
    titel: STRINGS[x.title], saetze: (x.sentences || []).map(say),
    ...(x.rows ? { zeilen: x.rows.filter((r) => holds(r.when)).map((r) => ({ text: STRINGS[r.text], ...(r.note ? { zusatz: say(r.note) } : {}) })) } : {}) }));
}
/* Der QR trägt die Zieldatei, wenn sie byte-genau hineinpasst (Fehlerkorrektur M; der Baustein misst selbst und wirft, wenn nicht).
   Gezählt werden die UTF-8-Bytes: hineingegeben wird die Datei als Binärstring, ein Zeichen je Byte.
   Passt sie nicht (Regel 14.11.2026: dann ein Link mit Abholseite): hat die Person über „Link senden“ einen Link erzeugt (`link`), trägt
   der QR diesen Link; sonst steht der Satz zum Anhang mit dem Hinweis auf „Link senden“. Das PDF lädt selbst nichts hoch. */
/* Der QR als Bild (für die Ansicht) und als Module (fürs PDF): das PDF zeichnet ihn aus Rechtecken, ohne addImage — die
   Offline-Garantie zählt jeden addImage-Aufruf im eigenen Code (tests/konformitaet/offline-garantie.mjs [B-stat]). */
function _antwortQrBild(text) {
  if (typeof window === 'undefined' || typeof window.qrcode !== 'function') return null;
  try {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); const module = [];
    for (let r = 0; r < n; r += 1) { const zeile = []; for (let c = 0; c < n; c += 1) zeile.push(q.isDark(r, c)); module.push(zeile); }
    return { bild: qrImageAddress(q), module };
  } catch (e) { return null; }
}
/* Die Module eines QR als Rechtecke (ohne addImage, s. oben), `groesse` in pt; eine Stelle für Antwort-PDF und Situationsblatt. */
function pdfQrModuleZeichnen(doc, module, x, y, groesse) {
  const k = groesse / (module.length + 2 * QR_RUHEZONE_MODULE), rand = QR_RUHEZONE_MODULE * k;   // Ruhezone innerhalb der Fläche
  _pdfFuellFarbe(doc, 'code');
  module.forEach((zeile, r) => zeile.forEach((dunkel, c) => { if (dunkel) doc.rect(x + rand + c * k, y + rand + r * k, k, k, 'F'); }));
}
/* Der QR eines Blatt-PDF (Situationsblatt, Gesprächsblatt; Regel 14.11.2026: immer Maschine, PDF, QR): EIN Aufruf für beide. Er trägt
   dieselbe Datei wie der Anhang (pdfDatenfassungInhalt, byte-gleich); passt sie nicht, gilt antwortPdfQr (Link mit Abholseite, sonst der Satz). */
function pdfDateiQr(datenObjekt, dateiname, meta, link) {
  if (datenObjekt == null) return null;
  const inhalt = pdfDatenfassungInhalt(datenObjekt, meta);
  return antwortPdfQr({ inhalt: typeof inhalt === 'string' ? inhalt : new TextDecoder().decode(inhalt), dateiname }, link);
}
/* Der QR-Block unter dem Inhalt eines Blatts: Module, darunter die lesbare Adresse (bei einem Link) und der Satz. Gibt das neue y zurück.
   Das Nein der Person geht vor (Einbett-Frage, Spezifikation 4.7.2): der Platz wird jetzt gehalten, gezeichnet wird erst in pdfAusgabeBlob,
   wenn die Antwort die Datenfassung zulässt. Bei Nein bleibt der Platz leer; der QR trägt dann keine Daten, wie das PDF keine Datei. */
/* Der QR-Block eines PDF (Blätter, Antwort-PDF): gezeichnet erst in pdfAusgabeBlob, und nur mit der Datenfassung.
   Passt er nicht mehr auf die Seite, legt erst das Zeichnen eine neue Seite an, und der Fuß jeder Seite wartet bis dahin:
   sagt die Person Nein, bleibt keine leere Seite und die Seitenzahl stimmt. */
function pdfQrBlockZeichnen(doc, qr, rand, y, sb, unten) {
  if (!qr) return y;
  const QB = _pdfBlattMasse(doc, 'qrBlock');
  const VOR = QB.laenge('vor'), QR = QB.block('qr'), NACH = QB.laenge('nach');
  const lh = pdfStufe(doc, 'neben');
  const mitCode = Array.isArray(qr.module) && qr.module.length;
  const texte = [qr.adresse, qr.satz].filter(Boolean).map((t) => doc.splitTextToSize(String(t), sb - 2 * rand));
  const hoehe = VOR + (mitCode ? QR + NACH : 0) + texte.reduce((n, z) => n + z.length * lh, 0);
  const neueSeite = y + hoehe > unten;
  const zeichnen = (start) => {
    let qy = start + VOR;
    if (mitCode) { pdfQrModuleZeichnen(doc, qr.module, rand, qy, QR); qy += QR + NACH; }
    for (const zeilen of texte) { pdfStufe(doc, 'neben'); pdfZeilenZeichnen(doc, zeilen, rand, qy, lh, unten, rand); qy += zeilen.length * lh; }
  };
  const seite = _pdfSeitenZahl(doc), y0 = y;
  (doc.__vdQrSpaeter || (doc.__vdQrSpaeter = [])).push(neueSeite
    ? () => { doc.setPage(_pdfSeitenZahl(doc)); doc.addPage(); zeichnen(rand - VOR); }
    : () => { doc.setPage(seite); zeichnen(y0); });
  if (neueSeite) { doc.__vdQrNeueSeite = true; return y; }
  return y + hoehe;
}
function antwortPdfQr(zieldatei, link) {
  if (!zieldatei || typeof zieldatei.inhalt !== 'string') return null;
  const bytes = (typeof TextEncoder === 'function') ? new TextEncoder().encode(zieldatei.inhalt).length : zieldatei.inhalt.length;
  const datei = String(zieldatei.dateiname || '');
  const qr = _antwortQrBild(_pdfUtf8AlsBinaerstring(zieldatei.inhalt));
  if (qr) return { bild: qr.bild, module: qr.module, bytes, traegt: 'datei', satz: STRINGS.antwortPdfQrSatz.replace('{datei}', () => datei) };
  const linkQr = (typeof link === 'string' && /^https:\/\//.test(link)) ? _antwortQrBild(_pdfUtf8AlsBinaerstring(link)) : null;
  if (linkQr) {
    // Wohin der Code führt, lesbar darunter (tools/qr-adresse-pruefen.js): Host und Pfad, ohne das Fragment mit dem Schlüssel.
    let adresse = '';
    try { const u = new URL(link); adresse = u.host + u.pathname; } catch (e) { adresse = ''; }
    return { bild: linkQr.bild, module: linkQr.module, bytes, traegt: 'link', adresse, satz: STRINGS.antwortPdfQrLink.replace('{datei}', () => datei) };
  }
  return { bild: null, bytes, traegt: null,
    satz: STRINGS.antwortPdfQrZuGross.replace('{datei}', () => datei).replace('{knopf}', () => String(STRINGS.linkSendenKnopf || '')) };
}
function antwortPdfModell(eintrag, ds, link) {
  const m = antwortKopieModell(eintrag, ds);
  const e = eintrag || {}, a = e.anfrage || {};
  m.titel = STRINGS.antwortPdfTitel.replace('{von}', () => String(e.von || a.von || ''));
  m.felder = ((ds && Array.isArray(ds.felder)) ? ds.felder : []).map((f, i) => Object.assign({}, m.felder[i], {
    herkunftText: (f && f.herkunft) ? (f.herkunft.verifiziert ? STRINGS.antwortPdfHerkunftNachweis : STRINGS.antwortPdfHerkunftEingetragen) : '' }));
  const z = (ds && ds.zieldatei && typeof ds.zieldatei.inhalt === 'string') ? ds.zieldatei : null;
  m.abschnitte = z ? _answerSections(z.format, ds) : [];
  m.qr = z ? antwortPdfQr(z, link) : null;
  m.anhang = STRINGS.antwortPdfAnhang;
  return m;
}
/* `klartext` ist der Text, den antwortVerschluesseln verschlüsselt hat (über `klartextGesehen`). `link` ist der Link aus „Link senden“,
   wenn die Person einen erzeugt hat. `name` ist der Dateiname der .jwe;
   das PDF trägt denselben Stamm, ohne Freitext der Anfrage (U2-ADR-520 Nr. 3). Gibt den Weg von dateiAusgeben zurück. */
/* Ein Klartext, der mit der öffnenden geschweiften Klammer beginnt, ist JSON, sonst ein JWS. Als Zeichencode verglichen: die
   Klammerzählung von tools/pdf-titel-pflicht-pruefen.js liest Quelltext, ein Klammer-Literal hier verschöbe ihre Spanne. */
function _antwortKlartextIstJson(k) { return String(k == null ? '' : k).charCodeAt(0) === 0x7b; }
// Die Fuß-Angaben beider Antwort-PDF, unter der Auswahl dieser Antwort; `null`, wenn ihr Depot nicht mehr offen ist.
function _antwortPdfMeta(m, ds) {
  const meta = mitAuswahl(ds && typeof ds === 'object' ? AUSWAHL_DER_ANTWORT.get(ds) : null, () => situationPdfMeta({ titel: m.titel }, VERTRETUNG_MIT_NAMEN));
  return meta === 'abgebrochen' ? null : meta;
}
function antwortPdfAusgeben(eintrag, ds, klartext, name, link, opt) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return Promise.resolve('abgebrochen');   // Headless/Test
  const m = antwortPdfModell(eintrag, ds, link);
  const meta = _antwortPdfMeta(m, ds);
  if (!meta) return Promise.resolve('abgebrochen');
  const basis = String(name || (_dateiNamePraefix() + '_' + _dateinameWort('dateinameAntwort') + '_' + heuteLokal())).replace(/\.jwe$/, '');
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: m.titel });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawFlowSheet(doc, 'answer', m, meta);
  const k = String(klartext == null ? '' : klartext);
  const json = _antwortKlartextIstJson(k);
  _pdfAnhangEinbetten(doc, k, basis + (json ? '.json' : '.jws'), pdfAnhangBeziehung(), null, json ? 'application/json' : 'application/jose');
  const z = ds && ds.zieldatei;
  if (z && typeof z.inhalt === 'string') _pdfAnhangEinbetten(doc, z.inhalt, z.dateiname, 'quelle', null, z.mime);
  return new Promise((fertig) => _pdfSchriftDeckungPruefenUndFortfahren(doc,
    () => { fertig(pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, basis + '.pdf', 'application/pdf') : 'abgebrochen'))); }));
}
/* `klartext` ist der Text, den antwortVerschluesseln verschlüsselt hat (über `klartextGesehen`): die Kopie trägt dann genau das,
   was hinausging, wie das PDF an die Stelle. Fehlt er, trägt sie den Datensatz der Antwort. */
function antwortKopiePdfAusgeben(eintrag, ds, klartext, opt) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return;   // Headless/Test
  const m = antwortKopieModell(eintrag, ds);
  const meta = _antwortPdfMeta(m, ds);
  if (!meta) return;
  const basis = _dateiNamePraefix() + '_' + _dateinameWort('dateinameAntwort') + '_' + heuteLokal() + '_' + _dateinameWort('dateinameKopie');   // ohne Freitext der Anfrage (U2-ADR-520 Nr. 3)
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: m.titel });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawFlowSheet(doc, 'answer', m, meta);
  if (typeof klartext === 'string' && klartext) {
    const json = _antwortKlartextIstJson(klartext);
    _pdfAnhangEinbetten(doc, klartext, basis + (json ? '.json' : '.jws'), pdfAnhangBeziehung(), null, json ? 'application/json' : 'application/jose');
  } else pdfDatenfassungEinbetten(doc, ds || {}, basis + '.json');
  _pdfSchriftDeckungPruefenUndFortfahren(doc, () => { pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => { if (blob) dateiAusgeben(blob, basis + '.pdf', 'application/pdf'); }); });
}
function anfrageEndeZeigen(eintrag, dateiname, ds, danach, klartext) {
  const m = anfrageEndeModell(eintrag, dateiname, ds);
  if (!ui || !ui.modal) { if (ui && ui.toast) ui.toast(m.titel, 'ok'); return; }
  const absichern = (schliessen) => {
    schliessen();
    if (eintrag) eintrag.absichernNachgeholt = true;
    whcCodeZeigen(undefined, () => { try { offerHandSheet('access-secured'); } catch (_) {} });
  };
  ui.modal({
    titel: m.titel,
    koerperHTML: '<p id="anfrage-ende-nicht-da"><strong>' + escapeHTML(m.nichtDa) + '</strong></p>'
      + '<p id="anfrage-ende-schicken">' + escapeHTML(m.schicken) + '</p>'
      + (m.depot ? '<p id="anfrage-ende-depot">' + escapeHTML(m.depot) + '</p>' : '')
      + '<p><button type="button" class="btn btn-sek" id="anfrage-ende-kopie">' + svgIcon(ICONS.lockOpen) + ' ' + escapeHTML(STRINGS.anfrageKopieKnopf) + '</button></p>'
      + '<p class="einst-hint" id="anfrage-ende-kopie-hinweis">' + escapeHTML(STRINGS.antwortPdfUnverschluesselt) + '</p>',
    primaerLabel: STRINGS.anfrageEndeFertig,
    onPrimaer: (schliessen) => { schliessen(); if (typeof danach === 'function') danach(); },
    zweitAktion: m.absichern ? { label: STRINGS.anfrageEndeAbsichern, handler: absichern } : undefined,
    ohneAbbrechen: true, beimSchliessen: 'primaer',
  });
  const kopie = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('anfrage-ende-kopie') : null;
  if (kopie) kopie.onclick = () => antwortKopiePdfAusgeben(eintrag, ds, klartext);   // L8: die Kopie der Person, das Fenster bleibt offen
}
