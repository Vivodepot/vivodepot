/* DAS BLATT EINES PLANS (18.12.2026, Plan-Ausgabe; Bedingungen Krypto K1, K2, K3, K8). Ein Ausgabe-Modul mit `seiten` kann `blatt` tragen:
   Format und Ausrichtung, Wörter (Kennungen des Textsatzes, nie Text im Modul) und Elemente in Millimetern:
     text { x, y, b, h, pt, ptMin, fett, ausrichtung, inhalt }   linie { x1, y1, x2, y2, staerke }   rahmen { x, y, b, h, staerke }
     code { x, y, kante, ruheMm, ruheModule }   tabelle { x, y, kopfhoehe, zeilenhoehe, liste, als, spalten: [{ b, kopf, inhalt, pt, ptMin, ausrichtung }] }
   `inhalt` und `kopf` sind Text mit Platzhaltern `{{pfad}}` oder `{{pfad|datum}}` über { seite: der Baum der Seite, wort, nr, von } und in
   einer Tabelle zusätzlich den Eintrag unter `als`. Gekürzt wird nie: passt ein Wert auch in der kleinsten Größe nicht in sein Feld, entsteht
   kein PDF, und der Grund nennt den Eintrag. Jede Zahl hat eine feste Grenze, jeder Name die feste Form (beim Einlass geprüft). Jeder Text
   geht über doc.text (jsPDF maskiert ihn im Inhaltsstrom). Proben: tests/plan-ausgabe-blatt.test.js. */
const _PLAN_BLATT_ELEMENTE_HOECHSTENS = 200;
const _PLAN_BLATT_SPALTEN_HOECHSTENS = 20;
const _PLAN_BLATT_WOERTER_HOECHSTENS = 100;
const _PLAN_BLATT_KNOTEN_HOECHSTENS = 600;
const _PLAN_BLATT_TEXT_HOECHSTENS = 500;
const _PLAN_BLATT_MM_HOECHSTENS = 500;
const _PLAN_BLATT_PLATZ = /\{\{([A-Za-z0-9_.@]{1,200})(\|datum)?\}\}/g;
const _PLAN_PT_MM = 25.4 / 72;
function _planBlattTextOk(t) {
  if (typeof t !== 'string' || t.length > _PLAN_BLATT_TEXT_HOECHSTENS) return false;
  const rest = t.replace(_PLAN_BLATT_PLATZ, (_, pfad) => (pfad.split('.').some((s) => !s || _VORLAGE_SCHLUESSEL_VERBOTEN.indexOf(s) >= 0) ? '{{' : ''));
  return rest.indexOf('{{') < 0 && rest.indexOf('}}') < 0;
}
function _planBlattPruefen(b, plan) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  if (Object.keys(b).some((k) => ['format', 'ausrichtung', 'woerter', 'elemente'].indexOf(k) < 0)) return null;
  if (formatZuordnung('plan-blatt').indexOf(b.format) < 0 || (b.ausrichtung !== 'hoch' && b.ausrichtung !== 'quer')) return null;
  const mm = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= _PLAN_BLATT_MM_HOECHSTENS;
  const groesse = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const nur = (o, erlaubt) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => erlaubt.indexOf(k) >= 0);
  const ausr = (a) => a == null || a === 'links' || a === 'mitte' || a === 'rechts';
  const schrift = (o) => groesse(o.pt, 4, 72) && (o.ptMin == null || (groesse(o.ptMin, 4, 72) && o.ptMin <= o.pt));
  let knoten = 0;
  const woerter = {};
  const w = b.woerter == null ? {} : b.woerter;
  if (!w || typeof w !== 'object' || Array.isArray(w) || Object.keys(w).length > _PLAN_BLATT_WOERTER_HOECHSTENS) return null;
  for (const n of Object.keys(w)) {
    if (!_planNameOk(n) || typeof w[n] !== 'string' || !_PLAN_TEXTKENNUNG.test(w[n])) return null;
    woerter[n] = w[n]; knoten++;
  }
  if (!Array.isArray(b.elemente) || !b.elemente.length || b.elemente.length > _PLAN_BLATT_ELEMENTE_HOECHSTENS) return null;
  const elemente = [];
  let codes = 0, vermerke = 0;
  for (const e of b.elemente) {
    knoten++;
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (e.art === 'text') {
      if (!nur(e, ['art', 'x', 'y', 'b', 'h', 'pt', 'ptMin', 'fett', 'ausrichtung', 'inhalt']) || ![e.x, e.y, e.b, e.h].every(mm) || !(e.b > 0 && e.h > 0)
        || !schrift(e) || (e.fett != null && typeof e.fett !== 'boolean') || !ausr(e.ausrichtung) || !_planBlattTextOk(e.inhalt)) return null;
    } else if (e.art === 'vermerk') {
      // Erstellt mit, Haftung C und die Marke stehen auf jedem Blatt; das Modul legt nur den Platz fest, den Text setzt der Kern.
      if (!nur(e, ['art', 'x', 'y', 'b', 'h', 'pt', 'ptMin', 'markeX', 'markeY']) || ![e.x, e.y, e.b, e.h, e.markeX, e.markeY].every(mm)
        || !(e.b > 0 && e.h > 0) || !schrift(e) || ++vermerke > 1) return null;
    } else if (e.art === 'linie') {
      if (!nur(e, ['art', 'x1', 'y1', 'x2', 'y2', 'staerke']) || ![e.x1, e.y1, e.x2, e.y2].every(mm) || !groesse(e.staerke, 0.05, 5)) return null;
    } else if (e.art === 'rahmen') {
      if (!nur(e, ['art', 'x', 'y', 'b', 'h', 'staerke']) || ![e.x, e.y, e.b, e.h].every(mm) || !groesse(e.staerke, 0.05, 5)) return null;
    } else if (e.art === 'code') {
      if (!nur(e, ['art', 'x', 'y', 'kante', 'ruheMm', 'ruheModule']) || ![e.x, e.y].every(mm) || !groesse(e.kante, 5, 200)
        || !groesse(e.ruheMm, 0, 20) || !Number.isInteger(e.ruheModule) || !groesse(e.ruheModule, 0, 10)) return null;
      if (!plan.traeger || ++codes > 1) return null;   // ein Code je Seite, und nur mit Träger
    } else if (e.art === 'tabelle') {
      if (!nur(e, ['art', 'x', 'y', 'kopfhoehe', 'zeilenhoehe', 'liste', 'als', 'spalten']) || ![e.x, e.y].every(mm)
        || !groesse(e.kopfhoehe, 0, 100) || !groesse(e.zeilenhoehe, 2, 100) || !_planNameOk(e.als)) return null;
      const liste = _formatPfadTeile(e.liste);
      if (!plan.seiten || !liste || liste.join('.') !== plan.seiten.liste.join('.')) return null;   // die Tabelle zeigt die Liste, die auf Seiten verteilt wird
      if (!Array.isArray(e.spalten) || !e.spalten.length || e.spalten.length > _PLAN_BLATT_SPALTEN_HOECHSTENS) return null;
      for (const s of e.spalten) {
        knoten++;
        if (!nur(s, ['b', 'kopf', 'inhalt', 'pt', 'ptMin', 'ausrichtung']) || !groesse(s.b, 1, _PLAN_BLATT_MM_HOECHSTENS) || !schrift(s) || !ausr(s.ausrichtung)
          || (s.kopf != null && !_planBlattTextOk(s.kopf)) || !_planBlattTextOk(s.inhalt)) return null;
      }
    } else return null;
    elemente.push(JSON.parse(JSON.stringify(e)));
  }
  if (knoten > _PLAN_BLATT_KNOTEN_HOECHSTENS) return null;
  if (plan.traeger && !codes) return null;   // ein Träger braucht seinen Platz auf dem Blatt
  if (!vermerke) return null;   // ohne Platz für den Vermerk (Erstellt mit, Haftung) kein Blatt
  return { format: b.format, ausrichtung: b.ausrichtung, woerter, elemente };
}
// Ein Text des Blatts, eingesetzt: ein fehlender Wert wird leer, `|datum` zeigt ein Datum (JJJJMMTT oder JJJJ-MM-TT) nach dem Textsatz.
function _planBlattText(t, k) {
  return String(t == null ? '' : t).replace(_PLAN_BLATT_PLATZ, (_, pfad, datum) => {
    const w = _vorlageWert(k, pfad);
    if (w == null || typeof w === 'object') return '';
    const s = String(w);
    if (!datum) return s;
    const iso = /^\d{8}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) : s;
    return datumAnzeigen(iso) || s;
  });
}
function _planBlattWoerter(blatt) {
  const aus = {};
  for (const n of Object.keys(blatt.woerter)) {
    let t = null;
    try { t = textLesen(blatt.woerter[n]); } catch (_) { t = null; }
    aus[n] = (typeof t === 'string') ? t : '';
  }
  return aus;
}
/* Ein Text in ein Feld: in `pt`, sonst in Schritten von 0,5 pt bis `ptMin`, mit Umbruch an der Breite; passt er dann nicht in die Höhe: null. */
function _planBlattPassen(doc, text, breite, hoehe, pt, ptMin, fett) {
  const t = String(text).trim();
  if (!t) return { zeilen: [], pt };
  const PB = _pdfBlattMasse(doc, 'planblatt'), jeGrad = PB.jeGrad('zeileJeGrad');
  doc.setFont(_PDF_MARKE_SCHRIFT, fett ? 'bold' : 'normal');
  for (let p = pt; p >= (ptMin == null ? pt : ptMin) - 1e-9; p -= 0.5) {
    doc.setFontSize(p);
    const zeilen = doc.splitTextToSize(t, Math.max(breite, 0.1));
    if (zeilen.every((z) => doc.getTextWidth(z) <= breite + 1e-6) && zeilen.length * p * _PLAN_PT_MM * jeGrad <= hoehe + 1e-6) return { zeilen, pt: p };
  }
  return null;
}
function _planBlattZeilen(doc, p, x, y, breite, hoehe, ausrichtung, fett) {
  if (!p.zeilen.length) return;
  doc.setFont(_PDF_MARKE_SCHRIFT, fett ? 'bold' : 'normal');
  doc.setFontSize(p.pt);
  const PB = _pdfBlattMasse(doc, 'planblatt'), einzug = PB.luft('einzug');
  const lh = p.pt * _PLAN_PT_MM * PB.jeGrad('zeileJeGrad'), grundlinie = PB.hat('grundlinie') ? PB.anteil('grundlinie') : 1;
  const oben = y + hoehe / 2 - (p.zeilen.length * lh) / 2;
  p.zeilen.forEach((z, i) => {
    const gl = oben + lh * grundlinie + i * lh;
    if (ausrichtung === 'rechts') doc.text(z, x + breite - einzug, gl, { align: 'right' });
    else if (ausrichtung === 'mitte') doc.text(z, x + breite / 2, gl, { align: 'center' });
    else doc.text(z, x + einzug, gl);
  });
}
// Der Code als gefüllte Rechtecke je Lauf dunkler Module einer Zeile (Vektor, keine Rasterung).
function _planCodeZeichnen(doc, bild, x, y) {
  _pdfFuellFarbe(doc, 'code');
  for (let r = 0; r < bild.hoehe; r++) {
    for (let c = 0; c < bild.breite; c++) {
      if (bild.bits[r * bild.breite + c] !== 1) continue;
      let e = c;
      while (e + 1 < bild.breite && bild.bits[r * bild.breite + e + 1] === 1) e++;
      doc.rect(x + c * bild.modulMm, y + r * bild.modulMm, (e - c + 1) * bild.modulMm, bild.modulMm, 'F');
      c = e;
    }
  }
}
/* Eine Seite zeichnen. `seite`: { baum, bild }, `nr`/`von`: Seitenzahl. Wirft { grund: 'blatt-passt-nicht', eintrag } (nie den Wert). */
function planBlattZeichnen(doc, kanal, seite, nr, von, woerter) {
  const blatt = kanal.blatt;
  const k = { seite: seite.baum, wort: woerter, nr: String(nr), von: String(von) };
  const fehler = (eintrag) => Object.assign(new Error('blatt-passt-nicht'), { grund: 'blatt-passt-nicht', eintrag });
  for (const e of blatt.elemente) {
    if (e.art === 'linie') { doc.setLineWidth(e.staerke); doc.line(e.x1, e.y1, e.x2, e.y2); continue; }
    if (e.art === 'rahmen') { doc.setLineWidth(e.staerke); doc.rect(e.x, e.y, e.b, e.h); continue; }
    if (e.art === 'code') {
      if (!seite.bild) throw Object.assign(new Error('kein-code'), { grund: 'kein-code' });
      _planCodeZeichnen(doc, seite.bild, e.x + seite.bild.ruhezoneMm, e.y + seite.bild.ruhezoneMm);
      continue;
    }
    if (e.art === 'vermerk') {
      const p = _planBlattPassen(doc, String(_ausgabeErstelltMit()) + ' · ' + String(_datenFussHaftungMitMarke()), e.b, e.h, e.pt, e.ptMin, false);
      if (!p) throw fehler(null);
      _planBlattZeilen(doc, p, e.x, e.y, e.b, e.h, 'links', false);
      continue;
    }
    if (e.art === 'text') {
      const p = _planBlattPassen(doc, _planBlattText(e.inhalt, k), e.b, e.h, e.pt, e.ptMin, e.fett);
      if (!p) throw fehler(null);
      _planBlattZeilen(doc, p, e.x, e.y, e.b, e.h, e.ausrichtung, e.fett);
      continue;
    }
    // tabelle: Kopf, dann je Eintrag der Seite eine Zeile mit dem Gewicht aus `seiten`
    let y = e.y;
    if (e.kopfhoehe > 0) {
      let x = e.x;
      for (const s of e.spalten) {
        const p = _planBlattPassen(doc, _planBlattText(s.kopf || '', k), s.b, e.kopfhoehe, s.pt, s.ptMin, true);
        if (!p) throw fehler(null);
        _planBlattZeilen(doc, p, x, y, s.b, e.kopfhoehe, s.ausrichtung, true);
        x += s.b;
      }
      y += e.kopfhoehe;
    }
    const halter = _vorlageWert(seite.baum, kanal.seiten.liste.slice(0, -1).join('.'));
    const eintraege = (halter && Array.isArray(halter[kanal.seiten.liste[kanal.seiten.liste.length - 1]])) ? halter[kanal.seiten.liste[kanal.seiten.liste.length - 1]] : [];
    eintraege.forEach((eintrag, i) => {
      const h = e.zeilenhoehe * _planGewicht(eintrag, kanal.seiten.gewicht);
      const ke = Object.assign({}, k, { [e.als]: eintrag });
      let x = e.x;
      for (const s of e.spalten) {
        const p = _planBlattPassen(doc, _planBlattText(s.inhalt, ke), s.b, h, s.pt, s.ptMin, false);
        if (!p) throw fehler(i + 1);
        _planBlattZeilen(doc, p, x, y, s.b, h, s.ausrichtung, false);
        x += s.b;
      }
      y += h;
    });
  }
}
/* Die Seiten eines Plans: der Baum aus der Vorlage (mit `ausgabewerte`), auf Seiten verteilt, je Seite das XML ohne Prolog und der Code.
   Ohne Datei: { ok: false, gruende } (Eintrag, Feld, Art; nie ein Wert). */
