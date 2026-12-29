const ANTWORT_JWS_ALGS = Object.freeze(['Ed25519', 'EdDSA']);
// Ansprüche der Signatur, die nicht zum Datensatz gehören; alles andere der Nutzlast ist der Datensatz wie bisher.
const ANTWORT_JWS_ANSPRUECHE = Object.freeze(['iat', 'aud', 'anfrageAbdruck']);

function _antwortSignaturFehler(textSchluessel, kurz) {
  const e = new Error('antwort-signatur-' + kurz);
  e.antwortTextSchluessel = textSchluessel;
  return e;
}
/* `cty` ist nach RFC 7515 §4.1.10 ohne Groß-/Kleinschreibung zu vergleichen. */
function antwortJweTraegtJws(kopf) {
  return !!(kopf && typeof kopf.cty === 'string' && kopf.cty.toLowerCase() === 'jwt');
}
async function antwortSignaturPruefen(jws, erwartet, opts) {
  const e = erwartet || {};
  const teile = typeof jws === 'string' ? jws.trim().split('.') : [];
  if (teile.length !== 3) throw _antwortSignaturFehler('antwortSignaturUnlesbar', 'form');
  let kopf;
  try { kopf = JSON.parse(_jwsB64uToString(teile[0])); } catch (x) { throw _antwortSignaturFehler('antwortSignaturUnlesbar', 'kopf'); }
  if (!kopf || typeof kopf !== 'object' || Array.isArray(kopf)) throw _antwortSignaturFehler('antwortSignaturUnlesbar', 'kopf');
  if (typeof kopf.typ !== 'string' || kopf.typ.toLowerCase() !== ANTWORT_JWS_TYP) throw _antwortSignaturFehler('antwortSignaturArt', 'typ');
  if (kopf.crit !== undefined) throw _antwortSignaturFehler('antwortSignaturVerfahren', 'crit');
  if (!ANTWORT_JWS_ALGS.includes(kopf.alg)) throw _antwortSignaturFehler('antwortSignaturVerfahren', 'alg');
  const j = kopf.jwk;
  if (!j || typeof j !== 'object' || j.kty !== 'OKP' || j.crv !== 'Ed25519' || j.d !== undefined
      || typeof j.x !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(j.x)) throw _antwortSignaturFehler('antwortSignaturVerfahren', 'schluessel');
  const oeffentlich = { kty: 'OKP', crv: 'Ed25519', x: j.x };
  const abdruck = await _jwkThumbprint(oeffentlich);
  if (kopf.kid !== undefined && kopf.kid !== abdruck) throw _antwortSignaturFehler('antwortSignaturUngueltig', 'kid');
  let key;
  try { key = await _jwsImportVerifyKey(oeffentlich); } catch (x) { throw _antwortSignaturFehler('antwortSignaturVerfahren', 'import'); }
  const r = await _verifyJWS(teile.join('.'), key, opts);
  if (!r.gueltig) {
    if (r.abgelaufen || r.vorGueltigkeit) throw _antwortSignaturFehler('antwortSignaturZeit', 'zeit');
    throw _antwortSignaturFehler('antwortSignaturUngueltig', 'signatur');
  }
  const n = r.nutzlast;
  if (!n || typeof n !== 'object' || Array.isArray(n)) throw _antwortSignaturFehler('antwortSignaturUnlesbar', 'nutzlast');
  if (typeof n.iat !== 'number' || !isFinite(n.iat) || n.iat <= 0) throw _antwortSignaturFehler('antwortSignaturUnvollstaendig', 'iat');
  if (typeof n.aud !== 'string' || !n.aud) throw _antwortSignaturFehler('antwortSignaturUnvollstaendig', 'aud');
  // Vergleichswert allein aus der entschlüsselnden Identität (e.anbieterId); ohne sie kein Abgleich, nur die Sachangabe.
  const eigene = typeof e.anbieterId === 'string' && e.anbieterId.trim()
    ? [stellenKennung({ ausZertifikat: true, art: 'anbieter', kennung: e.anbieterId }), stellenKennung({ ausZertifikat: false, kennung: e.anbieterId })]
    : null;
  if (eigene && !eigene.includes(n.aud)) throw _antwortSignaturFehler('antwortSignaturFremdeStelle', 'aud');
  const a = (n.anfrage && typeof n.anfrage === 'object' && !Array.isArray(n.anfrage)) ? n.anfrage : null;
  if (!a || typeof a.vorgang !== 'string' || !a.vorgang) throw _antwortSignaturFehler('antwortSignaturUnvollstaendig', 'vorgang');
  /* `e.vorgang` kommt aus der Anfrage, die die Schlüsseldatei trägt (seit V3b: ein Schlüssel dient genau einer Anfrage). GRENZE
     (U2-ADR-501) nur noch ohne eine solche Anfrage (Einmalpasswort, ältere Schlüsseldatei): dann aus dem geschützten JWE-Kopf. Der
     gehört zur selben Nachricht und fängt eine Hülle, die zu einer anderen Anfrage gehört, nicht eine bewußt umetikettierte. */
  /* Neue Form (U2-ADR-520 Nr. 3): der Kopf trägt statt des Aktenzeichens eine zufällige `kennung`, die auch als `anfrage.kennung` in
     der Nutzlast steht. Ohne gebundene Anfrage wird dann die Kennung verglichen; mit gebundener Anfrage weiter der Vorgang. */
  if (e.kennung !== undefined) {
    if (typeof a.kennung !== 'string' || !a.kennung || a.kennung !== String(e.kennung)) throw _antwortSignaturFehler('antwortSignaturFremderVorgang', 'kennung');
  } else if (a.vorgang !== String(e.vorgang || '')) throw _antwortSignaturFehler('antwortSignaturFremderVorgang', 'vorgang');
  if (n.anfrageAbdruck !== undefined && typeof n.anfrageAbdruck !== 'string') throw _antwortSignaturFehler('antwortSignaturUnvollstaendig', 'abdruck');
  const datensatz = {};
  for (const k of Object.keys(n)) if (!ANTWORT_JWS_ANSPRUECHE.includes(k)) datensatz[k] = n[k];
  const audTeile = stellenKennungTeile(n.aud);
  return {
    datensatz,
    // stelle: der lesbare Teil von aud (zum Anzeigen); aud: die ganze Kennung (Gedächtnis je Stelle).
    // ausZertifikat: Domäne von aud (true signiert:, false unsigniert:, null keine lesbare Kennung) — nur für den Sachsatz.
    signatur: { stelle: audTeile ? audTeile.kennung : n.aud, aud: n.aud, ausZertifikat: audTeile ? audTeile.ausZertifikat : null, abgeglichen: !!eigene, abdruck, abdruckKurz: _jwsB64uFromBytes(_jwsB64uToBytes(abdruck).slice(0, 8)),
      signiertAm: new Date(n.iat * 1000).toISOString() },
  };
}
/* Was ohne gebundene Anfrage verglichen wird, aus dem geschützten JWE-Kopf derselben Nachricht (GRENZE U2-ADR-501): in der neuen
   Form die zufällige `kennung`, in der Form älterer Kerne der `vorgang`. Nie `anbieter`. */
function _antwortErwartetAusKopf(kopf) {
  const k = kopf || {};
  return (typeof k.kennung === 'string' && k.kennung) ? { anbieterId: '', kennung: k.kennung } : { anbieterId: '', vorgang: String(k.vorgang || '') };
}
/* ══ ENDE ANTWORT-SIGNATUR-BLOCK ══ */
const _antwortSchluesselGesehen = new Map();
/* Der Satz für die Person zu einem Fehlschlag beim Öffnen: ein Grund der Signatur, sonst der bisherige Satz. Nie ein Code. */
function antwortOeffnenFehlerText(err) {
  const k = err && err.antwortTextSchluessel;
  return (k && typeof STRINGS[k] === 'string') ? STRINGS[k] : STRINGS.antwortFalsch;
}
/* Schlüsselkontinuität je Stelle (Punkt 1): nur im Speicher dieser geöffneten Lese-App. */
function antwortSchluesselVermerken(stelle, abdruck, jetzt) {
  const k = String(stelle) + '\n' + String(abdruck);
  const vorher = _antwortSchluesselGesehen.get(k);
  if (vorher) return { neu: false, zuerstAm: vorher };
  const am = (jetzt ? new Date(jetzt) : new Date()).toISOString();
  _antwortSchluesselGesehen.set(k, am);
  return { neu: true, zuerstAm: am };
}
/* ══ ANFRAGE-ABDRUCK-BLOCK (U2-ADR-501, Wagen V3b) — in vivodepot-studio.html und vivodepot-lesen.html zeichengleich ══
   Der Abdruck der Anfrage, die eine Empfangs-Schlüsseldatei trägt: SHA-256 über die UTF-8-Bytes des Anfragetexts, genau wie er in
   der Datei steht, base64url ohne Auffüllung. Das Studio schreibt ihn ins verschlüsselte JWK, die Lese-App rechnet ihn nach. */
