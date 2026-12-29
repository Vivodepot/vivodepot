/* ── Erklärung bei Dritten (Übergabe-Protokoll, 13.12.2026) ──────────────────────────────────────────────────────────
   Freigaben, Widersprüche und Widerrufe, die die Person gegenüber einer Einrichtung oder direkt gegenüber einem Register
   erklärt. Das optionale Feld `erklaerung` am Eintrag: { art, gegenstand, ueber?, datum, grundlage? } — art aus
   UEBERGABE_ERKLAERUNG_ARTEN, gegenstand das Register, ueber die Einrichtung (fehlt: direkt beim Register), datum JJJJ-MM-TT,
   grundlage eine Kennung aus den `erklaerungsGrundlagen` des Rechtsraum-Moduls oder Freitext. Beim Lesen geprüft wie `ablage`:
   halbe Angaben zeigen nichts und bleiben sonst unberührt; keine Schemastufe. Register und Normen stehen nur im Modul.
   Ausgabe: in dem Format, das das Modul nennt (format-angaben, Zeile third-party-declaration), geschrieben von dessen Datei in formats/; als Datei, im PDF als Anhang und im QR, über den Weg des Widerrufs.
   Proben: tests/uebergabe-bei-dritten-erklaert.test.js, tests/uebergabe-erklaerung-ausgabe.test.js. */
const UEBERGABE_ERKLAERUNG_ARTEN = Object.freeze(['freigabe', 'widerspruch', 'widerruf']);
const [_ERK_FREIGABE, _ERK_WIDERSPRUCH, _ERK_WIDERRUF] = UEBERGABE_ERKLAERUNG_ARTEN;
const _ERKLAERUNG_MAX = 200;
const _JJJJ_MM_TT = /^\d{4}-\d{2}-\d{2}$/;
// Ein Text der Erklärung: getrimmt, höchstens _ERKLAERUNG_MAX Zeichen. undefined = nicht angegeben, null = ungültig.
function _erklaerungText(x, pflicht) {
  const s = typeof x === 'string' ? x.trim() : x;
  if (s === undefined || s === '') return pflicht ? null : undefined;
  return (typeof s === 'string' && s.length <= _ERKLAERUNG_MAX) ? s : null;
}
function _erklaerungPruefen(roh) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh) || !UEBERGABE_ERKLAERUNG_ARTEN.includes(roh.art)) return null;
  const gegenstand = _erklaerungText(roh.gegenstand, true), ueber = _erklaerungText(roh.ueber), grundlage = _erklaerungText(roh.grundlage);
  if (!gegenstand || ueber === null || grundlage === null || !_JJJJ_MM_TT.test(roh.datum) || !Number.isFinite(Date.parse(roh.datum))) return null;
  return Object.assign({ art: roh.art, gegenstand }, ueber ? { ueber } : {}, { datum: roh.datum }, grundlage ? { grundlage } : {});
}
function uebergabeErklaerungLesen(e) {
  const erk = e && _erklaerungPruefen(e.erklaerung);
  return erk ? Object.freeze(erk) : null;
}
function uebergabeErklaerungEintragen(angaben) {
  const erk = _erklaerungPruefen(angaben);
  if (!data || !erk) throw new Error('erklaerung:angaben');
  if (!Array.isArray(data.uebergabeProtokoll)) data.uebergabeProtokoll = [];
  const e = { kennung: uuidV4(), empfaenger: erk.ueber || erk.gegenstand, zweck: erk.gegenstand, umfang: '',
    zeitpunkt: new Date().toISOString(), herkunft: 'erklaerung', erklaerung: erk };
  data.uebergabeProtokoll.push(e);
  markiereUngespeichert(1);
  return e.kennung;
}
/* Die Grundlagen aus dem Rechtsraum-Modul (`erklaerungsGrundlagen: [ { kennung, norm, quelle? } ]`, der Text im Textsatz des
   Rechtsraums unter rechtsraum:<CODE>/erklaerung/<kennung>.text). Wie die Lebenslage-Hinweise nur aus Modulen ab Werk und nur
   für den vorgeschlagenen Rechtsraum; ein Eintrag ohne Text, ohne Norm oder mit einer Quelle, die nicht https ist, fällt weg. */
