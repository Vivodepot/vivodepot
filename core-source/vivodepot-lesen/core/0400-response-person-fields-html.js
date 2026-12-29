/* `signatur` (U2-ADR-501): der Stand aus antwortOeffnenMitSignatur. Nur der Öffnen-Weg reicht ihn; ohne ihn (Klartext-Datensatz,
   Vorführung) steht keine Signaturzeile auf dem Blatt. */
/* Unter dem Verweisfeld je Person ihre Felder: der Name als Zwischentitel, darunter „Feldname: Wert“; was fehlt, mit dem
   Chip „fehlt“. */
function antwortPersonFelderHTML(personen) {
  let h = '';
  for (const p of (personen || [])) {
    h += '<div class="antwort-person-felder" data-antwort-person="' + escapeHTML(p.name) + '"><div class="antwort-person-titel">' + escapeHTML(p.name) + '</div><ul>';
    for (const z of p.felder) {
      h += z.fehlt
        ? '<li class="antwort-person-fehlt">' + escapeHTML(z.label) + ' <span class="antwort-chip-fehlt">' + escapeHTML(STRINGS.antwortPersonFehlt) + '</span></li>'
        : '<li>' + escapeHTML(labelled(z.label, z.wert)) + '</li>';
    }
    h += '</ul></div>';
  }
  return h;
}
function renderAntwort(datensatz, umschlag, signatur) {
  antwortDatensatz = datensatz;
  antwortSignatur = signatur || null;
  const m = antwortAnzeigeModell(datensatz, umschlag);
  const zd = antwortZieldateiModell(datensatz);
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  let h = '<div class="sheet vd-karte" role="main" id="antwort-blatt">' +
    '<h1 class="vd-h1" id="antwort-absender">' + escapeHTML(antwortAbsenderSatz(m)) + antwortHerkunftHTML({ herkunft: m.absender ? m.absender.herkunft : 'eingetragen' },
      m.absender ? null : STRINGS.antwortAbsenderNichtAngegeben) + '</h1>' +
    // Wessen Angaben das sind, vor allem anderen (26.09.2026) — nur, wenn die Antwort den Namen trägt.
    (m.person ? '<p class="antwort-person" id="antwort-person">' + escapeHTML(_answerPersonText(m.person)) + '</p>' : '') +
    '<p class="hint vd-hinweis" id="antwort-meta">' +
      escapeHTML(satzMit(STRINGS.antwortVorgang, { vorgang: m.vorgang || '—' })) + '</p>' +
    antwortSignaturHTML(signatur);
  /* U2-ADR-258 — VOR der Feldliste, nicht danach: der Empfänger soll wissen, woraus die
     folgenden Angaben stammen, bevor er sie liest. Unbedingt, ohne Schalter — auch (und gerade)
     wenn die Angabe fehlt, denn dann gilt das Dokument als ungeprüft und das steht dort. */
  h += herkunftBlockHTML(m.modulHerkunft);
  // U2-ADR-259 — dieselbe Stelle, zweite Angabe, unbedingt wie die Herkunft direkt darüber.
  h += standBlockHTML(m.moduleStand);
  h += antwortHerkunftZeileHTML(m.felder, 'antwort-herkunft-zaehlung');
  const abweichung = antwortHerkunftAbweichung(m.felder);
  h += '<ul class="antwort-felder" id="antwort-felder">';
  for (const f of m.felder) {
    h += '<li data-antwort-feld="' + escapeHTML(f.label) + '"><strong>' + escapeHTML(labelAlone(f.label)) + '</strong> ' +
      escapeHTML(f.wert) +
      (f.gueltigBis ? ' <span class="weg-hint vd-hinweis">' + escapeHTML(satzMit(STRINGS.antwortGueltigBis, { datum: antwortDatumText(m.regeln, String(f.gueltigBis).slice(0, 10)) })) + '</span>' : '') +
      (abweichung && f.herkunft === abweichung ? antwortHerkunftHTML(f) : '') +
      antwortPersonFelderHTML(f.personen) +
      '</li>';
  }
  h += '</ul>';
  /* DIE AUSSAGEN ÜBER SICH SELBST — ohne sie hielte der Empfänger fünf von neun Angaben für
     eine vollständige Auskunft. Das ist die teurere Hälfte dieses Blattes. */
  if (!m.vollstaendig) {
    h += '<div class="klartext-warn" id="antwort-teilantwort">' + escapeHTML(STRINGS.antwortTeilantwort) + '</div>';
  }
  if (m.fehlend.length) {
    h += '<p id="antwort-fehlend"><strong>' + escapeHTML(STRINGS.antwortFehlend) + '</strong> ' +
      escapeHTML(listed(m.fehlend.map((f) => f.label + (f.pflicht ? '' : ' (' + STRINGS.antwortFreigestellt + ')')))) + '</p>';
  }
  if (m.unbekannt.length) {
    h += '<p id="antwort-unbekannt"><strong>' + escapeHTML(STRINGS.antwortUnbekannt) + '</strong> ' +
      escapeHTML(listed(m.unbekannt)) + '</p>';
  }
  if (m.zurueckgehalten) {
    h += '<p id="antwort-zurueckgehalten">' + escapeHTML(STRINGS.antwortZurueckgehalten.replace('{n}', String(m.zurueckgehalten))) + '</p>';
  }
  /* Wozu und auf welcher Grundlage die Stelle gefragt hat, steht NACH den Angaben, eingeklappt (Kalt-Lesetest 26.09.2026): die Stelle
     kennt ihre eigene Anfrage, und je Angabe steht ihr Zweck ohnehin darunter. Vor den Angaben bleibt nur die Herkunft (U2-ADR-258). */
  h += '<details class="antwort-anfrage" id="antwort-anfrage"><summary>' + escapeHTML(STRINGS.antwortIhreAnfrage) + '</summary>' +
    '<p id="antwort-zweck"><strong>' + escapeHTML(STRINGS.antwortZweck) + '</strong> ' + escapeHTML(m.zweck || '—') + '</p>' +
    '<p id="antwort-grundlage"><strong>' + escapeHTML(STRINGS.antwortGrundlage) + '</strong> ' + escapeHTML(m.grundlage || '—') + '</p>' +
    (m.felder.some((f) => f.zweck) ? '<p><strong>' + escapeHTML(STRINGS.antwortFeldZweckeTitel) + '</strong></p><ul class="antwort-zwecke" id="antwort-zwecke">' +
      m.felder.filter((f) => f.zweck).map((f) => '<li>' + escapeHTML(labelled(f.label, f.zweck)) + '</li>').join('') + '</ul>' : '') +
    '</details>';
  h += '<div class="sheet-aktionen">' +
    '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
    '<button type="button" class="btn vd-knopf--haupt" id="btn-antwort-weiter">' + escapeHTML(STRINGS.antwortWeitergeben) + '</button>' +
    (zd ? '<button type="button" class="btn vd-knopf--haupt" id="btn-antwort-zieldatei">' + escapeHTML(STRINGS.antwortZieldatei)
      + ' <span class="feld-quelle" id="antwort-zieldatei-name">' + escapeHTML(zd.dateiname) + '</span></button>' : '') +
    '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-antwort-pdf">' + escapeHTML(STRINGS.antwortPdf) + '</button>' +
    '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-antwort-qr">' + escapeHTML(STRINGS.antwortQrZeigen) + '</button>' +
    '</div><div class="pdf-frage vd-karte" id="antwort-pdf-frage" role="group" aria-labelledby="antwort-pdf-frage-titel" hidden></div>'
    + '<p class="klartext-warn" id="antwort-pdf-fehler" role="alert" hidden></p><div id="antwort-qr" aria-live="polite"></div></div>';
  wrap.innerHTML = h;
  el('btn-zurueck').addEventListener('click', () => { antwortUmschlag = null; antwortDatensatz = null; antwortSignatur = null; renderWelcome(); });
  el('btn-antwort-weiter').addEventListener('click', () => antwortWeitergeben());
  if (zd) el('btn-antwort-zieldatei').addEventListener('click', () => antwortWeitergeben('zieldatei'));
  el('btn-antwort-pdf').addEventListener('click', () => {
    const f = el('antwort-pdf-fehler'); f.hidden = true;
    antwortWeitergeben('pdf').catch((e) => { try { console.error('antwort-pdf-fehlgeschlagen', e); } catch (_) {} f.textContent = STRINGS.antwortPdfFehler; f.hidden = false; });
  });
  el('btn-antwort-qr').addEventListener('click', () => antwortQrZeigen(el('antwort-qr'), antwortDatensatz));
}
/* Der Klartext-Datensatz. Trägt er eine Anfrage, ist er eine gesicherte Antwort und bekommt
   dasselbe Blatt wie die geöffnete Antwort. Sonst ein Anlass oder eine Zusammenstellung: dasselbe
   Anzeigemodell, ohne die Anfrage-Zeilen, dafür mit dem Titel des Anlasses und der Angabe, WER den
   Datensatz herausgegeben hat — eine Vertretung wird genannt, nicht verschwiegen. */