async function empfangAnfrageAbdruck(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))));
  return _jwsB64uFromBytes(h);
}
/* ══ ENDE ANFRAGE-ABDRUCK-BLOCK ══ */
/* DIE BINDUNG DER SCHLÜSSELDATEI AN IHRE ANFRAGE (U2-ADR-501, Wagen V3b). Seit V3b trägt eine Empfangs-Schlüsseldatei aus dem Studio
   die Anfrage, für die ihr Paar entstand: ungeschützt als Text (`anfrage`) und mit ihrem Abdruck im verschlüsselten JWK
   (`anfrageAbdruck`). Die Kette, in dieser Reihenfolge; jeder Bruch ist eine Abweisung mit Satz, und dann wird nichts gezeigt:
     1. Abdruck: der Abdruck des Texts ist der im JWK (das JWK ist mit dem Passwort geschützt, der Text nicht).
     2. Schlüssel: der öffentliche Teil des JWK ist der Empfangsschlüssel, den die Anfrage nennt (`antwort.publicKeyJwk`).
     3. Stelle: Zertifikat und Anfrage-Signatur geprüft wie im Kern (anfrageSignaturPruefen), zum Tag `gestelltAm` der signierten
        Anfrage. Dann ist `anbieterId` aus dem SIGNIERTEN Zertifikat die Kennung, gegen die `aud` gehalten wird.
   Ohne Zertifikat (oder wenn es nicht trägt) ist die Stelle nicht gebunden: kein Abgleich von `aud`, wie vorher. Der Vorgang kommt
   aber in jedem Fall aus der Anfrage, nicht mehr aus dem JWE-Kopf (das schließt die Grenze aus V3).
   TAGESREGEL (Wort der Gegenlesung 15.10.2026): Das Zertifikat trägt, wenn es zu irgendeinem Zeitpunkt des Tages `gestelltAm` (UTC)
   gültig war, also notBefore ≤ Tagesende und notAfter ≥ Tagesanfang. GRENZE: den Tag setzt die Stelle selbst; mit einem abgelaufenen
   oder zurückgezogenen Schlüssel kann sie zurückdatieren, offline gibt es keinen vertrauenswürdigen Zeitstempel. Ein Widerruf
   (Sperrliste, Anker) schlägt jedes Datum.
   Eine Schlüsseldatei ohne Anfrage (älter als V3b) öffnet wie bisher: `null`. Probe: tests/lese-app-schluessel-anfrage-bindung.test.js. */
const _TAG_MS = 24 * 60 * 60 * 1000;
async function _anfrageZertifikatZumTag(zertifikat, tag, opts) {
  if (typeof tag !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) return null;
  const anfang = Date.parse(tag + 'T00:00:00.000Z');
  if (isNaN(anfang)) return null;
  const ende = anfang + _TAG_MS - 1;
  // Die Tagesregel prüft an errechneten Rändern, nicht an der Uhr: ohne Versatz (_verifyJWS, opts.ohneVersatz).
  const mit = (t) => Object.assign({}, opts || {}, { jetzt: new Date(t).toISOString(), ohneVersatz: true });
  const amAnfang = await verifiziereProviderCredential(zertifikat, mit(anfang));
  if (amAnfang && amAnfang.gueltig) return { cert: amAnfang, jetzt: mit(anfang) };
  if (!amAnfang || !amAnfang.vorGueltigkeit) return null;
  const amEnde = await verifiziereProviderCredential(zertifikat, mit(ende));
  if (amEnde && amEnde.gueltig) return { cert: amEnde, jetzt: mit(ende) };
  /* Ganz innerhalb des Tages gültig (am Anfang noch nicht, am Ende nicht mehr): noch einmal voll geprüft, zum Beginn der Gültigkeit
     aus dem Zertifikat — so laufen Anker, Sperrliste und Ankerfrist auch in diesem Fall, statt ein „abgelaufen“ umzudeuten. */
  const n = (amEnde && amEnde.abgelaufen && amEnde.nutzlast) || null;
  const beginn = CREDENTIAL_TIME.startOfCheck(n);
  if (!isNaN(beginn) && beginn >= anfang && beginn <= ende) {
    const amBeginn = await verifiziereProviderCredential(zertifikat, mit(beginn));
    if (amBeginn && amBeginn.gueltig) return { cert: amBeginn, jetzt: mit(beginn) };
  }
  return null;
}
async function schluesselAnfrageBindung(schluessel, opts) {
  const s = schluessel || {};
  const jwk = s.privateJwk;
  const hatText = typeof s.anfrageText === 'string';
  const hatAbdruck = !!(jwk && typeof jwk === 'object' && jwk.anfrageAbdruck !== undefined);
  if (!hatText && !hatAbdruck) return null;
  if (!hatText || !hatAbdruck || typeof jwk.anfrageAbdruck !== 'string') throw _antwortSignaturFehler('antwortSchluesselAnfrageBruch', 'teil');
  if (await empfangAnfrageAbdruck(s.anfrageText) !== jwk.anfrageAbdruck) throw _antwortSignaturFehler('antwortSchluesselAnfrageBruch', 'abdruck');
  let u;
  try { u = JSON.parse(s.anfrageText); } catch (x) { throw _antwortSignaturFehler('antwortSchluesselAnfrageBruch', 'text'); }
  const a = (u && typeof u === 'object' && u.anfrage && typeof u.anfrage === 'object') ? u.anfrage : null;
  const pk = a && a.antwort && a.antwort.publicKeyJwk;
  if (!pk || pk.kty !== 'EC' || pk.crv !== jwk.crv || pk.x !== jwk.x || pk.y !== jwk.y) throw _antwortSignaturFehler('antwortSchluesselAnfrageBruch', 'schluessel');
  if (typeof a.vorgang !== 'string' || !a.vorgang) throw _antwortSignaturFehler('antwortSchluesselAnfrageBruch', 'vorgang');
  let anbieterId = '';
  if (u.zertifikat && u.anfrageJws) {
    const zert = await _anfrageZertifikatZumTag(String(u.zertifikat), a.gestelltAm, opts);
    if (zert) {
      let tv = null;
      try { tv = await _verifiziereTemplateSignatur(zert.cert.nutzlast, String(u.anfrageJws), zert.jetzt); } catch (x) { tv = null; }
      // Die LESBARE Anfrage muss die SIGNIERTE sein (wie im Kern); die Kennung kommt aus dem signierten Zertifikat.
      if (tv && tv.gueltig && _kanonischJSON(tv.nutzlast) === _kanonischJSON(a) && tv.anbieter && typeof tv.anbieter.anbieterId === 'string') {
        anbieterId = tv.anbieter.anbieterId;
      }
    }
  }
  return { vorgang: a.vorgang, gestelltAm: typeof a.gestelltAm === 'string' ? a.gestelltAm : '', anbieterId: anbieterId };
}
/* DER EINE WEG vom Umschlag zum Datensatz: öffnen, bei `cty` `JWT` die Signatur prüfen, sonst wie bisher. Liefert den Datensatz und
   den Signaturstand für das Blatt (`zustand` 'signatur' oder 'ohne'). Eine Antwort ohne Signatur bleibt lesbar (Übergang, ohne Frist;
   wie lange, ist im ADR offen). */
async function antwortOeffnenMitSignatur(umschlag, schluessel, opts) {
  if (umschlag && umschlag.jwe) {
    // Die Bindung der Schlüsseldatei an ihre Anfrage zuerst: eine Datei, deren Teile nicht zusammenpassen, öffnet nichts.
    const bindung = await schluesselAnfrageBindung(schluessel, opts);
    const offen = await antwortJweOeffnen(umschlag.jwe, schluessel);
    if (!antwortJweTraegtJws(offen.kopf)) {
      /* Unsigniert, weil der Browser der Person kein Ed25519 kann (U2-ADR-501 Punkt 30): der Kern kennzeichnet das im verschlüsselten
         Teil. Das Kennzeichen gehört nicht zum Datensatz und wird hier abgenommen; das Blatt sagt es als Sachsatz. */
      const ds = JSON.parse(offen.klartext);
      if (ds && typeof ds === 'object' && ds.unsigniert === 'browser') {
        delete ds.unsigniert;
        return { datensatz: ds, signatur: { zustand: 'ohne-browser' } };
      }
      return { datensatz: ds, signatur: { zustand: 'ohne' } };
    }
    /* `aud` wird NUR gegen eine GEBUNDENE Kennung gehalten (Gegenlesung 15.10.2026): die `anbieterId` aus dem signierten Zertifikat
       der Anfrage, die die Schlüsseldatei trägt (schluesselAnfrageBindung, Kette Anker → Anbieter-Zertifikat → signierte Anfrage →
       Schlüssel). Ein Feld `anbieterId` im JWK wird nie gelesen — wer es findet, hat es von Hand gesetzt. Ohne gebundene Kennung
       (Einmalpasswort, Schlüsseldatei ohne Anfrage, Anfrage ohne Zertifikat) kein Abgleich, nur die Sachangabe „Signiert für ‹aud›“.
       Der Vorgang kommt aus der Anfrage, wo die Schlüsseldatei eine trägt; sonst aus dem geschützten JWE-Kopf (benannte Grenze).
       Nie ein Rückgriff auf offen.kopf.anbieter. */
    const erwartet = bindung
      ? { anbieterId: bindung.anbieterId, vorgang: bindung.vorgang }
      : _antwortErwartetAusKopf(offen.kopf);
    const erg = await antwortSignaturPruefen(offen.klartext, erwartet, opts);
    const gesehen = antwortSchluesselVermerken(erg.signatur.aud, erg.signatur.abdruck, opts && opts.jetzt);
    return { datensatz: erg.datensatz, signatur: Object.assign({ zustand: 'signatur' }, erg.signatur, gesehen) };
  }
  return { datensatz: await _antwortOeffnenJeFassung(umschlag, schluessel), signatur: { zustand: 'ohne' } };
}
/* Die Zeile auf dem Blatt: Sachangaben, kein Warnstil (Klasse `hint`), nie „geprüft“. */
function antwortSignaturHTML(sig) {
  if (!sig) return '';
  if (sig.zustand === 'ohne-browser') {
    return '<p class="hint antwort-signatur vd-hinweis" id="antwort-signatur" data-signatur="ohne-browser">' + escapeHTML(STRINGS.antwortUnsigniertBrowser) + '</p>';
  }
  if (sig.zustand !== 'signatur') {
    return '<p class="hint antwort-signatur vd-hinweis" id="antwort-signatur" data-signatur="ohne">' + escapeHTML(STRINGS.antwortOhneSignatur) + '</p>';
  }
  const zeile = sig.neu
    ? STRINGS.antwortSignaturZeileNeu.replace('{abdruck}', sig.abdruckKurz || '')
    : STRINGS.antwortSignaturZeileBekannt.replace('{abdruck}', sig.abdruckKurz || '').replace('{datum}', datumKurz(sig.zuerstAm) || '—');
  return '<p class="hint antwort-signatur vd-hinweis" id="antwort-signatur" data-signatur="' + (sig.neu ? 'neuer-schluessel' : 'bekannter-schluessel') + '">'
    + escapeHTML(zeile) + '</p>'
    + '<p class="hint vd-hinweis" id="antwort-signatur-sachsatz" data-abgleich="' + (sig.abgeglichen ? 'eigene-stelle' : 'ohne') + '">' + escapeHTML(STRINGS.antwortSignaturSachsatz.replace('{stelle}', sig.stelle || '—')) + '</p>'
    + (sig.ausZertifikat === false ? '<p class="hint vd-hinweis" id="antwort-signatur-ohne-zertifikat">' + escapeHTML(STRINGS.antwortSignaturOhneZertifikat) + '</p>' : '');
}
/* ══ ENDE SIGNIERTE ANTWORT LESEN ══ */