function _erklaerungsGrundlagenAusModulen(module, rechtsraum, sprache, textLesen) {
  const aus = [];
  for (const m of (Array.isArray(module) ? module : [])) {
    if (!m || validateRechtsraumModul(m) || rechtsraumKennung(m.rechtsraum) !== rechtsraumKennung(rechtsraum)) continue;
    for (const g of (Array.isArray(m.erklaerungsGrundlagen) ? m.erklaerungsGrundlagen : [])) {
      const k = g && g.kennung, norm = _erklaerungText(g && g.norm);
      const text = _erklaerungText(typeof k === 'string' ? (textLesen ? textLesen(k) : _rechtsraumTextLesen(m.rechtsraum, '/erklaerung/' + k + '.text', sprache)) : null);
      if (!norm || !text || norm.length > 80 || (g.quelle !== undefined && !_LEBENSLAGE_HINWEIS_QUELLE_FORM.test(g.quelle))) continue;
      aus.push(Object.freeze(Object.assign({ kennung: k, norm, text }, g.quelle ? { quelle: g.quelle } : {})));
    }
  }
  return aus;
}
/* KENNUNGSARTEN DES RECHTSRAUMS (15.12.2026, Bau-Wort PMO mit Kennung). `kennungsarten: { <rolle>: { art, system, muster } }`: welche
   Kennung eine Rolle (die Person selbst, die Gegenzeichnung …) in diesem Rechtsraum trägt, mit dem System und der Form. Der Kern kennt keine Art. Gelesen wird wie die
   Grundlagen nur aus Modulen ab Werk und nur für den vorgeschlagenen Rechtsraum; die Beschriftung im Textsatz des Rechtsraums unter
   rechtsraum:<CODE>/kennungsart/<art>.text. */
function _rechtsraumKennungsartenGrund(modul) {
  if (modul.kennungsarten === undefined) return false;
  const k = modul.kennungsarten;
  if (!k || typeof k !== 'object' || Array.isArray(k) || Object.keys(k).length > 50) return true;
  // Die Form des Systems steht im Format-Modul (`format-angaben`, `kennungsarten.systemForm`), gleich mit dem Schema der Rechtsraum-Module.
  // Fehlt sie oder prüft sie nicht den ganzen Text, wird jede Kennungsart abgewiesen.
  const form = formatAngaben('kennungsarten').systemForm;
  if (typeof form !== 'string' || form.charAt(0) !== '^' || form.slice(-1) !== '$') return true;
  let systemForm;
  try { systemForm = new RegExp(form); } catch (_) { return true; }
  for (const rolle of Object.keys(k)) {
    const e = k[rolle];
    if (!_KENNUNGSART_NAME.test(rolle) || !e || typeof e !== 'object' || Array.isArray(e)) return true;
    if (Object.keys(e).some((x) => x !== 'art' && x !== 'system' && x !== 'muster')) return true;
    if (typeof e.art !== 'string' || !_KENNUNGSART_NAME.test(e.art)) return true;
    if (typeof e.system !== 'string' || !systemForm.test(e.system)) return true;
    if (typeof e.muster !== 'string' || e.muster.length > 100 || e.muster.charAt(0) !== '^' || e.muster.slice(-1) !== '$') return true;
    try { new RegExp(e.muster); } catch (_) { return true; }
  }
  return false;
}
function rechtsraumKennungsart(rolle, module, rechtsraum, sprache, textLesen) {
  if (typeof rolle !== 'string' || !_KENNUNGSART_NAME.test(rolle)) return null;
  const rr = rechtsraum || _rechtsraumVorschlagswert();
  for (const m of (Array.isArray(module) ? module : AB_WERK_RECHTSRAUM_PRODUKT)) {
    if (!m || validateRechtsraumModul(m) || rechtsraumKennung(m.rechtsraum) !== rechtsraumKennung(rr)) continue;
    const e = (m.kennungsarten && Object.prototype.hasOwnProperty.call(m.kennungsarten, rolle)) ? m.kennungsarten[rolle] : null;
    if (!e) continue;
    const label = textLesen ? textLesen(e.art) : _rechtsraumTextLesen(m.rechtsraum, '/kennungsart/' + e.art + '.text', sprache || textsatzSpracheAktiv());
    return Object.freeze({ rolle, art: e.art, system: e.system, muster: e.muster, label: (typeof label === 'string' && label.trim()) ? label.trim() : '' });
  }
  return null;
}
function uebergabeErklaerungGrundlagen() {
  return _erklaerungsGrundlagenAusModulen(AB_WERK_RECHTSRAUM_PRODUKT, _rechtsraumVorschlagswert(), textsatzSpracheAktiv());
}
// Die Grundlage zur Anzeige: aus dem Katalog „Norm – Text“ (mit Quelle, falls da), sonst der Freitext.
function _erklaerungGrundlage(erk) {
  const k = erk.grundlage && uebergabeErklaerungGrundlagen().find((g) => g.kennung === erk.grundlage);
  return k ? { anzeige: k.norm + ' – ' + k.text, quelle: k.quelle } : (erk.grundlage ? { anzeige: erk.grundlage } : null);
}
function _erklaerungArtText(art) {
  return art === _ERK_FREIGABE ? STRINGS.uebergabeErklaerungArtFreigabe : art === _ERK_WIDERSPRUCH ? STRINGS.uebergabeErklaerungArtWiderspruch : STRINGS.uebergabeErklaerungArtWiderruf;
}
// Die Angaben einer Erklärung für Blatt und PDF: [Beschriftung, Wert]; ohne Erklärung leer.
function uebergabeErklaerungZeilen(e) {
  const erk = uebergabeErklaerungLesen(e);
  if (!erk) return [];
  const g = _erklaerungGrundlage(erk);
  return [[STRINGS.uebergabeErklaerungArtLabel, _erklaerungArtText(erk.art)], [STRINGS.uebergabeErklaerungGegenstandLabel, erk.gegenstand],
    ...(erk.ueber ? [[STRINGS.uebergabeErklaerungUeberLabel, erk.ueber]] : []), [STRINGS.uebergabeErklaerungDatumLabel, datumKurzAnzeige(erk.datum)],
    ...(g ? [[STRINGS.uebergabeErklaerungGrundlageLabel, g.anzeige]] : [])];
}
/* What was declared, for the format that the module names (format-angaben, row third-party-declaration): the kernel says what happened and when, the
   file of the format writes it. A release that ended later (`widerrufAm`) and an ending entered later both count as ended; the day is the day it
   ended. Without a ground of its own the kind of declaration stands as the text. null without a declaration, without the row or without its terms. */