function planAusgabeSeiten(kanal, opt) {
  const gruende = [];
  const o = Object.assign({}, opt || {}, { _ausgabeGruende: gruende });
  let baum = null;
  try { baum = bereichAusgabe(kanal, o); } catch (e) { return { ok: false, gruende: [{ grund: String(e && e.message || 'ausgabe') }] }; }
  if (!baum) return { ok: false, gruende: gruende.length ? gruende : [{ grund: 'leer' }] };
  const s = planSeitenAufteilen(kanal, baum);
  if (!s.ok) return { ok: false, gruende: [s] };
  const code = kanal.blatt ? kanal.blatt.elemente.find((e) => e.art === 'code') : null;
  const seiten = [];
  for (const b of s.seiten) {
    const xml = planXmlOhneProlog(b);
    if (xml === null) return { ok: false, gruende: [{ grund: 'xml' }] };
    let bild = null;
    if (kanal.traeger) {
      try { bild = planTraegerBild(xml, { kanteMm: code.kante, ruheMm: code.ruheMm, ruheModule: code.ruheModule }); } catch (_) { return { ok: false, gruende: [{ grund: 'kein-code' }] }; }
      if (!bild) return { ok: false, gruende: [{ grund: 'kein-code' }] };
    }
    seiten.push({ baum: b, xml, bild });
  }
  return { ok: true, seiten };
}
// Der Dateiname der Ausgabe setzt der Kern (Bedingung Krypto K6): Präfix der Person, die Beschriftung des Moduls in sicheren Zeichen, Seite.
function _planDateiBasis(kanal) {
  const sicher = (t) => String(t || '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const safe = sicher(kanal.label) || sicher(kanal.format) || 'plan';
  return _dateiNamePraefix() + '_' + safe;
}
/* Das PDF eines Plans: je Seite das Blatt, angehängt je Seite das XML (application/xml; im Zeichensatz der `ausgabewerte`, ISO-8859-1 als
   Bytes, Bedingung Krypto K6) und als zweite Datei der Datensatz des Bereichs, wie beim PDF eines Bereichs mit Format-Weg. */
async function planAusgabePdf(kanal, opt) {
  const o = opt || {};
  if (!kanal || !kanal.blatt) return { ok: false, gruende: [{ grund: 'kein-blatt' }] };
  const r = planAusgabeSeiten(kanal, o);
  if (!r.ok) return r;
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return { ok: false, gruende: [{ grund: 'kein-jspdf' }] };
  // The places of a format module are in mm by its own definition; the unit is not a matter of appearance.
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: kanal.blatt.format, orientation: kanal.blatt.ausrichtung === 'quer' ? 'landscape' : 'portrait' });
  doc.setProperties({ title: String(kanal.label || kanal.format) });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  if (!_pdfSchriftVerfuegbar()) return { ok: false, gruende: [{ grund: 'ohne-schrift' }] };
  const woerter = _planBlattWoerter(kanal.blatt);
  try {
    r.seiten.forEach((s, i) => {
      if (i) doc.addPage(kanal.blatt.format, kanal.blatt.ausrichtung === 'quer' ? 'landscape' : 'portrait');
      planBlattZeichnen(doc, kanal, s, i + 1, r.seiten.length, woerter);
    });
  } catch (e) { return { ok: false, gruende: [{ grund: (e && e.grund) || 'blatt', eintrag: e && e.eintrag }] }; }
  const vermerk = kanal.blatt.elemente.find((e) => e.art === 'vermerk');
  pdfMarkeFussAufAllenSeiten(doc, vermerk.markeX, doc.internal.pageSize.getHeight() - vermerk.markeY, 'mm');
  const luecken = _pdfSchriftLueckenBuendeln(doc);
  if (luecken.length) return { ok: false, gruende: [{ grund: 'schrift-luecke' }], funde: luecken };
  const basis = _planDateiBasis(kanal);
  const latin1 = !!(kanal.ausgabewerte && kanal.ausgabewerte.zeichensatz === 'iso-8859-1');
  try {
    r.seiten.forEach((s, i) => {
      const name = basis + (r.seiten.length > 1 ? '_' + (i + 1) : '') + '.xml';
      if (latin1) _pdfAnhangEinbettenLatin1(doc, s.xml, name, 'application/xml');
      else _pdfAnhangEinbetten(doc, s.xml, name, pdfAnhangBeziehung(), null, 'application/xml');
    });
  } catch (e) { return { ok: false, gruende: [{ grund: 'anhang-zeichensatz' }] }; }
  await _bereichDateienEinbetten(doc, [_bereichDatensatzZweiteDatei(kanal.bereich, o)].filter(Boolean), null);
  vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
  const blob = await pdfAusgabeBlob(doc, o.zweck);
  if (!blob) return { ok: false, gruende: [{ grund: 'abgebrochen' }] };
  return { ok: true, blob, name: basis + '.pdf', seiten: r.seiten.length };
}
/* Was die Person liest, wenn keine Datei entsteht: Eintrag und Feld (Beschriftung aus `namen` des Moduls, sonst der Name), nie der Wert. */
function planAusgabeGrundText(kanal, g) {
  const feld = (name) => {
    const k = kanal && kanal.namen && Object.prototype.hasOwnProperty.call(kanal.namen, name) ? kanal.namen[name] : null;
    let t = null;
    if (k) { try { t = textLesen(k); } catch (_) { t = null; } }
    return (typeof t === 'string' && t) ? t : String(name || '');
  };
  const ersetzen = (s, n, f) => String(s || '').replace('{n}', () => String(n == null ? '' : n)).replace('{feld}', () => f);
  if (g && g.grund === 'ausgabewerte' && Array.isArray(g.fehler) && g.fehler.length) {
    return g.fehler.map((f) => ersetzen(f.art === 'zeichen' ? STRINGS.planAusgabeGrundZeichen : STRINGS.planAusgabeGrundLaenge, f.eintrag, feld(f.name))).join(' ');
  }
  if (g && (g.grund === 'seite-eintrag-zu-gross' || g.grund === 'blatt-passt-nicht') && g.eintrag) return ersetzen(STRINGS.planAusgabeGrundSeite, g.eintrag, '');
  if (_isMissingRelease(g)) return _missingReleaseText(g.fehlend, g.elsewhere);
  if (g && g.grund === 'zu-viele-seiten') return String(STRINGS.planAusgabeGrundSeiten || '');
  if (g && g.grund === 'leer') return String(STRINGS.planAusgabeLeer || '');
  return String(STRINGS.planAusgabeGrundAllgemein || '');
}
// Der Code einer Seite auf dem Bildschirm: ganze Pixel je Modul, Ruhezone mindestens vier Module.
function _planCodeLeinwand(bild, breitePx) {
  const rand = Math.max(4, bild.ruheModule);
  const px = Math.max(2, Math.min(12, Math.floor(breitePx / (bild.breite + 2 * rand))));
  const kante = (bild.breite + 2 * rand) * px;
  const c = document.createElement('canvas');
  c.width = kante; c.height = kante;
  const g = c.getContext && c.getContext('2d');
  if (!g) return c;
  const hell = _farbwert('codeHell'), dunkel = _farbwert('codeDunkel');
  if (hell && dunkel) { g.fillStyle = hell; g.fillRect(0, 0, kante, kante); g.fillStyle = dunkel; }
  for (let r = 0; r < bild.hoehe; r++) for (let s = 0; s < bild.breite; s++) if (bild.bits[r * bild.breite + s] === 1) g.fillRect((s + rand) * px, (r + rand) * px, px, px);
  return c;
}
/* Ein Plan aus einem Format-Modul ausgeben (18.12.2026): Wahlen des Moduls, der Code je Seite zum Scannen und das PDF. Der Plan geht an
   Dritte: erst die Vereinbarung, dann der Plan. Jede Beschriftung des Moduls kommt nur über textContent auf den Bildschirm (Bedingung
   Krypto K8); eine Wahl ohne Antwort gilt als nein. `optionen`: die Auswahl der Übersicht (sensibel, nurKennungen). */