function anlassAnzeigeModell(datensatz) {
  const ds = (datensatz && typeof datensatz === 'object') ? datensatz : {};
  const m = antwortAnzeigeModell(ds, null);
  const v = (ds.vertretung && typeof ds.vertretung === 'object') ? ds.vertretung : null;
  return Object.assign(m, {
    titel: String((ds.anlass && ds.anlass.titel) || STRINGS.anlassTitelOhneName),
    vertretung: v ? { handelnd: String(v.handelnd || ''), fuer: String(v.fuer || ''), grundlage: String(v.eigenschaftText || '') } : null,
  });
}
function renderAnlass(datensatz) {
  if (datensatz && datensatz.anfrage && typeof datensatz.anfrage === 'object') { antwortUmschlag = null; renderAntwort(datensatz, null); return; }
  const m = anlassAnzeigeModell(datensatz);
  const wrap = el('app');
  setModusFarbe('anker');
  wrap.className = 'sheet-screen';
  let h = '<div class="sheet vd-karte" role="main" id="anlass-blatt">' +
    '<h1 class="vd-h1">' + escapeHTML(m.titel) + '</h1>' +
    '<p class="hint vd-hinweis" id="anlass-meta">' + escapeHTML(satzMit(STRINGS.anlassHerausgegebenAm, { datum: m.erstelltAm ? antwortDatumText(m.regeln, m.erstelltAm.slice(0, 10)) : '—' })) + '</p>';
  if (m.vertretung) {
    h += '<p id="anlass-vertretung"><strong>' + escapeHTML(STRINGS.anlassVertretung
      .replace('{handelnd}', m.vertretung.handelnd || '—').replace('{fuer}', m.vertretung.fuer || '—')) + '</strong>' +
      (m.vertretung.grundlage ? ' ' + escapeHTML(STRINGS.anlassVertretungGrundlage.replace('{grundlage}', m.vertretung.grundlage)) : '') + '</p>';
  } else {
    h += '<p id="anlass-vertretung">' + escapeHTML(STRINGS.anlassOhneVertretung) + '</p>';
  }
  h += herkunftBlockHTML(m.modulHerkunft);
  h += standBlockHTML(m.moduleStand);
  h += antwortHerkunftZeileHTML(m.felder, 'anlass-herkunft-zaehlung');
  const abweichung = antwortHerkunftAbweichung(m.felder);
  h += '<ul class="antwort-felder" id="anlass-felder">';
  for (const f of m.felder) {
    h += '<li data-anlass-feld="' + escapeHTML(f.label) + '"><strong>' + escapeHTML(labelAlone(f.label)) + '</strong> ' + escapeHTML(f.wert) +
      (f.gueltigBis ? ' <span class="weg-hint vd-hinweis">' + escapeHTML(satzMit(STRINGS.antwortGueltigBis, { datum: antwortDatumText(m.regeln, String(f.gueltigBis).slice(0, 10)) })) + '</span>' : '') +
      (abweichung && f.herkunft === abweichung ? antwortHerkunftHTML(f) : '') +
      '</li>';
  }
  h += '</ul>';
  if (m.fehlend.length) {
    h += '<p id="anlass-fehlend"><strong>' + escapeHTML(STRINGS.antwortFehlend) + '</strong> ' +
      escapeHTML(listed(m.fehlend.map((f) => f.label))) + '</p>';
  }
  if (m.unbekannt.length) {
    h += '<p id="anlass-unbekannt"><strong>' + escapeHTML(STRINGS.antwortUnbekannt) + '</strong> ' + escapeHTML(listed(m.unbekannt)) + '</p>';
  }
  if (m.zurueckgehalten) {
    h += '<p id="anlass-zurueckgehalten">' + escapeHTML(STRINGS.antwortZurueckgehalten.replace('{n}', String(m.zurueckgehalten))) + '</p>';
  }
  h += '<div class="sheet-aktionen">' +
    '<button type="button" class="btn btn-sek vd-knopf--neben" id="btn-zurueck">' + escapeHTML(STRINGS.zurueck) + '</button>' +
    '</div></div>';
  wrap.innerHTML = h;
  el('btn-zurueck').addEventListener('click', () => renderWelcome());
}