/* ══ ZUG 3 — WAS DIE LESE-APP ZEIGT, UND NICHT MEHR ═══════════════════════════════════════
   Entschieden: die Lese-App liest und zeigt an. `antwortAnzeigeModell` ist die EINE Stelle,
   die entscheidet, was auf dem Blatt steht — und ein Wächter hält sie an ihrer Zusage fest
   (`tools/lese-antwort-reichweite-pruefen.js`).

   MEHR ZU ZEIGEN wäre eine Erfindung: es gibt kein Depot hinter dieser Datei, nur den
   Datensatz, den die Bürgerin herausgegeben hat. WENIGER zu zeigen wäre die teurere Hälfte:
   `fehlend`, `unbekannt` und `vollstaendig` sind die Aussagen, mit denen der Datensatz sich
   selbst als Teilantwort zu erkennen gibt. Wer sie wegliesse, machte aus fünf von neun
   Angaben eine vollständige Auskunft — genau der Fehlschlag, gegen den Auftrag 7 gebaut hat. */
/* Die Beschriftung beim Empfänger: je Kennung der Textschlüssel, aus der Zeile `answer` der Format-Angaben (`fieldTexts`), derselben, die der
   Freigabe-Dialog der App liest. Fehlt eine Kennung dort, gilt die Beschriftung aus dem Datensatz (26.09.2026). */
function antwortBeschriftung(kennung) { return STRINGS[_eigenerWert(formatAngaben('answer').fieldTexts || {}, kennung)] || null; }
/* Der Wert beim Empfänger, wo „ja“ eine doppelte Verneinung wäre: „Notvertretung … abgelehnt: ja“ las sich im Kalt-Lesetest
   (26.09.2026) falsch herum. Je Kennung und Rohwert ein Textschlüssel (`valueTexts`); ein anderer Rohwert bleibt, wie er ist. */
function antwortWertText(kennung, roh) { return STRINGS[_eigenerWert(_eigenerWert(formatAngaben('answer').valueTexts || {}, kennung) || {}, roh)] || null; }
/* Die Felder einer verwiesenen Person, die eine Anfrage ausdrücklich verlangt hat, in der Reihenfolge der Anzeige (Name im
   Block `personen` der Antwort → Textschlüssel). Steht ein Name nicht hier, zeigt die Lese-App ihn nicht. Es sind die anfragbaren Felder
   aus dem Modul `bereich-ablauf` (personEntries.requestable) ohne den Namen, der darüber steht, und nach dem letzten Teil der Anschrift
   die bisherige Zeile (`anschrift`), die der Kern an ihrer Stelle schreibt. */
const ANTWORT_PERSON_FELDER = Object.freeze((() => {
  const parts = Object.values(_BEREICH_ABLAUF_LESEN.addressFields || {}).map(_recordNameOf);
  const names = (_PERSON_ENTRIES_LESEN.requestable || []).filter((n) => n !== 'name'), last = names.map((n) => parts.includes(n)).lastIndexOf(true);
  return last < 0 ? names : names.slice(0, last + 1).concat('anschrift', names.slice(last + 1));
})());
// Die Datumsfelder darunter: gezeigt über die Formatstelle mit den Regeln der Antwort (antwortDatumText), wie ein Feld mit typ 'datum'.
const ANTWORT_PERSON_DATUM = Object.freeze((_PERSON_ENTRIES_LESEN.formFields || []).filter((f) => f.typ === 'datum').map((f) => _recordNameOf(f.id)));
/* Die Regeln der Datei (02.12.2026): eine Antwort oder ein Anlass trägt die Sprache und die Schreibregeln seines Depots (`textsatz`,
   docs/template-generator/antwort-schema.json). Geprüft wie die Regeln eines Depots (geschlossene Liste, _textsatzRegelnPruefen);
   was durchfällt, gilt nicht. Ohne den Schlüssel null: dann gilt die Regel dieser App, ohne Depot ISO (Entscheid F1). */
function antwortRegeln(ds) {
  const t = ds && ds.textsatz && typeof ds.textsatz === 'object' ? ds.textsatz : null;
  if (!t || !t.regeln || typeof t.regeln !== 'object' || Array.isArray(t.regeln)) return null;
  const geprueft = _textsatzRegelnPruefen(t.regeln, []);
  return Object.keys(geprueft).length ? Object.assign({}, TEXTSATZ_REGELN_EINGEBAUT, geprueft) : null;
}
/* Ein Datum der Antwort als Text: mit den Regeln der Datei, sonst über die Formatstelle der App. Nicht deutbar → wie es steht. */
function antwortDatumText(regeln, iso) {
  const roh = String(iso == null ? '' : iso);
  if (!regeln) return _datumDeutsch(roh);
  const t = datumAnzeigen(roh, { regeln });
  return t == null ? roh : t;
}
const _antwortVerweise = (v, aus) => {
  if (Array.isArray(v)) { for (const x of v) _antwortVerweise(x, aus); return aus; }
  if (v && typeof v === 'object') {
    if (typeof v.ref === 'string' && !aus.includes(v.ref)) aus.push(v.ref);
    for (const x of Object.values(v)) _antwortVerweise(x, aus);
  }
  return aus;
};
/* Je Person, auf die ein Feld verweist und für die die Antwort weitere Felder trägt: ihr Name, die Felder mit Wert und die
   fehlenden (`fehlend` im Block `personen`). Ohne weitere Felder bleibt es beim Namen im Wert des Feldes. */
function antwortPersonenZuFeld(f, personen, regeln) {
  const aus = [];
  for (const ref of _antwortVerweise(f && f.roh, [])) {
    const p = personen.find((x) => x && x.ref === ref);
    if (!p) continue;
    const fehlend = (Array.isArray(p.fehlend) ? p.fehlend : []).map((k) => String(k).split('/').pop());
    const weitere = ANTWORT_PERSON_FELDER.filter((n) => !['last', 'first'].map(recordPersonName).includes(n) && p[n] != null);
    if (!weitere.length && !fehlend.length) continue;
    const felder = [];
    for (const n of ANTWORT_PERSON_FELDER) {
      const label = STRINGS['antwortPerson_' + n] || n;
      if (fehlend.includes(n)) { felder.push({ label, fehlt: true }); continue; }
      if (p[n] == null) continue;
      const wert = p[n] === true ? STRINGS.antwortPersonJa : p[n] === false ? STRINGS.antwortPersonNein
        : ANTWORT_PERSON_DATUM.includes(n) ? antwortDatumText(regeln, String(p[n])) : String(p[n]);
      felder.push({ label, wert });
    }
    aus.push({ name: String(p.name || ['first', 'last'].map((m) => p[recordPersonName(m)]).filter(Boolean).join(' ') || ''), felder });
  }
  return aus;
}
/* Woher eine Angabe der Antwort stammt (Befund ANTWORT-VERIFIZIERT-SELBSTAUSKUNFT, 05.10.2026). Die Antwort ist an die
   Institution verschlüsselt, aber nicht signiert: wer den öffentlichen Schlüssel der Anfrage hat, kann eine Antwort mit jedem
   `herkunft.verifiziert` bauen. Das Feld ist Selbstauskunft der Datei und macht nichts „geprüft“ — gleich ob `true`, „ja“ oder
   fehlend. „Geprüft“ steht erst, wenn die Antwort einen Nachweis mitbringt, den die Lese-App selbst nachprüft (U2-ADR-437: der
   Platz dafür); bis dahin ist jede Angabe und der Absender „von der Person angegeben“.
   Probe: tests/lese-app-antwort-herkunft.test.js; Klasse: tests/vertrauen-nie-aus-selbstauskunft.test.js. */