function flowPlanAusFormatModulAusgeben(format, optionen) {
  const kanal = ausgabeKanalFuerFormat(format);
  if (!kanal || !kanal.seiten) { if (ui && ui.toast) ui.toast(STRINGS.modulFolgt, 'info'); return; }
  return mitVereinbarung('plan:' + format, (vb) => {
    const gewaehlt = new Set();
    const opt = () => Object.assign({}, optionen || {}, { wahlen: new Set(gewaehlt) });
    // Seiten und PDF entstehen erst in diesem Fenster: unter der Auswahl der Übersicht, sonst stünde Nichtgewähltes im Plan.
    const unterAuswahl = (bauen) => {
      const r = mitAuswahl(optionen && optionen._auswahl, bauen);
      return r === 'abgebrochen' ? { ok: false, gruende: [{ grund: 'abgebrochen' }] } : r;
    };
    ui.modal({
      titel: String(kanal.label || format),
      koerperHTML: (kanal.wahlen || []).map((w, i) => '<p><label class="export-uebersicht-zeile"><input type="checkbox" data-plan-wahl="' + escapeAttr(String(i)) + '"> <span data-plan-wahl-text="' + escapeAttr(String(i)) + '"></span></label></p>').join('')
        + '<p class="scan-head" data-plan-seite-text="1" aria-live="polite"></p>'
        + '<div class="scan-code-frame" data-plan-code="1"></div>'
        + '<div class="scan-pages" data-plan-seiten="1"><button type="button" class="btn btn-sek btn-klein" data-plan-vor="-1"></button> '
        + '<button type="button" class="btn btn-sek btn-klein" data-plan-vor="1"></button></div>'
        + '<p class="scan-message" data-plan-meldung="1" role="status"></p>',
      primaerLabel: STRINGS.btnPdf,
      ohneAbbrechen: true,
      beimSchliessen: 'schliessen',
      onPrimaer: async () => {
        const r = await unterAuswahl(() => planAusgabePdf(kanal, opt()));
        const box = document.getElementById('modal-inhalt');
        const meldung = box && box.querySelector && box.querySelector('[data-plan-meldung]');
        if (!r.ok) {
          if (r.funde) { _pdfSchriftlueckeWarnen(r.funde); return; }
          if (r.gruende && r.gruende[0] && r.gruende[0].grund === 'abgebrochen') return;
          if (meldung) meldung.textContent = r.gruende.map((g) => planAusgabeGrundText(kanal, g)).join(' ');
          return;
        }
        const weg = await dateiAusgeben(r.blob, r.name, 'application/pdf', { teilen: true });
        _nachWeitergabeNachfragen('plan:' + format, weg, vb, { umfang: String(kanal.label || format) });
      },
    });
    const box = document.getElementById('modal-inhalt');
    if (!box || !box.querySelector) return;
    (kanal.wahlen || []).forEach((w, i) => {
      const t = box.querySelector('[data-plan-wahl-text="' + i + '"]');
      let s = null;
      try { s = textLesen(w.label); } catch (_) { s = null; }
      if (t) t.textContent = (typeof s === 'string' && s) ? s : w.name;
    });
    const vor = box.querySelectorAll('[data-plan-vor]');
    if (vor[0]) vor[0].textContent = uiGlyph('previous');
    if (vor[1]) vor[1].textContent = uiGlyph('next');
    const rahmen = box.querySelector('[data-plan-code]');
    const text = box.querySelector('[data-plan-seite-text]');
    const meldung = box.querySelector('[data-plan-meldung]');
    const blaettern = box.querySelector('[data-plan-seiten]');
    let m = unterAuswahl(() => planAusgabeSeiten(kanal, opt()));
    let nr = 0;
    const zeigen = () => {
      if (rahmen) rahmen.replaceChildren();
      if (text) text.textContent = '';
      if (meldung) meldung.textContent = m.ok ? '' : m.gruende.map((g) => planAusgabeGrundText(kanal, g)).join(' ');
      if (!m.ok) { if (blaettern) blaettern.style.display = 'none'; return; }
      const von = m.seiten.length;
      if (blaettern) blaettern.style.display = von > 1 ? '' : 'none';
      if (text) text.textContent = String(STRINGS.mappePdfSeite || '').replace('{n}', () => String(nr + 1)).replace('{von}', () => String(von));
      const bild = m.seiten[nr].bild;
      if (bild && rahmen) {
        const breite = Math.max(240, Math.min(((typeof window !== 'undefined' && window.innerWidth) || 375) - 56, 640));
        const leinwand = _planCodeLeinwand(bild, breite);
        leinwand.setAttribute('role', 'img');
        leinwand.setAttribute('aria-label', String(STRINGS.planAusgabeCodeBeschreibung || '').replace('{n}', () => String(nr + 1)).replace('{von}', () => String(von)));
        rahmen.replaceChildren(leinwand);
        _weitergabeHinausWenn(vb, 'gezeigt');
      }
    };
    vor.forEach((knopf) => knopf.addEventListener('click', () => {
      if (!m.ok) return;
      const von = m.seiten.length;
      nr = (nr + Number(knopf.getAttribute('data-plan-vor')) + von) % von;
      zeigen();
    }));
    box.querySelectorAll('[data-plan-wahl]').forEach((feld) => feld.addEventListener('change', () => {
      const w = kanal.wahlen[Number(feld.getAttribute('data-plan-wahl'))];
      if (!w) return;
      if (feld.checked) gewaehlt.add(w.name); else gewaehlt.delete(w.name);
      m = unterAuswahl(() => planAusgabeSeiten(kanal, opt()));
      nr = 0;
      zeigen();
    }));
    zeigen();
  });
}
// Der Ausgabe-Kanal eines Formats (Modul des Depots vor ab Werk, wie ausgabeKanal).
function ausgabeKanalFuerFormat(format) {
  const liste = _depotModuleWirksam((typeof data !== 'undefined' && data && Array.isArray(data.formatModule)) ? data.formatModule : [], 'formatModule');
  const abWerk = Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : [];
  for (const m of liste.concat(abWerk)) {
    if (!m || m.format !== format) continue;
    const g = formatModulPruefen(m);
    if (g.gueltig && g.kanal && g.kanal.art === 'ausgabe') return g.kanal;
  }
  return null;
}
function _formatMessreiheModulPruefen(modul, richtung, verworfene) {
  const nein = (grund) => ({ gueltig: false, grund, kanal: null, verworfene });
  if (richtung !== 'import') return nein('messreihe-form');
  if (modul.zuordnung != null || modul.sektor != null || modul.quelle != null) return nein('messreihe-form');
  if (typeof modul.label !== 'string' || !modul.label.trim()) return nein('label');
  if (!_istReinerText(modul.label)) return nein('kein-reiner-text');
  const _sprGrund = _modulSpracheGrund(modul);
  if (_sprGrund) return nein(_sprGrund);
  const aussen = _eigenerWert(STROM_LESER, modul.leser);
  if (!aussen) return nein('messreihe-leser');
  let innen = aussen, eintrag = null;
  if (aussen.behaelter) {
    innen = _eigenerWert(STROM_LESER, modul.innererLeser);
    if (!innen || innen.behaelter) return nein('messreihe-leser');
    const namen = Array.isArray(modul.eintrag) ? modul.eintrag : [modul.eintrag];
    if (!namen.length || namen.some((n) => typeof n !== 'string' || !n || _zipPfadUnzulaessig(n))) return nein('messreihe-leser');
    eintrag = namen.slice();
  } else if (modul.innererLeser != null || modul.eintrag != null) return nein('messreihe-leser');
  const innererLeser = aussen.behaelter ? modul.innererLeser : modul.leser;
  let einheiten = [];
  if (innen.units) {
    if (!Array.isArray(modul.einheiten) || !modul.einheiten.length || modul.einheiten.some((n) => !_messreiheName(n))) return nein('messreihe-leser');
    einheiten = modul.einheiten.slice();
  } else if (modul.einheiten != null) return nein('messreihe-leser');
  const erkennen = [];
  if (modul.erkennen != null) {
    if (!Array.isArray(modul.erkennen)) return nein('erkennen');
    for (const b of modul.erkennen) {
      if (!b || b.pfad !== '#name' || typeof b.gleich !== 'string' || !innen.units) return nein('erkennen');
      erkennen.push({ pfad: '#name', gleich: b.gleich });
    }
  }
  if (!Array.isArray(modul.messreihe) || !modul.messreihe.length || modul.messreihe.length > _MESSREIHE_REGELN_HOECHSTENS) return nein('messreihe-form');
  // `einheitSystem` (09.12.2026): das System, aus dem die Einheiten der Regeln stammen (eine URI); es steht im Modul, nicht im Kern.
  if (modul.einheitSystem != null && !_messwertSystemUri(modul.einheitSystem)) return nein('messreihe-form');
  const regeln = [];
  for (const r of modul.messreihe) {
    const g = _messreiheRegelPruefen(r);
    if (!g) return nein('messreihe-regel');
    // Einheiten (13.12.2026): trägt das Produkt ein Prüfmodul für das System der Einheiten, muss jede Einheit darin gültig sein.
    // Ohne Prüfmodul bleibt es bei „nicht geprüft“; das Modul wird dann nicht abgewiesen.
    if (modul.einheitSystem != null && einheitPruefen(g.einheit, modul.einheitSystem).aussage === 'unbekannt') return nein('messreihe-einheit');
    if (g.label) g.label = _formatModulText(modul, '#' + regeln.length, g.label);
    if (modul.einheitSystem != null) g.einheitSystem = modul.einheitSystem;
    regeln.push(g);
  }
  return { gueltig: true, grund: null, verworfene, kanal: { art: 'messreihe', richtung: 'import', format: modul.format,
    label: _formatModulText(modul, '', modul.label),
    leser: modul.leser, innererLeser, eintrag, einheiten, erkennen, regeln } };
}
/* Die Beschriftung eines Format-Moduls in der Sprache der Anzeige (U2-ADR-530): der Textsatz trägt sie unter
   `formatmodul:<format><stelle>.label` (Stelle leer für das Modul, `#<i>` für die i-te Regel der Messreihe). Das gilt nur, solange
   der Text dem Modul ab Werk mit demselben `format` gleicht; ein Modul des Depots mit eigenem Text behält ihn. Kennt kein
   Sprachmodul die Kennung, gilt das `label` aus dem Modul. Das Modul selbst bleibt unverändert; so erkennt der Kern es
   weiter am Inhalt als ab Werk. */
function _formatModulText(modul, stelle, text) {
  const ab = (typeof AB_WERK_FORMATMODUL_QUELLEN !== 'undefined' ? AB_WERK_FORMATMODUL_QUELLEN : []).find((m) => m && m.format === modul.format);
  if (!ab) return text;
  const i = stelle ? Number(stelle.slice(1)) : -1;
  const abText = i < 0 ? ab.label : (Array.isArray(ab.messreihe) && ab.messreihe[i] ? ab.messreihe[i].label : undefined);
  if (abText !== text) return text;
  let t = null;
  try { t = textLesen(FORMATMODUL_TEXT_PRAEFIX + modul.format + stelle + '.label'); } catch (_) { t = null; }
  return (typeof t === 'string' && t) ? t : text;
}
// Die geprüften Messreihen-Kanäle eines Depots (eingelassen oder ab Werk, wie jedes Format-Modul).
/* FORMAT-MODULE AB WERK (U2-ADR-530 Nr. 10): Format-Module, die das Rezept einschaltet; der Produktbau setzt sie hier ein, das Gerüst
   trägt keines. Sie gehören zum Produkt, nicht zum Depot, und gelten neben den Format-Modulen des Depots; ein Modul des Depots mit
   demselben `format` geht vor. */
/* AB_WERK_FORMATMODUL_QUELLEN:BEGIN */
const AB_WERK_FORMATMODUL_QUELLEN = Object.freeze([]);
/* AB_WERK_FORMATMODUL_QUELLEN:END */
function messreiheKanaele(ziel) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksam((d && Array.isArray(d.formatModule)) ? d.formatModule : [], 'formatModule');
  const abWerk = Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : [];
  const out = [], formate = new Set();
  for (const m of liste.concat(abWerk)) {
    const g = formatModulPruefen(m);
    if (!g.gueltig || !g.kanal || g.kanal.art !== 'messreihe' || formate.has(g.kanal.format)) continue;
    formate.add(g.kanal.format);
    out.push(g.kanal);
  }
  return out;
}
// Zeitstempel in ISO 8601: `JJJJ-MM-TT hh:mm:ss ±hhmm` → `JJJJ-MM-TTThh:mm:ss±hh:mm`; ISO bleibt, wie es ist. Sonst null.
function _messzeitIso(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(s.trim());
  if (!m) return _MESSWERT_ZEIT.test(s) ? s : null;
  let zone = m[3] || '';
  if (/^[+-]\d{4}$/.test(zone)) zone = zone.slice(0, 3) + ':' + zone.slice(3);
  const iso = m[1] + 'T' + (m[2].length === 5 ? m[2] + ':00' : m[2]) + zone;
  return Number.isFinite(Date.parse(iso)) ? iso : null;
}
function _messreihePasst(wenn, attrs) { for (const k of Object.keys(wenn)) if (attrs[k] !== wenn[k]) return false; return true; }
function _messreiheZahl(roh, faktor) {
  if (typeof roh !== 'string' || !roh.trim() || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(roh.trim())) return null;
  const z = Number(roh) * (faktor == null ? 1 : faktor);
  return Number.isFinite(z) ? Math.round(z * 1e6) / 1e6 : null;
}
/* Eine Einheit ({ name, attrs, kinder }) nach den Regeln eines Kanals → ein Rohwert oder null. Rohwert:
   { regel, wert | komponenten, beginn, ende, geraet?, app?, kennung? }. `unbekannt` zählt Einheiten ohne passende Regel, nach ihren Attributen. */
function messreiheEinheitLesen(kanal, einheit, unbekannt) {
  const a = (einheit && einheit.attrs) || {};
  const regel = kanal.regeln.find((r) => _messreihePasst(r.wenn, a));
  if (!regel) {
    if (unbekannt) { const s = kanal.regeln[0] ? Object.keys(kanal.regeln[0].wenn).map((k) => a[k] || '').join(' ') : ''; unbekannt.set(s, (unbekannt.get(s) || 0) + 1); }
    return null;
  }
  const beginn = _messzeitIso(a[regel.beginn]);
  const ende = regel.ende ? _messzeitIso(a[regel.ende]) : beginn;
  if (!beginn || !ende) return null;
  const roh = { regel, beginn, ende };
  if (regel.komponenten) {
    const kinder = (einheit.kinder || []);
    roh.komponenten = [];
    for (const k of regel.komponenten) {
      const kind = kinder.find((x) => _messreihePasst(k.wenn, x.attrs || {}));
      const w = kind ? _messreiheZahl((kind.attrs || {})[k.wert], k.faktor) : null;
      if (w === null) return null;
      roh.komponenten.push({ code: k.code, wert: w });
    }
  } else if (regel.dauer) {
    if (regel.nurWerte && regel.nurWerte.indexOf(a[regel.wert]) < 0) return null;
    const min = (Date.parse(ende) - Date.parse(beginn)) / 60000;
    if (!(min >= 0)) return null;
    roh.wert = Math.round(min * (regel.faktor == null ? 1 : regel.faktor) * 1e6) / 1e6;
  } else {
    const w = _messreiheZahl(a[regel.wert], regel.faktor);
    if (w === null) return null;
    roh.wert = w;
  }
  if (regel.geraet && a[regel.geraet]) roh.geraet = a[regel.geraet];
  if (regel.app && a[regel.app]) roh.app = a[regel.app];
  if (regel.kennung && regel.kennung.every((n) => typeof a[n] === 'string' && a[n])) roh.kennung = regel.kennung.map((n) => a[n]).join('|');
  return roh;
}
/* Rohwerte → Einträge des Registers. 'einzel' bleibt je Wert; 'tag' wird je Code und Kalendertag (in der Zeitzone des Zeitstempels)
   zusammengefasst: wert = Summe oder Mittel, statistik = { summe | mittel, min, max, anzahl }. Gerät und App stehen am Tageswert nur,
   wenn alle Werte des Tages dieselben tragen. `herkunft` ({ datei, importiert }) gilt für alle. */
function messreiheTageswerte(rohwerte, herkunft) {
  const aus = [], tage = new Map();
  const her = (r) => { const h = Object.assign({}, herkunft || {}); if (r.geraet) h.geraet = r.geraet; if (r.app) h.app = r.app; return h; };
  for (const r of rohwerte) {
    const g = r.regel;
    if (g.art === 'einzel') {
      const e = { code: g.code, einheit: g.einheit, beginn: r.beginn, ende: r.ende, art: 'einzel', herkunft: her(r) };
      if (g.einheitSystem) e.einheitSystem = g.einheitSystem;
      if (r.komponenten) e.komponenten = r.komponenten; else e.wert = r.wert;
      if (r.kennung) e.kennung = r.kennung;
      aus.push(e);
      continue;
    }
    const zone = (/(Z|[+-]\d{2}:\d{2})$/.exec(r.beginn) || ['', ''])[1];
    const s = g.code.system + '\u0001' + g.code.code + '\u0001' + g.einheit + '\u0001' + r.beginn.slice(0, 10) + '\u0001' + zone;
    let t = tage.get(s);
    if (!t) { t = { regel: g, tag: r.beginn.slice(0, 10), zone, werte: [], geraete: new Set(), apps: new Set() }; tage.set(s, t); }
    t.werte.push(r.wert); t.geraete.add(r.geraet || ''); t.apps.add(r.app || '');
  }
  const rund = (x) => Math.round(x * 1e4) / 1e4;
  for (const t of tage.values()) {
    const summe = t.werte.reduce((a, b) => a + b, 0);
    const statistik = { min: rund(Math.min(...t.werte)), max: rund(Math.max(...t.werte)), anzahl: t.werte.length };
    const wert = t.regel.tag === 'summe' ? rund(summe) : rund(summe / t.werte.length);
    statistik[t.regel.tag] = wert;
    const h = Object.assign({}, herkunft || {});
    if (t.geraete.size === 1 && [...t.geraete][0]) h.geraet = [...t.geraete][0];
    if (t.apps.size === 1 && [...t.apps][0]) h.app = [...t.apps][0];
    const tw = { code: t.regel.code, wert, einheit: t.regel.einheit, beginn: t.tag + 'T00:00:00' + t.zone, ende: t.tag + 'T23:59:59' + t.zone,
      art: 'tag', statistik, herkunft: h };
    if (t.regel.einheitSystem) tw.einheitSystem = t.regel.einheitSystem;
    aus.push(tw);
  }
  return aus;
}
/* Eine Datei (Bytes) mit einem Kanal lesen → { grund, eintraege, rohwerte, unbekannt: [[schluessel, anzahl]], bytes }.
   Allgemein: der Behälter wird geöffnet, der genannte Eintrag strömt in den inneren Leser, jede Einheit läuft durch die Regeln.
   `herkunft` geht an jeden Eintrag. Die Datei entsteht nie als ein Text; die Grenzen sind die der Leser. */