function declarationRecord(e, opt) {
  const erk = uebergabeErklaerungLesen(e), row = formatAngaben('third-party-declaration'), terms = _templateTerms(row);
  if (!erk || !row.format || !terms) return null;
  const endedOn = opt && _JJJJ_MM_TT.test(opt.widerrufAm) && erk.art === _ERK_FREIGABE ? opt.widerrufAm : '';
  const g = _erklaerungGrundlage(erk), label = _erklaerungArtText(erk.art), place = erk.ueber || erk.gegenstand, date = endedOn || erk.datum;
  const lines = [endedOn ? _erklaerungArtText(_ERK_WIDERRUF) : label, erk.gegenstand, place, date];
  return { date, mime: terms.mime, content: _formatTask(row.format, 'declaration')({
    id: e.kennung, ended: !!endedOn || erk.art === _ERK_WIDERRUF, objection: erk.art === _ERK_WIDERSPRUCH, label, date, place, recipient: erk.gegenstand,
    ground: { text: g ? g.anzeige : label, source: g ? g.quelle : undefined }, text: _formatTask(row.base, 'narrative')(lines.join(' · ')), terms }) };
}
function uebergabeErklaerungPdfTitel(e, opt) {
  const erk = uebergabeErklaerungLesen(e);
  return (opt && opt.widerrufAm) || (erk && erk.art === _ERK_WIDERRUF) ? STRINGS.uebergabeErklaerungPdfTitelWiderruf : STRINGS.uebergabeErklaerungPdfTitel;
}
function uebergabeErklaerungPdfZeilen(e, opt) {
  return uebergabeErklaerungZeilen(e).concat(opt && opt.widerrufAm ? [[STRINGS.uebergabeErklaerungPdfWiderrufAm, datumKurzAnzeige(opt.widerrufAm)]] : [],
    [[STRINGS.uebergabeWiderrufPdfKennung, e.kennung, true]]);
}
// Das Blatt für den Weg des Widerrufs (uebergabeWiderrufPdfErzeugen, uebergabeWiderrufHerausgeben); ohne Erklärung null.
function _erklaerungBlatt(e, opt) {
  const record = declarationRecord(e, opt);
  return record && { titel: uebergabeErklaerungPdfTitel(e, opt), rechts: [datumKurzAnzeige(record.date)], zeilen: uebergabeErklaerungPdfZeilen(e, opt),
    hinweis: STRINGS.uebergabeErklaerungPdfHinweis, datensatz: record.content, mime: record.mime, endung: '.json',
    basis: _dateiNamePraefix() + '_' + _dateinameWort('dateinameErklaerung') + '_' + String(e.kennung).slice(0, 8), fertig: STRINGS.uebergabeErklaerungFertig };
}
function uebergabeErklaerungPdfErzeugen(e, opt) {
  const b = _erklaerungBlatt(e, opt);
  return b ? uebergabeWiderrufPdfErzeugen(e, null, null, Object.assign({}, opt, { blatt: b })) : Promise.resolve(null);
}
function uebergabeErklaerungHerausgeben(e, opt) {
  const b = _erklaerungBlatt(e, opt);
  return b ? uebergabeWiderrufHerausgeben(e, Object.assign({ pdf: () => uebergabeErklaerungPdfErzeugen(e, opt) }, b)) : Promise.resolve(null);
}
// Erfassen: Art, Register, Einrichtung (leer = direkt beim Register), Datum, Grundlage aus dem Katalog oder als Freitext.
function _erklaerungFelderHTML(gl = uebergabeErklaerungGrundlagen()) {   // gl: die Grundlagen der Auswahl (Probe: fremde Zeichen)
  const wahl = (liste) => liste.map(([w, txt]) => '<option value="' + escapeAttr(w) + '">' + escapeHTML(txt) + '</option>').join('');
  const feld = (id, label, inneres, hinweis) => '<div class="feld"><label for="' + escapeAttr(id) + '">' + escapeHTML(label) + '</label>' + inneres +
    (hinweis ? feldHinweisHTML(hinweis).html : '') + '<div class="feld-inline-fehler" role="alert" hidden="" id="' + escapeAttr(id) + '-f"></div></div>';
  const ein = (id, typ, attr) => (typ ? '<input type="' + escapeAttr(typ) + '"' : '<select') + ' id="' + escapeAttr(id) + '" class="eingabe"' + attr + '>';
  const text = (id, beispiel) => ein(id, 'text', beispiel ? ' placeholder="' + escapeAttr(_beispielPlatzhalter(beispiel)) + '"' : '');
  const auswahl = (id, liste) => ein(id, '', '') + wahl(liste) + '</select>';
  return feld('ue-art', STRINGS.uebergabeErklaerungArtLabel, auswahl('ue-art', UEBERGABE_ERKLAERUNG_ARTEN.map((a) => [a, _erklaerungArtText(a)]))) +
    feld('ue-reg', STRINGS.uebergabeErklaerungGegenstandLabel, text('ue-reg', STRINGS.uebergabeErklaerungGegenstandBeispiel)) +
    feld('ue-ueb', STRINGS.uebergabeErklaerungUeberLabel, text('ue-ueb', STRINGS.uebergabeErklaerungUeberBeispiel), STRINGS.uebergabeErklaerungUeberHinweis) +
    feld('ue-dat', STRINGS.uebergabeErklaerungDatumLabel, ein('ue-dat', 'date', ' value="' + escapeAttr(heuteLokal()) + '"')) +
    (gl.length ? feld('ue-gl', STRINGS.uebergabeErklaerungGrundlageLabel,
      auswahl('ue-gl', [['', STRINGS.uebergabeErklaerungGrundlageKeine]].concat(gl.map((g) => [g.kennung, g.norm + ' – ' + g.text])))) : '') +
    feld('ue-glf', gl.length ? STRINGS.uebergabeErklaerungGrundlageFreiLabel : STRINGS.uebergabeErklaerungGrundlageLabel, text('ue-glf'));
}
function flowUebergabeErklaerungErfassen() {
  if (typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({
    titel: STRINGS.uebergabeErklaerungTitel, koerperHTML: _erklaerungFelderHTML(), primaerLabel: STRINGS.uebergabeSpeichernCta,
    onPrimaer: (schliessen) => {
      const w = (id) => { const el = document.getElementById('ue-' + id); return el ? String(el.value || '').trim() : ''; };
      const pflicht = [['reg', STRINGS.uebergabeErklaerungGegenstandPflicht, !!w('reg')], ['dat', STRINGS.uebergabeErklaerungDatumPflicht, _JJJJ_MM_TT.test(w('dat'))]];
      for (const [id] of pflicht) modalFeldFehlerLoeschen('ue-' + id, 'ue-' + id + '-f');
      const fehlt = pflicht.find((x) => !x[2]);
      if (fehlt) { modalFeldFehlerZeigen('ue-' + fehlt[0], 'ue-' + fehlt[0] + '-f', fehlt[1], true); return; }
      uebergabeErklaerungEintragen({ art: w('art'), gegenstand: w('reg'), ueber: w('ueb') || undefined, datum: w('dat'), grundlage: w('gl') || w('glf') || undefined });
      if (typeof schliessen === 'function') schliessen();
      if (aktiveAnsicht === 'uebergabe-protokoll') renderContent();
    },
  });
}
/* Ablauf des Freigabe-Links am Eintrag (13.12.2026): `ablage.exp` gegen die Uhr des Geräts, ohne Netz. Ohne exp nichts.
   Probe: tests/uebergabe-freigabe-ablauf.test.js. */
function uebergabeFreigabeAblaufText(e, jetztMs) {
  const a = uebergabeAblageLesen(e);
  if (!a || a.exp === undefined) return '';
  const vorlage = Number(jetztMs) < a.exp * 1000 ? STRINGS.uebergabeFreigabeGueltigBis : STRINGS.uebergabeFreigabeAbgelaufen;
  return String(vorlage || '').replace('{datum}', () => datumKurzAnzeige(heuteLokal(new Date(a.exp * 1000))));
}
/* Nach dem Hinweis die Wahl wie bei den Auszügen: die Datei (JSON-LD), „Als PDF“ und „Link senden“ (der Link führt zur Datei, auch als QR). */
// `blatt` (13.12.2026): die Erklärung bei Dritten im selben Weg, { titel, basis, endung, datensatz, mime, fertig, pdf }. JSON-LD und
// FHIR sind JSON: der Link trägt die Datei als application/json (die Liste in crypto/health-link.js bleibt, wie sie ist), auch als QR.
function uebergabeWiderrufHerausgeben(eintrag, blatt) {
  const nutzlast = blatt ? null : uebergabeWiderrufNutzlast(eintrag);
  const ds = blatt ? null : uebergabeWiderrufDatensatz(eintrag, nutzlast);
  const { titel, basis, endung, datensatz, mime, fertig, pdf } = blatt || { titel: STRINGS.uebergabeWiderrufPdfTitel, basis: _widerrufDateiname(eintrag),
    endung: formatAngaben('widerruf').ending, datensatz: ds, mime: formatAngaben('widerruf').mime, fertig: STRINGS.uebergabeWiderrufFertig, pdf: () => uebergabeWiderrufPdfErzeugen(eintrag, nutzlast, ds) };
  const blob = new Blob([JSON.stringify(datensatz, null, 2)], { type: mime });
  const dateiname = basis + endung;
  const datei = () => dateiAusgeben(blob, dateiname, mime).then((weg) => {
    if (weg !== 'abgebrochen' && weg !== 'vorschau' && typeof ui !== 'undefined' && ui && ui.toast) ui.toast(fertig, 'ok');
    return weg;
  });
  const link = LINK_SENDEN_FUER_AUSZUEGE ? () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime: 'application/json' }, o)), titel) : undefined;
  return _ausgabeWegWaehlen(titel, dateiname, datei, link, undefined, pdf);
}