function antwortAngabeHerkunft() {
  return 'eingetragen';
}
function antwortAnzeigeModell(datensatz, umschlag) {
  const ds = (datensatz && typeof datensatz === 'object') ? datensatz : {};
  const a = (ds.anfrage && typeof ds.anfrage === 'object') ? ds.anfrage : {};
  const u = umschlag || {};
  const felder = Array.isArray(ds.felder) ? ds.felder : [];
  const fehlend = Array.isArray(ds.fehlend) ? ds.fehlend : [];
  const unbekannt = Array.isArray(ds.unbekannt) ? ds.unbekannt : [];
  const personen = Array.isArray(ds.personen) ? ds.personen : [];
  const regeln = antwortRegeln(ds);
  // Die Beschriftung beim Empfänger (antwortBeschriftung), sonst die aus dem Datensatz.
  const beschriftung = (f) => {
    const eigen = f && typeof f.kennung === 'string' ? antwortBeschriftung(f.kennung) : null;
    return String(eigen || (f && (f.label || f.kennung)) || '');
  };
  // Wessen Angaben das sind — nur, was die Antwort selbst trägt; fehlt der Name, sagt der Kopf nichts darüber.
  const wert = (k) => { const f = felder.find((x) => x && x.kennung === k); return f && f.wert != null ? String(f.wert).trim() : ''; };
  const personId = (meaning) => _VORSORGE_ORTE_LESEN.person + '.' + _PERSON_FIELDS_LESEN[meaning];
  const name = [wert(personId('first')), wert(personId('last'))].filter(Boolean).join(' ');
  /* Ein Datum zeigt die Lese-App hier wie überall: über die eine Formatstelle _datumDeutsch, gewählt nach der Felddefinition
     (typ 'datum'), nicht nach der Form des Werts. Nur die Anzeige; der Datensatz bleibt zeichengleich. */
  const anzeige = (kennung, roh) => {
    const k = String(kennung || '');
    const i = k.indexOf('.');
    const def = i > 0 ? _feldDefLesen(k.slice(0, i), k.slice(i + 1)) : null;
    return (def && def.typ === 'datum' && roh) ? antwortDatumText(regeln, roh) : roh;
  };
  /* Wer antwortet (U2-ADR-437) — aus dem Datensatz, wie alles hier. Eine Antwort ohne das Feld (vor v807, oder eine
     Fassung, die es wegläßt) bleibt lesbar; der Kopf sagt dann, dass der Absender nicht angegeben ist. Eine unbekannte
     Rolle wird nicht übersetzt, sondern weggelassen. Der Absender ist eine Angabe wie jede andere (antwortAngabeHerkunft). */
  const ab = (ds.absender && typeof ds.absender === 'object') ? ds.absender : null;
  const text = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  const absender = (ab && text(ab.name)) ? {
    name: text(ab.name),
    rolle: ['selbst', 'bevollmaechtigt', 'teil', 'kreis'].includes(ab.rolle) ? ab.rolle : null,
    fuer: text(ab.fuer) || null,
    herkunft: antwortAngabeHerkunft(),
  } : null;
  return {
    titel: STRINGS.antwortTitel,
    regeln,
    person: name ? { name, geboren: anzeige(personId('born'), wert(personId('born'))) } : null,
    absender,
    von: String(a.von || ''),
    zweck: String(a.zweck || ''),
    grundlage: String(a.grundlage || ''),
    vorgang: String(a.vorgang || u.vorgang || ''),
    verfahren: String(u.verfahren || ''),
    erstelltAm: String(ds.erstelltAm || u.erstelltAm || ''),
    felder: felder.map((f) => ({
      kennung: String(f.kennung || ''),
      label: beschriftung(f),
      wert: (() => {
        const roh = String(f.wert == null ? '' : f.wert);
        return antwortWertText(f.kennung, roh) || anzeige(f.kennung, roh);
      })(),
      zweck: String(f.zweck || ''),
      herkunft: antwortAngabeHerkunft(),
      gueltigBis: f.gueltigBis || null,
      personen: antwortPersonenZuFeld(f, personen, regeln),
    })),
    fehlend: fehlend.map((f) => ({ label: beschriftung(f), pflicht: f.pflicht !== false })),
    unbekannt: unbekannt.map((f) => String(f.kennung || '')),
    zurueckgehalten: (ds.zurueckgehalten && Number(ds.zurueckgehalten.sensibel)) || 0,
    vollstaendig: ds.vollstaendig === true,
    /* U2-ADR-258: die Herkunft kommt AUS DEM DATENSATZ, nicht aus einem hier geöffneten Depot —
       der Empfänger hat keines. Fehlt der Schlüssel (altes Dokument, oder eine geforkte Fassung,
       die ihn wegläßt), bleibt er `null`; `modulHerkunftSatz` sagt dann ausdrücklich, dass keine
       Angabe vorliegt und das Dokument als ungeprüft gilt. `modulHerkunftGiltAlsGeprueft` gibt
       für `null` `false` — Schweigen zählt nie als geprüft. */
    modulHerkunft: (ds.modulHerkunft && typeof ds.modulHerkunft === 'object') ? ds.modulHerkunft : null,
    herkunftGeprueft: modulHerkunftGiltAlsGeprueft(ds.modulHerkunft),
    // U2-ADR-259 — derselbe Weg wie modulHerkunft direkt darüber: aus dem DATENSATZ, nicht
    // aus einem hier geöffneten Depot. Fehlt der Schlüssel, bleibt er null; moduleStandSatz
    // sagt dann ausdrücklich, dass keine Angabe vorliegt.
    moduleStand: (ds.moduleStand && typeof ds.moduleStand === 'object') ? ds.moduleStand : null,
  };
}

function erkenneFormat(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 'unbekannt';
  // Übergabe-Datei eines Teil-Depots bis v969: die Hülle um den Umschlag (wird nur noch gelesen; seit S8 ist sie eine Depot-Datei)
  if (obj.dateiTyp === 'vivodepot-blackbox-export' && obj.umschlag && typeof obj.umschlag === 'object') {
    return 'blackbox';
  }
  /* Verschlüsseltes Vollexport-Depot. ZWEI FORMEN, seit A345 (19.08.2026):
     v3 trägt EIN Chiffrat (`iv`/`ct`), v4 trägt viele Feld-Einheiten und die
     Umschlagstabelle. Der Rumpf ist bei beiden derselbe.

     WARUM DAS HIER STAND UND FEHLTE: die Erkennung fragte nach `iv`/`ct`. Eine
     zerfallene Datei fiel damit auf `unbekannt` — die Lese-App zeigte gar kein
     Passwortfeld, und die Bürgerin bekam „unbekanntes Format" für ihr eigenes,
     völlig intaktes Depot. Gefunden hat es das Konformitäts-Gate über die
     Lese-App (axe-Lauf, 19.08.2026), nicht eine Vermutung.

     Unterschieden wird an der STRUKTUR, nicht an der Versionsnummer — derselbe
     Grund wie in `istGueltigerUmschlag` des Kerns: eine Datei, die beides oder
     keines trägt, ist kaputt, egal was in `kryptoVersion` steht. */
  if (typeof obj.depotUUID === 'string' && obj.pbkdf2 && typeof obj.pbkdf2 === 'object'
      && typeof obj.depotSalt === 'string') {
    const istV3 = typeof obj.iv === 'string' && typeof obj.ct === 'string';
    const istV4 = !!obj.einheiten && typeof obj.einheiten === 'object'
      && Array.isArray(obj.umschlagTabelle) && obj.umschlagTabelle.length > 0;
    // S8 (SUB-SONDERLOCKEN, 30.10.2026): ein Teil-Depot ist eine Depot-Datei mit dem gebundenen Kennzeichen art (nur die Anzeige).
    if (istV3 !== istV4) return obj.art === 'sub' ? 'blackbox' : 'voll';          // genau eine der beiden Formen
  }
  // Unverschlüsselter Klartext-Export (selten)
  if (obj._typ === 'vivodepot-klartext-export' && obj.depot && typeof obj.depot === 'object') {
    return 'klartext';
  }
  // Direktes Depot-Objekt (leeresDepot-Form) im Klartext
  if (typeof obj.schemaVersion === 'number' && obj.sektoren && typeof obj.sektoren === 'object') {
    return 'klartext-roh';
  }
  // U2-ADR-082: QR-Selbstauskunft-Nutzlasten — keine Depot-Datei, unverschlüsselte, bewusst
  // freigegebene Selbstauskunft. `typ`-Diskriminator ist die Erweiterungsstelle (dieselbe
  // Namensfamilie wie dateiTyp/_typ oben) — eine künftige Form braucht nur einen neuen Zweig hier.
  if (obj.v === 1 && obj.typ === 'vivodepot-pdf' && Array.isArray(obj.bereiche)) {
    return 'qr-pdf';
  }
  if (obj.v === 1 && obj.typ === 'vivodepot-bereich' && Array.isArray(obj.felder)) {
    return 'qr-bereich';
  }
  /* Kette, Auftrag 8, Zug 2: DIE ANTWORT AUF EINE ANFRAGE. Bis hierher fiel sie auf
     „unbekannt“ — die Institution bekam für ihre eigene, angeforderte Antwort ein
     Achselzucken. Unterschieden wird an der STRUKTUR (istAntwortUmschlag), nicht an einer
     Versionsnummer allein: eine Datei, die den Rumpf trägt und das Chiffrat nicht, ist
     kaputt, egal was in `v` steht. */
  if (istAntwortUmschlag(obj)) return 'antwort';
  /* Der herausgegebene Datensatz als KLARTEXT-Datei — aus einem Anlass, einer Zusammenstellung
     oder dem Sichern einer geöffneten Antwort. Bis hierher las die Lese-App ihn nur im
     verschlüsselten Antwort-Umschlag; die Datei selbst fiel auf „unbekannt“. Erkannt wird an der
     Format-Kennung: eine spätere Fassung ist ein anderer Vertrag und wird nicht als @1 gezeigt. */
  if (obj.formatKennung === ANLASS_FORMAT_KENNUNG_LESEN && Array.isArray(obj.felder)) return 'anlass';
  return 'unbekannt';
}
const ANLASS_FORMAT_KENNUNG_LESEN = 'vivodepot-anlass@1';

/* ── Versions-Gate (B3, 21.07.2026) ────────────────────────────────────────
   Bis hierher hatte die Lese-App KEINE explizite Versions-Prüfung: ein Nicht-v3-Umschlag lief
   durch ~600k PBKDF2 und scheiterte erst an der AAD/GCM-Authentifizierung — fail-closed, aber
   mit generischer Fehlermeldung und nach voller Ableitungs-Arbeit. Jetzt derselbe Gate wie in
   der Bürger-App: Ablehnung VOR jeder Ableitung, über dieselbe Allowlist-Konstante.
   Der Marker `vivodepotGrund` macht den Fall für den Aufrufer unterscheidbar, ohne Fehlertexte
   zu vergleichen (die catch-Klausel im Passwort-Formular meldete sonst „Passwort falsch"). */
function _versionsGate(umschlag) {
  if (!umschlag || !KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) {
    const e = new Error('krypto-fassung');
    e.vivodepotGrund = 'version';
    throw e;
  }
}

/* ── heuteLokal: BENANNTE KOPIE aus scripts/build-datum-kern.js (wie im Kern) ─────────────────────────────────────
   Der ZERFALL-LESER-BLOCK prüft „gilt bis“ eines Fachs gegen den lokalen Kalendertag. Die Lese-App ist eine Datei ohne
   Bauschritt und kann nichts importieren; eine Probe hält diese Kopie zeichengleich mit dem Kern
   (tests/kalendertag-lokal.test.js). */
function heuteLokal(d = new Date()) {
  return [d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, '0'),
          String(d.getDate()).padStart(2, '0')].join('-');
}