async function messreiheLesen(kanal, eingang, herkunft, grenzen) {
  const ergebnis = { grund: null, eintraege: [], rohwerte: 0, unbekannt: [], bytes: 0 };
  const rohwerte = [], unbekannt = new Map();
  let erkannt = !kanal.erkennen.length;
  const opt = { grenzen,
    beiWurzel: (name) => { erkannt = kanal.erkennen.every((b) => b.gleich === name); return erkannt; },
    beiEinheit: (e) => { const r = messreiheEinheitLesen(kanal, e, unbekannt); if (r) rohwerte.push(r); },
    beiZeile: (z) => { const r = messreiheEinheitLesen(kanal, { attrs: z, kinder: [] }, unbekannt); if (r) rohwerte.push(r); } };
  const strom = _eigenerWert(STROM_LESER, kanal.innererLeser);
  if (strom.units) opt.einheiten = kanal.einheiten;
  const leser = strom.neu(opt);
  const bytes = eingang instanceof Uint8Array ? eingang : new Uint8Array(eingang || []);
  if (_eigenerWert(STROM_LESER, kanal.leser).behaelter) {
    const v = zipVerzeichnisLesen(bytes, grenzen);
    if (v.grund) { ergebnis.grund = v.grund; return ergebnis; }
    let e = null;
    for (const n of kanal.eintrag) { e = v.eintraege.find((x) => x.name === n); if (e) break; }
    if (!e) { ergebnis.grund = 'messreihe-eintrag-fehlt'; return ergebnis; }
    const z = await zipEintragLesen(bytes, e, { jeStueck: (s) => leser.schreib(s) });
    if (z.grund && !z.abgebrochen) { ergebnis.grund = z.grund; return ergebnis; }
  } else {
    for (let i = 0; i < bytes.length; i += 1024 * 1024) if (leser.schreib(bytes.subarray(i, i + 1024 * 1024)) === false) break;
  }
  const ende = leser.ende();
  ergebnis.bytes = ende.bytes;
  if (!erkannt || (ende.grund === 'strom-abgebrochen' && !erkannt)) { ergebnis.grund = 'messreihe-nicht-erkannt'; return ergebnis; }
  if (ende.grund) { ergebnis.grund = ende.grund; return ergebnis; }
  ergebnis.rohwerte = rohwerte.length;
  ergebnis.eintraege = messreiheTageswerte(rohwerte, herkunft);
  ergebnis.unbekannt = [...unbekannt.entries()].sort((a, b) => b[1] - a[1]);
  return ergebnis;
}

/* ── B1: die Umwandlung eines geparsten XML-Knotens ───────────────────────────────────────
   Rein, ohne UI, wirft nie. `wurzel === true` setzt zusätzlich `#name` — nur an der Wurzel,
   damit tiefer im Baum kein Schlüssel entsteht, den niemand adressiert. */
const _XML_MAX_KNOTEN = 20000;   // Härtung wie parseXML: eine fremde Datei darf nicht sprengen
function _xmlKnotenAlsObjekt(knoten, istWurzel, zaehler) {
  const z = zaehler || { n: 0 };
  if (++z.n > _XML_MAX_KNOTEN) return null;
  const kinder = Array.isArray(knoten.kinder) ? knoten.kinder : [];
  const attrs = (knoten.attrs && typeof knoten.attrs === 'object') ? knoten.attrs : {};
  const text = String(knoten.text == null ? '' : knoten.text).trim();
  const attrNamen = Object.keys(attrs);
  // Ein BLATT ohne Attribute ist sein Text — sonst müsste jede Zuordnung auf `#text` zeigen,
  // und der häufigste Fall wäre der umständlichste.
  if (!kinder.length && !attrNamen.length && !istWurzel) return text;
  const out = Object.create(null);
  if (istWurzel) out['#name'] = knoten.name;
  for (const a of attrNamen) {
    if (_FORMAT_PFAD_VERBOTEN.indexOf(a) >= 0) continue;
    out['@' + a] = String(attrs[a] == null ? '' : attrs[a]);
  }
  for (const k of kinder) {
    if (!k || typeof k !== 'object' || typeof k.name !== 'string') continue;
    if (_FORMAT_PFAD_VERBOTEN.indexOf(k.name) >= 0) continue;
    const wert = _xmlKnotenAlsObjekt(k, false, z);
    if (!Object.prototype.hasOwnProperty.call(out, k.name)) { out[k.name] = wert; continue; }
    // Zweites gleichnamiges Kind: ab hier eine Liste. Das erste bleibt das erste.
    if (Array.isArray(out[k.name])) out[k.name].push(wert);
    else out[k.name] = [out[k.name], wert];
  }
  if (text && !Object.prototype.hasOwnProperty.call(out, '#text')) out['#text'] = text;
  return out;
}

/* Löst eine gespeicherte Leser-Kennung auf — versioniert oder unter ihrem früheren Namen.
   Liefert den EINTRAG oder null; nie eine erfundene Lesart. Wörtlicher Spiegel von
   `formatKennungAufloesen`, nur über ein anderes Register. */
function leserAufloesen(kennung) {
  if (typeof kennung !== 'string' || !kennung.trim()) return null;
  const roh = kennung.trim();
  if (Object.prototype.hasOwnProperty.call(FORMAT_LESER, roh)) return _eigenerWert(FORMAT_LESER, roh);
  /* EXAKT, nicht nach Stamm: `json@9` darf NICHT auf `json@1` fallen. Eine künftige zweite
     Fassung ist eine andere Lesart, und ein Modul, das sie nennt, meint sie auch. Aufgelöst
     wird darum nur, was wörtlich als frühere Kennung eingetragen ist. */
  for (const k of Object.keys(FORMAT_LESER)) {
    const e = _eigenerWert(FORMAT_LESER, k);
    const frueher = Array.isArray(e.fruehereKennungen) ? e.fruehereKennungen : [];
    for (const f of frueher) if (String(f) === roh) return e;
  }
  return null;
}
// Die heute gültige Kennung zu einer (auch alten) — für die Migrationsstufe und die Anzeige.
function leserKennungHeute(kennung) {
  const e = leserAufloesen(kennung);
  if (!e) return null;
  for (const k of Object.keys(FORMAT_LESER)) if (_eigenerWert(FORMAT_LESER, k) === e) return k;
  return null;
}

/* ══ U2-ADR-257 — DIE SCHREIBSEITE, WÖRTLICHER SPIEGEL VON `FORMAT_LESER` (04.09.2026) ═════
   VIER LESER, EIN SCHREIBER — das war der Befund. `FORMAT_LESER` trägt seit dem 20.08.2026
   vier Leseformen; `formatModulZuExportKanal` endete fest auf `application/json` und einem
   `JSON.stringify`. Ein angedocktes Format-Modul konnte jedes der vier Formate LESEN und nur
   JSON SCHREIBEN. Das Gerüst wird vor v1 eingefroren — danach wäre die Ausgabeseite für immer
   JSON, und „Formate sind so modular wie Sprachen, Rechtsräume und Branding" wäre nur für die
   halbe Strecke wahr.

   DIESELBE HARTE GRENZE WIE BEIM LESER: der Schreiber wird NAMENTLICH aus dieser eingebauten
   Tabelle gewählt, nicht mitgeliefert. Kein `eval`, keine Funktion aus einer Datei. Ein Name,
   den diese Tabelle nicht kennt, verwirft das Modul (`formatModulPruefen`, Grund `schreiber`).

   DIESELBE KENNUNGSFORM (`<name>@<version>`) UND DIESELBE AUFLÖSUNGSREGEL wie bei den Lesern:
   EXAKT, nie nach dem Stamm — `json@9` fällt NICHT auf `json@1`. `fruehereKennungen` steht als
   Rückweg bereit und ist HEUTE BEI BEIDEN EINTRÄGEN LEER, und das ist kein Versehen: es gab nie
   einen unversionierten `schreiber`-Namen, den ein Bürgerdepot mit sich trüge. Beim Leser war
   die Liste nötig, weil `leser: 'json'` in Dateien reist (U2-ADR-151); hier gäbe eine gefüllte
   Liste eine Geschichte vor, die es nicht gibt. `schreiber: 'json'` wird darum BENANNT
   abgewiesen, nicht stillschweigend als `json@1` gelesen.

   (NACHTRAG 04.11.2026: `csv@1` hat jetzt einen Schreiber mit entschiedener Konvention, s.
   formats/csv.js. Der folgende Absatz ist die Begründung der Lücke, wie sie bis dahin stand.)
   ZWEI SCHREIBER, NICHT VIER — UND DIE LÜCKE IST BENANNT, NICHT VERSCHWIEGEN. `vcard-erste@1`
   und `csv@1` haben KEIN Gegenstück, weil ihre Schreibseite sich nicht aus der Leseseite
   UMKEHREN lässt, sondern ERFUNDEN werden müsste. Die Einzelheiten stehen in
   U2-ADR-257; die Kurzform:
     · csv@1  — der Leser ERKENNT sein Trennzeichen, ein Schreiber müsste eines WÄHLEN; das
                Zeilenende ist beim Lesen offen (`\n`/`\r\n`/`\r`) und beim Schreiben eine
                Entscheidung; und der Exportweg liefert regelmäßig VERSCHACHTELTE Objekte
                (`quelle`-Umschlag, Ziele mit Punkt) und ARRAYS (`alsListe`) — Formen, die der
                Leser nie erzeugt und für die eine Zelle keine Darstellung hat.
     · vcard-erste@1 — der Leser ist versionsagnostisch, ein Schreiber muss `VERSION:` setzen
                (der Kern selbst schreibt an einer Stelle 3.0 und an zwei Stellen 4.0 — es gibt
                also keine EINE geerbte Konvention); `FN` ist nach RFC 6350 Pflicht und müsste
                bei fehlendem Wert erfunden werden; und ein `ziel` ausserhalb der sieben Namen,
                die jener Leser erzeugt, hätte gar keine vCard-Eigenschaft.
   Ein halbes Paket mit benannter Lücke ist besser als eine erfundene Konvention im
   eingefrorenen Kern (U2-ADR-150, dieselbe Haltung wie überall).

   `mime` UND `endung` STEHEN AB HIER AM SCHREIBER, nicht mehr fest am Kanal. Ein XML-Modul
   liefert `application/xml` und `.xml`, ohne dass irgendwo eine zweite Fallunterscheidung
   entsteht. */
const FORMAT_SCHREIBER_STANDARD = 'json@1';   // fehlt `schreiber`, gilt dies — s. formatModulPruefen
const FORMAT_SCHREIBER = Object.freeze({
  ...FORMAT_FUNCTIONS.writers,   // from formats/
  /* Genau das, was `formatModulZuExportKanal` bis zum 04.09.2026 fest verdrahtet hatte:
     `JSON.stringify(wert, null, 2)`, `application/json`, `.json`. Wörtlich dieselbe Zeile,
     nur an einen Namen gebunden — das ist die Rückwärtskompatibilität, und sie ist als
     Byte-Vergleich gegen den Kern von 4e3d7348 belegt
     (tests/u2-adr-257-format-schreiber.test.js, Gruppe A). */
  'json@1': Object.freeze({
    fruehereKennungen: Object.freeze([]),
    mime: 'application/json', endung: 'json',
    schreib: (wert) => JSON.stringify(wert, null, 2),
  }),
  /* XML — DIE KONVENTION IST DIE UMKEHRUNG DER LESEKONVENTION, NICHT EINE ZWEITE.
     Der Leser (`xml@1`, s. B1 oben) legt vier Regeln fest; hier steht jede von hinten:
       · Elementname ohne Präfix, adressiert über den Pfad  →  jeder Schlüssel des Objekts
         wird ein KINDELEMENT dieses Namens, jede Pfadstufe eine Verschachtelungsstufe.
       · Wiederholung = Array                               →  ein Array schreibt DASSELBE
         Element mehrfach hintereinander, in der Reihenfolge der Einträge.
       · Attribute unter `@name`                            →  ein Schlüssel mit `@` wird ein
         ATTRIBUT am umgebenden Element.
       · gemischter Text unter `#text`                      →  wird der Textinhalt.
       · Wurzelname unter `#name`                           →  die Wurzel kommt aus `quelle`,
         dem Umschlag; beim Wiedereinlesen steht ihr Name genau dort, unter `#name`.

     UND EINE ASYMMETRIE, DIE HIER STEHT, WEIL SIE ECHT IST UND SONST JEMAND DARÜBER STOLPERT:
     `quelle` bedeutet auf beiden Seiten „der Umschlag", aber XML hat genau EIN Wurzelelement,
     und der Leser gibt dessen Namen nicht als Schlüssel zurück, sondern unter `#name` — er
     BETRITT die Wurzel also von selbst. Auf der Schreibseite muss sie dagegen erst entstehen.
     Folge: dieselbe Datei liest ein Import-Modul mit demselben `quelle` NUR, wenn es
     zusätzlich `quelleWurzelFallback: true` trägt (der Umschlag wird als Kind gesucht, nicht
     gefunden, und der Rückfall landet genau richtig auf der Wurzel). Ein Modul mit beiden
     Feldern trägt in BEIDE Richtungen, mit denselben `ziel`-Pfaden — belegt als Rundlauf in
     tests/u2-adr-257-format-schreiber.test.js.

     NAMENSRÄUME — AUSDRÜCKLICH GESAGT, NICHT STILLSCHWEIGEND GETAN: der Leser ist agnostisch
     (zwei Elemente gleichen lokalen Namens aus verschiedenen Namensräumen sind dasselbe). Der
     SCHREIBER setzt darum WEDER EIN PRÄFIX NOCH EIN `xmlns`. Das ist zulässiges XML und die
     einzige Wahl, die keine Information erfindet, die im Modul nicht steht: ein Modul, das
     `quelle: 'Document'` sagt, sagt nichts über einen Namensraum, und ein hier gesetztes
     `xmlns` wäre eine Behauptung des Kerns über ein fremdes Schema. Wer eine namensraum-treue
     XÖV-/CAMT-Datei braucht, braucht einen eigenen Parser-Weg — das ist die Grenze zwischen
     Werkzeug und Plattform (A298), nicht ein Mangel dieser Zeile. Seit U2-ADR-465 kann ein
     Modul die Namensräume selbst nennen, über `namensraum` und `namensraeume`; ein Präfix entsteht auch dann nicht.

     WAS DER SCHREIBER ZURÜCKWEIST STATT ZU BIEGEN, steht in `kanalGrund` und läuft zur
     PRÜFZEIT, nicht beim Klick: ein Ausgabe-Modul ohne `quelle` hat keine Wurzel (XML kennt
     genau ein Wurzelelement), und ein `ziel`, dessen Pfadstufen keine gültigen XML-Namen sind,
     ergäbe eine Datei, die kein Parser liest. Beides verwirft das ganze Modul beim Andocken —
     benannt, wie eine unbekannte Kennung, und nicht als stiller Feldverlust in der Datei. */
  'xml@1': Object.freeze({
    fruehereKennungen: Object.freeze([]),
    mime: 'application/xml', endung: 'xml',
    kanalGrund: (k) => _xmlKanalGrund(k),
    schreib: (wert) => _objektAlsXmlDokument(wert),
  }),
});
/* Leser ohne Schreiber stehen mit ihrem Grund in tests/u2-adr-257-format-schreiber.test.js und in U2-ADR-257. */