/* ── Einhängen (U2-ADR-003 Schritt 3) — Empfänger-Seite des Blackbox-Exports ─
   Die Empfänger-Person nimmt eine Blackbox-Datei in ihre Verwaltungsstruktur auf.
   Das eingehängte Depot behält seinen EIGENEN Umschlag und Schlüssel — es wird
   NICHT mit dem Schlüssel der Empfänger-Person neu verschlüsselt (ADR-068 v2
   Klärung 5). Geöffnet wird es später über den bestehenden Vertrauens-Modus mit
   dem Passwort, das die Inhaberin separat hinterlegt hat. Die Datei ist eine
   fremde, NICHT vertrauenswürdige Quelle: vor der Aufnahme hart validieren. */

const _UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Dekodiert einen base64-String defensiv zu Bytes; null bei ungültiger Eingabe
// (untrusted input — kein Werfen aus atob, erst Zeichensatz prüfen).
function _b64Bytes(s) {
  if (typeof s !== 'string' || s.length === 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try { return base64ToBytes(s); } catch (e) { return null; }
}

// Hart validierende Prüfung eines fremden Umschlags (untrusted input). Wirft bei
// Fehler, gibt true zurück, wenn es ein gültiger Sechs-Felder-v2-Umschlag ist.
/* U2-ADR-235 (03.09.2026) — versionsfest gemacht. Bis hierher prüfte diese Funktion
   unbedingt die sechs V3-Felder (kryptoVersion, depotUUID, pbkdf2.salt, depotSalt, iv, ct).
   Seit dem Zerfall-Schnitt (A345, 19.08.2026) liefert der allgemeine Speicherweg
   `depotSerialisieren()` aber V4 (einheiten/umschlagTabelle statt iv/ct) — fünfzehn Tage
   lang scheiterte jeder Versuch, eine normal gespeicherte Datei einzuhängen, an dieser
   Stelle mit „iv muss 12 Byte sein", einer Meldung, die nach Korruption klingt, nicht nach
   der falschen Kryptoversion.

   Die Versionsweiche steht jetzt VOR jeder Feldprüfung — nicht danach. Zwei vollständige,
   unabhängige Prüfpfade (`_pruefeBlackboxUmschlagV3`/`V4`), keine gemeinsame, weichere
   Vereinigungsmenge: jeder Pfad bleibt für sich so hart wie der bisherige V3-Pfad. Der
   V4-Pfad prüft zusätzlich eine Struktur-Invariante, die V3 gar nicht haben konnte — die
   Adressmenge in `einheiten` muss der in `umschlagTabelle[0].umschlaege` entsprechen —,
   das macht ihn härter, nicht weicher. */
function pruefeBlackboxUmschlag(umschlag) {
  if (!umschlag || typeof umschlag !== 'object' || Array.isArray(umschlag)) {
    throw _einhaengenFehler('kein-umschlag');
  }
  if (!KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) {
    throw _einhaengenFehler('krypto-fassung');
  }
  // Die Formprüfungen je Fassung werfen `umschlag-form:<stelle>`; ihre gemeinsame Kennung kommt hier als `code` dazu.
  try {
    if (umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL) return _pruefeBlackboxUmschlagV4(umschlag);
    return _pruefeBlackboxUmschlagV3(umschlag);
  } catch (e) {
    if (e && typeof e === 'object' && !e.code) e.code = 'umschlag-form';
    throw e;
  }
}

function _pruefeBlackboxUmschlagV3(umschlag) {
  if (Object.keys(umschlag).sort().join(',') !== 'ct,depotSalt,depotUUID,iv,kryptoVersion,pbkdf2') {
    throw new Error('umschlag-form:felder-v3');
  }
  if (typeof umschlag.depotUUID !== 'string' || !_UUID_V4.test(umschlag.depotUUID)) {
    throw new Error('umschlag-form:depot-uuid');
  }
  if (!umschlag.pbkdf2 || typeof umschlag.pbkdf2 !== 'object' || Array.isArray(umschlag.pbkdf2)
      || Object.keys(umschlag.pbkdf2).join(',') !== 'salt') {
    throw new Error('umschlag-form:pbkdf2-salt');
  }
  const pSalt = _b64Bytes(umschlag.pbkdf2.salt);
  const dSalt = _b64Bytes(umschlag.depotSalt);
  const iv    = _b64Bytes(umschlag.iv);
  const ct    = _b64Bytes(umschlag.ct);
  if (!pSalt || pSalt.length !== 16) throw new Error('umschlag-form:pbkdf2-salt-laenge');
  if (!dSalt || dSalt.length !== 32) throw new Error('umschlag-form:depot-salt-laenge');
  if (!iv || iv.length !== 12)       throw new Error('umschlag-form:iv-laenge');
  if (!ct || ct.length < 16)         throw new Error('umschlag-form:ct');
  return true;
}

// Eigener, vollständiger Prüfpfad für V4 (Zerfall in Feld-Einheiten) — keine Ausnahme vom
// V3-Pfad, ein eigener mit eigenen Längenprüfungen für jede Ebene der Struktur.
function _pruefeBlackboxUmschlagV4(umschlag) {
  // Der Ortshinweis ist das einzige zulässige Zusatzfeld (wie in jeder Depot-Datei) — und nur so, wie _ortHinweisFeld ihn weiterträgt.
  // Seit S8 (v970) dazu das Kennzeichen art, gebunden im fremdHash, und nur mit dem Wert sub.
  const { angehoerigenOrt: _ort, [UMSCHLAG_ART_FELD]: _art, ...pflicht } = umschlag;
  if (Object.keys(pflicht).sort().join(',') !== 'depotSalt,depotUUID,einheiten,kryptoVersion,pbkdf2,umschlagTabelle'
      || _ortHinweisFeld(umschlag).angehoerigenOrt !== _ort || (_art !== undefined && _art !== UMSCHLAG_ART_SUB)) {
    throw new Error('umschlag-form:felder-v4');
  }
  if (typeof umschlag.depotUUID !== 'string' || !_UUID_V4.test(umschlag.depotUUID)) {
    throw new Error('umschlag-form:depot-uuid');
  }
  if (!umschlag.pbkdf2 || typeof umschlag.pbkdf2 !== 'object' || Array.isArray(umschlag.pbkdf2)
      || Object.keys(umschlag.pbkdf2).join(',') !== 'salt') {
    throw new Error('umschlag-form:pbkdf2-salt');
  }
  const pSalt = _b64Bytes(umschlag.pbkdf2.salt);
  const dSalt = _b64Bytes(umschlag.depotSalt);
  if (!pSalt || pSalt.length !== 16) throw new Error('umschlag-form:pbkdf2-salt-laenge');
  if (!dSalt || dSalt.length !== 32) throw new Error('umschlag-form:depot-salt-laenge');

  if (!umschlag.einheiten || typeof umschlag.einheiten !== 'object' || Array.isArray(umschlag.einheiten)) {
    throw new Error('umschlag-form:einheiten');
  }
  const adressenEinheiten = Object.keys(umschlag.einheiten);
  if (!adressenEinheiten.length) throw new Error('umschlag-form:einheiten-leer');
  for (const a of adressenEinheiten) {
    const e = umschlag.einheiten[a];
    const iv = e && _b64Bytes(e.iv), ct = e && _b64Bytes(e.ct);
    if (!iv || iv.length !== 12) throw new Error('umschlag-form:einheit-iv');
    if (!ct || ct.length < 1)    throw new Error('umschlag-form:einheit-ct');
  }

  if (!Array.isArray(umschlag.umschlagTabelle) || !umschlag.umschlagTabelle.length) {
    throw new Error('umschlag-form:tabelle');
  }
  const anker = umschlag.umschlagTabelle[0];
  if (!anker || typeof anker !== 'object' || typeof anker.kennung !== 'string' || !anker.kennung) {
    throw new Error('umschlag-form:anker-eintrag');
  }
  if (!anker.kdf || typeof anker.kdf !== 'object' || typeof anker.kdf.iterationen !== 'number') {
    throw new Error('umschlag-form:anker-kdf');
  }
  const ankerSalt = _b64Bytes(anker.kdf.salt);
  if (!ankerSalt || ankerSalt.length !== 16) throw new Error('umschlag-form:anker-salt');
  if (!anker.geheim || typeof anker.geheim !== 'object') {
    throw new Error('umschlag-form:anker-geheim');
  }
  const gIv = _b64Bytes(anker.geheim.iv), gCt = _b64Bytes(anker.geheim.ct);
  if (!gIv || gIv.length !== 12) throw new Error('umschlag-form:anker-geheim-iv');
  if (!gCt || gCt.length < 1)    throw new Error('umschlag-form:anker-geheim-ct');

  if (!anker.umschlaege || typeof anker.umschlaege !== 'object' || Array.isArray(anker.umschlaege)) {
    throw new Error('umschlag-form:anker-umschlaege');
  }
  const adressenUmschlaege = Object.keys(anker.umschlaege).sort();
  // Struktur-Invariante, die V3 gar nicht haben konnte (Auflage 2): dieselbe
  // Adressmenge auf beiden Seiten.
  if (adressenUmschlaege.join(',') !== adressenEinheiten.slice().sort().join(',')) {
    throw new Error('umschlag-form:adressen-ungleich');
  }
  for (const a of adressenUmschlaege) {
    const u = anker.umschlaege[a];
    const iv = u && _b64Bytes(u.iv), ct = u && _b64Bytes(u.ct);
    if (!iv || iv.length !== 12) throw new Error('umschlag-form:umschlag-iv');
    if (!ct || ct.length < 1)    throw new Error('umschlag-form:umschlag-ct');
  }
  return true;
}

// Zieht den Umschlag aus einer Datei — Blackbox-Export (Datei-Typ-Marker, Umschlag
// verschachtelt) ODER, seit U2-ADR-124 Zug 3, eine reguläre, über `depotSerialisieren`
// erzeugte Depot-Datei (kein `dateiTyp`, die Krypto-Felder bereits auf oberster Ebene —
// dieselbe Form, die `istGueltigerUmschlag` prüft). Beide Formen werden auf denselben
// Sechs-Felder-Umschlag normiert; `pruefeBlackboxUmschlag` bleibt gleich streng — die
// Öffnung verwässert die Eingangsprüfung nicht. U2-ADR-235: „sechs Felder" gilt jetzt für
// BEIDE Kryptoversionen, mit unterschiedlichem Feldsatz — die Weiche steht hier, vor jeder
// Feldauswahl, nicht mehr blind auf V3.
/* Der Klartext-Ortshinweis gehört zur Depot-Datei (U2-ADR-062-Nachtrag) — also auch zur Depot-Datei eines Sub-Depots:
   Blackbox und Einhängen tragen ihn weiter, statt ihn still wegzulassen (U2-ADR-002, 23.09.2026: die Blackbox IST die
   Depot-Datei des Subs; ihn wegzulassen verlöre eine Angabe der Inhaberin). Nur null oder Text, sonst nichts. */
function _ortHinweisFeld(u) {
  const v = u ? u.angehoerigenOrt : undefined;
  return (v === null || (typeof v === 'string' && v.length <= 2000)) ? { angehoerigenOrt: v } : {};
}
/* Einhängen (IMPORT-VERWIRFT-OHNE-ANZEIGE, 04.11.2026) — jeder Wurf auf diesem Weg trägt seinen Grund als Kennung in e.code;
   einen Satz trägt er nicht. Das Anzeige-Modell liest die Kennung und nimmt den Satz aus dem Textsatz. */
function _einhaengenFehler(code, text) {
  const e = new Error(text || code);
  e.code = code;
  return e;
}
function umschlagAusDatei(datei) {
  if (!datei || typeof datei !== 'object' || Array.isArray(datei)) {
    throw _einhaengenFehler('keine-datei');
  }
  if (datei.dateiTyp === UMSCHLAG_HUELLE_ALT) return datei.umschlag;   // die Hülle bis v969 (Lese-Toleranz)
  // Eine Depot-Datei: dieselbe Form wie beim Herausgeben. Das Kennzeichen art geht so, wie es dasteht, an die Prüfung (S8).
  // Eine fremde kryptoVersion endet in der Abweisung mit Kennung unten, nie in der leeren TypeError von depotDateiAusUmschlag
  // (Krypto 30.10.2026).
  if (istGueltigerUmschlag(datei) && KRYPTO_VERSION_ALLOWLIST.includes(datei.kryptoVersion)) {
    const u = depotDateiAusUmschlag(datei);
    if (UMSCHLAG_ART_FELD in datei) u[UMSCHLAG_ART_FELD] = JSON.parse(JSON.stringify(datei[UMSCHLAG_ART_FELD]));
    return u;
  }
  throw _einhaengenFehler(istGueltigerUmschlag(datei) ? 'krypto-fassung' : 'keine-depot-datei');
}

// Hängt eine Blackbox-Datei in die Verwaltungsstruktur ein. Übernimmt den Umschlag
// VERBATIM (ct/iv/Salts byte-identisch — KEIN Re-Encrypt) in einen neuen, versiegelten
// verwalteteDepots-Eintrag. Wirft VOR jeder Mutation bei ungültiger Datei, fehlendem
// Sitzungs-Akteur oder depotUUID-Kollision. Audit am Anker, anhängend, mit Person.
function subDepotEinhaengen(datei, { bezeichnung, inhaberin } = {}) {
  if (!data) throw _einhaengenFehler('kein-depot', STRINGS.keinOffenesDepot);
  if (imSubKontext()) throw _einhaengenFehler('nur-anker', STRINGS.subAnlegenNurAnker);   // flaches Modell (B16-ADR-052), s. renderVerwalteteDepots
  const umschlag = umschlagAusDatei(datei);   // wirft bei falschem Datei-Typ
  pruefeBlackboxUmschlag(umschlag);           // untrusted input — wirft bei Fehler

  const akteur = aktuellerSitzungsAkteur();
  if (!akteur) throw _einhaengenFehler('kein-akteur');

  if (!Array.isArray(data.verwalteteDepots)) data.verwalteteDepots = [];
  // Kollision: kein stillschweigendes Überschreiben eines bereits verwalteten Depots.
  if (data.verwalteteDepots.some(x => x.depotUUID === umschlag.depotUUID)) {
    throw _einhaengenFehler('bereits-verwaltet');
  }

  const eintrag = {
    depotUUID: umschlag.depotUUID,            // behält seine eigene depotUUID
    bezeichnung: (bezeichnung || '').trim(),
    inhaberin: (inhaberin || '').trim(),
    verwaltungsTyp: 'verwaltet',
    status: 'aktiv',
    delegationsGeschichte: [],
    akzent: naechsterFreierAkzent(data.verwalteteDepots),   // D47: erste freie Farbe (nicht mehr hartkodiert schiefer)
    // U2-ADR-235: vierte, unabhängige Stelle mit derselben V3-Annahme, gefunden beim Bauen des
    // Fixes für die anderen drei — `umschlag` ist an dieser Stelle bereits durch
    // `pruefeBlackboxUmschlag` gehärtet, trägt aber je nach Version einen anderen Feldsatz.
    umschlag: (umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL) ? {
      // VERBATIM — kein Re-Encrypt, einheiten/umschlagTabelle byte-identisch
      kryptoVersion: umschlag.kryptoVersion,
      depotUUID: umschlag.depotUUID,
      pbkdf2: { salt: umschlag.pbkdf2.salt },
      depotSalt: umschlag.depotSalt,
      einheiten: umschlag.einheiten,
      umschlagTabelle: umschlag.umschlagTabelle,
      ..._ortHinweisFeld(umschlag),
      ...(umschlag[UMSCHLAG_ART_FELD] === UMSCHLAG_ART_SUB ? { [UMSCHLAG_ART_FELD]: UMSCHLAG_ART_SUB } : {}),   // das gebundene Kennzeichen (S8), sonst wiche fremdHash ab
    } : {
      // VERBATIM — kein Re-Encrypt, ct byte-identisch
      kryptoVersion: umschlag.kryptoVersion,
      depotUUID: umschlag.depotUUID,
      pbkdf2: { salt: umschlag.pbkdf2.salt },
      depotSalt: umschlag.depotSalt,
      iv: umschlag.iv,
      ct: umschlag.ct,
    },
  };
  eintrag.delegationsGeschichte.push({
    art: 'eingehaengt',
    zeitpunkt: new Date().toISOString(),
    initiiert_von: 'verwaltend',
    akteur: akteur.personId,                  // konkrete Person (Verweis auf data.menschen[])
  });
  data.verwalteteDepots.push(eintrag);
  markiereUngespeichert(1);   // an der Quelle
  return eintrag;
}