/* ══ ZERFALL-LESER-BLOCK — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Der Leser der Krypto-Generation 4: Anker auf Platz 0, dann jedes Fach eines Empfängerkreises mit seiner eigenen Tür
   (U2-ADR-156 §1c), die Prüfung je Eintrag über das Verzeichnis im Geheimteil, „gilt bis“ je Fach (U2-ADR-452).
   WARUM EIN BLOCK (Befund LESEAPP-FACH-NUR-ANKER, 19.10.2026): Der Kern bekam am 21.08.2026 den Fach-Pfad und die Prüfung
   je Eintrag; die Lese-App behielt ihren eigenen Leser, der nur Platz 0 las und den alten Vergleich „gleich viele
   Umschläge wie Einheiten“ fuhr. Keine Probe hielt die beiden gegeneinander. Wer die Datei der Inhaberin mit dem
   Passwort eines Fachs in der Lese-App öffnete, bekam sie nicht auf, und ein entferntes Paar fiel dort nicht auf
   (LESEAPP-ZERFALL-ALTER-VERGLEICH). Jetzt gibt es den Leser einmal, in beiden Dateien zeichengleich.
   Gehalten von: tests/zerfall-leser-block.test.js (Spiegel, Klasse Kern ↔ Lese-App mit Rot-Beweis).
   Der Block braucht aus seiner Datei: VdCrypto (decryptDepot, aadEinheit, schluesselEntwickeln), base64ToBytes,
   HKDF_KEY_LENGTH_BITS, normalizePassword, depotMasterHkdfKey, deriveDepotKeyV2, heuteLokal. Er hat keine Schreibwege. */
/* Die Rückrichtung. ZWEI DURCHGÄNGE, und der Grund ist nicht Stil: die Reihenfolge der
   Einheiten in der Datei ist nicht zugesichert (sie folgt den Adressen, also dem HMAC). Käme
   `identity.givenName` vor der Bereichsliste, legte der erste Durchgang den Bereich an, und
   der zweite dürfte ihn nicht wieder leeren. */
/* Befund ZERFALL-BEREICH-PROTOTYP (05.12.2026): Die Namen der Einheiten kommen aus der Datei. Ein Name aus
   `Object.prototype` (`__proto__`, `constructor` …) fand den geerbten Wert vor und schrieb in den Prototyp. Jetzt wird
   ein solcher Name nie Schlüssel, und ein Bereich wird nur als eigene Eigenschaft gefunden. Probe:
   tests/zerfall-prototypname.test.js. */
function _zerfallSchluesselErlaubt(n) {
  return typeof n === 'string' && n !== '' && !(n in Object.prototype);
}
function _zerfallZusammensetzen(einheiten) {
  const d = { sektoren: {} };
  const felder = [];
  const bereichAnlegen = (b) => {
    if (!Object.prototype.hasOwnProperty.call(d.sektoren, b)) d.sektoren[b] = {};
    return d.sektoren[b];
  };
  for (const e of (Array.isArray(einheiten) ? einheiten : [])) {
    if (!e || typeof e.name !== 'string' || !e.name) continue;
    if (e.name === 'sektoren') {
      for (const b of (Array.isArray(e.wert) ? e.wert : [])) if (_zerfallSchluesselErlaubt(b)) bereichAnlegen(b);
      continue;
    }
    const i = e.name.indexOf('.');
    if (i > 0) { felder.push({ b: e.name.slice(0, i), f: e.name.slice(i + 1), wert: e.wert }); continue; }
    if (!_zerfallSchluesselErlaubt(e.name)) continue;
    d[e.name] = e.wert;
  }
  for (const e of felder) {
    if (!_zerfallSchluesselErlaubt(e.b) || !_zerfallSchluesselErlaubt(e.f)) continue;
    bereichAnlegen(e.b)[e.f] = e.wert;
  }
  return d;
}

async function _fachSchluesselAusRoh(rohB64) {
  const roh = base64ToBytes(rohB64);   // der rohe Fachschlüssel: nach dem Import überschreiben (Befund JWE-KDF-ZWISCHENPUFFER, Klasse)
  try {
    return await crypto.subtle.importKey('raw', roh, { name: 'AES-GCM', length: HKDF_KEY_LENGTH_BITS }, false, ['encrypt', 'decrypt']);
  } finally { roh.fill(0); }
}
// Die Tür zu `K`: aus dem Passwort des Empfängers und dem Salz SEINES Eintrags.
/* Die Tür eines Fachs. `tuerSalt` ist der HKDF-Salt, gegen den DIESE Tür abgeleitet wird.

   ER WIRD BEIM EINRICHTEN FESTGEHALTEN und nicht bei jedem Lesen aus der Datei genommen — das
   ist die Reparatur vom 21.08.2026 (gefunden beim Umschreiben der U2-ADR-095-Probe auf den
   Empfängerkreis-Weg, F5 Zug 2). Vorher lief die Ableitung gegen `umschlag.depotSalt`, und
   `passwortWechselDurchfuehren` würfelt genau den neu. Folge, am Lauf gemessen: nach jedem
   Anker-Passwortwechsel öffnete KEIN Fach mehr — still, ohne Meldung, und für die Bürgerin
   unsichtbar, weil ihre eigene Datei weiter aufging. Der Empfänger hätte es im Ernstfall gemerkt.

   NEU ABLEITEN GEHT NICHT: die Tür entsteht aus dem Passwort des Empfängers, und das steht
   nirgends. Ein Wechsel könnte die Fächer also gar nicht nachziehen — der Salt muss stehen
   bleiben. Er ist weiterhin 32 Byte Zufall aus derselben Quelle und je Depot verschieden; die
   Ableitung ist damit unverändert stark, sie hängt nur nicht mehr an einem Wert, den die
   Inhaberin ohne den Empfänger rotiert.

   U2-ADR-095 führt die Zusage „der zweite Zugang überlebt den Wechsel" ausdrücklich. Sie galt für
   die Angehörigen-Abschrift und gilt für ihren Nachfolger weiter.

   `eintrag.kdf.iterationen` WIRD HIER BEWUSST NICHT GELESEN (U2-ADR-230, 03.09.2026). Er reist
   nur für eine künftige Krypto-Version mit; unter v3 kann er nie von `PBKDF2_ITERATIONS`
   abweichen (mit eigenem Wächter). Ihn hier
   zurückzulesen bräuchte eine zweite Stelle, die PBKDF2 aufruft, außerhalb des gepinnten
   Krypto-Blocks — die eine Stelle (`deriveMasterBits`, im Block) bleibt die einzige. */
async function _fachTuerSchluessel(passwort, kdfSaltBytes, tuerSalt, depotUUID) {
  const master = await depotMasterHkdfKey(normalizePassword(passwort), kdfSaltBytes);
  return deriveDepotKeyV2(master, tuerSalt, depotUUID);
}

function fachAbgelaufen(giltBis, heute) {
  // Ein vorhandenes Datum, das nicht JJJJ-MM-TT ist, gilt als abgelaufen, nie als „ohne Ende“ (Gegenlesung K-06, 14.12.2026).
  if (giltBis === undefined || giltBis === null || giltBis === '') return false;
  return typeof giltBis !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(giltBis) || (heute || heuteLokal()) > giltBis;
}

/* ══ DER LESEPFAD ═════════════════════════════════════════════════════════════════════
   Er bekommt den bereits abgeleiteten Anker-Schlüssel von aussen — die Passwort-Ableitung
   gehört nicht hierher, sie ist in `depotLaden` genau einmal geschehen. Das Passwort selbst
   reicht `depotLaden` zusätzlich durch, und nur dafür: die Fächer der Empfängerkreise tragen
   je ein EIGENES Salz, aus dem sich ihre Tür erst ableiten lässt.

   ER PROBIERT ÜBER ALLE EINTRÄGE (Anhalt zu Posten 2, 21.08.2026). Die Inhaberin trifft mit
   dem ersten; ein Empfänger fällt durch, bis sein Fach kommt. Der Preis ist eine
   PBKDF2-Ableitung je übersprungenem Eintrag — gemessen 41 ms (Node) bzw. 37 ms (Chromium),
   bei sechs Fächern 0,2 s im schlechtesten Fall.

   DIE PRÜFUNG IST VON „DATEI" AUF „EINTRAG" UMGESTELLT, und sie ist damit STRENGER als
   vorher, nicht schwächer. Der alte Vergleich („gleich viele Umschläge wie Einheiten") fing
   ein entferntes PAAR nicht — Einheit und Umschlag zusammen weg, beide Zahlen gleich, das
   Feld still fort (am echten Lesepfad gemessen, 247 → 246 Felder ohne Meldung). Das
   Verzeichnis im Geheimteil kann ein Angreifer nicht mitkürzen; fehlt eine seiner Adressen,
   wirft der Leser.

   EINE ALTE DATEI TRÄGT KEIN VERZEICHNIS. Für sie gilt der alte Vergleich weiter — er ist
   schwächer, aber er ist das, was diese Datei hergibt, und ein Bestandsdepot darf nicht
   deshalb unlesbar werden, weil die Prüfung strenger geworden ist. */