/* Löst eine gespeicherte Schreiber-Kennung auf. Wörtlicher Spiegel von `leserAufloesen`,
   nur über ein anderes Register — inklusive der EXAKT-Regel: kein Fallback auf den Stamm. */
function schreiberAufloesen(kennung) {
  if (typeof kennung !== 'string' || !kennung.trim()) return null;
  const roh = kennung.trim();
  if (Object.prototype.hasOwnProperty.call(FORMAT_SCHREIBER, roh)) return _eigenerWert(FORMAT_SCHREIBER, roh);
  for (const k of Object.keys(FORMAT_SCHREIBER)) {
    const e = _eigenerWert(FORMAT_SCHREIBER, k);
    const frueher = Array.isArray(e.fruehereKennungen) ? e.fruehereKennungen : [];
    for (const f of frueher) if (String(f) === roh) return e;
  }
  return null;
}
// Die heute gültige Kennung zu einer (auch alten) — Spiegel von `leserKennungHeute`.
function schreiberKennungHeute(kennung) {
  const e = schreiberAufloesen(kennung);
  if (!e) return null;
  for (const k of Object.keys(FORMAT_SCHREIBER)) if (_eigenerWert(FORMAT_SCHREIBER, k) === e) return k;
  return null;
}

/* ── U2-ADR-257: ein Objekt als XML-Dokument — die Umkehrung von `_xmlKnotenAlsObjekt` ──────
   Rein, ohne UI, wirft nie. Liefert `null`, wenn keine Wurzel bestimmbar ist; der Aufrufer
   entscheidet, was das heißt (s. `formatModulZuExportKanal`).

   EIN XML-NAME, und zwar der von XML 1.0: Buchstabe oder `_` am Anfang, danach zusätzlich
   Ziffern, `.`, `-` und der Mittelpunkt. KEIN Doppelpunkt — der Leser ist namensraum-agnostisch
   und kennt nur lokale Namen, also schreibt der Schreiber auch nur lokale. */
const _XML_NAME_FORM = /^[\p{L}_][\p{L}\p{N}._·-]*$/u;
function _xmlNameGueltig(n) { return typeof n === 'string' && _XML_NAME_FORM.test(n); }
/* Der Zeichensatz für jede XML-Ausgabe des Kerns. Attribute stehen in doppelten Anführungszeichen, damit
   deckt `&quot;` beide Verwendungen ab.

   DIE EINE STELLE, AN DER DIESER SCHREIBER ETWAS ENTFERNT, und sie steht hier statt in einer
   Notiz: Steuerzeichen, die XML 1.0 in KEINER Form zulässt (auch nicht als Entität), fallen
   heraus. Sie könnten nur über einen Feldwert hereinkommen; bliebe eines stehen, wäre die
   ganze Datei unlesbar — ein Zeichen zu verlieren ist der kleinere Verlust, und er ist
   benannt. */
function _xmlSchreibEscape(w) {
  return String(w == null ? '' : w)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const _XML_MAX_SCHREIB_KNOTEN = 20000;   // dieselbe Härtung wie `_XML_MAX_KNOTEN` beim Lesen
function _xmlElementSchreiben(name, wert, zaehler) {
  const z = zaehler || { n: 0 };
  if (++z.n > _XML_MAX_SCHREIB_KNOTEN) return '';
  // Wiederholung: dasselbe Element mehrfach — die Umkehrung von „mehrere gleichnamige Kinder
  // werden ein Array". Ein leeres Array schreibt gar nichts, nicht ein leeres Element.
  if (Array.isArray(wert)) return wert.map((v) => _xmlElementSchreiben(name, v, z)).join('');
  if (wert === null || wert === undefined) return '<' + name + '/>';
  if (typeof wert !== 'object') return '<' + name + '>' + _xmlSchreibEscape(wert) + '</' + name + '>';
  let attrs = '', inhalt = '';
  for (const k of Object.keys(wert)) {
    if (k === '#name') continue;                       // nur an der Wurzel ein Name, s. Leser
    if (k === '#text') { inhalt += _xmlSchreibEscape(wert[k]); continue; }
    if (k.charAt(0) === '@') {
      const an = k.slice(1);
      if (_xmlNameGueltig(an)) attrs += ' ' + an + '="' + _xmlSchreibEscape(wert[k]) + '"';
      continue;
    }
    // Unerreichbar für ein angedocktes Modul: `kanalGrund` weist einen ungültigen Namen schon
    // beim Andocken ab. Bliebe er hier stehen, wäre die Datei unlesbar.
    if (!_xmlNameGueltig(k)) continue;
    inhalt += _xmlElementSchreiben(k, wert[k], z);
  }
  return inhalt ? ('<' + name + attrs + '>' + inhalt + '</' + name + '>')
                : ('<' + name + attrs + '/>');
}
/* Die Wurzel: aus `#name`, wenn das Objekt eines trägt (die wörtliche Umkehrung dessen, was der
   Leser an der Wurzel setzt) — sonst aus dem UMSCHLAG. Ein Ausgabe-Modul mit `quelle: 'Document'`
   baut über `_formatUnterPfad` genau `{ Document: {…} }`; dieses eine Top-Level-Objekt IST das
   Wurzelelement. Trägt das Objekt weder `#name` noch genau einen Objekt-Schlüssel, gibt es keine
   Wurzel und damit kein Dokument: `null`, statt eine Wurzel zu erfinden. `formatModulPruefen`
   verhindert diesen Fall schon beim Andocken (`kanalGrund`). */
function _objektAlsXmlDokument(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  let wurzel = null, inhalt = obj;
  if (_xmlNameGueltig(obj['#name'])) wurzel = obj['#name'];
  else {
    const schluessel = Object.keys(obj);
    const erste = schluessel.length === 1 ? schluessel[0] : null;
    if (erste && _xmlNameGueltig(erste) && obj[erste] && typeof obj[erste] === 'object' && !Array.isArray(obj[erste])) {
      wurzel = erste; inhalt = obj[erste];
    }
  }
  if (!wurzel) return null;
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + _xmlElementSchreiben(wurzel, inhalt, null);
}
/* Prüfzeit-Gegenstück: kann dieser Kanal überhaupt XML schreiben? Läuft in `formatModulPruefen`,
   also beim Andocken — nicht erst, wenn die Bürgerin auf „Herausgeben" klickt.
   Nur die LETZTE Pfadstufe darf `#text` oder ein `@attribut` sein; alles davor ist ein Element,
   genau wie der Leser den Baum aufbaut. */
function _xmlPfadNamenGueltig(pfad) {
  const teile = _formatPfadTeile(pfad);
  if (!teile) return false;
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i], letzte = (i === teile.length - 1);
    if (letzte && t === '#text') continue;
    /* `@xmlns` ist kein Attribut, sondern eine Namensraum-Erklärung. Sie entsteht nur aus `namensraum` und `namensraeume`, die das
       Tor für fremde Namensräume prüft (formatModulZuExportKanal); als Ziel einer Zuordnung ginge sie an ihm vorbei. */
    if (letzte && t.charAt(0) === '@') { if (!_xmlNameGueltig(t.slice(1)) || t.slice(1).toLowerCase() === 'xmlns') return false; continue; }
    if (!_xmlNameGueltig(_formatStufe(t).name)) return false;   // Nachtrag 02.12.2026 (K10): `name[n]`, `name[*]`
  }
  return true;
}
function _xmlKanalGrund(k) {
  // U2-ADR-465: `wurzel` nennt den Wurzelnamen unmittelbar (ein XML-Name darf Punkte tragen, ein Pfad nicht).
  if (k && k.wurzel != null) {
    if (!_xmlNameGueltig(k.wurzel)) return 'schreiber-xml-wurzelname';
    if (k.quelle) return 'schreiber-xml-zwei-wurzeln';
  } else if (!k || !k.quelle) return 'schreiber-xml-ohne-wurzel';
  else if (!_xmlPfadNamenGueltig(k.quelle)) return 'schreiber-xml-wurzelname';
  for (const z of (k.zuordnung || [])) {
    if (!_xmlPfadNamenGueltig(z.ziel)) return 'schreiber-xml-zielname';
    if (z.zeile && Object.keys(z.zeile).some((n) => !_xmlPfadNamenGueltig(n))) return 'schreiber-xml-zielname';
  }
  return null;
}
const FORMAT_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'appVersion', 'format', 'richtung', 'sektor',
  'label', 'sprache', 'akzeptiert', 'leser', 'schreiber', 'quelle', 'quelleWurzelFallback', 'erkennen', 'zuordnung', 'schemaUri', 'namensraeume', 'standard', 'vct',   // `vct`: sd-jwt@1, 09.12.2026 // `schemaUri`: U2-ADR-465 Nachtrag // `namensraeume`: U2-ADR-465 Nachtrag (11.11.2026), `standard`: U2-ADR-146 Nachtrag
  'messreihe', 'eintrag', 'innererLeser', 'einheiten', 'einheitSystem',   // U2-ADR-530 (05.12.2026): ein Modul mit Messreihe, s. _formatMessreiheModulPruefen
  'ausgabe', 'mime', 'endung',   // ein Modul mit Ausgabe-Vorlage, s. _formatAusgabeModulPruefen
  'ungeprueft', 'eingelassenAm', 'rechtsraum', 'namensraum', 'wurzel', 'hinweis', 'pruefung',
  'ablage', 'ausgabewerte']);   // `ausgabewerte` (17.12.2026): feste Werte eines Ausgabeformats, s. _formatAusgabewertePruefen. `ablage`: U2-ADR-533 (12.12.2026) — ein Import-Modul legt die Datei als Original ab, s. _formatAblageGrund. `pruefung`: U2-ADR-465 Nachtrag (W6, 04.11.2026) — die Regeln aus dem XSD für die Vorprüfung, s. formatPruefungFormPruefen   // `namensraum`, `wurzel`, `hinweis`: U2-ADR-465 // `sprache`: 1.0a — in welcher Sprache steht `label` // `appVersion`: F5 — Untergrenze an die Anwendung, geprüft im Einlassweg // `rechtsraum`: U2-ADR-255 (04.09.2026), optional — s. formatModulPruefen // `schreiber`: U2-ADR-257 (04.09.2026), optional, fehlt er gilt `json@1` — s. FORMAT_SCHREIBER
const FORMAT_ERKENNER_SCHLUESSEL = Object.freeze(['pfad', 'gleich', 'vorhanden', 'istObjekt', 'enthaelt']);   // enthaelt: 17.12.2026, eine Liste unter `pfad` enthält den Text
const FORMAT_ZUORDNUNG_SCHLUESSEL = Object.freeze(['feld', 'ziel', 'alsListe', 'bereich', 'fest', 'werte', 'teil', 'anhang', 'pflicht', 'vertreter', 'codeliste', 'abgeleitet', 'antrag', 'leer', 'liste', 'zeile', 'uebergabe', 'wenn', 'angabe', 'zeilen', 'chips']);   // chips: 17.12.2026, je Ressource ein Chip, s. _formatChipzuordnungKopie   // liste/zeile: Listenzuordnung 05.12.2026, s. _formatListenzuordnungKopie   // zeilen: Nachtrag 02.12.2026 (Zeilenfilter nach Kennungsform); wenn: Nachtrag 02.12.2026 (K7/K10); angabe: Nachtrag 02.12.2026 (K9); bereich/fest/werte/teil: U2-ADR-465; anhang/pflicht/vertreter: U2-ADR-465 Nachtrag; codeliste: U2-ADR-482; abgeleitet/antrag: U2-ADR-465 Nachtrag 04.11.2026; leer: Nachtrag 05.11.2026; uebergabe: Nachtrag 02.12.2026
/* U2-ADR-482 (06.10.2026, Glied 7, Variante A): `codeliste: true` an einer Zuordnung sagt „dieses Feld ist ein Rechtsraum-Codefeld,
   und das Ziel trägt die Codes der Rulebook-Form“. Das Modul nennt nur das Merkmal; die Abbildung kommt aus dem Kern und ist DIESELBE
   wie die des eingebauten Kanals des Identitätsnachweises (countryCodesBack/countryCodesOut über rechtsraumFeldBindung) — keine
   zweite. Als Funktion, nicht als Konstante: formatModulPruefen kann vor der Region der Codefelder laufen (TDZ). Jede Kennung hier
   steht in `codeFields` des Moduls `bereich-ablauf` (Probe: tests/format-modul-beschreibung.test.js, „codeliste“). */
