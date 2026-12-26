'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   herausgeber-form.js — die Rechenregeln der Antragsdatei, an einer Stelle (12.10.2026)
   ────────────────────────────────────────────────────────────────────────────
   Drei Seiten rechnen dieselben Bytes: das Werkzeug, das eine Antragsdatei erzeugt, die Stelle, die sie annimmt, und
   die Stelle, die sie prüft. Diese Datei ist die eine Quelle dafür. Sie baut Zeilen und rechnet SHA-256, sonst nichts:
   Sie zeichnet nicht, prüft keine Signatur, kennt keinen Schlüssel, liest keine Datei und hat keine Uhr.

   WAS HIER STEHT
     gebundenerTextGrund   warum ein Text nicht gebunden werden darf, oder null
     kontoAus              das Konto zu einer Kontaktadresse
     angabenZeilen         der Text, über den der Fingerabdruck der Angaben gerechnet wird
     nachweisZeilen        der Text, den der Besitznachweis zeichnet
     sha256Hex             SHA-256 über Text (UTF-8) oder Bytes, als 64 Hex-Zeichen klein

   ABWEISEN STATT BEREINIGEN. Ein gebundener Text geht Byte für Byte in die Zeilen ein. Er wird nie gekürzt, nie
   umgeschrieben, nie normalisiert; passt er nicht, gibt es einen Grund und keine Zeilen. Die eine Ausnahme ist das
   Konto: Es ist ein abgeleiteter Wert, und die Adresse, aus der es entsteht, wird nirgends gebunden.

   DIE KENNUNGEN. Wer die Zeilen der Angaben ändert (Zahl, Reihenfolge, Bedeutung), hebt ANGABEN_KENNUNG und die Formatfassung der
   Antragsdatei; die vorige Fassung bleibt zum Prüfen lesbar, ihre Zeilen stehen eingefroren in einer eigenen Quelldatei. Die Kennung des
   Nachweises hebt sich nur, wenn sich seine eigenen Zeilen ändern.

   IM STUDIO. Der Bau setzt den Block zwischen den Marken unverändert ins Studio ein (tools/lib/source-files.js).
   ════════════════════════════════════════════════════════════════════════════ */

// ==HERAUSGEBER_FORM:BEGIN==
const ANGABEN_KENNUNG = 'vivodepot-herausgeber-angaben/2';
const NACHWEIS_KENNUNG = 'vivodepot-herausgeber-besitznachweis/2';
const OHNE_VORLAGE = 'ohne-vorlage';
const NO_TAX_ID = 'no-tax-id';
const NO_JURISDICTION = 'no-jurisdiction';
/* The details of the issuer. A field that is not named here would stand unsigned beside the signed ones, also one of an earlier version. */
const DETAIL_FIELDS = Object.freeze(['name', 'land', 'rechtsform', 'strasse', 'plz', 'ort', 'taxId', 'rechtsraum']);

/* Die Gründe, in der Reihenfolge, in der sie geprüft werden. Trägt ein Text zwei Mängel, gilt der frühere. */
const TEXT_GRUENDE = Object.freeze(['leer', 'zeilenvorschub', 'steuerzeichen', 'randleerraum', 'nicht-nfc', 'spitze-klammer']);

const FORM = Object.freeze({
  antragId: /^[a-f0-9]{32}$/,
  konto: /^[a-f0-9]{24}$/,
  schluesselFingerabdruck: /^[A-Za-z0-9_-]{43}$/,
  sha256: /^[a-f0-9]{64}$/,
  ausstelltag: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  anbieterTyp: /^institution\/[a-z0-9]+(-[a-z0-9]+)*-[a-z]{2,8}$/,
  taxId: /^[A-Z]{2}[A-Z0-9]{2,13}$/,
  rechtsraum: /^[A-Z]{2,8}$/,
});
/* Höchstlänge des abgeleiteten Typs: 12 Zeichen Vorsilbe, je Zeichen des Namens bis zu sechs (Zerlegung nach NFKD),
   ein Bindestrich, bis zu acht Zeichen für das Land; bei einem Namen von höchstens 200 Zeichen. */
const ANBIETER_TYP_HOECHSTLAENGE = 12 + 6 * 200 + 1 + 8;
const LAENGEN = Object.freeze({ name: [2, 200], land: [1, 200], rechtsform: [1, 120], strasse: [1, 200], plz: [1, 20], ort: [1, 200] });

const istText = (w) => typeof w === 'string';
const istObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);

/* Warum ein Text nicht gebunden werden darf: einer aus TEXT_GRUENDE, oder null. */
function gebundenerTextGrund(wert) {
  if (!istText(wert) || wert.length === 0) return 'leer';
  if (/[\u000a\u000d\u0085\u2028\u2029]/.test(wert)) return 'zeilenvorschub';
  if (/[\u0000-\u001f\u007f-\u009f]/.test(wert)) return 'steuerzeichen';
  if (wert !== wert.trim()) return 'randleerraum';
  if (wert !== wert.normalize('NFC')) return 'nicht-nfc';
  if (/[<>]/.test(wert)) return 'spitze-klammer';
  return null;
}

class FormFehler extends Error {
  constructor(feld, grund) { super('herausgeber-form: ' + feld + ' ' + grund); this.feld = feld; this.grund = grund; }
}
const verlange = (bedingung, feld, grund) => { if (!bedingung) throw new FormFehler(feld, grund); };

/* Ein Kalendertag, den es gibt: Form JJJJ-MM-TT und ein Datum, das als dasselbe zurückkommt. */
function istKalendertag(wert) {
  if (!istText(wert) || !FORM.ausstelltag.test(wert)) return false;
  const [j, m, t] = wert.split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t));
  return d.getUTCFullYear() === j && d.getUTCMonth() === m - 1 && d.getUTCDate() === t;
}