async function _zerfallLesen(umschlag, ankerKey, opt) {
  const tabelle = Array.isArray(umschlag.umschlagTabelle) ? umschlag.umschlagTabelle : [];
  if (!tabelle.length || !tabelle[0] || !tabelle[0].umschlaege || typeof tabelle[0].umschlaege !== 'object') {
    throw new Error('laden-umschlagstabelle-fehlt');
  }
  const einheiten = (umschlag.einheiten && typeof umschlag.einheiten === 'object') ? umschlag.einheiten : {};
  const depotUUID = umschlag.depotUUID;

  // Der Anker auf Platz 0 — der Weg der Inhaberin, unverändert der erste Versuch.
  try {
    const r0 = await _zerfallEintragLesen(umschlag, einheiten, tabelle[0], ankerKey, true,
      (g) => { if (opt && opt.bindungGelesen) opt.bindungGelesen(g); });   // Klartext-Bindung: der Geheimteil des geöffneten Eintrags
    if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(0);   // Platz 0: der ganze Inhalt
    return r0;
  } catch (e) {
    /* Ein Strukturfehler ist KEIN „falsches Fach" und darf nicht ins Weiterprobieren führen —
       sonst verwandelte sich eine kaputte Datei in ein falsches Passwort. Nur ein
       Krypto-Fehlschlag (die Tür passt nicht) führt weiter. */
    if (e && e.__vdStruktur) throw e;
    if (!opt || typeof opt.passwort !== 'string' || tabelle.length < 2) throw e;
  }

  // Die Fächer der Empfängerkreise. Je Eintrag eine eigene Tür, je Tür eine eigene Ableitung.
  const depotSalt = base64ToBytes(umschlag.depotSalt);
  let letzter = null, abgelaufen = null;
  for (let i = 1; i < tabelle.length; i++) {
    const eintrag = tabelle[i];
    if (!eintrag || !eintrag.fachSchluessel || !eintrag.kdf || typeof eintrag.kdf.salt !== 'string') continue;
    try {
      /* Der festgehaltene Tür-Salt, wenn der Eintrag ihn trägt; sonst der Depot-Salt wie bisher —
         eine Datei von vor dem 21.08.2026 darf nicht unlesbar werden, weil die Ableitung ihr Salz
         seither mitführt. */
      const tuerSalt = (typeof eintrag.kdf.tuerSalt === 'string' && eintrag.kdf.tuerSalt)
        ? base64ToBytes(eintrag.kdf.tuerSalt) : depotSalt;
      const tuer = await _fachTuerSchluessel(opt.passwort, base64ToBytes(eintrag.kdf.salt), tuerSalt, depotUUID);
      const rohB64 = await VdCrypto.decryptDepot(eintrag.fachSchluessel, tuer,
        VdCrypto.aadEinheit(depotUUID, eintrag.kennung));
      const fachKey = await _fachSchluesselAusRoh(rohB64);
      let giltBis = null, vertretung = null;
      const rf = await _zerfallEintragLesen(umschlag, einheiten, eintrag, fachKey, false, (g) => {
        if (opt && opt.bindungGelesen) opt.bindungGelesen(g);   // Klartext-Bindung
        giltBis = (typeof g.giltBis === 'string' && g.giltBis) ? g.giltBis : null;
        vertretung = (typeof g.vertretung === 'string' && g.vertretung) ? g.vertretung : null;
        if (fachAbgelaufen(giltBis)) {
          const ab = new Error('fach-abgelaufen'); ab.code = 'fach-abgelaufen'; ab.giltBis = giltBis; ab.__vdAbgelaufen = true;
          throw ab;
        }
      });
      if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(i, { giltBis, vertretung });   // ein Fach: nur sein Ausschnitt
      return rf;
    } catch (e) {
      if (e && e.__vdStruktur) throw e;
      /* Die Tür passte, das Fach ist abgelaufen (U2-ADR-452). Das ist kein falsches Passwort und wird nicht als
         solches gemeldet — aber ein anderes Fach derselben Datei darf mit diesem Passwort noch aufgehen. */
      if (e && e.__vdAbgelaufen) { abgelaufen = e; continue; }
      letzter = e;
    }
  }
  if (abgelaufen) throw abgelaufen;
  throw letzter || new Error('laden-kein-fach-passt');
}

/* K-02 (14.12.2026): der Abdruck der Einheiten und Umschläge eines Verzeichnisses — SHA-256 über kanonisches JSON der Liste
   [Adresse, Einheit, Umschlag], nach Adresse sortiert. Der Kern schreibt ihn als `inhaltHash` in jeden Geheimteil. */
async function _zerfallInhaltHash(adressen, einheiten, umschlaege) {
  const liste = adressen.slice().sort().map((a) => [a, einheiten[a] || null, umschlaege[a] || null]);
  const buf = await crypto.subtle.digest(HKDF_HASH, new TextEncoder().encode(_kanonischJSON(liste)));
  return bytesToBase64(new Uint8Array(buf));
}
/* K-02: der Leser mit Fassungsprüfung. Die drei Funktionen des Lesepfads bleiben zeichengleich mit v1038 (ältere Leser übergehen
   `inhaltHash`, tests/huelle-aufbau-verdecken.test.js); geprüft wird hier, für den Eintrag, der geöffnet hat, bevor der Inhalt
   zurückgeht. Jeder Aufrufer liest über diese Funktion. Probe: tests/zerfall-manifest-fassungen.test.js. */
async function _zerfallLesenFassung(umschlag, schluessel, opt) {
  const o = Object.assign({}, opt || {});
  let geheim = null, platz = null;
  o.bindungGelesen = (g) => { geheim = g; if (opt && opt.bindungGelesen) opt.bindungGelesen(g); };
  o.geoeffnetUeber = (i, info) => { platz = i; if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(i, info); };
  const r = await _zerfallLesen(umschlag, schluessel, o);
  // _zerfallLesen hat Tabelle, Umschläge, Einheiten und Verzeichnis schon geprüft; ein inhaltHash, der kein String ist, weicht ab.
  if (geheim && geheim.inhaltHash !== undefined) {
    const eintrag = umschlag.umschlagTabelle[platz];
    if (!Array.isArray(geheim.adressen) || (await _zerfallInhaltHash(geheim.adressen, umschlag.einheiten, eintrag.umschlaege)) !== geheim.inhaltHash) {
      throw Object.assign(new Error(), { __vdStruktur: true });   // Strukturfehler: Einheit oder Umschlag aus einem anderen Stand
    }
  }
  return r;
}
/* Einen EINZELNEN Eintrag lesen. `mitAltPfad` gilt nur für den Anker: eine Datei aus der Zeit
   vor dem Verzeichnis (21.08.2026) wird dort noch über den alten Vergleich gelesen. */
async function _zerfallEintragLesen(umschlag, einheiten, eintrag, fachKey, mitAltPfad, geheimPruefen) {
  const depotUUID = umschlag.depotUUID;
  const struktur = (text) => { const e = new Error(text); e.__vdStruktur = true; return e; };
  const geheimKlar = await VdCrypto.decryptDepot(eintrag.geheim, fachKey,
    VdCrypto.aadEinheit(depotUUID, eintrag.kennung));   // wirft, wenn dieser Schlüssel nicht passt
  // U2-ADR-452: vor dem ersten Inhalt — ein abgelaufenes Fach entschlüsselt keine einzige Einheit.
  if (geheimPruefen) geheimPruefen(geheimKlar || {});

  const verzeichnis = (geheimKlar && Array.isArray(geheimKlar.adressen)) ? geheimKlar.adressen : null;
  const umschlaege = (eintrag.umschlaege && typeof eintrag.umschlaege === 'object') ? eintrag.umschlaege : {};

  let adressen;
  if (verzeichnis) {
    /* DIE PRÜFUNG JE EINTRAG. Sie fängt, was der alte Vergleich nicht fing: ein entferntes
       Paar. Das Verzeichnis liegt im Geheimteil und lässt sich nicht mitkürzen. */
    for (const a of verzeichnis) {
      if (!Object.prototype.hasOwnProperty.call(umschlaege, a)) {
        throw struktur('laden-adresse-ohne-umschlag');
      }
      if (!einheiten[a]) throw struktur('laden-adresse-ohne-einheit');
    }
    adressen = verzeichnis;
  } else {
    if (!mitAltPfad) throw struktur('laden-fach-ohne-verzeichnis');
    /* DER ALTE VERGLEICH — nur für Dateien ohne Verzeichnis. Beide Richtungen, wie seit dem
       19.08.: zu jedem Umschlag eine Einheit UND zu jeder Einheit ein Umschlag. */
    const adrU = Object.keys(umschlaege);
    const adrE = Object.keys(einheiten);
    if (adrE.length !== adrU.length) {
      throw struktur('laden-tabelle-ungleich:' + adrU.length + ':' + adrE.length);
    }
    for (const a of adrE) {
      if (!Object.prototype.hasOwnProperty.call(umschlaege, a)) {
        throw struktur('laden-einheit-ohne-umschlag');
      }
    }
    adressen = adrU;
  }

  const gelesen = [];
  for (const adresse of adressen) {
    const zelle = einheiten[adresse];
    if (!zelle) throw struktur('laden-umschlag-ohne-einheit');
    const aad = VdCrypto.aadEinheit(depotUUID, adresse);
    const inhaltKey = await VdCrypto.schluesselEntwickeln(umschlaege[adresse], fachKey, aad);
    gelesen.push(await VdCrypto.decryptDepot(zelle, inhaltKey, aad));
  }
  return _zerfallZusammensetzen(gelesen);
}
/* ══ ENDE ZERFALL-LESER-BLOCK ══ */

/* ── Passwort vor jeder Ableitung auf NFC (Befund LESE-APP-PASSWORT-OHNE-NFC, 18.10.2026) ─────────────────
   Dieselbe Hüllen-Funktion wie im Kern (`normalizePassword`, B1 NFC), außerhalb des VdCrypto-Blocks. Der Kern legt jede Datei
   mit NFC an; die Lese-App leitete mit dem rohen Feldwert ab, und ein Umlaut-Passwort, das als NFD ankam (u + U+0308, etwa
   eingefügt), öffnete die Datei nicht. Beim Öffnen spiegelt die Lese-App den Kern (depotLaden, subDepotEntsiegeln): erst NFC,
   dann bei einem Fehler GENAU EINMAL NFD, wenn sich NFD und NFC unterscheiden — für Bestände von vor der NFC-Einführung, die mit
   der getippten Form abgeleitet sind. Die Lese-App ist hier nie strenger als der Kern (Wort Krypto 2, 18.10.2026). Wie im Kern
   hängt der zweite Versuch nicht daran, in welcher Form getippt wurde: ein NFD-Bestand öffnet auch mit einer NFC-Eingabe.
   Probe und Klassenwächter: tests/passwort-nfc-klasse.test.js. */