function _rechtsraumCodefeldAbbildung(kennung) {
  const list = codeFieldList(kennung);
  return list ? { aus: (v) => _formatTask(list, 'back')(kennung, v), fuer: (v, opt) => _formatTask(list, 'out')(kennung, v, opt) } : null;
}
/* Nachtrag 02.12.2026 (K8): ein Codefeld in der Form seiner Liste im Rechtsraum-Modul. Manche Fachstandards verlangen den
   Schlüssel der amtlichen Liste (etwa den Schlüssel einer Staatsangehörigkeit) samt Fassung der Liste, nicht die Form des Identitätsnachweises.
   `rechtsraum` gibt die gespeicherten Schlüssel (mehrfach: eine Liste), `rechtsraum-fassung` die Fassung der Liste. Alle oder
   keine: ein Eintrag aus einer anderen Liste oder ein Altwert als Text ergibt keinen Wert, keinen geratenen. Welche Liste, steht im
   Rechtsraum-Modul, nicht hier. */
const FORMAT_CODELISTE_FORMEN = Object.freeze(['rechtsraum', 'rechtsraum-fassung']);
function formatRechtsraumForm(kennung, roh, form) {
  const b = rechtsraumFeldBindung(kennung);
  if (!b || !b.liste || !Array.isArray(roh) || !roh.length) return undefined;
  const codes = roh.map((e) => (e && typeof e === 'object' && e.liste === b.liste.systemId && typeof e.code === 'string' && e.code) ? e.code : null);
  if (codes.some((c) => c === null)) return undefined;
  if (form === 'rechtsraum-fassung') {
    const v = (typeof b.liste.version === 'string' && b.liste.version) ? b.liste.version : undefined;
    // die Fassung steht in jeder Wiederholung, je Schlüssel einmal (Ziel mit `[*]`)
    return (v !== undefined && b.mehrfach) ? codes.map(() => v) : v;
  }
  return b.mehrfach ? codes : codes[0];
}
/* U2-ADR-465: Teile eines Datums (ISO JJJJ-MM-TT, auch nur JJJJ oder JJJJ-MM), benannt wie Leser und Schreiber — das Modul
   wählt einen Namen, der Kern liefert die Funktion. Ein fehlender Teil ergibt keinen Wert, keinen erfundenen. */
const FORMAT_TEILE = Object.freeze({
  jahr: (v) => { const m = /^(\d{4})(?:-\d{2})?(?:-\d{2})?$/.exec(String(v || '')); return m ? Number(m[1]) : undefined; },
  monat: (v) => { const m = /^\d{4}-(\d{2})(?:-\d{2})?$/.exec(String(v || '')); return m ? Number(m[1]) : undefined; },
  tag: (v) => { const m = /^\d{4}-\d{2}-(\d{2})$/.exec(String(v || '')); return m ? Number(m[1]) : undefined; },
  /* U2-ADR-465 Nachtrag (05.11.2026): ein ganzes Datum als Zeitpunkt (xs:dateTime), Mitternacht ohne Zeitzone. */
  zeitpunkt: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) + 'T00:00:00' : undefined),
  /* 05.12.2026: ein ganzes Datum als ISO-Datum (JJJJ-MM-TT), unabhängig von der Anzeige in der Sprache der Oberfläche — die Form,
     die `ical@1` für DTSTART braucht. Ein Teildatum (nur Jahr oder Monat) ergibt keinen Wert und wird benannt. */
  datum: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : undefined),
});
const _FORMAT_WERTE_HOECHSTENS = 1000;
/* U2-ADR-465 (01.10.2026): der eigene Namensraum. Ein Modul, das einen anderen setzt, behauptet einen fremden Standard
   (XÖV, FIM, XJustiz …) — das darf nur ein Modul mit verifizierter Signatur (`ungeprueft === false`). */
const _FORMAT_NAMENSRAUM_FORM = /^(?:urn:[A-Za-z0-9][A-Za-z0-9-]{0,31}:\S+|https?:\/\/\S+)$/;
/* U2-ADR-465: ein Hinweis des Moduls, als XML-Kommentar vor der Wurzel. Ein Kommentar darf kein „--“ tragen und nicht auf
   „-“ enden (XML 1.0, Abschnitt 2.5); was das nicht erfüllt, wird abgewiesen statt umgeschrieben. */
const _FORMAT_HINWEIS_FORM = /^(?!.*--)(?!.*-$)[^\u0000-\u001f<>]{1,300}$/;   // ohne Lookbehind: ältere Browser starten sonst das Skript nicht
// Der eigene Namensraum: die Kennung (`namespace`) und der Host des Impressums aus dem Modul der Urheberin. Ohne Modul ist jeder Namensraum fremd.
const _OWN_HOST = HERKUNFT_LINK ? '(?:www\\.)?' + new URL(HERKUNFT_LINK).hostname.replace(/^www\./, '').replace(/[.]/g, '\\.') + '\\/' : '(?!)';
const _FORMAT_NAMENSRAUM_EIGEN = new RegExp('^(?:' + ((HERKUNFTSORT_ADRESSEN || {}).namespace || '(?!)') + '|https?:\\/\\/' + _OWN_HOST + ')', 'i');
function formatNamensraumFremd(ns) { return typeof ns === 'string' && !!ns && !_FORMAT_NAMENSRAUM_EIGEN.test(ns); }
/* U2-ADR-465 Nachtrag (11.11.2026): ein Fachschema kann Elemente aus mehreren Namensräumen verlangen. `namensraeume` ordnet
   Elementpfaden, relativ zur Wurzel, je einen Standard-Namensraum zu; die Kinder erben ihn, ein Präfix entsteht nicht. Liefert
   die geprüften Einträge oder null.
   Nachtrag (02.12.2026): der leere Text "" heißt „kein Namensraum“ (xmlns=""). So steht ein unqualifiziertes Kind unter einem
   qualifizierten Element, etwa `code` in einem Codelisten-Element nach xoev-code. Ein leerer Namensraum behauptet keinen Standard. */
const _FORMAT_NAMENSRAEUME_HOECHSTENS = 64;
/* Nachtrag 02.12.2026 (K6): auch als Liste `[{ pfad, uri }]`, damit ein Pfad in Stufenform stehen kann — XÖV-Elementnamen
   tragen Punkte (`anschrift.inland`), ein Schlüssel der Karte trennt an jedem Punkt. Dieselbe Prüfung je Eintrag. */
function formatNamensraeumeForm(karte) {
  if (Array.isArray(karte)) {
    if (!karte.length || karte.length > _FORMAT_NAMENSRAEUME_HOECHSTENS) return null;
    for (const e of karte) {
      if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).some((s) => s !== 'pfad' && s !== 'uri')) return null;
      const teile = _formatPfadTeile(e.pfad);
      if (!teile || !teile.every((t) => _xmlNameGueltig(t)) || typeof e.uri !== 'string' || (e.uri !== '' && !_FORMAT_NAMENSRAUM_FORM.test(e.uri))) return null;
    }
    return karte.map((e) => ({ pfad: Array.isArray(e.pfad) ? e.pfad.slice() : e.pfad, uri: e.uri }));
  }
  if (!karte || typeof karte !== 'object') return null;
  const pfade = Object.keys(karte);
  if (!pfade.length || pfade.length > _FORMAT_NAMENSRAEUME_HOECHSTENS) return null;
  for (const pfad of pfade) {
    const teile = _formatPfadTeile(pfad);
    if (!teile || !teile.every((t) => _xmlNameGueltig(t)) || typeof karte[pfad] !== 'string' || (karte[pfad] !== '' && !_FORMAT_NAMENSRAUM_FORM.test(karte[pfad]))) return null;
  }
  return pfade.map((pfad) => ({ pfad, uri: karte[pfad] }));
}
/* Setzt den Namensraum am genannten Element, bei einer Wiederholung an jedem. Ein Pfad ohne Wert bleibt folgenlos. */
function _xmlNamensraumAmPfad(eltern, schluessel, rest, uri) {
  if (!Object.prototype.hasOwnProperty.call(eltern, schluessel)) return;
  const w = eltern[schluessel];
  if (Array.isArray(w)) { for (let i = 0; i < w.length; i++) _xmlNamensraumAmPfad(w, i, rest, uri); return; }
  const istObjekt = w !== null && typeof w === 'object';
  if (rest.length) { if (istObjekt) _xmlNamensraumAmPfad(w, rest[0], rest.slice(1), uri); return; }
  if (istObjekt) w['@xmlns'] = uri;
  else eltern[schluessel] = (w === null || w === undefined) ? { '@xmlns': uri } : { '#text': w, '@xmlns': uri };
}
/* U2-ADR-465 Nachtrag (16.10.2026): `schemaUri` nennt das Schema des Ziels — nur als Text. Feste Form: https, Host in
   Kleinbuchstaben, ein Pfad ohne Anfrage, Fragment, Anmeldedaten und Leerraum. Der Kern löst sie nie auf und ruft kein Netz.
   Eine Adresse außerhalb von vivodepot behauptet einen fremden Standard, wie ein fremder `namensraum` (Nr. 7). */
const _FORMAT_SCHEMA_URI_FORM = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\/[A-Za-z0-9._~\/-]{1,400}$/;
const _FORMAT_SCHEMA_URI_EIGEN = new RegExp('^https:\\/\\/' + _OWN_HOST);
function formatSchemaUriFremd(u) { return typeof u === 'string' && !!u && !_FORMAT_SCHEMA_URI_EIGEN.test(u); }
/* U2-ADR-146 Nachtrag (10.11.2026): `standard` sagt, in welchem Standard ein Ausgabe-Modul schreibt — `{ register, fassung }`
   nennt eine Zeile des Standards-Registers, `{ keiner }` die Zeile eines eigenen Formats, für das die Suche keinen Standard fand.
   Nur Text. Das Feld ist im Kern NICHT Pflicht, aus demselben Grund wie `schreiber` unten: ein Modul liegt bei der Person und
   darf beim nächsten Andocken nicht ungültig werden. Verlangt wird es für Module aus dem Repo, vom Wächter über die Standardnamen.
   `register` behauptet einen Standard wie ein fremder `namensraum`, `keiner` behauptet nichts. */
const _FORMAT_STANDARD_KENNUNG = /^[a-z0-9][a-z0-9-]{1,79}$/;
function _formatStandardGueltig(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  const k = Object.keys(s).sort().join();
  if (k === 'keiner') return typeof s.keiner === 'string' && _FORMAT_STANDARD_KENNUNG.test(s.keiner);
  if (k !== 'fassung,register') return false;
  return typeof s.register === 'string' && _FORMAT_STANDARD_KENNUNG.test(s.register)
    && typeof s.fassung === 'string' && !!s.fassung.trim() && s.fassung.length <= 120 && _istReinerText(s.fassung);
}
function formatStandardFremd(s) { return !!(s && typeof s === 'object' && s.register); }
/* ══ AUSGABEWERTE (17.12.2026; U2-ADR-465/530) ═══════════════════════════════════════════════════════════════
   Was ein Ausgabeformat an festen Werten braucht, steht als Teil `ausgabewerte` im Format-Modul, nie im Kern und nie in einem
   zweiten Modultyp (Entscheidung 17.12.2026: der Modultyp „ausgabeformat“ vom 06.12. wird in den Format-Modul-Weg eingehängt):
   der Zeichensatz des Datenträgers aus einer festen Liste, der Ersatz für Zeichen außerhalb davon, Längengrenzen je Zielname
   und weitere feste Werte (Fassungskennung, Seitenmaße). Der Standard steht im Feld `standard` des Moduls (U2-ADR-146 Nachtrag).
   Die Kennung `format` hat dann die Form `<kennung>@<fassung>`; eine andere Fassung oder die eines anderen Rechtsraums entsteht
   allein durch ein neues Modul.
   ZWEI WIRKUNGEN, eine Prüfung: (1) ein Ausgabe-Kanal mit Zuordnung bringt jeden Text in den Zeichensatz und hält die Grenzen ein,
   sonst entsteht keine Datei und die Vorprüfung nennt das Feld (_formatAusgabewerteAnwenden); (2) ein Modul nur mit `ausgabewerte`
   (ohne Zuordnung und Vorlage) gibt einem Schreiber des Kerns seine Werte (`ausgabeformat(kennung)`). */
const _AUSGABEWERTE_SCHLUESSEL = Object.freeze(['zeichensatz', 'zeichenersatz', 'grenzen', 'werte']);
const _AUSGABEWERTE_FORMAT_MUSTER = /^([a-z][a-z0-9-]{0,31})@([0-9][0-9A-Za-z.-]{0,15})$/;
const _AUSGABEWERTE_NAME_MUSTER = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
// Der höchste Code-Punkt je Zeichensatz des Datenträgers. Eine Liste, kein freier String: ein unbekannter Zeichensatz fiele erst beim Schreiben auf.
const AUSGABEWERTE_ZEICHENSAETZE = Object.freeze({ 'iso-8859-1': 0xFF, 'utf-8': 0x10FFFF });
const _AUSGABEWERTE_WERT_MAX = 200;
const _AUSGABEWERTE_GRENZE_MAX = 100000;
/* Reiner Text: keine Steuerzeichen (C0, DEL, C1), keine einzelnen Surrogate (im XML ungültig), keine Richtungssteuerzeichen (sie
   ordnen die Anzeige eines Plans um), keine Nichtzeichen, keine Zeichen der Auszeichnung. `verboten` nennt diese Zeichen; der Ersatz
   eines Zeichens darf ein gerades Anführungszeichen und ein „>“ tragen (der Schreiber des Formats maskiert nach dem Ersetzen). */
function _ausgabewerteReinerText(t, hoechster, verboten) {
  const aus = typeof verboten === 'string' ? verboten : '<>&"';
  return typeof t === 'string' && Array.from(t).every((z) => {
    const c = z.codePointAt(0);
    if (c < 0x20 || (c >= 0x7F && c <= 0x9F) || c > hoechster) return false;
    if ((c >= 0xD800 && c <= 0xDFFF) || (c >= 0x202A && c <= 0x202E) || (c >= 0x2066 && c <= 0x2069) || (c >= 0xFDD0 && c <= 0xFDEF) || (c & 0xFFFE) === 0xFFFE) return false;
    return aus.indexOf(z) < 0;
  });
}
/* Prüft den Teil `ausgabewerte`. Liefert { gueltig: false, grund } oder { gueltig: true, werte } (eingefroren). Fehlerhafte Einträge fallen einzeln heraus und
   stehen in `verworfene`; ein fehlender oder unbekannter Zeichensatz verwirft das Modul. */