/* SHA-256 als 64 Hex-Zeichen klein. Text wird als UTF-8 gelesen, Bytes bleiben Bytes. */
async function sha256Hex(eingabe) {
  const bytes = istText(eingabe) ? new TextEncoder().encode(eingabe) : eingabe;
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  let hex = '';
  for (const b of d) hex += b.toString(16).padStart(2, '0');
  return hex;
}

/* Das Konto zu einer Kontaktadresse: Rand entfernt, klein geschrieben, UTF-8, SHA-256, die ersten 24 Hex-Zeichen. */
async function kontoAus(adresse) {
  return (await sha256Hex(String(adresse || '').trim().toLowerCase())).slice(0, 24);
}

/* Die zehn Zeilen der Angaben: Kennung, Art der Einrichtung, Name, Land, Rechtsform, Straße, PLZ, Ort, Steuernummer (`taxId`) oder
   Platzhalter, Rechtsraum oder Platzhalter. Je ein Zeilenvorschub dazwischen, keiner am Ende. Wirft einen FormFehler,
   wenn ein Wert fehlt oder nicht gebunden werden darf. */
function angabenZeilen(datei) {
  verlange(istObjekt(datei) && istObjekt(datei.herausgeberin), 'herausgeberin', 'leer');
  const h = datei.herausgeberin;
  const unbekannt = Object.keys(h).find((feld) => !DETAIL_FIELDS.includes(feld));
  verlange(unbekannt === undefined, 'herausgeberin.' + unbekannt, 'unbekannt');
  const typ = datei.anbieterTyp;
  verlange(istText(typ) && typ.length > 0, 'anbieterTyp', 'leer');
  verlange(typ.length <= ANBIETER_TYP_HOECHSTLAENGE && FORM.anbieterTyp.test(typ), 'anbieterTyp', 'form');
  const zeilen = [ANGABEN_KENNUNG, typ];
  for (const feld of ['name', 'land', 'rechtsform', 'strasse', 'plz', 'ort']) {
    const grund = gebundenerTextGrund(h[feld]);
    verlange(grund === null, 'herausgeberin.' + feld, grund);
    const [mindestens, hoechstens] = LAENGEN[feld];
    const laenge = Array.from(h[feld]).length;
    verlange(laenge >= mindestens && laenge <= hoechstens, 'herausgeberin.' + feld, 'laenge');
    zeilen.push(h[feld]);
  }
  if (h.taxId === undefined) zeilen.push(NO_TAX_ID);
  else { verlange(istText(h.taxId) && FORM.taxId.test(h.taxId), 'herausgeberin.taxId', 'form'); zeilen.push(h.taxId); }
  if (h.rechtsraum === undefined) zeilen.push(NO_JURISDICTION);
  else { verlange(istText(h.rechtsraum) && FORM.rechtsraum.test(h.rechtsraum), 'herausgeberin.rechtsraum', 'form'); zeilen.push(h.rechtsraum); }
  return zeilen.join('\n');
}

/* Die sieben Zeilen des Besitznachweises: Kennung, Antragsnummer, Fingerabdruck des Schlüssels, Fingerabdruck der
   Angaben, Konto, Ausstelltag, und bei einer Vorlage der SHA-256 der Vorlage, bei einem Zertifikats-Antrag der
   Platzhalter. Je ein Zeilenvorschub dazwischen, keiner am Ende. Die siebte Zeile hängt an der Art: Ein
   Zertifikats-Antrag mit einem Abdruck und ein Vorlagen-Antrag ohne ihn werden abgewiesen. */
function nachweisZeilen(e) {
  verlange(istObjekt(e), 'eingabe', 'leer');
  verlange(istText(e.antragId) && FORM.antragId.test(e.antragId), 'antragId', 'form');
  verlange(istText(e.schluesselFingerabdruck) && FORM.schluesselFingerabdruck.test(e.schluesselFingerabdruck), 'schluesselFingerabdruck', 'form');
  verlange(istText(e.angabenFingerabdruck) && FORM.sha256.test(e.angabenFingerabdruck), 'angabenFingerabdruck', 'form');
  verlange(istText(e.konto) && FORM.konto.test(e.konto), 'konto', 'form');
  verlange(istKalendertag(e.ausstelltag), 'ausstelltag', 'form');
  let letzte;
  if (e.art === 'zertifikat') {
    verlange(e.vorlageSha256 === undefined, 'vorlageSha256', 'art');
    letzte = OHNE_VORLAGE;
  } else if (e.art === 'vorlage') {
    verlange(istText(e.vorlageSha256) && FORM.sha256.test(e.vorlageSha256), 'vorlageSha256', 'form');
    letzte = e.vorlageSha256;
  } else {
    throw new FormFehler('art', 'form');
  }
  return [NACHWEIS_KENNUNG, e.antragId, e.schluesselFingerabdruck, e.angabenFingerabdruck, e.konto, e.ausstelltag, letzte].join('\n');
}
// ==HERAUSGEBER_FORM:END==

module.exports = {
  ANGABEN_KENNUNG, NACHWEIS_KENNUNG, OHNE_VORLAGE, NO_TAX_ID, NO_JURISDICTION, DETAIL_FIELDS,
  TEXT_GRUENDE, FORM, ANBIETER_TYP_HOECHSTLAENGE, LAENGEN,
  FormFehler, gebundenerTextGrund, istKalendertag, sha256Hex, kontoAus, angabenZeilen, nachweisZeilen,
};