function normalizePassword(pw) {
  return (typeof pw === 'string') ? pw.normalize('NFC') : pw;
}
// Erst NFC, dann genau einmal NFD, wenn sich die beiden unterscheiden. `oeffne(pw)` wirft bei falschem Passwort (GCM).
async function _mitNfcDannNfd(passwort, oeffne) {
  const nfc = normalizePassword(passwort);
  try {
    return await oeffne(nfc);                                   // Versuch 1 (NFC)
  } catch (e1) {
    if (e1 && e1.code === 'fach-abgelaufen') throw e1;            // die Tür passte — kein zweiter Versuch (U2-ADR-452, wie im Kern)
    if (typeof passwort !== 'string') throw e1;
    const nfd = passwort.normalize('NFD');
    if (nfd !== nfc) return oeffne(nfd);                        // Versuch 2 (NFD) — wirft bei echtem Falschpasswort
    // PASSWORT-TRENNZEICHEN (11.11.2026), wie im Kern: die sechs Wörter, wie angezeigt getippt — genau ein Versuch mit der
    // Kanonform. Sechs a–z-Wörter sind in NFC und NFD gleich, darum steht der Versuch nur in diesem Zweig.
    const kanon = pwWoerterKanon(nfc);
    if (!kanon || kanon === nfc) throw e1;
    return oeffne(kanon);
  }
}
/* Kopie von pwWoerterKanon und _pwWoerterZerlegen aus vivodepot.html (die Lese-App lädt den Kern nicht); die Probe
   tests/passwort-trennzeichen-kanon.test.js verlangt, dass die Körper gleich sind. Die Lese-App trägt keine Wortliste: ohne
   Trenner getippte Wörter gelten hier nicht als Wörter (null), mit Trennern öffnen sie wie im Kern. */
const PW_VORSCHLAG_WOERTER = 6;
function passwortWortliste() { return []; }
function pwWoerterKanon(eingabe, liste) {
  const teile = String(eingabe == null ? '' : eingabe).trim().split(/[\s\-_.,;/]+/).filter(Boolean);
  if (teile.length === 1) return _pwWoerterZerlegen(teile[0], liste);   // PASSWORT-OHNE-TRENNER: aneinander getippt
  if (teile.length !== PW_VORSCHLAG_WOERTER || !teile.every((w) => /^[A-Za-z]+$/.test(w))) return null;
  return teile.map((w) => w.toLowerCase()).join('-');
}
function _pwWoerterZerlegen(roh, liste) {
  const s = String(roh || '').toLowerCase();
  if (!/^[a-z]+$/.test(s)) return null;
  const woerter = new Set(liste || passwortWortliste());
  if (!woerter.size) return null;
  let laengste = 0;
  for (const w of woerter) if (w.length > laengste) laengste = w.length;
  // wege[i][k]: Zahl der Zerlegungen von s ab i in genau k Wörter, gedeckelt bei 2 (mehr als eine reicht für „nicht eindeutig“).
  const n = s.length, K = PW_VORSCHLAG_WOERTER;
  const wege = Array.from({ length: n + 1 }, () => new Array(K + 1).fill(0));
  wege[n][0] = 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let l = 1; l <= laengste && i + l <= n; l++) {
      if (!woerter.has(s.slice(i, i + l))) continue;
      for (let k = 1; k <= K; k++) wege[i][k] = Math.min(2, wege[i][k] + wege[i + l][k - 1]);
    }
  }
  if (wege[0][K] !== 1) return null;
  const teile = [];
  for (let i = 0, k = K; k > 0; k--) {
    for (let l = 1; l <= laengste && i + l <= n; l++) {
      if (woerter.has(s.slice(i, i + l)) && wege[i + l][k - 1] === 1) { teile.push(s.slice(i, i + l)); i += l; break; }
    }
  }
  return teile.join('-');
}

/* ── Entschlüsselung Vollexport-Depot (read-only Spiegel von depotLaden) ───── */
/* H-3 (22.11.2026): eine veränderte Datei, deren verschlüsselte Teile kein Base64 mehr sind, scheiterte erst beim Öffnen. Der
   Leser probiert nach dem Anker die Fächer, und deren Fehlschlag erschien als „Passwort passt nicht“. Darum vor jeder
   Ableitung die Form: jede Einheit trägt iv und ct als Base64. Ein Verstoß ist ein Strukturfehler (__vdStruktur), die
   Meldung sagt „Datei beschädigt“. Die Entschlüsselung selbst bleibt unverändert. */
const _B64_FORM = /^[A-Za-z0-9+/]*={0,2}$/;
function _umschlagFormPruefen(umschlag) {
  const einheiten = (umschlag && umschlag.einheiten && typeof umschlag.einheiten === 'object') ? umschlag.einheiten : {};
  for (const e of Object.values(einheiten)) {
    if (!e || typeof e.iv !== 'string' || typeof e.ct !== 'string' || !_B64_FORM.test(e.iv) || !_B64_FORM.test(e.ct)) {
      const f = new Error('laden-einheit-form'); f.__vdStruktur = true;
      throw f;
    }
  }
}
async function leseDepotUmschlag(umschlag, password) {
  _versionsGate(umschlag);                                  // VOR jeder Ableitung (B3)
  _umschlagFormPruefen(umschlag);                           // H-3: kaputte Datei ist kein falsches Passwort
  const pbkdf2Salt = base64ToBytes(umschlag.pbkdf2.salt);
  const depotSalt  = base64ToBytes(umschlag.depotSalt);
  const depotUUID  = umschlag.depotUUID;
  return _mitNfcDannNfd(password, async (pw) => {
    await VdCrypto.setupSession(pw, pbkdf2Salt);            // falsches Passwort → GCM-Fehler beim Entschlüsseln
    const subKey = await VdCrypto.depotSchluessel(depotSalt, depotUUID);
    if (umschlag.kryptoVersion === 4) return _zerfallLesenFassung(umschlag, subKey, { passwort: pw });
    return VdCrypto.decryptDepot({ iv: umschlag.iv, ct: umschlag.ct }, subKey, _AAD_DEPOT_V2);
  });
}

/* ── Master-Ableitung ohne Sitzung — nur noch für die Tür eines Fachs (_fachTuerSchluessel im Zerfall-Leser-Block).
   Ein Sub-Umschlag geht seit dem Abbau von S9 (SUB-SONDERLOCKEN, 30.10.2026) über leseDepotUmschlag wie jede Depot-Datei. ── */
async function depotMasterHkdfKey(passwort, pbkdf2Salt) {
  const bits = await deriveMasterBits(passwort, pbkdf2Salt);
  const key = await importMasterHkdfKey(bits);
  new Uint8Array(bits).fill(0);
  return key;
}
/* ── Datei-Magic-Bytes (U2-ADR-043) — Lese-Seite ────────────────────────────
   Erkennung + Stripping der Format-Kennung am Datei-Anfang. Read-only (die Lese-App schreibt nie).
   TOLERANT: fehlt die Kennung, ist es eine Alt-Datei (bare JSON) und lädt verlustfrei. Identische
   Strip-Semantik wie in der Bürger-App. Außerhalb des VdCrypto-Blocks (2. Script-Block). */
const DATEI_MAGIC = 'VIVODEPOT';
function magicStrippen(text) {
  const s = String(text == null ? '' : text);
  if (!s.startsWith(DATEI_MAGIC)) return { json: s, magic: false, version: 0 };   // Alt-Datei: bare JSON, verlustfrei
  return { json: s.slice(DATEI_MAGIC.length + 1), magic: true, version: s.charCodeAt(DATEI_MAGIC.length) };
}

/* ── U2-ADR-078: notfallCacheAusUmschlag ENTFERNT ─────────────────────────────
   Der passwortlose Stufe-1-Cache entfällt ersatzlos; ein Umschlag trägt kein
   `notfallCache`-Klartext-Geschwister mehr, und ein alter, der es noch trägt, wird
   in der Lese-App NICHT mehr passwortlos angezeigt. */

/* ════════════════════════════════════════════════════════════════════════
   QR-EMPFANG (F-3) — Klartext-Notfall + Mehr-Teile-Sammlung
   ──────────────────────────────────────────────────────────────────────── */
// Notfall-QR-Klartext (Bürger-App, früher): „VIVODEPOT NOTFALL\nlabel: wert…"
function parseCardText(text) {
  if (typeof text !== 'string') return null;
  const zeilen = text.split(/\r?\n/);
  if (!zeilen.length) return null;
  const head = _quickText('readerQrHead');
  if (!head || zeilen[0].trim() !== head) return null;   // without the text no card is recognised
  const out = [];
  for (let i = 1; i < zeilen.length; i++) {
    const z = zeilen[i];
    const idx = z.indexOf(':');
    if (idx < 0) continue;
    const label = z.slice(0, idx).trim();
    const wert = z.slice(idx + 1).trim();
    if (label) out.push({ label, wert });
  }
  return { stand: null, zeilen: out };
}
// Rahmen „VDQR|gid|i/n|nutzlast" (Pipe-Trenner, U2-ADR-082: bewusst proprietär, identisch zur
// Schreib-Seite in vivodepot.html — qrTeilePacken/_qrRahmenParsen). null bei jedem Text, der
// nicht mit „VDQR|" beginnt (z. B. Legacy-Notfall-Klartext, eine vCard, rohes Depot-JSON) —
// der bewährte Passthrough an parseCardText/JSON.parse in verarbeiteQrText bleibt intakt.
function _qrRahmenParsen(rahmen) {
  const s = String(rahmen == null ? '' : rahmen);
  if (!s.startsWith('VDQR|')) return null;
  const p1 = s.indexOf('|');
  const p2 = s.indexOf('|', p1 + 1);
  const p3 = s.indexOf('|', p2 + 1);
  if (p1 < 0 || p2 < 0 || p3 < 0) return null;
  const gid = s.slice(p1 + 1, p2);
  const mm = s.slice(p2 + 1, p3).match(/^(\d+)\/(\d+)$/);
  if (!mm) return null;
  return { gruppe: gid, index: +mm[1], gesamt: +mm[2], nutzlast: s.slice(p3 + 1) };
}
/* ══ DER QR-ZUSAMMENSETZER, WIEDERAUFGENOMMEN (Kette, Auftrag 8) ═══════════════════════════
   U2-ADR-085 §4 Punkt 3 hat ihn nicht fachlich gestrichen, sondern als TOTEN CODE: „null
   Aufrufer im Produktivcode … streichen ODER BEGRÜNDEN". Die Bedingung ist entfallen — Zug 2
   dieses Auftrags IST der Aufrufer, und die mehrteilige Ausgabe „Teil i von n" ist seit dem
   Produktkonzept vom 19./20.08. Regelfall statt Notlösung. Freigabe: Produktentscheidung vom 20.08.2026. U2-ADR-085 bleibt im Übrigen in Kraft.

   REIN UND ZUSTANDSLOS. Der zustandsbehaftete Sammler `qrTeilAufnehmen` darunter baut darauf
   auf — EIN Mechanismus, nicht zwei nebeneinander. Ein FEHLENDER Teil wird BENANNT statt als
   Teilergebnis ausgegeben; eine stumme Teilausgabe sieht aus wie ein Ergebnis, und genau das
   ist der Fehlschlag, den dieser Zug fangen muss. */