function _formatAusgabewertePruefen(roh, verworfene) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { gueltig: false, grund: 'ausgabewerte' };
  for (const k of Object.keys(roh)) if (_AUSGABEWERTE_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ ausgabewerte: k, grund: 'unbekannt' });
  const zeichensatz = typeof roh.zeichensatz === 'string' ? roh.zeichensatz.trim().toLowerCase() : '';
  if (!Object.prototype.hasOwnProperty.call(AUSGABEWERTE_ZEICHENSAETZE, zeichensatz)) return { gueltig: false, grund: 'ausgabewerte-zeichensatz' };
  const hoechster = _eigenerWert(AUSGABEWERTE_ZEICHENSAETZE, zeichensatz);
  const tabelle = (wert, name) => {
    if (wert === undefined) return {};
    if (!wert || typeof wert !== 'object' || Array.isArray(wert)) { verworfene.push({ ausgabewerte: name, grund: 'kein-objekt' }); return {}; }
    return wert;
  };
  // Ersatz: genau ein Zeichen außerhalb des Zeichensatzes → reiner Text ganz darin. Ein Ersatz für ein darstellbares Zeichen wäre eine stille Änderung.
  const zeichenersatz = Object.create(null);
  const ersatzRoh = tabelle(roh.zeichenersatz, 'zeichenersatz');
  for (const z of Object.keys(ersatzRoh)) {
    const zeichen = Array.from(z);
    const w = ersatzRoh[z];
    if (zeichen.length !== 1 || zeichen[0].codePointAt(0) <= hoechster) { verworfene.push({ zeichenersatz: z, grund: 'zeichen' }); continue; }
    if (!_ausgabewerteReinerText(w, hoechster, '<&') || !w.length || w.length > 8) { verworfene.push({ zeichenersatz: z, grund: 'ersatz' }); continue; }
    zeichenersatz[z] = w;
  }
  const grenzen = Object.create(null);
  const grenzenRoh = tabelle(roh.grenzen, 'grenzen');
  for (const k of Object.keys(grenzenRoh)) {
    const n = grenzenRoh[k];
    if (!_AUSGABEWERTE_NAME_MUSTER.test(k) || !Number.isInteger(n) || n < 1 || n > _AUSGABEWERTE_GRENZE_MAX) { verworfene.push({ grenze: k, grund: 'grenze' }); continue; }
    grenzen[k] = n;
  }
  const werte = Object.create(null);
  const werteRoh = tabelle(roh.werte, 'werte');
  for (const k of Object.keys(werteRoh)) {
    const w = werteRoh[k];
    const zahl = typeof w === 'number' && Number.isFinite(w);
    const text = typeof w === 'string' && w.length <= _AUSGABEWERTE_WERT_MAX && _ausgabewerteReinerText(w, 0x10FFFF);
    if (!_AUSGABEWERTE_NAME_MUSTER.test(k) || (!zahl && !text)) { verworfene.push({ wert: k, grund: 'wert' }); continue; }
    werte[k] = w;
  }
  return { gueltig: true, grund: null, werte: Object.freeze({ zeichensatz, zeichenersatz: Object.freeze(zeichenersatz), grenzen: Object.freeze(grenzen), werte: Object.freeze(werte) }) };
}
/* Ein Format-Modul nur mit `ausgabewerte`: kein Kanal für die Liste der Ausgaben, sondern die Werte für einen Schreiber des Kerns.
   Es nennt seinen Standard (`standard`), sonst wäre es Werte ohne Gegenstand; Zuordnung, Bereich, Umschlag und Leser hat es nicht. */
function _formatAusgabewerteModulPruefen(modul, ausgabewerte, verworfene) {
  const nein = (grund) => ({ gueltig: false, grund, kanal: null, verworfene });
  if (modul.sektor != null || modul.quelle != null || modul.leser != null || modul.erkennen != null || modul.schreiber != null) return nein('ausgabewerte-form');
  if (typeof modul.label !== 'string' || !modul.label.trim()) return nein('label');
  if (!_istReinerText(modul.label)) return nein('kein-reiner-text');
  const _sprGrund = _modulSpracheGrund(modul);
  if (_sprGrund) return nein(_sprGrund);
  if (!_formatStandardGueltig(modul.standard)) return nein('ausgabewerte-standard');
  return { gueltig: true, grund: null, verworfene, kanal: { art: 'ausgabewerte', format: modul.format, richtung: 'export',
    label: _formatModulText(modul, '', modul.label), standard: Object.freeze(Object.assign({}, modul.standard)), ausgabewerte } };
}
/* Die eine Leseregel: die Werte der Kennung (der Teil vor `@`) aus einem Format-Modul des Depots, sonst aus einem ab Werk, das
   DIESELBE Prüfung durchläuft (wie ausgabeKanal); sonst null — die Ausgabe dieses Formats steht dann nicht zur Verfügung, kein Wert
   wird erfunden. Je Kennung gilt das erste gültige Modul. */
// Spur einer Zurückweisung: ein Modul mit `ausgabewerte`, das die Prüfung nicht besteht, steht mit Format und Grund in
// AUSGABEWERTE_VERWORFEN (je Format und Grund einmal), damit ein Leser es findet; ausgegeben wird nach ihm nichts.
const AUSGABEWERTE_VERWORFEN = [];
function _ausgabewerteVerwurf(m, g) {
  const eintrag = { format: (m && typeof m.format === 'string') ? m.format : null, grund: (g && g.grund) || 'ungueltig' };
  return AUSGABEWERTE_VERWORFEN.some((v) => v.format === eintrag.format && v.grund === eintrag.grund) ? null : eintrag;
}
function ausgabeformat(kennung, ziel) {
  if (typeof kennung !== 'string' || !kennung) return null;
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const liste = _depotModuleWirksam((d && Array.isArray(d.formatModule)) ? d.formatModule : [], 'formatModule');
  const abWerk = Array.isArray(AB_WERK_FORMATMODUL_QUELLEN) ? AB_WERK_FORMATMODUL_QUELLEN : [];
  for (const m of liste.concat(abWerk)) {
    if (!m || typeof m !== 'object' || m.ausgabewerte == null) continue;
    const g = formatModulPruefen(m);
    if (!g.gueltig || !g.kanal || !g.kanal.ausgabewerte) { const v = _ausgabewerteVerwurf(m, g); if (v) AUSGABEWERTE_VERWORFEN.push(v); continue; }
    // Dieselbe Bedingung wie im Ausgabe-Kanal (formatModulZuExportKanal): ein Modul, das einen Standard des Registers behauptet,
    // wirkt nur mit nachgeprüfter Signatur oder als Modul ab Werk — nie aus einem Feld der Datei.
    if (formatStandardFremd(g.kanal.standard) && !modulBelegGeprueft(m) && !_abWerkGleich(m)) continue;
    const f = _AUSGABEWERTE_FORMAT_MUSTER.exec(g.kanal.format);
    if (!f || f[1] !== kennung) continue;
    const a = g.kanal.ausgabewerte;
    return Object.freeze({ format: f[0], kennung: f[1], fassung: f[2], standard: g.kanal.standard || null,
      zeichensatz: a.zeichensatz, zeichenersatz: a.zeichenersatz, grenzen: a.grenzen, werte: a.werte });
  }
  return null;
}
/* Text in den Zeichensatz des Formats bringen: jedes Zeichen darüber wird durch den Ersatz des Moduls ersetzt; eines ohne Ersatz
   nennt das Ergebnis (ok: false, zeichen), damit die Ausgabe der Person sagt, was sich nicht darstellen lässt. */
function ausgabeformatZeichenErsetzen(af, roh) {
  const hoechster = af ? _eigenerWert(AUSGABEWERTE_ZEICHENSAETZE, af.zeichensatz) : null;
  if (!hoechster) return { ok: false, zeichen: null, text: '' };
  let fehlt = null;
  const text = Array.from(String(roh == null ? '' : roh)).map((z) => {
    if (z.codePointAt(0) <= hoechster) return z;
    if (Object.prototype.hasOwnProperty.call(af.zeichenersatz, z)) return af.zeichenersatz[z];
    if (fehlt === null) fehlt = z;
    return z;
  }).join('');
  return fehlt === null ? { ok: true, zeichen: null, text } : { ok: false, zeichen: fehlt, text: '' };
}
/* Wirkung (1): jeden Text im Wertebaum eines Ausgabe-Kanals in den Zeichensatz bringen (an Ort und Stelle) und die Grenze des
   Zielnamens (letzte Stufe ohne `@`, ohne Listenstelle) prüfen. Gekürzt wird nie: ein Zeichen ohne Ersatz oder ein zu langer Wert
   ergibt einen Fehler { ziel, name, grund: 'zeichen' | 'laenge' } in der Form der Vorprüfung (formatVorpruefung). REIN bis auf `baum`. */
function _formatAusgabewerteAnwenden(baum, aw) {
  const fehler = [];
  // `eintrag` (18.12.2026): die Stelle in der innersten Liste, ab 1, damit die Meldung den Eintrag nennt; je Ziel und Art die erste.
  const melden = (ziel, name, grund, eintrag) => { if (!fehler.some((f) => f.ziel === ziel && f.grund === grund)) fehler.push({ ziel, name, grund, eintrag }); };
  (function lauf(obj, pfad, name, tiefe, eintrag) {
    if (tiefe > 64 || !obj || typeof obj !== 'object') return;
    for (const key of Object.keys(obj)) {
      if (key === '#name' || key === '@xmlns' || key.indexOf('@xmlns:') === 0) continue;
      const liste = Array.isArray(obj);
      const nr = liste ? Number(key) + 1 : eintrag;
      const ziel = liste ? pfad : (pfad ? pfad + '.' + key : key);
      const n = liste ? name : (key === '#text' ? name : key.replace(/^@/, ''));
      const v = obj[key];
      if (typeof v === 'string') {
        const r = ausgabeformatZeichenErsetzen(aw, v);
        if (!r.ok) { melden(ziel, n, 'zeichen', nr); continue; }
        obj[key] = r.text;
        const g = Object.prototype.hasOwnProperty.call(aw.grenzen, n) ? aw.grenzen[n] : null;
        if (g !== null && Array.from(r.text).length > g) melden(ziel, n, 'laenge', nr);
      } else if (v && typeof v === 'object') lauf(v, ziel, n, tiefe + 1, nr);
    }
  })(baum, '', '', 0, undefined);
  return fehler;
}
const _FORMAT_FEST_TYPEN = Object.freeze(['string', 'number', 'boolean']);
/* U2-ADR-465 Nachtrag (05.10.2026): Anhänge. Ein Modul nennt die ROLLE eines Anhangs, nie eine Datei; die Datei wählt und
   bestätigt die Person beim Export aus „Meine Dokumente“ (`optionen.anhaenge[rolle] = Mappe-Kennung`). Der Inhalt steht als
   xs:base64Binary im Element, in der Form von `content` im XFall-Container. Welche Rollen es gibt, steht im Listen-Modul. */
/* ANHANG-ROLLEN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (anhangRollen) */
const ANHANG_ROLLEN = Object.freeze({
});
/* ANHANG-ROLLEN:END */
/* Eine Rolle gilt nur mit vollständiger Angabe: welche Dateiart sie annimmt (`mime`, null = jede), ob die Datei die Urschrift sein muss
   (`urschrift`), ob die Anwendung das PDF des Antrags selbst beilegt (`eigen`) und ob sie den Antrag in Vertretung trägt (`vertretung`). */
function anhangRolle(name) {
  const r = _eigenerWert(ANHANG_ROLLEN, name) || null;
  return r && (r.mime === null || Array.isArray(r.mime)) && ['urschrift', 'eigen', 'vertretung'].every((m) => typeof r[m] === 'boolean') ? r : null;
}
/* Nachtrag 02.12.2026 (K9): was eine Anhang-Zuordnung schreibt — den Inhalt (Base64, wie bisher), die Dateiart oder den Dateinamen.
   Ein Fachstandard verlangt zur Anlage oft alle drei in eigenen Elementen. */
/* `beilage`: der Inhalt steht nicht in der Datei, sondern neben ihr; `ziel` nennt den Pfad, an dem die Datei die Kennung der Beilage
   trägt (etwa eine Dokument-ID, die ein Transportcontainer als Kennung des Anhangs verlangt). Die Ausgabe bündelt Datei und Beilagen. */
const FORMAT_ANHANG_ANGABEN = Object.freeze(['inhalt', 'mime', 'dateiname', 'beilage']);
const _FORMAT_BEILAGE_KENNUNG = /^[A-Za-z0-9_.-]{1,128}$/;
// Nachtrag 02.12.2026: die Arten, deren Wert an `[*]` je Wert eine Wiederholung gibt (auch ein einzelner).
const _FORMAT_WERTE_DER_PERSON = Object.freeze(['depot', 'antrag', 'uebergabe', 'vertreter']);
/* U2-ADR-465 Nachtrag: Felder der bevollmächtigten Person (U2-ADR-467, getrennt geführt). Geschrieben nur, wenn der Nachweis
   (eine Rolle mit `vertretung`) bestätigt beiliegt — ohne Nachweis kein Antrag in Vertretung. */
const FORMAT_VERTRETER_FELDER = Object.freeze([entryField('last'), entryField('first'), ...ANSCHRIFT_TEILE].filter(Boolean));
/* U2-ADR-465 Nachtrag (04.11.2026): Angaben, die ein Antrag verlangt und die Person nicht dauerhaft führt.
   `abgeleitet`: eine Regel aus dieser festen Liste und ein Feld; der Kern rechnet daraus ja/nein. Ein Modul nennt nur Regel und
   Kennung und bringt keinen Code mit. `nichtLeer` (das Feld trägt etwas), `gleich` (der Rohwert ist `wert`), `ausListe` (der
   Rohwert steht in `liste`). Nachtrag 05.11.2026: `heute` (das Datum des Geräts, ohne Feld; wahlweise mit einem Datumsteil
   aus FORMAT_TEILE, etwa `zeitpunkt`). An den ja/nein-Regeln wahlweise `werte: { ja, nein }`, dann steht der Code statt
   true/false in der Datei.
   Nachtrag 02.12.2026: `uuid` (ohne Feld) — eine neue Kennung nach RFC 4122, Version 4, je Erzeugen. Ein Fachstandard verlangt sie
   etwa als technische Nummer des Vorgangs im Quellsystem. Wahlweise mit `praefix`, damit der Wert ein XML-Name ist (xs:ID beginnt
   mit einem Buchstaben). Innerhalb einer Datei tragen alle Zuordnungen mit demselben Präfix denselben Wert, so passen Kennung und
   Verweis zueinander; die nächste Datei bekommt neue Werte. */