function qrTeileZusammensetzen(rahmenListe) {
  const liste = Array.isArray(rahmenListe) ? rahmenListe : [];
  if (!liste.length) return { fertig: false, grund: 'leer', fehlend: [] };
  let gruppe = null, gesamt = 0;
  const stuecke = new Map();
  for (const r of liste) {
    const p = _qrRahmenParsen(typeof r === 'string' ? r : (r && r.rahmen));
    if (!p) return { fertig: false, grund: 'kein-rahmen', fehlend: [] };
    if (gruppe === null) { gruppe = p.gruppe; gesamt = p.gesamt; }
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
// Sammelt Teile index-verschlüsselt (Map<index,Rahmen>) — beliebige Scan-Reihenfolge.
// Rückgabe: { fertig:true, text } | { fertig:false, i, n, empfangen, fehlend:[…fehlende Indizes] }
// | null (kein VDQR-Rahmen). Setzt über qrTeileZusammensetzen zusammen — EIN Mechanismus.
function qrTeilAufnehmen(text) {
  const p = _qrRahmenParsen(text);
  if (!p) return null;
  if (!qrTeile.has(p.gruppe)) qrTeile.set(p.gruppe, { n: p.gesamt, rahmen: new Map() });
  const slot = qrTeile.get(p.gruppe);
  if (slot.n !== p.gesamt) return null;   // inkonsistente Gruppen-/Gesamtzahl-Angabe
  slot.rahmen.set(p.index, String(text));
  const z = qrTeileZusammensetzen(Array.from(slot.rahmen.values()));
  if (z.fertig) { qrTeile.delete(p.gruppe); return { fertig: true, text: z.text }; }
  return { fertig: false, i: p.index, n: slot.n, empfangen: slot.rahmen.size, fehlend: z.fehlend };
}

/* ════════════════════════════════════════════════════════════════════════
   RENDER — read-only Sichten (keine Bearbeiten-Knöpfe)
   ──────────────────────────────────────────────────────────────────────── */
function el(id) { return document.getElementById(id); }
// The view to read quickly: mode, texts and order of the groups from the module `quick-view`, as in the core.
const _QUICK_VIEW = Object.freeze(inhaltAusModul('quick-view', 'objekt'));
const QUICK_VIEW_MODE = typeof _QUICK_VIEW.mode === 'string' && _QUICK_VIEW.mode ? _QUICK_VIEW.mode : 'quick-view';
function _quickText(name) { const t = _QUICK_VIEW.texts || {}, s = Object.prototype.hasOwnProperty.call(t, name) ? STRINGS[t[name]] : ''; return typeof s === 'string' ? s : ''; }
function setModusFarbe(modus) {
  const farbe = MODUS_FARBE[modus] || MODUS_FARBE.anker;
  if (farbe) document.documentElement.style.setProperty('--akzent', farbe);
  const app = el('app');
  if (app) {
    app.classList.remove('modus-sub', 'modus-quick');
    if (modus === 'sub') app.classList.add('modus-sub');
    if (modus === QUICK_VIEW_MODE) app.classList.add('modus-quick');
  }
}

// Befund 1 („Die Lese-App wird nirgends mitgemessen", 12./13.08.2026): `<header>`
// statt `<div>` — wortgleicher Spiegel des Kerns (vivodepot.html: `<header class="topbar" data-baustein="kopfleiste">`, dort mit Baustein-Kennung).
// Ohne Landmark lag die Topbar auf JEDER Sicht außerhalb von main/nav (axe `region`, 51 Knoten
// über alle 24 gemessenen Sichten). Rein semantisch — `.topbar` bleibt klassenbasiert selektiert,
// kein CSS-Bruch.
/* ══ HILFE FÜR DIE EMPFÄNGERIN (20.09.2026, Auftrag „Hilfe in der Datei") ═══════════
   Eine Empfängerin öffnet eine fremde Datei und hat genau dann vier Fragen: was ist das, was
   kann ich damit tun, wer hat es mir geschickt, was passiert mit meinen Daten. Kurz: je
   Frage zwei `strings:`-Kennungen (Frage und Antwort) wie jeder
   andere Bedienfluss-Text dieser Datei (kein neues Register, `_textsatzKennungBekannt` erkennt
   sie schon über LESE_TEXT_SCHLUESSEL, kein dritter Weg). Die Antworten liefert die Redaktion.
   VERDRAHTET (20.09.2026, nachdem die Antworten da waren): Knopf `#btn-hilfe` in der Topbar
   (`topbarHTML`/`wireTopbar`) tauscht `#content` gegen `hilfeEmpfaengerinHTML()` — derselbe
   Ersetzungsweg wie ein Sektor-/Situations-Klick in der Sidebar, kein eigenes Overlay nötig. */
/* Welche Fragen und in welcher Reihenfolge, steht im Themen-Modul des Rezepts (modulTyp `hilfeThemen`, Feld `fragenLeseApp`; 19.12.2026,
   Kern ohne Inhalte). Der Bau setzt es in den Platz unten. Ohne Fragen zeigt die Kopfleiste keinen Hilfe-Knopf. */
/* AB_WERK_HILFE_THEMEN:BEGIN */
const AB_WERK_HILFE_THEMEN = [];
/* AB_WERK_HILFE_THEMEN:END */
const HILFE_LESEN_FRAGEN = Object.freeze([...new Set((Array.isArray(AB_WERK_HILFE_THEMEN) ? AB_WERK_HILFE_THEMEN : [])
  .flatMap((m) => (m && Array.isArray(m.fragenLeseApp) ? m.fragenLeseApp : [])).filter((f) => typeof f === 'string' && /^[A-Za-z0-9]+$/.test(f)))]);
function hilfeEmpfaengerinModell() {
  return HILFE_LESEN_FRAGEN.map((id) => ({ id, frage: STRINGS['hilfeEmpfaengerinFrage_' + id], antwort: STRINGS['hilfeEmpfaengerinAntwort_' + id] }))
    .filter((f) => f.antwort);
}
/* DER HERKUNFTSORT DER LESE-APP (21.09.2026). Die Urheberin steht hier und nirgends sonst, und sie steht NICHT im Textsatz: Name und
   Lizenzkennung sind Namen, keine Sätze, und gehen darum nicht durch `STRINGS`/`textLesen` — ein Sprachmodul kann sie weder ersetzen noch
   leeren. Nur die zwei Beschriftungen davor sind Texte. Die Stelle liegt außerhalb jeder Marker-Region (BEGIN/END): was ein
   Schnitt aus der Datei herausholt, betrifft sie nicht (die Herkunftsort-Probe der Lese-App schneidet alle Regionen heraus und
   sucht sie danach). Genannt wird die Urheberin, nicht die Anbieterin: die Lese-App hat keine. Der Anker `data-herkunftsort`
   ist derselbe wie im Kern (Herkunftsort-Probe). Kein Lizenz-Volltext, nur Nennung und Kennung. */
/* HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT; der Bau setzt die Angaben aus tools/herkunftsort-angaben.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. sha256-19a14076f15a0dda0c501a5575fe03bbb696ea68a337786ee23550fb5854767f */
/* Die Angaben, die am Herkunftsort UNERSETZBAR sind (Spezifikation 34.7): der Name der Urheberin und die Lizenzkennung. `schluessel` = die Textsatz-Schlüssel
   des Herkunftsorts und die Platzhalter, die ihr Text tragen MUSS; `{urheberin}` und `{lizenz}` lösen aus DIESER Konstante auf, nie aus dem Branding; `{marke}`
   ist in diesen Schlüsseln nicht zulässig. Kein Schnitt nimmt die Region mit. Probe tests/herkunftsort-angaben-gleich.test.js. */
const HERKUNFTSORT_ANGABEN = null;
/* HERKUNFTSORT-ANGABEN:END */
/* VORLAGEN-HINWEIS:BEGIN — DAUERHAFT; der Bau setzt den Wortlaut aus tools/vorlagen-hinweis.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. */
/* Der Hinweis LicenseRef-Vivodepot-Vorlagen in drei Formen: gesamt (Rechteinhaberin Vivodepot GmbH), einzeln (an der Vorlage
   einer anderen Herausgeberin, {rechteinhaber} = deren Name) und beitrag (Übersetzung oder Bearbeitung einer Vorlage von
   Vivodepot, © Vivodepot GmbH und Beitragende). Probe tests/vorlagen-hinweis.test.js. */
const VORLAGEN_HINWEIS = Object.freeze({});
/* VORLAGEN-HINWEIS:END */

const URHEBER_LESEN = Object.freeze({ name: HERKUNFTSORT_ANGABEN.urheberin.name, ort: HERKUNFTSORT_ANGABEN.urheberin.ort, lizenz: HERKUNFTSORT_ANGABEN.lizenz });
// Impressum und Datenschutz (31.10.2026, § 5 Abs. 1 DDG): dieselben unersetzbaren Ziele wie im Kern (tools/herkunftsort-register.json),
// auch unter fremder Marke auf die Urheberin; nur der Linktext ist ersetzbar. Nur ein Link, nichts wird nachgeladen.
/* HERKUNFTSORT-ADRESSEN:BEGIN — Impressum und Datenschutzerklärung der Urheberin, vom Bau aus dem Modul appAngaben eingesetzt (Felder impressum, datenschutz). Leer: kein Link. */
const HERKUNFTSORT_ADRESSEN = null;
/* HERKUNFTSORT-ADRESSEN:END */
const HERKUNFT_LINK = HERKUNFTSORT_ADRESSEN ? HERKUNFTSORT_ADRESSEN.impressum : '';