const FORMAT_ABLEITUNGEN = Object.freeze({
  nichtLeer: Object.freeze({ wert: false, liste: false }),
  gleich: Object.freeze({ wert: true, liste: false }),
  ausListe: Object.freeze({ wert: false, liste: true }),
  heute: Object.freeze({ wert: false, liste: false, ohneFeld: true, mitTeil: true }),
  uuid: Object.freeze({ wert: false, liste: false, ohneFeld: true, mitPraefix: true }),
});
const _FORMAT_UUID_PRAEFIX_FORM = /^[A-Za-z_][A-Za-z0-9_.-]{0,15}$/;
/* `werte` an ja/nein: genau die Schlüssel `ja` und `nein`, je ein fester Wert. Eine Kopie, nie das Objekt des Moduls. */
function _formatJaNeinWerte(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return null;
  const k = Object.keys(w).sort();
  if (k.length !== 2 || k[0] !== 'ja' || k[1] !== 'nein') return null;
  if (_FORMAT_FEST_TYPEN.indexOf(typeof w.ja) < 0 || _FORMAT_FEST_TYPEN.indexOf(typeof w.nein) < 0) return null;
  return { ja: w.ja, nein: w.nein };
}
/* `antrag`: eine Frage an die Person beim Erzeugen. Die Antwort geht in die Datei und wird nicht im Depot gespeichert
   (`optionen.antrag = { id: antwort }`); wer dieselbe Datei noch einmal erzeugt, wird erneut gefragt. */
// Nachtrag 02.12.2026: `mehrfachauswahl` — mehrere Codes aus `werte` (oder der Codeliste), in der Datei je Code ein Wert (mit `[*]` je ein Element).
const FORMAT_ANTRAG_TYPEN = Object.freeze(['janein', 'text', 'datum', 'auswahl', 'mehrfachauswahl']);
const _FORMAT_ANTRAG_MIT_WERTEN = Object.freeze(['auswahl', 'mehrfachauswahl']);
const _FORMAT_ANTRAG_ID_FORM = /^[A-Za-z0-9_.-]{1,64}$/;
const _FORMAT_ANTRAG_FRAGE_HOECHSTENS = 300;
const _FORMAT_ANTRAG_TEXT_HOECHSTENS = 1000;
function _formatAbleitungKopie(a, sektor, alsVorschlag) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const r = _eigenerWert(FORMAT_ABLEITUNGEN, a.regel);
  if (!r) return null;
  if (r.ohneFeld) {   // `heute`, `uuid`: kein Feld, kein Bereich; nie als ja/nein-Vorschlag
    const zusatz = r.mitTeil ? 'teil' : r.mitPraefix ? 'praefix' : null;
    if (alsVorschlag || Object.keys(a).some((k) => k !== 'regel' && k !== zusatz)) return null;
    if (a.teil != null && !Object.prototype.hasOwnProperty.call(FORMAT_TEILE, a.teil)) return null;
    if (a.praefix != null && !(typeof a.praefix === 'string' && _FORMAT_UUID_PRAEFIX_FORM.test(a.praefix))) return null;
    const k = { regel: a.regel };
    if (a.teil != null) k.teil = a.teil;
    if (a.praefix != null) k.praefix = a.praefix;
    return k;
  }
  // Ein Vorschlag bleibt ja/nein für die Person: ohne `werte`.
  const erlaubt = ['regel', 'feld', 'bereich'].concat(r.wert ? ['wert'] : [], r.liste ? ['liste'] : [], alsVorschlag ? [] : ['werte']);
  if (Object.keys(a).some((k) => erlaubt.indexOf(k) < 0)) return null;
  const bereich = (a.bereich == null) ? sektor : a.bereich;
  if (typeof bereich !== 'string' || !bereicheAlle().some((x) => x.id === bereich)) return null;
  if (typeof a.feld !== 'string' || !a.feld.trim()) return null;
  if (typeof feldDefFuer === 'function' && !feldDefFuer(bereich, a.feld)) return null;   // ein Modul erfindet kein Feld
  if (r.wert && _FORMAT_FEST_TYPEN.indexOf(typeof a.wert) < 0) return null;
  if (r.liste && !(Array.isArray(a.liste) && a.liste.length && a.liste.length <= _FORMAT_WERTE_HOECHSTENS
    && a.liste.every((w) => _FORMAT_FEST_TYPEN.indexOf(typeof w) >= 0))) return null;
  const k = { regel: a.regel, feld: a.feld, bereich };
  if (r.wert) k.wert = a.wert;
  if (r.liste) k.liste = a.liste.slice();
  if (a.werte != null) { const w = _formatJaNeinWerte(a.werte); if (!w) return null; k.werte = w; }
  return k;
}
/* Nachtrag 02.12.2026 (K10): eine Auswahl kann ihre Werte aus einer Codeliste des Rechtsraum-Moduls nehmen (`codeliste`: deren
   systemId) statt sie selbst zu nennen; Code und amtliche Bezeichnung kommen dann aus dem Modul, nie aus dem Format-Modul.
   `vorbelegung: { feld, bereich?, werte }` belegt die Auswahl aus dem Depot vor, nur wo der Rohwert eindeutig einem Code
   entspricht; alles andere wählt die Person. Die Antwort bleibt ihre, auch die vorbelegte. */
const _FORMAT_CODELISTE_ID_FORM = /^[a-z0-9][a-z0-9-]{1,79}$/;
function _formatAntragCodeliste(systemId) {
  const l = typeof rechtsraumCodeliste === 'function' ? rechtsraumCodeliste(systemId) : null;
  if (!l || !Array.isArray(l.daten) || !l.daten.length || l.daten.length > _FORMAT_WERTE_HOECHSTENS) return null;
  const w = Object.create(null);
  for (const e of l.daten) { if (!e || typeof e.code !== 'string' || !e.code || typeof e.anzeigeName !== 'string' || !e.anzeigeName.trim()) return null; w[e.code] = e.anzeigeName; }
  return w;
}
function _formatVorbelegungKopie(v, sektor, werte) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((s) => ['feld', 'bereich', 'werte'].indexOf(s) < 0)) return null;
  const bereich = v.bereich == null ? sektor : v.bereich;
  if (typeof bereich !== 'string' || !bereicheAlle().some((x) => x.id === bereich)) return null;
  if (typeof v.feld !== 'string' || !v.feld.trim() || (typeof feldDefFuer === 'function' && !feldDefFuer(bereich, v.feld))) return null;
  if (!v.werte || typeof v.werte !== 'object' || Array.isArray(v.werte) || !Object.keys(v.werte).length || Object.keys(v.werte).length > _FORMAT_WERTE_HOECHSTENS) return null;
  if (!Object.values(v.werte).every((c) => typeof c === 'string' && Object.prototype.hasOwnProperty.call(werte, c))) return null;   // nur Codes der Auswahl
  return { feld: v.feld, bereich, werte: Object.assign(Object.create(null), v.werte) };
}
function _formatAntragKopie(a, sektor) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  if (Object.keys(a).some((k) => ['id', 'frage', 'typ', 'werte', 'pflicht', 'vorschlag', 'codeliste', 'vorbelegung'].indexOf(k) < 0)) return null;
  if (typeof a.id !== 'string' || !_FORMAT_ANTRAG_ID_FORM.test(a.id)) return null;
  if (typeof a.frage !== 'string' || !a.frage.trim() || a.frage.length > _FORMAT_ANTRAG_FRAGE_HOECHSTENS) return null;
  if (FORMAT_ANTRAG_TYPEN.indexOf(a.typ) < 0) return null;
  /* `werte` gibt es an der Auswahl (Code → Beschriftung, Pflicht) und wahlweise an ja/nein (Nachtrag 05.11.2026: `{ ja, nein }`,
     der Code in der Datei); sonst nicht. */
  const codes = (a.typ === 'janein' && a.werte != null) ? _formatJaNeinWerte(a.werte) : null;
  if (a.typ === 'janein' && a.werte != null && !codes) return null;
  let listeWerte = null;
  if (a.codeliste != null) {
    if (_FORMAT_ANTRAG_MIT_WERTEN.indexOf(a.typ) < 0 || a.werte != null || typeof a.codeliste !== 'string' || !_FORMAT_CODELISTE_ID_FORM.test(a.codeliste)) return null;
    listeWerte = _formatAntragCodeliste(a.codeliste);
    if (!listeWerte) return null;   // die Liste steht nicht im Rechtsraum-Modul der Zusammenstellung
  }
  if (a.typ !== 'janein' && !listeWerte && (_FORMAT_ANTRAG_MIT_WERTEN.indexOf(a.typ) >= 0) !== (a.werte != null)) return null;
  if (a.werte != null && !codes) {
    const ok = a.werte && typeof a.werte === 'object' && !Array.isArray(a.werte) && Object.keys(a.werte).length > 0
      && Object.keys(a.werte).length <= _FORMAT_WERTE_HOECHSTENS
      && Object.values(a.werte).every((b) => typeof b === 'string' && b.trim() && b.length <= _FORMAT_ANTRAG_FRAGE_HOECHSTENS);
    if (!ok) return null;
  }
  if (a.pflicht != null && typeof a.pflicht !== 'boolean') return null;
  let vorschlag = null;
  if (a.vorschlag != null) {   // ein Vorschlag aus dem Depot, nur für ja/nein; die Person kann ihn ändern
    if (a.typ !== 'janein') return null;
    vorschlag = _formatAbleitungKopie(a.vorschlag, sektor, true);
    if (!vorschlag) return null;
  }
  const k = { id: a.id, frage: a.frage, typ: a.typ, pflicht: a.pflicht === true };
  if (codes) k.werte = codes;
  else if (listeWerte) { k.werte = listeWerte; k.codeliste = a.codeliste; }
  else if (a.werte != null) k.werte = Object.assign(Object.create(null), a.werte);
  if (vorschlag) k.vorschlag = vorschlag;
  if (a.vorbelegung != null) {
    if (a.typ !== 'auswahl') return null;
    /* Führt die Zusammenstellung den Bereich der Vorbelegung nicht (22.12.2026: etwa eine Fassung ohne den Bereich der Personalien), fällt nur die Vorbelegung weg:
       die Frage bleibt, ohne Vorauswahl, und die Person beantwortet sie im Schritt. Gelesen wird dann nichts aus dem Depot. Eine
       Vorbelegung in falscher Form bleibt ein Fehler des Moduls. Probe: tests/format-modul-beschriftung-und-pflicht.test.js. */
    const vbBereich = (a.vorbelegung && typeof a.vorbelegung === 'object' && !Array.isArray(a.vorbelegung) && a.vorbelegung.bereich != null) ? a.vorbelegung.bereich : sektor;
    const bereichFehlt = typeof vbBereich === 'string' && !bereicheAlle().some((x) => x.id === vbBereich);
    if (!bereichFehlt) {
      const vb = _formatVorbelegungKopie(a.vorbelegung, sektor, k.werte);
      if (!vb) return null;
      k.vorbelegung = vb;
    }
  }
  return k;
}
/* Ergebnis true/false. `undefined`, wenn sich nichts sagen lässt: das Feld trägt etwas, das der eine Filter nicht herausgibt
   (sensibel ohne Zustimmung), oder `gleich`/`ausListe` an einem leeren Feld. Aus Zurückgehaltenem oder Fehlendem wird kein
   „nein“. Nur `nichtLeer` an einem leeren Feld ergibt `false`. */
/* Regeln, die kein Feld lesen. Der Schlüssel steht unquotiert: „heute“ ist auch der Name eines Erscheinungsbild-Profils,
   und als Zeichenkette im Skript hielte ihn der Erscheinungsbild-Wächter für Gestaltung im Gerüst. */
const FORMAT_ABLEITUNG_OHNE_FELD = Object.freeze({
  heute(a) {   // das Datum des Geräts, ortszeitlich
    const d = new Date();
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return a.teil ? _eigenerWert(FORMAT_TEILE, a.teil)(iso) : iso;
  },
  /* je Erzeugen und Präfix ein Wert; ohne Optionen jedes Mal ein neuer. Nachtrag 02.12.2026: an einem Ziel mit `[*]` je Wiederholung
     ein eigener Wert (`i`), denn eine Kennung (etwa ein xs:ID) darf in einer Datei nur einmal stehen. */
  uuid(a, optionen, i) {
    const praefix = a.praefix || '';
    const schluessel = i ? praefix + '#' + i : praefix;
    const merk = (optionen && typeof optionen === 'object') ? (optionen._uuids || (optionen._uuids = Object.create(null))) : Object.create(null);
    if (!merk[schluessel]) merk[schluessel] = praefix + uuidV4();
    return merk[schluessel];
  },
});
function formatAbleitungRechnen(a, optionen, wiederholung) {
  const ohneFeld = _eigenerWert(FORMAT_ABLEITUNG_OHNE_FELD, a.regel);
  if (ohneFeld) return ohneFeld(a, optionen, wiederholung);
  const roh = feldRohwert(a.bereich, a.feld);
  const leer = roh === undefined || roh === null || roh === '' || (Array.isArray(roh) && !roh.length);
  if (leer) return (a.regel === 'nichtLeer') ? false : undefined;
  const durch = baueAusMapping(a.bereich, [{ feld: a.feld, ziel: 'w' }], optionen || {});
  if (!durch || !Object.keys(durch).length) return undefined;   // der Filter gibt es nicht heraus
  if (a.regel === 'nichtLeer') return true;
  const werte = Array.isArray(roh) ? roh.map(String) : [String(roh)];
  if (a.regel === 'gleich') return werte.indexOf(String(a.wert)) >= 0;
  return a.liste.some((w) => werte.indexOf(String(w)) >= 0);
}
