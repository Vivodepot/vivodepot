/* ── Bestand (U2-ADR-186; U2-ADR-499, Nachtrag 13.12.2026) ────────────────────────────────────────────
   Beim Einlass gelten die Zertifikate von heute. Was schon im Depot liegt, bleibt nutzbar: beim Öffnen zählt, ob genau diese Fassung
   geprüft wurde, nicht ob das Zertifikat heute noch gilt. Alle Signaturen und der Inhalt werden weiter geprüft.
   Ablauf der Zertifikate: geprüft wird zum spätesten Zeitpunkt, zu dem sie galten. Widerruf: siehe `_belegKettePruefen`.
   Ende eines Ankers (nurPruefenBis, U2-ADR-486) und Widerruf eines Ankers werden nicht zurückgerechnet; dann trägt nur der Eintrag.
   PRUEFVERMERK_BESTAND: je Fassung, die trotz eines gesperrten Schlüssels oder beendeten Ankers echt geprüft ist, ein Eintrag
   `<inhaltFingerabdruck>:<schluesselFingerabdruck>` aus dem Protokoll der Signierstelle: SHA-256 (hex) über Kopf und Nutzlast der
   Modul-Signatur und der Thumbprint (RFC 7638) des Schlüssels der Herausgeberin. Beides zusammen, weil derselbe Inhalt mit einem
   entwendeten Schlüssel neu signiert denselben Abdruck trägt. Eine Auslieferung, die einen Schlüssel sperrt oder einen Anker beendet,
   bringt die Einträge mit; ein Datum in der Datei oder im Vermerk trägt dann nichts, weil der entwendete Schlüssel es selbst setzt.
   Leer, solange nichts gesperrt ist. Proben geben weitere über opts mit. Proben: U2-ADR-499, Nachtrag 13.12.2026. */
const PRUEFVERMERK_BESTAND = Object.freeze([]);
// `certRes`: das Zertifikat der Herausgeberin, mit dessen Schlüssel die Modul-Signatur geprüft wird.
async function _bestandGelistet(jws, certRes, opts) {
  const abdruck = await _modulSignaturAbdruck(jws);
  const cs = _zertSubjekt(certRes);
  const schluessel = cs && cs.publicKeyJwk ? await _jwkThumbprint(cs.publicKeyJwk) : '';
  if (!abdruck || !schluessel) return false;
  const eintrag = abdruck + ':' + schluessel;
  return PRUEFVERMERK_BESTAND.includes(eintrag) || !!(opts && Array.isArray(opts.pruefvermerkBestand) && opts.pruefvermerkBestand.includes(eintrag));
}
async function _modulSignaturAbdruck(jws) {
  const teile = String(jws || '').split('.');
  if (teile.length !== 3) return null;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teile[0] + '.' + teile[1]))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}
/* Köpfe und Nutzlast einer Signatur, ungeprüft gelesen: nur, um den Zeitpunkt der Prüfung zu wählen und das Ende des Ankers zu
   erkennen. Ob etwas gilt, entscheidet danach die Signaturprüfung über dieselben Bytes. Unlesbares weist sie ab. */
function _jwsUngeprueftLesen(jws) {
  try {
    if (String(jws).charCodeAt(0) === 123) {   // JWS JSON, doppelte Signatur
      const j = JSON.parse(jws);
      return { koepfe: j.signatures.map((s) => JSON.parse(_jwsB64uToString(s.protected))), nutzlast: JSON.parse(_jwsB64uToString(j.payload)) };
    }
    const teile = String(jws).split('.');
    return { koepfe: [JSON.parse(_jwsB64uToString(teile[0]))], nutzlast: JSON.parse(_jwsB64uToString(teile[1])) };
  } catch (e) { return { koepfe: [], nutzlast: null }; }
}
function _fruehestesEnde(enden) {
  // Ein unlesbares Ende gilt als abgelaufen (0), nie als „ohne Ende“: sonst verlängerte ein kaputtes Ende eines Zertifikats oder
  // nurPruefenBis die Geltung (Befund ZERTIFIKAT-ENDE-UNLESBAR-VERLAENGERT, 14.12.2026). Fehlt ein Ende (null), zählt es nicht.
  const zeiten = enden.filter((e) => e != null).map((e) => { const z = new Date(e).getTime(); return isNaN(z) ? 0 : z; });
  return zeiten.length ? Math.min.apply(null, zeiten) : null;
}
// Das früheste Ende der Nutzlasten (Ablauf), in Millisekunden, oder null.
function _ketteEnde(jwsListe) {
  return _fruehestesEnde(jwsListe.map((jws) => {
    return CREDENTIAL_TIME.end(_jwsUngeprueftLesen(jws).nutzlast);
  }));
}
// Das früheste Ende der Anker (nurPruefenBis), unter denen dieses Zertifikat steht; bei doppelter Signatur beide. Sonst null.
// Nur für gelistete Fassungen und die Anzeige. Ob ein Anker beendet ist, entscheidet _ankerWaehlen; die Kennung gilt hier wie dort.
function _ankerEnde(jws, opts) {
  const o = opts || {};
  return _fruehestesEnde(_jwsUngeprueftLesen(jws).koepfe.map((k) => {
    const a = _ankerWaehlen(k, o).gefunden;
    return a ? a.nurPruefenBis : null;
  }));
}
function _bestandZeit(ende, opts) {
  const jetzt = (opts && opts.jetzt ? new Date(opts.jetzt) : new Date()).getTime();
  return Object.assign({}, opts, { jetzt: new Date(ende !== null && ende < jetzt ? ende : jetzt).toISOString() });
}
/* Ein Zertifikat für eine Fassung im Depot. Ohne Eintrag zählt allein der Ablauf der Zertifikate zurück; ein beendeter Anker weist ab,
   auch wenn ein Zertifikat der Kette schon vorher ablief. `gelistet`: Sperrlisten und Ankerende treffen diese Fassung nicht. */
async function _zertifikatFuerBestand(zertifikatJws, opts, gelistet) {
  const aussteller = (opts && opts.ausstellerZertifikatJws) || null;
  const ende = _ketteEnde(aussteller ? [zertifikatJws, aussteller] : [zertifikatJws]);
  if (gelistet) {
    const o = _bestandZeit(_fruehestesEnde([ende, _ankerEnde(aussteller || zertifikatJws, opts)]), opts);
    return verifiziereProviderCredential(zertifikatJws, Object.assign(o, { widerrufsListe: [], bestandGelistet: true, ankerJetzt: null }));
  }
  const heute = (opts && opts.jetzt ? new Date(opts.jetzt) : new Date()).toISOString();
  return verifiziereProviderCredential(zertifikatJws, Object.assign(_bestandZeit(ende, opts), { ankerJetzt: heute }));
}
/* Nur die zwei Zeichenketten, nie was das Bündel sonst unter diesem Namen trägt. */
function _signierstelleVermerkKopie(quelle) {
  const sv = quelle && quelle.signierstelleVermerk;
  if (!sv || typeof sv !== 'object' || typeof sv.jws !== 'string' || typeof sv.zertifikatJws !== 'string') return {};
  return { signierstelleVermerk: Object.freeze({ jws: sv.jws, zertifikatJws: sv.zertifikatJws }) };
}
// `bestand`: nur die Öffnen-Wege setzen es, nie der Einlass.
async function _signierstelleVermerkPruefen(quelle, certRes, opts, bestand) {
  const sv = quelle && quelle.signierstelleVermerk;
  if (!sv || typeof sv !== 'object' || typeof sv.zertifikatJws !== 'string') return { gueltig: false, grund: 'signierstelle-fehlt' };
  if (typeof sv.jws !== 'string') return { gueltig: false, grund: 'vermerk-form' };
  try {
    const o = Object.assign({}, opts);
    delete o.ausstellerZertifikatJws;   // direkt unter dem Anker, nie über eine Zwischenstufe
    o.nurAnkerSatz = true;   // nur unter dem Anker-Satz (Paar mit paarPflicht), nie unter einem einzelnen eingeschobenen Schlüssel
    let st = await verifiziereProviderCredential(sv.zertifikatJws, o);
    if (st && (st.gueltig || st.abgelaufen) && await _signierstelleWiderrufen(_zertSubjekt(st), opts)) {
      st = Object.assign({}, st, { gueltig: false, widerrufen: true });
    }
    // Warum die Prüfung nicht mehr gilt, für die Anzeige: widerrufen, oder abgelaufen mit Datum.
    const verlust = { widerrufen: !!(st && st.widerrufen), abgelaufen: !!(st && st.abgelaufen && !st.widerrufen), bis: _zertAblaufDatum(st) };
    const abdruck = await _modulSignaturAbdruck(quelle.modulSignaturJws);
    let erneuert = false;
    if (st && !st.gueltig && st.abgelaufen && !st.widerrufen) {
      const alt = _zertSubjekt(st);
      st = null;
      if (alt && typeof alt.anbieterId === 'string') {
        for (const jws of _signierstelleZertifikateMitgeliefert(opts)) {
          const neu = await verifiziereProviderCredential(jws, o);
          const ncs = _zertSubjekt(neu);
          if (neu && neu.gueltig && ncs && ncs.anbieterId === alt.anbieterId && await _signierstelleGleicherSchluessel(ncs, alt)
              && !(await _signierstelleWiderrufen(ncs, opts))) { st = neu; erneuert = true; break; }
        }
      }
    }
    if (bestand && !(st && st.gueltig)) {
      const gelistet = await _bestandGelistet(quelle.modulSignaturJws, certRes, opts);
      st = await _zertifikatFuerBestand(sv.zertifikatJws, o, gelistet);
      // Die Schlüssel der Signierstelle stehen in verificationMethod; ihre Sperre prüft nur diese Stelle.
      if (st && st.gueltig && !gelistet && await _signierstelleWiderrufen(_zertSubjekt(st), opts)) st = null;
    }
    const scs = _zertSubjekt(st);
    // Doppelt signiert unter dem Anker-Paar (st.doppelt) und mit beiden Schlüsseln; eine Signierstelle mit einer Signatur gibt es nicht.
    const schluessel = (st && st.gueltig && st.doppelt === true && scs) ? await _cidSchluesselLesen(scs, { eigeneKette: true }) : null;
    if (!st || !st.gueltig || st.doppelt !== true || st.ausstellerAnbieterTyp || !scs || scs.anbieterTyp !== SIGNIERSTELLE_ANBIETERTYP
        || typeof scs.anbieterId !== 'string' || !scs.anbieterId || scs.id !== scs.anbieterId || !schluessel || !schluessel.ok
        || !_signierstelleKennungBekannt(scs.anbieterId, opts)) {
      return { gueltig: false, grund: 'signierstelle-zertifikat', verlust };
    }
    const hcs = _zertSubjekt(certRes);
    if (!hcs || typeof hcs.anbieterId !== 'string' || !hcs.publicKeyJwk) return { gueltig: false, grund: 'signierstelle-herausgeberin' };
    const vj = await _signierstelleVermerkJwsPruefen(sv.jws, schluessel);
    if (vj.grund) return { gueltig: false, grund: vj.grund };
    const bytes = _jwsB64uToBytes(vj.nutzlast);
    if (_jwsB64uFromBytes(bytes) !== vj.nutzlast) return { gueltig: false, grund: 'vermerk-form' };
    const zeilen = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split('\n');
    if (zeilen.length !== 8 || zeilen[0] !== PRUEFVERMERK_ERSTE_ZEILE) return { gueltig: false, grund: 'vermerk-form' };
    if (zeilen[1] !== scs.anbieterId) return { gueltig: false, grund: 'vermerk-signierstelle' };
    if (zeilen[2] !== hcs.anbieterId) return { gueltig: false, grund: 'vermerk-herausgeberin' };
    if (zeilen[3] !== await _jwkThumbprint(hcs.publicKeyJwk)) return { gueltig: false, grund: 'vermerk-schluessel' };
    if (!abdruck || zeilen[4] !== abdruck) return { gueltig: false, grund: 'vermerk-inhalt' };
    return { gueltig: true, grund: null, signierstelle: scs.anbieterId, verlust: erneuert ? null : verlust };
  } catch (e) {
    return { gueltig: false, grund: 'vermerk-unlesbar' };
  }
}
/* Die eine Entscheidung „darf dieses signierte Modul wirken“: Prüfstelle im Register textsatz oder Signatur der Signierstelle.
   Ein Zertifikat der Art `signierstelle` gilt nie als Herausgeberin. Gibt die Stufe zurück, mit der das Modul wirkt:
   eine Kette ohne eigene Prüfung (`extern-ungeprueft`) wird durch die Signierstelle zu `extern-geprueft:signierstelle`. */
async function _einlassNurGeprueft(quelle, certRes, nutzlast, stufe, opts, bestand) {
  const hcs = _zertSubjekt(certRes);
  if (hcs && hcs.anbieterTyp === SIGNIERSTELLE_ANBIETERTYP) return { ok: false, grund: 'signierstelle-als-herausgeberin' };
  if (hcs && hcs.anbieterTyp === KAUFBELEG_ANBIETERTYP) return { ok: false, grund: 'kaufbeleg-als-herausgeberin' };
  /* Eigene Auslieferung (Entscheidung 29.11.2026): Autor und Prüfer ist Vivodepot selbst, die Prüfung ist der Release-Stand. Die
     Stufe `intern` folgt allein aus der Kette (`_modulPruefstufeAusZertifikat`: vivodepot/kern direkt unter dem Anker oder die
     eigene Treuhand), nie aus einem Feld des Moduls; ein fremdes Zertifikat erreicht sie nicht (Probe [Intern·fremd]). */
  if (stufe === 'intern') return { ok: true, stufe };
  if (nutzlast && nutzlast.modulTyp === 'textsatz' && stufe === 'extern-geprueft:pruefer') return { ok: true, stufe };
  const v = await _signierstelleVermerkPruefen(quelle, certRes, opts, bestand);
  if (!v.gueltig) return { ok: false, grund: v.grund, verlust: v.verlust || null };
  return { ok: true, stufe: stufe === 'extern-ungeprueft' ? 'extern-geprueft:signierstelle' : stufe, verlust: v.verlust };
}
/* Form eines Kaufbelegs (16.12.2026, K1b): die Nutzlast (base64url) ist genau die kanonische Form {buendelHash, datum, kaufKennung, typ}
   ohne Leerraum, mit typ "vivodepot-kaufbeleg/1", kaufKennung base64url (22 bis 86 Zeichen), buendelHash "sha256:" mit 64 Hex und
   datum als Kalendertag, den es gibt. Dieselben Regeln wie das Tor der Signierstelle; der Kern verlässt sich nicht auf das Tor.
   datum ist der Tag der Signatur, nicht der Kauftag. Liefert die Angaben oder null. Signatur und Zertifikat prüft der Einlass. */
function _kaufbelegFormPruefen(nutzlastB64u) {
  if (typeof nutzlastB64u !== 'string' || !/^[A-Za-z0-9_-]{1,5462}$/.test(nutzlastB64u)) return null;
  const bytes = _jwsB64uToBytes(nutzlastB64u);
  if (!bytes || bytes.length > 4096 || _jwsB64uFromBytes(bytes) !== nutzlastB64u) return null;
  let text, o;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); o = JSON.parse(text); } catch (_) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o) || Object.keys(o).length !== 4 || o.typ !== 'vivodepot-kaufbeleg/1') return null;
  if (typeof o.kaufKennung !== 'string' || !/^[A-Za-z0-9_-]{22,86}$/.test(o.kaufKennung)) return null;
  if (typeof o.buendelHash !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(o.buendelHash)) return null;
  if (typeof o.datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.datum)) return null;
  const [jj, mm, tt] = o.datum.split('-').map(Number);
  const d = new Date(Date.UTC(jj, mm - 1, tt));
  if (d.getUTCFullYear() !== jj || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== tt) return null;
  if (text !== JSON.stringify({ buendelHash: o.buendelHash, datum: o.datum, kaufKennung: o.kaufKennung, typ: o.typ })) return null;
  return Object.freeze({ buendelHash: o.buendelHash, datum: o.datum, kaufKennung: o.kaufKennung });
}
/* Kaufbeleg am Einlass (16.12.2026, K1b Schritt 1). Ein Bündel trägt `kaufbeleg: { jws, zertifikatJws }`: `jws` ist der Beleg der
   Signierstelle in JWS JSON General Serialization (RFC 7515 §7.2.1) mit genau zwei Signaturen, ES256 und ML-DSA-65 (klassisch nur ES256, obwohl die CID-Liste auch Ed25519 kennt), je unter einem
   `kid` aus `assertionMethod` des Zertifikats; `zertifikatJws` ist das Kaufbeleg-Zertifikat, doppelt signiert DIREKT unter dem
   Anker-Paar, mit der Art `vivodepot/kaufbeleg`. Dieses Zertifikat gilt nur für Kaufbelege: nie als Herausgeberin
   (`_einlassNurGeprueft`), nie als Signierstelle (dort zählt nur `vivodepot/signierstelle`), nie als Zwischenstufe. Umgekehrt trägt
   ein Zertifikat der Signierstelle keinen Kaufbeleg. Die Form prüft `_kaufbelegFormPruefen`; `buendelHash` ist der SHA-256 über
   `Kopf.Nutzlast` der Modulsignatur, wie Zeile 5 des Prüfvermerks. Fehlt der Beleg, ändert sich nichts; ist er da und gilt nicht,
   wird abgewiesen. Ob ein Bündel einen Beleg verlangen muss, sagt seine signierte Nutzlast (`kaufbelegPflicht`,
   K1b Schritt 1b, `_kaufbelegPflichtLesen`). Angenommen: die Kennung steht am Modul (`kaufKennung`, Meta wie `beleg`) und der Beleg im `beleg`.
   Beides geht in keinen Empfänger-Ausschnitt (`_ohneKaufbeleg`); das Fach nimmt ein Modul-Fach nur, wenn es im Ausschnitt gleich dem
   vollen Wert ist, also nie eines mit Kaufbeleg. Gesperrt wird das Kaufbeleg-Zertifikat wie die Signierstelle über WIDERRUFS_LISTE
   (Thumbprints aus verificationMethod, `_signierstelleWiderrufen`). */
/* Rückgabeliste (K1b): `sha256:<hex>` je zurückgegebener `kaufKennung` (SHA-256 über ihre UTF-8-Bytes), eingebettet wie
   WIDERRUFS_LISTE, leer bis zum ersten Fall, kein Netzabruf. Sie wirkt erst ab der Fassung, die sie trägt. Proben geben eine
   Liste über `opts.rueckgabeListe` mit; kein Aufruf der ausgelieferten Anwendung übergibt sie. */
const RUECKGABE_LISTE = Object.freeze([]);
async function _kaufKennungZurueckgegeben(kaufKennung, opts) {
  const liste = (opts && Array.isArray(opts.rueckgabeListe)) ? opts.rueckgabeListe : RUECKGABE_LISTE;
  if (!liste.length) return false;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kaufKennung));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return liste.includes('sha256:' + hex);
}
/* Liegt der Tag des Belegs in der Laufzeit seines Zertifikats (Tag von validFrom bis Tag des Endes)? Ohne Beginn und Ende nie.
   Der Belegtag ist ein Tag der Signierstelle (UTC), kein Kalendertag des Geräts: verglichen werden Zeitpunkte, der Tag reicht
   von 00:00 bis 24:00 UTC. So hängt das Ergebnis nicht von der Zeitzone des Geräts ab. */
function _kaufbelegDatumInLaufzeit(datum, zert, ende) {
  const beginn = CREDENTIAL_TIME.start(zert);
  if (typeof datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || beginn == null || ende == null) return false;
  const tagAnfang = Date.parse(datum + 'T00:00:00.000Z');
  const von = new Date(beginn).getTime(), bis = new Date(ende).getTime();
  if (isNaN(tagAnfang) || isNaN(von) || isNaN(bis)) return false;
  return tagAnfang + 86400000 > von && tagAnfang <= bis;
}
/* Nur die zwei Zeichenketten, nie was das Bündel sonst unter diesem Namen trägt. */
function _kaufbelegKopie(quelle) {
  const kb = quelle && quelle.kaufbeleg;
  if (!kb || typeof kb !== 'object' || typeof kb.jws !== 'string' || typeof kb.zertifikatJws !== 'string') return {};
  return { kaufbeleg: Object.freeze({ jws: kb.jws, zertifikatJws: kb.zertifikatJws }) };
}
/* Zeitbezug (K1b Schritt 1b, entschieden 17.12.2026 wie ZEITBEZUG am ANKER_SATZ): Ablauf ist kein Widerruf. Die Laufzeit des
   Kaufbeleg-Zertifikats gilt am `datum` des Belegs; ein Beleg aus der Laufzeit trägt dauerhaft, ein gekauftes Modul hört nie durch
   Zeitablauf auf zu wirken, auch nicht beim erneuten Einlesen (neues Gerät, neues Depot). Beide Wege, Einlass und Öffnen, prüfen das
   Zertifikat darum zum Ende seiner Laufzeit statt heute und das Belegdatum gegen die Laufzeit. Ein Widerruf des Schlüssels trifft jeden
   Beleg, gleich welches Datum er trägt (das Datum schreibt der Schlüsselhalter selbst), mit eigenem Grund: der Beleg muss erneuert
   werden. PFLEGE DER WIDERRUFSLISTE: ein widerrufener Kaufbeleg-Schlüssel bleibt auf der Liste, auch nach dem Ende seiner Laufzeit;
   wer ihn später erbeutet, datierte sonst in seine Laufzeit zurück. */
async function _kaufbelegPruefen(quelle, opts) {
  if (!quelle || typeof quelle.kaufbeleg === 'undefined') return { vorhanden: false };
  const nein = (grund) => ({ vorhanden: true, gueltig: false, grund });
  const kb = quelle.kaufbeleg;
  if (!kb || typeof kb !== 'object' || typeof kb.jws !== 'string' || typeof kb.zertifikatJws !== 'string') return nein('kaufbeleg-form');
  try {
    const o = Object.assign({}, opts);
    delete o.ausstellerZertifikatJws;   // direkt unter dem Anker, nie über eine Zwischenstufe
    o.nurAnkerSatz = true;
    const laufzeitEnde = _ketteEnde([kb.zertifikatJws]);
    const st = await verifiziereProviderCredential(kb.zertifikatJws, _bestandZeit(laufzeitEnde, o));
    const kcs = _zertSubjekt(st);
    const schluessel = (st && st.gueltig && st.doppelt === true && kcs) ? await _cidSchluesselLesen(kcs, { eigeneKette: true }) : null;
    if (!st || !st.gueltig || st.doppelt !== true || st.ausstellerAnbieterTyp || !kcs || kcs.anbieterTyp !== KAUFBELEG_ANBIETERTYP
        || typeof kcs.anbieterId !== 'string' || !kcs.anbieterId || kcs.id !== kcs.anbieterId || !schluessel || !schluessel.ok) {
      return nein('kaufbeleg-zertifikat');
    }
    if (schluessel.klassisch.alg !== 'ES256') return nein('kaufbeleg-zertifikat');   // K1b P.1: klassisch nur ES256, kein Ed25519 (Befund KAUFBELEG-ED25519-ANGENOMMEN)
    if (await _signierstelleWiderrufen(kcs, opts)) return nein('kaufbeleg-widerrufen');
    const vj = await _signierstelleVermerkJwsPruefen(kb.jws, schluessel);
    if (vj.grund) return nein('kaufbeleg-signatur');
    const angaben = _kaufbelegFormPruefen(vj.nutzlast);
    if (!angaben) return nein('kaufbeleg-form');
    if (!_kaufbelegDatumInLaufzeit(angaben.datum, _jwsUngeprueftLesen(kb.zertifikatJws).nutzlast, laufzeitEnde)) return nein('kaufbeleg-datum');
    const abdruck = await _modulSignaturAbdruck(quelle.modulSignaturJws);
    if (!abdruck || angaben.buendelHash !== 'sha256:' + abdruck) return nein('kaufbeleg-buendel');
    if (await _kaufKennungZurueckgegeben(angaben.kaufKennung, opts)) return nein('kaufbeleg-zurueckgegeben');
    return { vorhanden: true, gueltig: true, grund: null, kaufKennung: angaben.kaufKennung };
  } catch (e) {
    return nein('kaufbeleg-unlesbar');
  }
}
/* Kaufbeleg-Pflicht (K1b Schritt 1b): ein Modul verlangt einen Kaufbeleg, wenn seine SIGNIERTE Nutzlast `kaufbelegPflicht: true`
   trägt. Gelesen wird nur aus der geprüften Nutzlast der Modulsignatur, nie aus der gespeicherten Kopie oder einem Meta-Feld: wer
   das Feld in der Datei löscht, ändert an der Pflicht nichts. Fehlt das Feld, ist das Modul frei; jeder andere Wert als genau
   true ist fehlerhaft und weist ab. Rückgabe: true, false oder 'fehlerhaft'. Eine Regel für den Einlass
   (`modulEinlassenGeprueft`) und das Öffnen (`_modulBelegNachpruefen`). */
function _kaufbelegPflichtLesen(nutzlast) {
  if (!nutzlast || typeof nutzlast !== 'object' || !Object.prototype.hasOwnProperty.call(nutzlast, 'kaufbelegPflicht')) return false;
  return nutzlast.kaufbelegPflicht === true ? true : 'fehlerhaft';
}
/* Kennung und Beleg eines Kaufs bleiben in der Datei der Inhaberin: ein Modul ohne beides, für jeden Ausschnitt an Dritte. */
function _ohneKaufbeleg(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
  if (!('kaufKennung' in m) && !(m.beleg && typeof m.beleg === 'object' && 'kaufbeleg' in m.beleg)) return m;
  const c = Object.assign({}, m);
  delete c.kaufKennung;
  if (c.beleg && typeof c.beleg === 'object' && 'kaufbeleg' in c.beleg) {
    c.beleg = Object.assign({}, c.beleg);
    delete c.beleg.kaufbeleg;
  }
  return c;
}
async function modulEinlassenGeprueft(rohBundleText, ziel, opts) {
  let bundle;
  try { bundle = JSON.parse(rohBundleText); } catch (e) { return { angenommen: false, grund: 'kein-json', ungeprueft: true }; }
  if (!bundle || typeof bundle !== 'object' || typeof bundle.providerCredentialJws !== 'string' || typeof bundle.modulSignaturJws !== 'string') {
    return { angenommen: false, grund: 'kein-signiertes-bundle', ungeprueft: true };
  }
  const o = Object.assign({}, opts, typeof bundle.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: bundle.ausstellerZertifikatJws } : {});
  let certRes;
  try { certRes = await verifiziereProviderCredential(bundle.providerCredentialJws, o); }
  catch (e) { return { angenommen: false, grund: 'zertifikat-fehler', ungeprueft: true }; }
  if (!certRes || !certRes.gueltig) {
    return { angenommen: false, grund: (certRes && certRes.grund) || 'zertifikat-ungueltig', ungeprueft: true };
  }
  const tv = await _verifiziereTemplateSignatur(certRes.nutzlast, bundle.modulSignaturJws, o);
  if (!tv || !tv.gueltig) {
    return { angenommen: false, grund: (tv && tv.grund) || 'signatur-ungueltig', ungeprueft: true };
  }
  const cs = tv.anbieter || {};
  /* C1 (06.09.2026, "Der Beleg bleibt im Depot"): bis hierhin verließ nur `tv.nutzlast` diese
     Funktion — das Bündel selbst (`providerCredentialJws`, `modulSignaturJws`), mit dem genau
     DIESE Kette geprüft wurde, ging verloren. Ein Empfänger konnte danach nichts nachprüfen,
     nur lesen, was der Kern selbst behauptete. Dasselbe Muster wie `importierteVorlagen`
     (`_plan.beleg`, s. dort) — nur auf dem Erfolgspfad, nie mit ungeprüften Werten. */
  // _pruefstufeFuerModul ruft _modulPruefstufeAusZertifikat selbst auf und ergänzt bei einer
  // Prüfstelle Geltungsbereich UND Bindung an die Originalsätze (19.09.2026, Zertifikatsweg für
  // externe Prüfer) — hier statt der reinen Zertifikat-Stufe verwendet, ohne die zwei
  // canon-eigenen Ergänzungen (ausstellerZertifikatJws im Beleg, Zusicherungssätze-Eintrag) zu verlieren.
  const stufeErgebnis = _pruefstufeFuerModul(certRes, tv.nutzlast, { app: 'kern', sprache: _sprachBasisSprache(), wert: await _originaleSummeKern() });
  if (stufeErgebnis.ablehnen) return { angenommen: false, grund: stufeErgebnis.grund, ungeprueft: true };
  // Einlass nur geprüft (29.11.2026): ohne Signatur der Signierstelle (oder Prüfstelle im Register textsatz) kein Einlass.
  const nurGeprueft = await _einlassNurGeprueft(bundle, certRes, tv.nutzlast, stufeErgebnis.stufe, opts);
  if (!nurGeprueft.ok) return { angenommen: false, grund: nurGeprueft.grund, ungeprueft: true };
  // Kaufbeleg (K1b): ist einer da, muss er gelten; fehlt er, ändert sich nichts.
  const kauf = await _kaufbelegPruefen(bundle, opts);
  if (kauf.vorhanden && !kauf.gueltig) return { angenommen: false, grund: kauf.grund, ungeprueft: true };
  // Kaufbeleg-Pflicht (K1b Schritt 1b): verlangt die signierte Nutzlast einen Beleg, kommt das Modul ohne gültigen nicht hinein.
  const kaufPflicht = _kaufbelegPflichtLesen(tv.nutzlast);
  if (kaufPflicht === 'fehlerhaft') return { angenommen: false, grund: 'kaufbeleg-pflicht-fehlerhaft', ungeprueft: true };
  if (kaufPflicht === true && !kauf.gueltig) return { angenommen: false, grund: 'kaufbeleg-fehlt', ungeprueft: true };
  const pruefstufe = nurGeprueft.stufe;
  await _rememberOffice(cs, opts);
  const gepruefterBeleg = Object.assign({ providerCredentialJws: bundle.providerCredentialJws, modulSignaturJws: bundle.modulSignaturJws },
      typeof bundle.ausstellerZertifikatJws === 'string' ? { ausstellerZertifikatJws: bundle.ausstellerZertifikatJws } : {},
      _signierstelleVermerkKopie(bundle),
      kauf.gueltig ? Object.assign({ kaufKennung: kauf.kaufKennung }, _kaufbelegKopie(bundle)) : {});
  _PROOF_OFFICE.set(gepruefterBeleg, cs);
  const eingelassen = modulEinlassen(tv.nutzlast, ziel, cs.anbieterId || null, pruefstufe, gepruefterBeleg);
  // Schutz-Wagen S1: das eben geprüfte Modul gilt sofort als nachgeprüft (dieselbe Kette, eben gerechnet), nicht erst nach dem nächsten Öffnen.
  try {
    if (eingelassen && eingelassen.angenommen) {
      const reg = _einlassRegisterFuer(tv.nutzlast.modulTyp);
      const fp = _modulFingerabdruck(tv.nutzlast);
      const dz = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
      const fach = (reg && dz && Array.isArray(dz[reg.slot])) ? dz[reg.slot] : [];
      for (const m of fach) if (m && typeof m === 'object' && _modulFingerabdruck(m) === fp) _modulBelegMerken(m, { stufe: pruefstufe, anbieterId: cs.anbieterId || null, herausgeberName: _herausgeberNameAusZertifikat(cs) }, fp);
    }
  } catch (e) { /* Vertrauen ist ein Zusatz, nie ein Grund, einen Einlass zu brechen */ }
  // Ein eben eingelassenes, geprüftes Sprachmodul gilt sofort für Zusicherungssätze (beim nächsten Öffnen prüft `_textsatzModuleBelegPruefen` neu).
  try {
    if (eingelassen && eingelassen.angenommen && tv.nutzlast && tv.nutzlast.modulTyp === 'textsatz') {
      _textsatzBelegtEintragen(tv.nutzlast, pruefstufe, cs.anbieterId || null);
    }
  } catch (e) { /* Vertrauen ist ein Zusatz, nie ein Grund, einen Einlass zu brechen */ }
  return eingelassen;
}
/* Trägt dieses Depot mindestens ein eingelassenes Modul, das Vivodepots eigene Prüfkette
   verlassen hat? Die Frage, die der sichtbare Hinweis stellt — und sie wird über ALLE
   Register gestellt, nicht je Register einzeln: die Bürgerin interessiert nicht, in welchem
   Slot so etwas liegt.
   Nachtrag (27.08.2026, U2-ADR-181-Anzeige): früher NUR `ungeprueft===true` (unsigniert
   selbst eingelassen). Jetzt zusätzlich jedes signierte Modul, dessen `pruefstufe` NICHT
   'intern' ist — 'extern-geprueft:<rolle>' UND 'extern-ungeprueft' zählen mit, denn beide
   haben die Kette verlassen (Kriterium ist "fremd", nicht "unsigniert"). Ein
   'extern-ungeprueft'-Modul war vorher UNSICHTBAR: `ungeprueft` wird von `modulEinlassen`
   für JEDES signierte Modul auf `false` gesetzt, unabhängig von `pruefstufe` — der alte
   Filter verlor diesen Fall komplett. `pruefstufe:'intern'` bleibt bewusst draußen:
   Vivodepots eigene signierte Inhalte brauchen kein Fremd-Signal. */
/* U2-ADR-186 (01.09.2026) — bis dahin las diese Funktion die ROHEN Depot-Slots und rief
   `reg.pruefen` nie: ein Modul, das die Strukturprüfung beim Laden nicht mehr besteht (z. B.
   weil eine neuere App-Fassung den Kontrakt verschärft hat, s. Bruch 1 im zugehörigen Bericht),
   verschwand aus der Navigation/den Bereichen, stand hier aber unverändert als „eingelassen,
   geprüft" — die Bürgerin konnte den Widerspruch nicht bemerken. Jetzt wird jedes Modul GENAU
   mit demselben Prüfer erneut geprüft, den auch der Ladeweg für dieses Register nutzt
   (`reg.pruefen`, dieselbe Funktion, kein zweiter Prüfweg) — ein Register unterscheidet sich in
   seiner Prüfung, nicht im Weg hierher (U2-ADR-145 Punkt 1). Fällt die Prüfung durch, erscheint
   das Modul als AUSGEFALLEN statt als eingelassen; der `grund` reist mit, wird aber bewusst NICHT
   wörtlich in der Bürgertext-Zeile gezeigt (kein Technik-Jargon wie „bereiche" oder
   „moduleVersion", U2-ADR-095) — eine Sitzung, die den technischen Grund braucht, findet ihn hier
   im Rückgabewert. */
/* Der Name einer eingelassenen Erweiterung in der Benutzersicht (07.10.2026, „auf keinen Fall steht irgendwo "ohne Bezeichnung"“):
   immer die Art der Erweiterung in Worten, dahinter der Name, den sie selbst trägt, sonst die Namen ihrer Bereiche — nie Typ,
   Kennung oder Herkunftskürzel. Eine Beschriftungs-Erweiterung nennt dazu ihre Sprache. Der eigene Name ist eine Selbstauskunft
   der Datei: er steht darum nie allein, sondern hinter der Art, und die Anzeige setzt den geprüften Herkunftsstand daneben
   (Zusatz in den Einstellungen, Satz der Sperrmeldung). Ein Modul, das sich „Vivodepot …“ nennt, sieht so nie wie ab Werk aus. */
function _modulAnzeigeName(typ, m) {
  const text = (x) => (x && typeof x === 'object') ? _sprachvarianteRepraesentativ(x) : x;
  const art = ({
    textsatz: STRINGS.modulArtTextsatz, stellensatz: STRINGS.modulArtStellensatz, rechtsraum: STRINGS.modulArtRechtsraum,
    institutionsArt: STRINGS.modulArtInstitutionsArt, blattformat: STRINGS.modulArtBlattformat, bedingungskatalog: STRINGS.modulArtBedingungskatalog,
    format: STRINGS.modulArtFormat, bereich: STRINGS.modulArtBereich, situation: STRINGS.modulArtSituation, wizard: STRINGS.modulArtWizard,
    ereignisAchse: STRINGS.modulArtEreignisAchse, angehoerigenVorlage: STRINGS.modulArtAngehoerigenVorlage, branding: STRINGS.modulArtBranding,
    logikModul: STRINGS.modulArtLogikModul, erscheinung: STRINGS.modulArtErscheinung,
    lokalesModell: STRINGS.modulArtLokalesModell,
    gegenstelle: STRINGS.modulArtGegenstelle,
  })[typ];
  const eigen = m ? text(m.titel || m.name || m.label) : null;
  if (eigen && String(eigen).trim()) return art + ' · ' + String(eigen).trim();
  if (typ === 'bereich' && m && m.bereiche && typeof m.bereiche === 'object') {
    const namen = Object.values(m.bereiche).map((b) => b && text(b.label)).filter((x) => x && String(x).trim());
    if (namen.length) return art + ' · ' + listed(namen);
  }
  if (typ === 'rechtsraum' && m && typeof m.rechtsraum === 'string') {
    const name = _rechtsraumTextLesen(m.rechtsraum, '.name');   // der Name steht im Textsatz-Modul des Rechtsraums (03.12.2026)
    if (name) return art + ' · ' + name;
  }
  if (typ === 'textsatz' && m && typeof m.sprache === 'string') {
    try {
      const sprache = new Intl.DisplayNames([m.sprache], { type: 'language' }).of(m.sprache);
      if (sprache && sprache !== m.sprache) return art + ' · ' + sprache;
    } catch (e) { /* Sprache unbekannt: die Art allein */ }
  }
  return art;
}
/* Was eine Erweiterung ändert, in einem Satz je Art (VD-SEC-009 S5, 16.10.2026): wer wählt, muss sehen, worauf die Wahl wirkt —
   ein „ja“ zu einem Namen allein ist keine Wahl. Wie der Name ohne Rückfall (07.10.2026); tests/namen-vollstaendig.test.js hält,
   dass jede Art eines Einlass-Registers in jedem Produkt ihren Satz hat. */
function _modulWirkung(typ) {
  return ({
    textsatz: STRINGS.modulWirkungTextsatz, stellensatz: STRINGS.modulWirkungStellensatz, rechtsraum: STRINGS.modulWirkungRechtsraum,
    institutionsArt: STRINGS.modulWirkungInstitutionsArt, blattformat: STRINGS.modulWirkungBlattformat, bedingungskatalog: STRINGS.modulWirkungBedingungskatalog,
    format: STRINGS.modulWirkungFormat, bereich: STRINGS.modulWirkungBereich, situation: STRINGS.modulWirkungSituation, wizard: STRINGS.modulWirkungWizard,
    ereignisAchse: STRINGS.modulWirkungEreignisAchse, angehoerigenVorlage: STRINGS.modulWirkungAngehoerigenVorlage, branding: STRINGS.modulWirkungBranding,
    logikModul: STRINGS.modulWirkungLogikModul, erscheinung: STRINGS.modulWirkungErscheinung,
    lokalesModell: STRINGS.modulWirkungLokalesModell,
    gegenstelle: STRINGS.modulWirkungGegenstelle,
  })[typ];
}
function eingelasseneModule(ziel) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const raus = [];
  try {
    if (!d) return raus;
    for (const reg of EINLASS_REGISTER) {
      for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
        if (!m) continue;
        let geprueft = null;
        try { geprueft = reg.pruefen(m); } catch (e) { geprueft = { gueltig: false, grund: 'fehler' }; }
        if (!geprueft || !geprueft.gueltig) {
          raus.push({ typ: reg.typ, kennung: reg.kennung(m), name: _modulAnzeigeName(reg.typ, m), eingelassenAm: m.eingelassenAm || null,
            pruefstufe: null, ausgefallen: true, grund: (geprueft && geprueft.grund) || 'ungueltig' });
          continue;
        }
        /* U2-ADR-258 (04.09.2026): der dritte Fall, der bis dahin GAR NICHT gelistet wurde —
           ein Modul ohne jede Marke (`ungeprueft` fehlt, `pruefstufe` fehlt). Es stammt aus
           einem Depot, das VOR der Marken-Erzwingung entstand. Vorher fiel es durch `fremd`
           hindurch und war unsichtbar; unsichtbar sah aus wie „in Ordnung". Jetzt erscheint es
           mit der einzig ehrlichen Aussage: unbekannt. */
        /* Wahl statt Schalter (Schutz-Wagen): ein mitgereistes, nicht gewähltes Modul zählt nie als geprüft und nie als
           „ab Werk“, gleich was es über sich selbst sagt; es steht immer in der Liste, mit dem Vermerk. Ein wirksames
           Fremdmodul, das Texte der Schutzliste mitbringt, bekommt Vermerk C (sie wurden nicht übernommen). */
        const nichtGewaehlt = _depotModulNichtGewaehlt(reg.slot, m);
        const stand = nichtGewaehlt ? 'ungeprueft' : modulHerkunftStand(m);
        // Schutz-Wagen S2: Prüfstufe nur aus der Ladeprüfung; ohne nachgeprüften Beleg ist ein Modul fremd, gleich was es über sich sagt.
        const beleg = nichtGewaehlt ? null : modulBelegGeprueft(m);
        const fremd = nichtGewaehlt || !beleg || beleg.stufe !== 'intern';
        const teilweiseErsetzt = !nichtGewaehlt && !_abWerkHerkunft(m) && reg.typ === 'textsatz' && !!m.texte && typeof m.texte === 'object'
          && Object.keys(m.texte).some((k) => _istSchutzKennung(k) || _istSchutzKennung(_textsatzKennungAltZuNeu(k)));
        if (fremd || stand === 'unbekannt') raus.push({ typ: reg.typ, kennung: reg.kennung(m), name: _modulAnzeigeName(reg.typ, m), eingelassenAm: m.eingelassenAm || null, nichtGewaehlt, teilweiseErsetzt,
          verlust: modulBelegVerlust(m),
          pruefstufe: beleg ? beleg.stufe : null, herausgeberName: beleg ? (beleg.herausgeberName || null) : null, herkunft: stand, ausgefallen: false, grund: null,
          // Abnahme 17.09.2026 (P-EN-20/21): ein Titel, wo das Modul einen trägt, und die Ab-Werk-Marke —
          // ein eingebautes Modul ist kein selbst eingelassenes, auch wenn es keine Signatur trägt.
          titel: (reg.typ === 'logikModul' && m.id) ? _dokumentTextsatzText(_typFuerModulId(m.id), 'name', _logikModulTitel(m) || '') : null,
          abWerk: !nichtGewaehlt && _abWerkHerkunft(m) });
      }
    }
  } catch (e) { /* defensiv */ }
  return raus;
}

/* ══ U2-ADR-258 — DIE HERKUNFT EINES MODULS REIST BIS ZUM EMPFÄNGER ═══════════════════════
   DER BEFUND (18.08.2026, „Fremdweg gemessen"; nachgemessen 04.09.2026): der Kern WEISS seit
   U2-ADR-181, ob ein Modul geprüft ist — `ungeprueft` und `pruefstufe` stehen am Modul. Der
   Empfänger erfuhr es nie: beide Felder kamen in `vivodepot-lesen.html` null Mal vor und
   erreichten weder den PDF- noch den Datensatz-Weg (gemessen: das letzte Vorkommen beider
   Felder im Kern lag bei Zeile ~38024, der erste PDF-Zeichenweg beginnt bei ~41220). Ein
   Dokument aus einem selbstgebauten Modul sah beim Empfänger aus wie eines aus einem
   signierten.

   ─── DREI STÄNDE, UND DER DRITTE IST DER WICHTIGSTE ──────────────────────────────────────
     'geprueft' — eine Signaturkette wurde WIRKLICH geprüft. `ungeprueft === false` wird an
                    GENAU EINER Stelle gesetzt (`modulEinlassen`, im Zweig mit geprüfter
                    Anbieterkennung) — es gibt keinen zweiten Weg, auf dem dieser Wert entsteht.
     'ungeprueft' — das Modul sagt selbst, dass niemand es geprüft hat (`ungeprueft === true`).
                    Hierunter fällt AUCH `pruefstufe: 'extern-ungeprueft'`: dort wurde zwar eine
                    Signatur geprüft, aber die Kette endet bei niemandem, den Vivodepot anerkennt.
                    Der rohe `pruefstufe`-Wert bleibt je Modul erhalten, damit nichts verlorengeht.
     'unbekannt' — das Modul trägt gar keine Marke. Ein Depot, das vor dieser Änderung
                    entstand, WEISS es schlicht nicht. „Unbekannt" ist dann die einzige ehrliche
                    Aussage — nicht „geprüft" und nicht „ungeprüft" (Auflage 3).

   ─── DIE SEMANTIK DER ABWESENHEIT (Auflage 2, 04.09.2026) ────────────────
   OHNE KENNZEICHNUNG GILT UNGEPRÜFT. `modulHerkunftGiltAlsGeprueft` gibt nur dann `true`, wenn
   ausdrücklich „geprüft" dasteht und NICHTS daneben. Fehlend, leer, unbekannt, unlesbar,
   fremdgeformt — nichts davon zählt als geprüft. Das löst den Fork-Fall unten auf: eine fremde
   Fassung, die die Angabe wegläßt, erzeugt damit Dokumente, die als ungeprüft GELTEN. Ihr
   Schweigen ist selbst das Signal.
   „Unbekannt" bleibt trotzdem die ehrliche ANZEIGE für ein Bestandsdepot. Beides gilt: ehrlich
   angezeigt, und zählt nicht als geprüft. Das ist kein Widerspruch — Anzeige und Bewertung sind
   zwei Fragen.

   ─── WAS DIESE KENNZEICHNUNG NICHT IST (Auflage 5) ───────────────────────────────────────
   SIE IST KEINE SICHERHEITSGRENZE. Der Kern steht unter EUPL-1.2; eine geforkte Fassung kann
   sie entfernen. Sie schützt die Nutzerin der ECHTEN Anwendung davor, dass ihr unbemerkt ein
   fremdes Modul untergeschoben wird — nicht gegen jemanden, der eine eigene Fassung ausliefert.
   Niemand soll sie später für mehr halten, als sie ist.

   UND SIE DECKT KEINEN ZWANG (Auflage 3 des Nachtrags). Sie deckt TÄUSCHUNG ab — das unbemerkte
   Unterschieben eines Moduls. Wer danebensteht und verlangt, dass ein Modul geladen wird, hält
   bei einem Hinweis nicht inne. Dieser Fall bleibt im Bedrohungsmodell OFFEN und darf durch
   diese Änderung nicht als gelöst erscheinen.

   ─── NICHT ABSCHALTBAR (Auflage 2 des Ursprungsauftrags) ─────────────────────────────────
   Keine der Funktionen hier nimmt einen Schalter, eine Einstellung oder einen Parameter, der
   die Angabe unterdrückt. `modulHerkunftBerechnen` liest allein das Depot; die Ausgabewege
   (Datensatz, PDF-Fuß) rufen sie ohne Optionen. Ein Rot-Test hält das fest. */
const MODUL_HERKUNFT_FORMAT = 1;
function modulHerkunftStand(m) {
  if (!m || typeof m !== 'object') return 'unbekannt';
  /* Schutz-Wagen S2 (04.10.2026): „geprüft“ NUR aus der Ladeprüfung beim Öffnen (modulBelegGeprueft: Kette gegen den Anker,
     Fach passend, Inhalt gleich der signierten Nutzlast). Die Felder des Moduls dürfen nur abstufen — ein Modul, das etwas über sich
     sagt, ohne es zu belegen, ist „ungeprüft“; eines ohne jede Angabe „unbekannt“ (Semantik der Abwesenheit) —, nie heraufstufen. */
  const beleg = modulBelegGeprueft(m);
  if (beleg) {
    // Eine Kette, die bei niemandem Anerkanntem endet, ist keine geprüfte HERKUNFT (s. oben, 'ungeprueft').
    return beleg.stufe === 'extern-ungeprueft' ? 'ungeprueft' : 'geprueft';
  }
  if (m.ungeprueft === true || m.ungeprueft === false || m.beleg) return 'ungeprueft';
  return 'unbekannt';
}
/* Der REINE Befund über ein Depot: wie viele Module, und welchen Stand hat jedes. Liest nur,
   wirft nie, nimmt keine Optionen. Läuft über DIESELBE Registerliste wie der Einlassweg
   (`EINLASS_REGISTER`) — ein zweites Verzeichnis über dieselbe Sache liefe auseinander. */
function modulHerkunftBerechnen(ziel) {
  /* Nachtrag U2-ADR-258 (08.11.2026): ein nicht gewähltes Modul hat kein Dokument geformt. Nach außen steht es nur als Zahl
     (`nichtGewaehlt`), sein Eintrag ohne Kennung; gezählt wird es weiter als „ungeprüft“, die Angabe stuft nur herab. */
  const raus = { format: MODUL_HERKUNFT_FORMAT, geprueft: 0, ungeprueft: 0, unbekannt: 0, nichtGewaehlt: 0, module: [] };
  try {
    const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
    if (!d) return raus;
    for (const reg of EINLASS_REGISTER) {
      for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
        if (!m || typeof m !== 'object') continue;
        // Eingebacken ist ausgeliefert, nicht angedockt: ein Ab-Werk-Modul (Marke vom Kern, s.
        // Ab-Werk-Einlass) zählt in keiner Spalte der Herkunft (cross-20, 15.09.2026).
        /* Selbst-Einlass-Sperre (04.10.2026): „ab Werk“ nur bei Inhaltsgleichheit mit der Saat, nie nach dem Feld
           `abWerk`; ein gesperrtes, mitgereistes Modul zählt nie als geprüft, gleich was es über sich selbst sagt. */
        if (_abWerkHerkunft(m)) continue;
        const stand = _depotModulNichtGewaehlt(reg.slot, m) ? 'ungeprueft' : modulHerkunftStand(m);
        raus[stand]++;
        const nichtGewaehlt = _depotModulNichtGewaehlt(reg.slot, m);
        if (nichtGewaehlt) raus.nichtGewaehlt++;
        let kennung = null;
        try { kennung = reg.kennung(m); } catch (e) { kennung = null; }
        const kennungNachAussen = nichtGewaehlt ? null : kennung;
        raus.module.push({ typ: reg.typ, kennung: kennungNachAussen == null ? null : String(kennungNachAussen), stand: stand,
          stufe: ((modulBelegGeprueft(m) || {}).stufe || null) });
      }
    }
    /* Bereiche „aus der Datei“ (Befund MITSCHRIFT-AB-WERK-NACH-POSITION, 11.10.2026): eine Bereichsdefinition der Mitschrift, die
       das Produkt nicht selbst führt und die nicht als ausgeliefert erkannt ist, wird gezeigt und zählt hier als Erweiterung ohne
       geprüfte Herkunft. Vorher zählte die Mitschrift gar nicht: wer eine Definition dorthin legte, blieb in der Herkunft unsichtbar. */
    const gezaehlt = Object.create(null);
    for (const [id, definition] of _mitschriftBereichsDefinitionen(d)) {
      if (gezaehlt[id] || !definition || typeof definition !== 'object') continue;
      if (BEREICH_IDS_EINGEBAUT.indexOf(id) >= 0 || (Array.isArray(SEKTOREN) && SEKTOREN.some((s) => s && s.id === id))) continue;
      if (_bereichsDefinitionAusgeliefert(definition)) continue;
      gezaehlt[id] = true;
      raus.ungeprueft++;
      raus.module.push({ typ: 'bereich', kennung: id, stand: 'ungeprueft', stufe: null });
    }
    /* Sprach-Mitschrift „aus der Datei“ (08.11.2026): ohne Ab-Werk-Abdruck
       wirken ihre Texte außerhalb der Schutzliste und ihre übrigen Regeln, ihre Sprache wird wählbar. Sie zählt darum wie in der
       Lese-App (MITSCHRIFT_ARTEN_NACH_INHALT_LESEN) als Erweiterung ohne geprüfte Herkunft. Die übrigen Arten der Mitschrift wirken
       im Kern nicht und zählen hier nicht. */
    const msSprache = (d.abWerkMitschrift && typeof d.abWerkMitschrift === 'object') ? d.abWerkMitschrift.sprache : null;
    for (const m of (Array.isArray(msSprache) ? msSprache : (msSprache ? [msSprache] : []))) {
      if (!m || typeof m !== 'object' || _abWerkHerkunft(m)) continue;
      raus.ungeprueft += 1;   // die Mitschrift stuft nur herab, nie zu „geprüft“
      raus.module.push({ typ: 'textsatz', kennung: 'abWerkMitschrift.sprache', stand: 'ungeprueft', stufe: null });
    }
  } catch (e) { /* defensiv — eine Herkunftsangabe darf nie ein Dokument verhindern */ }
  return raus;
}
/* Die EINE Auswertung, die überall gilt — Kern wie Lese-App. Nur ein ausdrückliches „geprüft"
   und NICHTS daneben zählt. Siehe „Semantik der Abwesenheit" oben. */
function modulHerkunftGiltAlsGeprueft(h) {
  if (!h || typeof h !== 'object') return false;
  if (!Number.isInteger(h.geprueft) || h.geprueft < 1) return false;
  return h.ungeprueft === 0 && h.unbekannt === 0;
}
// Wie viele Module ohne geprüfte Herkunft — „ungeprueft" und „unbekannt" zusammen. Beide sind
// dasselbe für die Frage „steht jemand dafür ein": nein.
function modulHerkunftOhnePruefung(h) {
  if (!h || typeof h !== 'object') return 0;
  return (Number.isInteger(h.ungeprueft) ? h.ungeprueft : 0) + (Number.isInteger(h.unbekannt) ? h.unbekannt : 0);
}
function modulHerkunftAnzahl(h) {
  if (!h || typeof h !== 'object') return 0;
  return (Number.isInteger(h.geprueft) ? h.geprueft : 0) + modulHerkunftOhnePruefung(h);
}
/* Der Satz am Bildschirm. Sachlich, ohne Angstmache (Auflage 4): „ohne geprüfte Herkunft" ist
   eine Angabe über die Herkunft, keine Aussage über die Qualität. */
function modulHerkunftSatz(h) {
  const n = modulHerkunftAnzahl(h), m = modulHerkunftOhnePruefung(h);
  if (!n) return STRINGS.herkunftSatzKeine;
  if (!m) return STRINGS.herkunftSatzAlleGeprueft.replace('{n}', String(n));
  return STRINGS.herkunftSatzTeilweise.replace('{n}', String(n)).replace('{m}', String(m));
}
/* Dasselbe, kurz genug für eine Fußzeile. Ohne Erweiterung steht im Fuß nichts dazu, ein Leerstring
   (Nachtrag U2-ADR-258 vom 25.11.2026: „Wenn es keine Erweiterungen gibt, muss da auch keine
   Erweiterungen drinstehen.“). Der Bildschirm sagt es weiter ausdrücklich (modulHerkunftSatz). */
function modulHerkunftFussText(h) {
  const n = modulHerkunftAnzahl(h), m = modulHerkunftOhnePruefung(h);
  if (!n) return '';
  if (!m) return STRINGS.dokHerkunftFussAlleGeprueft.replace('{n}', String(n));
  return STRINGS.dokHerkunftFussTeilweise.replace('{n}', String(n)).replace('{m}', String(m));
}

/* ══ U2-ADR-259 — die zweite Angabe auf demselben Weg ══════════════════════════════════════
   Ein Depot läuft für immer (Datei + Passwort genügen, kein Server schaltet ab) — das
   Versprechen, kein Mangel. Die Folge: es altert still. Ein angedocktes Modul, ein Jahr
   später erzeugt, trägt noch dieselben Paragraphen wie am Tag des Einlasses, ohne dass jemand
   es merkt — dieselbe Fehlerklasse wie U2-ADR-258 (Herkunft), eine Angabe statt einer Sperre.

   BEWUSST NUR DIE MODUL-SEITE (moduleVersion), NICHT katalogStand — benannte Lücke, keine
   vergessene: katalogStand sitzt auf einzelnen vorsorge_instrumente-Einträgen (Feld-Ebene),
   nicht auf angedockten Modulen (EINLASS_REGISTER-Ebene). Beide in eine Zahl zu zwingen wäre
   die Zahl ohne Deckung, die Auflage 4 ausdrücklich ausschließt — sie bleiben getrennt, bis
   ein eigener Bau für die Feld-Ebene folgt.

   Dieselbe Registerliste wie modulHerkunftBerechnen (EINLASS_REGISTER) — ein zweites
   Verzeichnis über dieselbe Sache liefe auseinander. Keine Optionen, kein Schalter (Auflage 2):
   `moduleStandBerechnen` liest allein das Depot, die Ausgabewege rufen sie ohne Vorbehalt. */
const MODUL_STAND_FORMAT = 1;
function moduleStandBerechnen(ziel) {
  // Nachtrag U2-ADR-258: ein nicht gewähltes Modul nach außen nur als Zahl (s. modulHerkunftBerechnen).
  const raus = { format: MODUL_STAND_FORMAT, unbekannt: 0, nichtGewaehlt: 0, module: [] };
  try {
    const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
    if (!d) return raus;
    for (const reg of EINLASS_REGISTER) {
      for (const m of (Array.isArray(d[reg.slot]) ? d[reg.slot] : [])) {
        if (!m || typeof m !== 'object') continue;
        // Ehrlich bei Unwissen (Auflage 3): kein moduleVersion-Feld heißt „unbekannt", nicht
        // geraten und nicht als 0 behauptet — 0 wäre eine erfundene Zahl ohne Deckung.
        const version = Number.isInteger(m.moduleVersion) ? m.moduleVersion : null;
        if (version === null) raus.unbekannt++;
        const nichtGewaehlt = _depotModulNichtGewaehlt(reg.slot, m);
        if (nichtGewaehlt) raus.nichtGewaehlt++;
        let kennung = null;
        try { kennung = reg.kennung(m); } catch (e) { kennung = null; }
        const kennungNachAussen = nichtGewaehlt ? null : kennung;
        raus.module.push({ typ: reg.typ, kennung: kennungNachAussen == null ? null : String(kennungNachAussen), version });
      }
    }
  } catch (e) { /* defensiv — eine Stand-Angabe darf nie ein Dokument verhindern */ }
  return raus;
}
function moduleStandAnzahl(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.module)) return 0;
  return s.module.length;
}
/* Der Satz am Bildschirm. Sachlich, ohne Angstmache (Auflage 5): ein alter Stand ist alt,
   nicht falsch — dieser Satz nennt nur, ob der Stand bekannt ist, nie ob er aktuell ist. */
function moduleStandSatz(s) {
  const n = moduleStandAnzahl(s), u = (s && Number.isInteger(s.unbekannt)) ? s.unbekannt : 0;
  if (!n) return STRINGS.standSatzKeine;
  if (!u) return STRINGS.standSatzBekannt.replace('{n}', String(n));
  return STRINGS.standSatzTeilweise.replace('{n}', String(n)).replace('{m}', String(u));
}
/* Dasselbe, kurz genug für eine Fußzeile; ohne Erweiterung ein Leerstring wie bei modulHerkunftFussText. */
function moduleStandFussText(s) {
  const n = moduleStandAnzahl(s), u = (s && Number.isInteger(s.unbekannt)) ? s.unbekannt : 0;
  if (!n) return '';
  if (!u) return STRINGS.dokStandFussBekannt.replace('{n}', String(n));
  return STRINGS.dokStandFussTeilweise.replace('{n}', String(n)).replace('{m}', String(u));
}

/* Gerüst-Schnitt S3 (20.09.2026) — DIE AB-WERK-SAAT für Rechtsraum: das Gerüst trägt keinen Katalog. Jedes
   Rechtsraum-Modul, auch das deutsche, kommt als Moduldatei des Produkts in AB_WERK_RECHTSRAUM_PRODUKT (LISTEN-Typ)
   und wird in die Registry gesät. ZWEI Aufrufstellen: hier als Anfangswert, und erneut als erster Schritt in
   `_rechtsraumModuleAusDepotAnmelden`, sonst würde deren Reset auf `Object.create(null)` die Saat beim ersten
   echten Depot-Laden verlieren.
   Reserviert ist am Einlass der Code jedes Moduls dieser Saat (`_rechtsraumCodeAbWerk`, R1); im nackten Gerüst keiner. */
/* „Zwei ungebaute Achsen" (10.09.2026) — Spiegel von AB_WERK_BRANDING_PRODUKT/AB_WERK_SPRACHE_PRODUKT: ein
   KONFEKTIONIERTES Produkt bringt seine Rechtsraum-Module als Ab-Werk-Saat mit; mehrere Rechtsräume stehen
   nebeneinander (keyed nach `rechtsraum`).
   Jede Region wird ohne Vertrauensargument geprüft: eine eingebackene Region genießt kein höheres
   Vertrauen als ein Modul von außen (dieselbe Prüf-Funktion wie am EINLASS_REGISTER-Weg), Rot-Beweis in
   die Probe zur Rechtsraum-Achse. */
/* AB_WERK_RECHTSRAUM_PRODUKT:BEGIN */
const AB_WERK_RECHTSRAUM_PRODUKT = [];
/* AB_WERK_RECHTSRAUM_PRODUKT:END */
function _rechtsraumAbWerkRegistrySeed() {
  const registry = Object.create(null);
  // Gerüst-Schnitt S3: der deutsche Katalog kommt wie jeder andere Rechtsraum aus einer Modul-Datei des Produkts.
  // Jede Region wird OHNE Vertrauensargument geprüft (dieselbe Funktion wie am EINLASS_REGISTER-Weg).
  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {
    const produktFehler = validateRechtsraumModul(modul);
    if (produktFehler) continue;
    const { typen: produktTypen } = _rechtsraumModulUebersetzen(modul);
    if (Object.keys(produktTypen).length) registry[rechtsraumKennung(modul.rechtsraum)] = produktTypen;   // U2-ADR-477
  }
  return registry;
}
/* U2-ADR-482 (04.10.2026) — Codelisten und Feldbindungen kommen NUR aus der Ab-Werk-Saat: dieselbe Schleife,
   dieselbe Prüfung wie `_rechtsraumAbWerkRegistrySeed` direkt darüber (ein ungültiges Modul fällt hier wie dort ganz weg).
   `data.rechtsraumModule` wird für Listen und Bindungen NIE gelesen — auch kein Modul, das die Selbst-Einlass-Sperre
   durchließe. Ein eingelassenes Modul mit eigener Staatsangehörigkeitsliste ändert darum weder Auswahl noch Ausgabe
   (Bedingung der Gegenlesung, mit Rot-Beweis). Einmal beim Laden berechnet:
   AB_WERK_RECHTSRAUM_PRODUKT ist eine Konstante. */
function _rechtsraumAbWerkListenSeed() {
  const registry = Object.create(null);
  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {
    if (validateRechtsraumModul(modul)) continue;
    if (!Object.keys(_rechtsraumModulUebersetzen(modul).typen).length) continue;
    registry[rechtsraumCodeNormalisieren(modul.rechtsraum)] = _rechtsraumListenUebersetzen(modul);
  }
  return Object.freeze(registry);
}
const _RECHTSRAUM_LISTEN_AB_WERK = _rechtsraumAbWerkListenSeed();

/* Die Bindung eines Feldes an eine Codeliste des Templates der Zusammenstellung — die EINE Lesestelle. Gelesen über das
   Ab-Werk-Modul des Rechtsraums der Zusammenstellung (`_rechtsraumModulDerZusammenstellung`, U2-ADR-504 §3), nie über
   `data` oder die Registry — KEIN Rückfall, auch nicht auf „DE“. Ohne Rechtsraum der Zusammenstellung, ohne Bindung oder
   ohne die gebundene Liste: null. Dann bleibt das Feld leer, mit Hinweis; es wird nie aus Sprache, Oberfläche oder Freitext
   geraten. */
function rechtsraumFeldBindung(kennung) {
  const modul = _rechtsraumModulDerZusammenstellung();
  if (!modul) return null;
  const rr = rechtsraumCodeNormalisieren(modul.rechtsraum);
  const tpl = _RECHTSRAUM_LISTEN_AB_WERK[rr];
  if (!tpl) return null;
  const b = tpl.felder[kennung];
  if (!b) return null;
  const liste = tpl.codeListen[b.codeListe];
  return liste ? Object.freeze({ rechtsraum: rr, mehrfach: b.mehrfach, liste }) : null;
}
/* Felder, die das Gerüst als „Code aus der Liste des Rechtsraum-Templates“ führt. Das Gerüst kennt nur DASS das Feld ein Code
   ist (der Identitätsnachweis verlangt einen Code), nicht welche Liste — die Liste und ihre Bindung stehen im Template. */
// Which fields these are says the module `bereich-ablauf` (`codeFields`): per field the functions that translate the codes of its list.
function codeFieldList(kennung) { return _eigenerWert(_BEREICH_ABLAUF.codeFields || {}, kennung) || null; }
function rechtsraumCodefeld(sektorId, feldId) { return !!codeFieldList(sektorId + '.' + feldId); }
/* Nachtrag 02.12.2026: eine Codeliste des Rechtsraum-Moduls der Zusammenstellung über ihre systemId, für die Auswahl eines Antrags.
   Dieselbe Quelle wie die Feldbindung (Ab-Werk-Saat), kein Rückfall. */
/* Nachtrag 02.12.2026: die Kennungsform `id` des Rechtsraums der Zusammenstellung, oder null (kein Rückfall auf „DE“). */
function rechtsraumKennungsform(id) {
  const modul = _rechtsraumModulDerZusammenstellung();
  if (!modul) return null;
  const tpl = _RECHTSRAUM_LISTEN_AB_WERK[rechtsraumCodeNormalisieren(modul.rechtsraum)];
  return (tpl && tpl.kennungsformen && Object.prototype.hasOwnProperty.call(tpl.kennungsformen, id)) ? tpl.kennungsformen[id] : null;
}
// Der Wert in der Form der Kennung (ohne die Zeichen aus `entfernen`), wenn er Muster und Prüfziffer trägt; sonst null. Nur Text.
function kennungsformNormal(form, wert) {
  if (!form || typeof wert !== 'string') return null;
  let t = wert.trim();
  for (const c of (form.entfernen || '')) t = t.split(c).join('');
  if (!new RegExp(form.muster).test(t)) return null;
  return (!form.pruefziffer || pruefzifferStimmt(form.pruefziffer, t)) ? t : null;
}
function rechtsraumCodeliste(systemId) {
  const modul = _rechtsraumModulDerZusammenstellung();
  if (!modul) return null;
  const tpl = _RECHTSRAUM_LISTEN_AB_WERK[rechtsraumCodeNormalisieren(modul.rechtsraum)];
  return (tpl && Object.prototype.hasOwnProperty.call(tpl.codeListen, systemId)) ? tpl.codeListen[systemId] : null;
}
/* Ein Import, der die SCHLÜSSEL der Liste selbst führt (XMeld: DESTATIS-Schlüssel Staatsangehörigkeit, U2-ADR-482, 06.10.2026):
   steht JEDER übergebene Schlüssel genau einmal in der gebundenen Liste, wird daraus [{liste, code}]. Sonst — ein Schlüssel fehlt,
   keine Bindung, Text statt Schlüssel („deutsch“) — bleibt der Text als Altwert stehen: lesbar, mit Hinweis, nie im Identitätsnachweis
   (Bedingung der Gegenlesung B(2)). Alle oder keine, wie im Identitätsnachweis; kein Abgleich über die Bezeichnung, kein Raten. */
function rechtsraumCodeAusSchluesseln(kennung, werte) {
  const roh = [];
  for (const w of (Array.isArray(werte) ? werte : [werte])) {
    const t = (typeof w === 'string' || typeof w === 'number') ? String(w).trim() : '';
    if (t && roh.indexOf(t) < 0) roh.push(t);
  }
  if (!roh.length) return '';
  const b = rechtsraumFeldBindung(kennung);
  const aus = [];
  if (b) for (const c of roh) { if (b.liste.daten.filter((e) => e.code === c).length === 1) aus.push({ liste: b.liste.systemId, code: c }); }
  return (b && aus.length === roh.length) ? aus : listedAsData(roh);
}
// Die gespeicherte Form eines solchen Feldes: [{ liste, code }, …] — der Schlüssel der Liste, nie ihr Anzeigetext.
function rechtsraumCodeWertIst(roh) {
  return Array.isArray(roh) && roh.length > 0
    && roh.every((e) => e && typeof e === 'object' && !Array.isArray(e) && typeof e.liste === 'string' && typeof e.code === 'string');
}
// Ein gespeicherter Eintrag in der Liste seiner Herkunft (Ab-Werk-Saat, gleich welcher Rechtsraum): nur zum ANZEIGEN.
function rechtsraumListenEintrag(systemId, code) {
  for (const rr of Object.keys(_RECHTSRAUM_LISTEN_AB_WERK)) {
    const l = _RECHTSRAUM_LISTEN_AB_WERK[rr].codeListen[systemId];
    if (l) return l.daten.find((e) => e.code === code) || null;
  }
  return null;
}
/* Anzeige eines Eintrags: die amtliche Bezeichnung wörtlich. In einer anderen Oberflächensprache als der der Liste kommt als
   Lesehilfe der Ländername aus Intl.DisplayNames (Unicode CLDR, wie die Sprachnamen der Sprachwahl) dazu — nur für einen
   geltenden ISO-3166-1-Code; ein ehemaliger Staat oder ein Code aus dem benutzerdefinierten Bereich bekäme dort einen falschen
   Namen (CLDR führt YU/CS als „Serbia“). Die deutsche Bezeichnung gilt (U2-ADR-363/369), die Lesehilfe ersetzt sie nie. */
function rechtsraumCodeEintragText(eintrag, code) {
  if (!eintrag) return String(code);
  const name = eintrag.anzeigeName;
  const sp = textsatzSpracheAktiv();
  if (!sp || sp === TEXTSATZ_SPRACHE_EINGEBAUT) return name;
  // Jeder Eintrag mit Buchstaben trägt in einem Nicht-de-Produkt eine Lesehilfe (Gegenlesung, 04.10.2026; Lesehilfe neben dem
  // wirksamen Text, U2-ADR-369). Zuerst die des Templates (`lesehilfeSchluessel`, Text im Sprachmodul) — für alles, wofür CLDR keinen
  // richtigen Namen hat: ehemalige Staaten (CLDR führt YU als „Serbia“), benutzerdefinierte Codes, PID-Sonderwerte, Einträge ohne Code.
  // Fehlt der Text in der aktiven Sprache, wird der Schlüssel nie roh gezeigt: dann gilt die nächste Stufe (Schema-Bedingung, 04.10.2026).
  if (typeof eintrag.lesehilfeSchluessel === 'string') {
    let t;
    try { t = STRINGS[eintrag.lesehilfeSchluessel]; } catch (_) { t = undefined; }
    if (typeof t === 'string' && t.trim() && t !== name) return name + ' (' + t + ')';
  }
  if (eintrag.gueltigBis || typeof eintrag.iso3166Alpha2 !== 'string' || _countryUserAssigned(eintrag.iso3166Alpha2)) return name;
  let hilfe = null;
  try { hilfe = new Intl.DisplayNames([sp], { type: 'region' }).of(eintrag.iso3166Alpha2); } catch (_) { hilfe = null; }
  return (hilfe && hilfe !== eintrag.iso3166Alpha2) ? name + ' (' + hilfe + ')' : name;
}
function rechtsraumCodeWertText(roh, join = listed) {
  return join(roh.map((w) => rechtsraumCodeEintragText(rechtsraumListenEintrag(w.liste, w.code), w.code)));
}
/* Das Feld in der Bereichsansicht (Teil B). Mit Bindung: die gewählten Einträge als Chips, eine Auswahl aus der Liste (ohne
   Einträge mit gueltigBis — gespeicherte bleiben sichtbar), kein Freitext. Ein Altwert (Freitext aus der Zeit vor der Liste)
   bleibt lesbar stehen, bis die Person neu wählt, und geht bis dahin nicht in den Identitätsnachweis (Bedingung der Gegenlesung B(2)). Ohne Bindung: leer, mit
   Hinweis — nie aus Sprache oder Freitext geraten. Gespeichert wird über den Chip-Weg (`data-chip-liste`, bearbeitungSpeichern
   Abschnitt c): je Chip `{liste, code}`. */
function rechtsraumCodefeldHTML(sektorId, feld, roh, darf) {
  const b = rechtsraumFeldBindung(sektorId + '.' + feld.id);
  const altwert = (typeof roh === 'string' && roh.trim()) ? roh.trim() : null;
  const gewaehlt = rechtsraumCodeWertIst(roh) ? roh : [];
  let h = '';
  const altHinweis = altwert ? feldHinweisHTML(STRINGS.rrCodeAltwert.replace('%s', altwert), { klasse: 'feld-warnung-vor', attr: 'data-rr-altwert' }) : null;
  if (altHinweis) h += altHinweis.html;
  if (!b) {
    if (gewaehlt.length) h += escapeHTML(rechtsraumCodeWertText(gewaehlt));
    else if (!altwert) h += '<span class="leer">' + STRINGS.leerZustand + '</span>';
    return h + feldHinweisHTML(STRINGS.rrCodeOhneBindung, { attr: 'data-rr-ohne-bindung' }).html;
  }
  if (!darf) {
    if (gewaehlt.length) h += escapeHTML(rechtsraumCodeWertText(gewaehlt));
    else if (!altwert) h += '<span class="leer">' + STRINGS.leerZustand + '</span>';
    return h;
  }
  const al = ' aria-label="' + escapeAttr(String(feld.label != null ? feld.label : feld.id)) + '"';
  h += '<div class="chip-feld rr-codefeld" data-chip-liste="' + escapeAttr(feld.id) + '" data-rr-liste="' + escapeAttr(b.liste.systemId) + '">';
  h += '<div class="chip-liste">';
  for (const w of gewaehlt) {
    h += '<span class="chip" data-chip="' + escapeAttr(JSON.stringify({ liste: w.liste, code: w.code })) + '">'
      + escapeHTML(rechtsraumCodeEintragText(rechtsraumListenEintrag(w.liste, w.code), w.code))
      + '<button type="button" class="chip-weg" data-rr-code-weg aria-label="' + escapeAttr(STRINGS.chipWeg) + '">' + escapeHTML(uiGlyph('close')) + '</button></span>';
  }
  h += '</div>';
  if (b.mehrfach || !gewaehlt.length) {
    const schon = new Set(gewaehlt.map((w) => w.code));
    const optionen = b.liste.daten.filter((e) => !e.gueltigBis && !schon.has(e.code))
      .map((e) => ({ code: e.code, text: rechtsraumCodeEintragText(e, e.code) }))
      .sort((x, y) => compareTexts(x.text, y.text));
    h += '<select class="rr-code-wahl" data-rr-code-wahl' + al + '><option value="">' + escapeHTML(STRINGS.rrCodeWaehlen) + '</option>';
    for (const o of optionen) h += '<option value="' + escapeAttr(o.code) + '">' + escapeHTML(o.text) + '</option>';
    h += '</select>';
  }
  h += '</div>';
  const sp = textsatzSpracheAktiv();
  const amtlich = (sp && sp !== TEXTSATZ_SPRACHE_EINGEBAUT) ? feldHinweisHTML(STRINGS.rrCodeAmtlicheBezeichnung, { attr: 'data-rr-amtlich' }) : null;
  if (amtlich) h += amtlich.html;
  return _eingabenBeschreiben(h, [altHinweis && altHinweis.id, amtlich && amtlich.id]);
}
/* Lebenslage-Hinweise (16.10.2026): sachliche Auskünfte zur Rechtslage an einer Lebenslage kommen aus dem Rechtsraum-
   Modul (`lebenslageHinweise: { <lageId>: [ { kennung, quelle, norm } ] }`, der Text im Textsatz), nie aus dem Kern oder dem
   Lebenslagen-Katalog. Gelesen wird nur, was das Produkt ab Werk mitbringt (wie _rechtsraumVorschlagswert), und nur der
   Rechtsraum, der vorgeschlagen ist. Jeder Eintrag trägt seine Norm als Linktext und den Normtext als Quelle (nur https);
   ein Eintrag ohne Text in der Sprache, ohne Norm oder mit einer anderen Quelle fällt still weg. */
const _LEBENSLAGE_HINWEIS_QUELLE_FORM = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\/[A-Za-z0-9._~\/-]{0,400}$/;
function _lebenslageHinweiseAusModulen(module, rechtsraum, lageId, sprache) {
  const aus = [];
  for (const m of (Array.isArray(module) ? module : [])) {
    if (!m || validateRechtsraumModul(m) || rechtsraumKennung(m.rechtsraum) !== rechtsraumKennung(rechtsraum)) continue;   // U2-ADR-477
    const liste = (m.lebenslageHinweise && typeof m.lebenslageHinweise === 'object' && Object.prototype.hasOwnProperty.call(m.lebenslageHinweise, lageId))
      ? m.lebenslageHinweise[lageId] : null;
    if (!Array.isArray(liste)) continue;
    // Name und Text aus dem Textsatz (rechtsraum:<CODE>.name, …/lebenslage/<lage>/<kennung>.text); die Sprachfelder nur als Rückweg.
    const land = _rechtsraumTextLesen(m.rechtsraum, '.name', sprache)
      || ((m.name && typeof m.name[sprache] === 'string') ? m.name[sprache] : m.rechtsraum);
    for (const e of liste) {
      const ausTextsatz = (e && typeof e.kennung === 'string' && e.kennung)
        ? _rechtsraumTextLesen(m.rechtsraum, '/lebenslage/' + lageId + '/' + e.kennung + '.text', sprache) : null;
      const text = ausTextsatz || (e && e.text && typeof e.text[sprache] === 'string' ? e.text[sprache].trim() : '');
      const norm = e && typeof e.norm === 'string' ? e.norm.trim() : '';
      if (!text || text.length > 400 || !norm || norm.length > 80) continue;
      if (typeof e.quelle !== 'string' || !_LEBENSLAGE_HINWEIS_QUELLE_FORM.test(e.quelle)) continue;
      aus.push(Object.freeze({ text, quelle: e.quelle, norm, land }));
    }
  }
  return aus;
}
function _rechtsraumLebenslageHinweise(lageId) {
  return _lebenslageHinweiseAusModulen(AB_WERK_RECHTSRAUM_PRODUKT, _rechtsraumVorschlagswert(), lageId, textsatzSpracheAktiv());
}
// Boot-Registrierung aus data.rechtsraumModule[] in die Laufzeit-Lesestruktur (Muster wie
// _codeListenAusDepotAnmelden) — _rechtsraumKatalogLesen liest NUR aus dieser Registry, nie direkt
// aus data. Defekte Einträge blockieren das Laden nie.
/* R1 „Rechtsraum als Modul im Kern“ (09.10.2026, U2-ADR-504 § 3) — der Rechtsraum DIESER Zusammenstellung: der Code des
   einzigen gültigen Rechtsraum-Moduls der Ab-Werk-Saat (AB_WERK_RECHTSRAUM_PRODUKT). Kein Modul oder mehrere: '' — KEIN Rückfall,
   auch nicht auf „DE“; '' heißt „die Zusammenstellung legt keinen Rechtsraum fest“, und jeder Leser behandelt das ausdrücklich
   (Positivliste: tools/rechtsraum-zusammenstellung-leser-pruefen.js). Liest NIE _RECHTSRAUM_MODUL_REGISTRY, data.rechtsraumModule
   oder die Mitschrift — ein eingelassenes Modul ändert das Ergebnis nicht. Mehrere Rechtsräume in einem Produkt entscheidet erst
   der Wagen „Rechtsraum-Wahl“. Kein Rezeptfeld: der Backschritt ist byte-gleich mit dem Gateway gepinnt (U2-ADR-406). Der `try`
   deckt die TDZ (frühe Aufrufer vor der Saat-Region). */
let _rechtsraumAbWerkCodeSpeicher;   // die Saat ändert sich zur Laufzeit nicht — kontextfrei: ein Sub-Depot hat dieselbe Ab-Werk-Saat
function _rechtsraumDerZusammenstellung() {
  if (_rechtsraumAbWerkCodeSpeicher !== undefined) return _rechtsraumAbWerkCodeSpeicher;
  let saat;
  try { saat = _rechtsraumAbWerkRegistrySeed(); } catch (_) { return ''; }   // TDZ: noch nicht ausgewertet, nicht zwischenspeichern
  const codes = Object.keys(saat);
  _rechtsraumAbWerkCodeSpeicher = (codes.length === 1) ? codes[0] : '';
  return _rechtsraumAbWerkCodeSpeicher;
}
/* R1 (09.10.2026): ein Katalogwert im Rechtsraum der Zusammenstellung — für die Gerüst-Tabellen (VORSORGE_MODULE,
   LISTEN_AUSWAHLFORM), die bis dahin fest „DE“ lasen. Ohne Rechtsraum der Zusammenstellung undefined (Unbekannt-Skip, wie jeder
   fehlende Katalogwert). */
function _rechtsraumKatalogDerZusammenstellung(typ, ...pfad) {
  return _rechtsraumKatalogLesen(typ, _rechtsraumDerZusammenstellung(), ...pfad);
}
/* R1 (09.10.2026): das Ab-Werk-Modul des Rechtsraums der Zusammenstellung — oder null. Nur aus der Saat, nie aus `data`. */
function _rechtsraumModulDerZusammenstellung() {
  const rr = _rechtsraumDerZusammenstellung();
  if (!rr) return null;
  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {
    if (!validateRechtsraumModul(modul) && rechtsraumKennung(modul.rechtsraum) === rr) return modul;   // U2-ADR-477: derselbe Schlüssel wie in der Saat
  }
  return null;
}

/* U2-ADR-480 — das Ab-Werk-Rechtsraum-Template eines GEGEBENEN Codes (der eigene Rechtsraum der Person), oder null. Dieselbe
   Schleife und Prüfung wie `_rechtsraumModulDerZusammenstellung`, nur aus der Saat: `data.rechtsraumModule` wird nie gelesen —
   ein eingelassenes Template ändert die Währung erst mit der ausdrücklichen Wahl (Wagen Rechtsraum-Wahl), bis dahin nie. */
function _rechtsraumAbWerkModul(code) {
  const rr = rechtsraumCodeNormalisieren(code);
  if (!rr) return null;
  for (const modul of AB_WERK_RECHTSRAUM_PRODUKT) {
    if (!validateRechtsraumModul(modul) && rechtsraumCodeNormalisieren(modul.rechtsraum) === rr) return modul;
  }
  return null;
}

/* U2-ADR-480 — DIE EINE Lesestelle der Währung. Rückgabe: ein ISO-4217-Code oder null, nie ein eingebauter Wert.
     1. Das Sprachmodul der aktiven Sprache und des aktiven Rechtsraums, wenn es `regeln.waehrung` setzt (es/Ecuador → USD).
        `textsatzRegeln()` kennt nur Module, deren Währungsregel der Schutz-Wagen S4 durchlässt (`_waehrungAusModulZulaessig`).
     2. Sonst das Rechtsraum-Template, nur aus der Ab-Werk-Saat:
        a) hat die Person einen Rechtsraum (`data.rechtsraum`), dessen Template — fehlt es ab Werk, ist das Ergebnis null,
           NICHT die Währung der Zusammenstellung (das wäre geraten);
        b) sonst das Template des Rechtsraums der Zusammenstellung (`_rechtsraumModulDerZusammenstellung`, U2-ADR-504 §3;
           ohne Rechtsraum der Zusammenstellung null).
     3. Sonst null — keine geratene Währung. Wer künftig einen Betrag anzeigt oder exportiert, liest hier und behandelt null
        ausdrücklich (Positivliste WAEHRUNG_LESER in tools/rechtsraum-zusammenstellung-leser-pruefen.js).
   Eine zweite Lesestelle der Währungsregel ist rot — Wächter: tools/waehrung-fest-erheben.js (`leser`). */
function textsatzWaehrung() {
  const ausModul = textsatzRegeln().waehrung;
  if (typeof ausModul === 'string' && ausModul) return ausModul;
  const eigener = textsatzRechtsraumAktiv();
  const modul = eigener ? _rechtsraumAbWerkModul(eigener) : _rechtsraumModulDerZusammenstellung();
  const regeln = (modul && modul.regeln && typeof modul.regeln === 'object') ? modul.regeln : null;
  return (regeln && typeof regeln.waehrung === 'string' && regeln.waehrung) ? regeln.waehrung : null;
}
/* R1 Punkt 4 (09.10.2026): passt ein Ausgabeformat zum Rechtsraum? Ein rechtsraumgebundenes eingebautes Format
   (`rechtsraumGebunden`, XÖV/FIM) nur, wenn das Modul der Zusammenstellung es in `formate` nennt — ohne Rechtsraum der
   Zusammenstellung wird es nicht angeboten. Ein eingelassener Kanal mit eigenem `rechtsraum` (U2-ADR-255) wie bisher nur bei
   gleichem Code. Alles andere ist rechtsraumneutral. */
function _formatRechtsraumPasst(def, kontextRechtsraum) {
  if (!def) return true;
  if (def.rechtsraumGebunden) {
    const m = _rechtsraumModulDerZusammenstellung();
    return !!(m && Array.isArray(m.formate) && m.formate.indexOf(def.id) >= 0);
  }
  if (def.rechtsraum != null) return def.rechtsraum === kontextRechtsraum;
  return true;
}
let _RECHTSRAUM_MODUL_REGISTRY = _rechtsraumAbWerkRegistrySeed();   // rechtsraum -> { typ -> Eintrag }
// U2-ADR-401 (11.09.2026, Auftrag „Achsen-Verriegelung", Fund aus der Achsen-Erhebung
// vom selben Tag): bis hierher stand `registry[m.rechtsraum] = m.typen;` — eine VOLLSTÄNDIGE
// Ersetzung des ganzen Fachs bei JEDEM verarbeiteten Modul, nicht nur bei einem echten
// Widerspruch. Zwei Module DESSELBEN rechtsraum-Codes von verschiedenen Anbietern werden von
// `_rechtsraumModulEinbetten` bewusst BEIDE in `data.rechtsraumModule` gehalten (Fassung nur
// bei gleichem Anbieter dedupliziert, s. dort) — genau darum verarbeitet DIESE Schleife hier
// oft mehr als ein Modul je Code. Trugen zwei Module unterschiedliche Gegenstände (z. B. eines
// nur `enduring-power-of-attorney`, eines nur `living-will`), löschte das zuletzt iterierte
// Modul das erste vollständig — ein Datenverlust OHNE dass die beiden Module sich inhaltlich
// je widersprochen hätten, nur weil sie denselben Code teilten. `DE` war an dieser Stelle
// bereits geschützt; jeder andere Code nicht.
//
// DER SCHUTZ: je Gegenstand (typ) mischen, nicht das ganze Fach ersetzen. Ein ECHTER Widerspruch
// — zwei verschiedene Anbieter beanspruchen DENSELBEN Gegenstand DESSELBEN Codes — schlägt jetzt
// an: das zuerst verarbeitete Modul behält den Gegenstand, der Widerspruch wird in
// `_letzteRechtsraumKonflikte` festgehalten (Muster wie `_letzteFassungsEntscheidung` bei
// `_einbettenMitFassung`) — kein Rückgabewert-Bruch, `n` bleibt wie bisher die Zahl der
// strukturell brauchbaren Einträge (s. Rot-Beweis in tests/rechtsraum-modul-vertrag.test.js,
// "nur der eine strukturell brauchbare Eintrag zählt").
let _letzteRechtsraumKonflikte = [];
function _rechtsraumModuleAusDepotAnmelden(d) {
  const ziel = d || data;
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.rechtsraumModule)) ? ziel.rechtsraumModule : [], 'rechtsraumModule');
  const registry = _rechtsraumAbWerkRegistrySeed();
  const konflikte = [];
  // Nur INNERHALB dieses einen Laufs gültig — je (rechtsraum,typ) der Anbieter, der das Fach
  // gerade gefüllt hat. Frisch bei JEDEM Aufruf: sonst trüge ein zweiter Depot-Lauf (anderes
  // Depot, andere Module) noch die Herkunft des ERSTEN Laufs mit und meldete Widersprüche
  // gegen Module, die längst nicht mehr angedockt sind.
  const fachHerkunft = Object.create(null);
  let n = 0;
  for (const m of liste) {
    if (!m || !m.typen || typeof m.typen !== 'object') continue;
    // U2-ADR-382 (gefunden beim Bau, Fund am eigenen Zug): VOR der Ab-Werk-Saat schützte allein
    // die Lesereihenfolge (AB_WERK_RECHTSRAUM_DE nativ zuerst) davor, dass ein manipulierter/
    // fingierter `data.rechtsraumModule`-Eintrag mit `rechtsraum:'DE'` (strukturell über den
    // echten Einlassweg nie erreichbar, EINLASS_REGISTER lehnt 'DE' dort ab) das Fach 'DE'
    // ueberschreibt. Mit der Ab-Werk-Saat IN derselben Registry ist diese Reihenfolge-Deckung
    // weg — die Reservierung muss jetzt HIER, an der Schreibstelle, ausdruecklich stehen,
    // genau wie `textsatzModulPruefen` sie fuer Sprache an ihrer eigenen Schreibstelle
    // (`_textsatzModuleAusDepotAnmelden`s `eintragen`) durchsetzt.
    const rr = rechtsraumKennung(m.rechtsraum);   // U2-ADR-477: String oder Liste; „UK" gelesen als „GB", der Wert im Depot bleibt
    if (!rr || _rechtsraumCodeAbWerk(rr)) continue;   // R1: das Fach jedes Ab-Werk-Moduls, nicht nur „DE“
    if (!registry[rr]) registry[rr] = Object.create(null);
    const fach = registry[rr];
    const anbieter = (typeof m.anbieterId === 'string' && m.anbieterId.trim()) ? m.anbieterId.trim().toLowerCase() : null;
    for (const typ of Object.keys(m.typen)) {
      const fachSchluessel = rr + '/' + typ;
      const bestehenderAnbieter = fachHerkunft[fachSchluessel];
      if (typ in fach && bestehenderAnbieter != null && bestehenderAnbieter !== anbieter) {
        konflikte.push({ rechtsraum: rr, typ, behalten: bestehenderAnbieter, verworfen: anbieter });
        continue;   // ECHTER Widerspruch — zuerst verarbeitetes Modul behält den Gegenstand
      }
      fach[typ] = m.typen[typ];
      fachHerkunft[fachSchluessel] = anbieter;
    }
    n++;
  }
  _RECHTSRAUM_MODUL_REGISTRY = registry;
  _letzteRechtsraumKonflikte = konflikte;
  return n;
}

// 1E Basistemplate-Signatur (U2-ADR-040, Option A treuhänderisch): die vier Basistemplates laufen durch
// DIESELBE zweistufige Verify-Kette wie externe Templates. Die Zertifikate der Herausgeber kommen aus dem Inhalts-Modul
// `official-template-certificates` des Baus (U2-ADR-040, Nachtrag 23.12.2026), nie aus einem geladenen Modul oder einem Depot. Der Kern vertraut
// ihnen nicht: Er prüft jedes gegen den Anker (TRUST_AUTHORITY_PUBLIC_JWK) und gegen WIDERRUFS_LISTE, beide stehen hier. Ohne gültiges Zertifikat
// gilt eine Vorlage als ungeprüft.
// _BASIS_VERIFY_SCHARF=true → der Render-Guard zeigt nur noch verifizierte Basis-Vorlagen.
const STANDARD_VORLAGEN_CERTS = inhaltAusModul('official-template-certificates', 'objekt');
const _BASIS_VERIFY_SCHARF = true;
const _gepruefteBasisVorlagen = new Set();
// 1F/b2: Basis-Vorlagen, deren Cert ABGELAUFEN ist, aber sonst voll gültig (Signatur ok, inhalts-
// gebunden, NICHT widerrufen) → verschwinden nicht still, sondern werden mit „veraltet"-Marker weiter
// angezeigt (ein Offline-Bürger mit alter App-Version verliert den amtlichen Text nicht). NUR Basis.
const _veralteteBasisVorlagen = new Set();
// 1F/b1: frühestes expirationDate der geprüften Basis-Certs (ISO) — für die Ablauf-Vorwarnung beim Boot.
let _basisAblaufFrueh = null;

// 1E-Render: ein amtlicher Wortlaut als read-only Block (white-space:pre-wrap im CSS),
// mit Quell-/Lizenz-Fuß. Aufklappbar; der Wortlaut wird NICHT bearbeitet (§ 5 UrhG).
// Screenshot-Review Befund B (27.08.2026): für Karten-Leitmuster-Vereinheitlichung geprüft,
// bewusst NICHT auf .feldgruppen-karte umgestellt — ein statischer Lesetext ohne Felder trägt
// kein Vollständigkeits-Konzept (kein "teilweise ausgefüllt" für einen Gesetzestext). Ein
// Dokument-/Referenz-Panel, kein Feld-Formular.
// Bekannte tote Fremdverweise IM übernommenen Wortlaut selbst (nicht Teil des signierten
// STANDARD_VORLAGEN-Inhalts, darum hier als eigener, statischer Code-Fund — keine Neu-Signatur
// nötig). Auftrag vom 15.09.2026 (Report-before-Build): der Bayern-Leitfaden-Link im
// BMJ-Patientenverfügung-Wortlaut ist tot — auch im aktuellen amtlichen BMJ-Original selbst
// (docs/fremdquellen.md, Eintrag `bayern-leitfaden-kuenstliche-ernaehrung`). Der Wortlaut bleibt
// unverändert amtlich übernommen; dieser Hinweis steht NUR daneben, nicht darin.
// The module names the sentence for each template id (v.id), not for the kind of document.
function _deadLinkNote(templateId) { return _vorsorgeText(_eigenerWert(_VORSORGE_REGELN.deadLinkNotes || {}, templateId)) || ''; }
/* Wie der Signatursatz die Stelle nennt: mit Kurzform und heutigem Namen, wo sich der Name seit dem Stand der Vorlage geändert
   hat. Die Quellzeile bleibt beim Namen aus der Vorlage (er gehört zum signierten Inhalt). Die Umbenennungen nennt
   `regeln.stellenHeute` des Rechtsraum-Moduls der Zusammenstellung; ohne Angabe steht der Name aus der Vorlage. */
function _stellenHeute() {
  try { const m = _rechtsraumModulDerZusammenstellung(); return (m && m.regeln && m.regeln.stellenHeute) || {}; } catch (_) { return {}; }
}
function signaturStelleName(behoerde) {
  // Die Kurzform steht am Ende des Namens in Klammern, so wie in der Quellangabe der Vorlage. Trägt die Klammer schon den heutigen
  // Namen („(BZgA, heute Bundesinstitut …, BIÖG)“, neu signierte Organspende-Vorlage), zählt ihr erstes Wort.
  const m = /\(([^()\s,]{2,8})(?:,[^()]*)?\)$/.exec(String(behoerde || ''));
  const kurz = m ? m[1] : null;
  const heute = kurz ? _eigenerWert(_stellenHeute(), kurz) : undefined;
  return heute
    ? STRINGS.standardVorlageStelleHeute.split('{kurz}').join(kurz).split('{heute}').join(heute)
    : behoerde;
}
function wortlautVorlageHTML(v, veraltet) {
  if (!v || typeof v.wortlaut !== 'string') return '';
  const q = v.wortlautQuelle || {};
  const b = v.wortlautQuelleBroschuere;
  // Titel als externer Link, wenn eine URL vorliegt (reine Anzeige; öffnet im neuen Tab). Der
  // Wortlaut selbst bleibt unberührt — verlinkt werden nur die Quell-Metadaten daneben.
  // TEMPLATE-URL-SCHEMA-UNGEPRUEFT (05.10.2026): verlinkt wird nur eine https-Adresse, jede andere bleibt Titel als
  // Text — am Anzeige-Ort noch einmal, unabhängig vom Prüfweg in validateTemplate (tests/vorlagen-url-schema.test.js).
  const titelLink = (titel, url) => {
    const ziel = _verweisZielGeprueft(url);
    return ziel
      ? '<a href="' + escapeHTML(ziel) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(titel || '') + '</a>'
      : escapeHTML(titel || '');
  };
  const zeile1 = [escapeHTML(q.behoerde || ''), titelLink(q.titel, q.url), q.stand ? escapeHTML(q.stand) : ''].filter(Boolean).join(' · ');
  let fuss = '<p class="wortlaut-quelle">' + zeile1 + (q.lizenz ? ' — ' + escapeHTML(q.lizenz) : '') + '</p>';
  if (b && (b.titel || b.behoerde)) {
    const zeile2 = [escapeHTML(b.behoerde || ''), titelLink(b.titel, b.url)].filter(Boolean).join(' · ');
    fuss += '<p class="wortlaut-quelle">' + zeile2 + '</p>';
  }
  /* WER SIGNIERT HAT (Befund TREUHAND-BEHOERDENNAME, 05.11.2026): Vivodepot signiert die Standardvorlagen mit einem eigenen
     Schlüssel; die Stelle, deren Text wiedergegeben wird, ist daran nicht beteiligt. Der Satz steht bei jeder signierten Vorlage,
     damit die Quellzeile nicht als Signatur der Stelle gelesen wird. Der Satz ist ein Schlüssel des Herkunftsorts ({urheberin},
     tools/herkunftsort-angaben.json): signiert hat der Vorlagenschlüssel der Urheberin, nicht die Marke; unter fremder Marke darf
     der Satz die Marke nicht als Signierende nennen. Probe: tests/white-label-greift.test.js. */
  if (v.templateJws && q.behoerde) {
    fuss += '<p class="wortlaut-quelle wortlaut-signatur">' + escapeHTML(_herkunftsortAusgabe('standardVorlageSigniertVon', STRINGS.standardVorlageSigniertVon).split('{stelle}').join(signaturStelleName(q.behoerde))) + '</p>';
  }
  const deadLinkNote = _deadLinkNote(v.id);
  if (deadLinkNote) fuss += textElement('p', 'class="wortlaut-quelle"', deadLinkNote);
  // STANDARDVORLAGE-NUR-DE: steht die Vorlage in einer anderen Sprache als die Oberfläche, sagt es ein Satz VOR dem Wortlaut.
  const vorlageSprache = _standardVorlageSprache(v.id);
  const sprachHinweis = (vorlageSprache && vorlageSprache !== (textsatzSpracheAktiv() || TEXTSATZ_SPRACHE_EINGEBAUT))
    ? '<p class="wortlaut-quelle wortlaut-sprache" role="note">' + escapeHTML(STRINGS.standardVorlageNurDeutsch) + '</p>' : '';
  return '<details class="doku-wortlaut"><summary>' + svgIcon(ICONS.fileText, 'iconText') + ' ' +
    escapeHTML(_dokumentTextsatzText(_typFuerModulId(v.id), 'name', v.name)) + ' <span class="doku-std-badge">' + escapeHTML(STRINGS.amtlicherWortlautBadge) + '</span>' +
    (veraltet ? ' <span class="doku-veraltet-badge">' + escapeHTML(STRINGS.amtlicheVorlageVeraltet) + '</span>' : '') + '</summary>' +
    sprachHinweis +
    '<div class="wortlaut-block" role="document">' + escapeHTML(v.wortlaut) + '</div>' +
    fuss +
    '</details>';
}
async function importPlanGeprueft(formatId, text, opts) {
  const def = importFormatFuerId(formatId);
  if (!def) throw _kennungsFehler('import-format-unbekannt', '', formatId);
  {
    // U2-ADR-457: die eigene Selbst-Signatur wird geprüft, bevor etwas übernommen wird. SD-JWT-DISCLOSURE-UNGEBUNDEN
    // (20.11.2026): für JEDES Format, das die kompakte SD-JWT-Form liest (auch ein Formatmodul mit Leser sd-jwt@1), und
    // auch für die unsignierte Form müssen die Offenlegungen an `_sd` gebunden sein — sonst kommt ein Wert herein, den
    // die Nutzlast nicht trägt.
    const pr = await _calledFormat('signedClaims', 'check-signature')(text);
    // Eine fremd signierte Form (oder eine mit KB-JWT) liest crypto/sd-jwt.js nicht, sie bekommt ihre eigene Meldung
    // „signiert-pruefung-fehlt“; die Bindung davor würde sie nur mit einem anderen Grund ablehnen.
    const roh = pr ? null : _calledFormat('signedClaims', 'read')(text);
    const fremdSigniert = !!(roh && typeof roh['#abgewiesen'] === 'string');
    const bindung = (pr || fremdSigniert) ? null : await _calledFormat('signedClaims', 'disclosures-bound')(text);
    const grund = (pr && !pr.gueltig) ? (pr.grund || 'signatur-ungueltig')
      : ((bindung && !bindung.gebunden) ? bindung.grund : null);
    if (grund) {
      return { formatId, quelleLabel: def.quelle || def.label, sektorId: def.sektor || null,
        ungueltig: true, grund, zeilen: [], listen: [], register: [] };
    }
  }
  if (!def.signiert) return importPlan(formatId, text, _IMPORT_GEPRUEFT);
  const basis = { formatId, quelleLabel: def.quelle || def.label, sektorId: def.sektor || null };
  let res;
  try {
    res = await verifiziereProviderCredential(text, opts);
  } catch (e) {
    return Object.assign(basis, { ungueltig: true, grund: 'pruef-fehler:' + e.message, zeilen: [], listen: [], register: [] });
  }
  if (!res || !res.gueltig) {
    // Auftrag „Drei Entscheidungsfreie" Zug 1 (17.08.2026): ein widerrufener Anbieter ist kein
    // Bürgerfehler und keine kaputte Datei — das Flag reist mit, damit der Aufrufer eine eigene
    // Meldung waehlen kann (s. importUngueltigNachricht).
    return Object.assign(basis, { ungueltig: true, widerrufen: !!(res && res.widerrufen), grund: (res && res.grund) || 'jws-signatur-ungueltig', zeilen: [], listen: [], register: [] });
  }
  // U2-ADR-037 / Trust-1B Stufe 1 — zweistufige Kette, additiv-tolerant: Liegt ein SEPARATES
  // anbieter-signiertes Template-JWS vor (opts.templateJws), wird es gegen den TA-zertifizierten
  // Anbieter-Key (credentialSubject.publicKeyJwk) geprüft — das geprüfte Template ersetzt dann das
  // Plain-Data-Template fürs Rendern. Ohne templateJws bleibt das heutige cs.template-Verhalten.
  // (JWS-Block unberührt: nur die bestehenden _jwsImportVerifyKey/_verifyJWS von aussen genutzt.)
  let nutzlast = res.nutzlast;
  let _tplGrund = null;
  if (opts && opts.templateJws) {
    // Stufe 2 über den geteilten Helfer (U2-ADR-040) — identische Prüfung + grund-Strings wie zuvor inline;
    // die Trust-1B-Schritt-3-Tests sind der Beweis, dass dieser Refactor verhaltens-erhaltend ist.
    const _tv = await _verifiziereTemplateSignatur(nutzlast, opts.templateJws, opts);
    if (!_tv.gueltig) {
      return Object.assign(basis, { ungueltig: true, grund: _tv.grund, zeilen: [], listen: [], register: [] });
    }
    // Geprüftes Template (JWS-Nutzlast = das Template-Objekt {felder:[...]}) ersetzt cs.template.
    nutzlast = Object.assign({}, nutzlast, { credentialSubject: Object.assign({}, _tv.anbieter, { template: _tv.nutzlast }) });
  } else {
    // Trust-1B Schritt 3 (Pflicht-Signatur, U2-ADR-039): ein Anbieter-Template OHNE separate, gültige
    // templateJws wird NICHT mehr blind gerendert — Ende der additiven Toleranz. Variante A: das
    // ungeprüfte Plain-Template wird wie ein ungültiges Template verworfen (null), die unabhängig
    // cert-attestierten Werte (cs.felder) laufen unverändert weiter.
    const cs = (nutzlast && (nutzlast.credentialSubject || (nutzlast.vc && nutzlast.vc.credentialSubject))) || {};
    if (cs.template != null) {
      _tplGrund = 'ohne-signatur';
      nutzlast = Object.assign({}, nutzlast, { credentialSubject: Object.assign({}, cs, { template: null }) });
    }
  }
  // 1C: Multi-Typ-Validator (additiv) auf das geprüfte Template-Objekt, VOR der Übersetzung. Ein
  // fehlgeformtes Template wird verworfen (Definitionen NICHT übernommen, Grund namentlich in der
  // Vorschau); die attestierten Werte (cs.felder) laufen unverändert weiter.
  const _cs = (nutzlast && (nutzlast.credentialSubject || (nutzlast.vc && nutzlast.vc.credentialSubject))) || {};
  if (_cs.template != null) {
    _tplGrund = validateTemplate(_cs.template);
    if (_tplGrund) nutzlast = Object.assign({}, nutzlast, { credentialSubject: Object.assign({}, _cs, { template: null }) });
  }
  // Erst NACH erfolgreicher Prüfung werden die Claims der geprüften Nutzlast zu Plan-Feldern.
  const roh = (typeof def.felderAusClaims === 'function') ? def.felderAusClaims(nutzlast) : null;
  if (_tplGrund && roh) { (roh.verworfeneFelder || (roh.verworfeneFelder = [])).push({ name: STRINGS.providerTemplateName, grund: (_tplGrund === VORLAGE_GRUND_ZU_NEU) ? VORLAGE_GRUND_ZU_NEU : 'template-ungueltig', detail: _tplGrund }); }
  const _plan = _planAusRoh(formatId, def, roh);
  /* ══ A376, Zug 4 — DIE MELDUNG, NICHT DIE SPERRE ═══════════════════════════════════════
     WER DEN DOKUMENTIERTEN WEG GEHT UND AUF `ungueltig` PRÜFT, SAH ERFOLG, während nichts
     ankam: das Template war verworfen, `feldDefinitionen` leer, und `ungueltig` stand auf
     `false`. Der Grund lag in `verworfeneFelder` — einer Liste, in der er zwischen anderen
     Einträgen steht und die niemand befragt, der auf ein Ja/Nein prüft.

     WARUM `ungueltig` TROTZDEM NICHT UMGESTELLT WIRD, und das ist gesucht und nicht vermutet:
     U2-ADR-039 entscheidet ausdrücklich Variante A — „verworfen wird nur das Template, nicht
     der ganze Import; die `cs.felder` sind durch das TA-zertifizierte Cert unabhängig
     signiert … sie mit dem Template zu verwerfen wäre DATENVERLUST OHNE SICHERHEITSGEWINN."
     Ein `ungueltig: true` liesse die attestierten Werte fallen und kippte damit eine
     getroffene Entscheidung.

     ALSO: EIN EIGENER, FLACHER SCHLÜSSEL. `templateVerworfen` steht neben `ungueltig` und
     nicht in einer Liste; wer den Plan liest, stolpert darüber, ohne danach zu suchen. Das
     ist der Hausgrundsatz an dieser Stelle: prüfen, sagen, nicht sperren (A367). */
  if (_plan && _tplGrund) {
    _plan.templateVerworfen = { grund: (_tplGrund === VORLAGE_GRUND_ZU_NEU) ? VORLAGE_GRUND_ZU_NEU : 'template-ungueltig', detail: String(_tplGrund) };
  }
  // U2-ADR-514: die Lizenz einer eingelassenen Vorlage, gesagt und nicht gesperrt (vorlageLizenzAngabe).
  if (_plan && !_tplGrund && _cs.template != null) _plan.vorlageLizenz = vorlageLizenzAngabe(_cs.template);
  /* UND DER ZWEITE FALL DERSELBEN KLASSE: eine Liste OHNE Unterfelder ist schema-konform (das
     Einreich-Schema führt `unterFelder` als optional), aber sie ist „ein Name für nichts" —
     der Satz steht wörtlich im Schema. Sie zu verwerfen wäre strenger als der Erzeuger und
     damit wieder ein Spiegel, der nicht spiegelt. Sie wird darum GESAGT, nicht gesperrt. */
  const _tplFelder = (_cs.template && Array.isArray(_cs.template.felder)) ? _cs.template.felder : [];
  const _leereListen = _tplFelder
    .filter((f) => f && f.feldtyp === 'liste' && (!Array.isArray(f.unterFelder) || !f.unterFelder.length))
    .map((f) => String(f.feldname));
  if (_plan && _leereListen.length) {
    _plan.listenOhneUnterfelder = _leereListen;
    (_plan.verworfeneFelder || (_plan.verworfeneFelder = [])).push({
      name: STRINGS.listenOhneUnterfelder, grund: 'liste-ohne-unterfelder',
      detail: listed(_leereListen) });
  }
  /* DRITTER FALL, ANDERS ALS DIE ZWEI OBEN (Nachtrag 23.08.2026, Auftrag „Die automatisierte
     Modulprüfung schließen", Posten 1): eine unbekannte Feld-/Unterfeld-Eigenschaft wird NICHT
     mehr hier gemeldet — sie wird bereits in `_templateFeldZuModell` selbst abgewiesen (echtes
     `verworfen:true`, Grund `unbekannte-eigenschaft`), läuft also schon über den GEWÖHNLICHEN
     `verworfeneFelder`-Weg aus `_templateFelderUebersetzen`. Kein synthetischer Zweitkanal mehr
     nötig — anders als `templateVerworfen`/`listenOhneUnterfelder` oben, die WEITERHIN nur
     melden (kein Bestandsbündel-Risiko bei diesen beiden, keine Produktentscheidung dazu). */
  /* A337 (19.08.2026, Produktentscheidung): DER SIGNIERTE BELEG REIST MIT.
     Bis heute legte der Kern nur das ERGEBNIS der Prüfung ab — die Lese-App hatte
     nichts nachzuprüfen, und eine Anzeige „geprüft und gültig" ohne Prüfgegenstand
     wäre eine Behauptung.

     BEIDE STÜCKE, und das ist gemessen, nicht angenommen (Zug 2a, A345): der
     Anbieter-Public-Key steckt AUSSCHLIESSLICH im Zertifikat, nicht im
     `templateJws`. Ohne das Zertifikat ist das signierte Template nicht prüfbar;
     ohne das Template hat das Zertifikat nichts zu attestieren. Ein nachgereichtes
     Stück wäre eine zweite Migrationsstufe.

     Nur auf dem Erfolgspfad und nur mit geprüfter Template-Signatur — ein Beleg,
     der die Prüfung nicht bestanden hat, ist keiner. */
  if (_plan && !_plan.ungueltig && opts && opts.templateJws && !_tplGrund) {
    _PLAN_CHECKED.set(_plan, { gueltig: true, nutzlast: _cs.template, anbieter: _cs });
    await _rememberOffice(_cs, opts);
    await _checkTemplatesLeft(data, opts);
    _importSiftOtherOffice(_plan);
    _plan.beleg = Object.freeze({ templateJws: String(opts.templateJws), providerCredentialJws: String(text) });
  }
  /* WER BESTÄTIGT HAT (21.10.2026, Nachtrag zu U2-ADR-005): der Name der Stelle neben der eingelesenen Angabe. Er kommt aus
     dem GEPRÜFTEN Zertifikat (`res.nutzlast`), nie aus den Angaben selbst — ein Anzeigename im Inhalt ist kein Beleg (wie
     bei der Anfrage, `anfrageSignaturPruefen`). Probe: tests/bestaetigt-von-stempel.test.js. */
  const _bcs = (res.nutzlast && (res.nutzlast.credentialSubject || (res.nutzlast.vc && res.nutzlast.vc.credentialSubject))) || {};
  const _bName = _bcs.anbieterName ? String(_bcs.anbieterName).trim() : '';
  if (_plan && !_plan.ungueltig && _bName) {
    _plan.bestaetigtVon = Object.freeze({ anbieterId: _bcs.anbieterId ? String(_bcs.anbieterId) : null, anbieterName: _bName });
    _bestaetigtePlaene.add(_plan);
  }
  return _plan;
}
// Pläne, deren `bestaetigtVon` aus einem geprüften Zertifikat stammt. importAnwenden übernimmt den Namen nur von hier —
// ein Plan, der ihn selbst mitbringt, ist kein Beleg.
const _bestaetigtePlaene = new WeakSet();

/* ── 1E Basistemplate-Signatur (U2-ADR-040) — geteilte Verify-Kette ───────────
   _verifiziereTemplateSignatur = die Stufe-2-Prüfung (templateJws gegen den Anbieter-Key aus einer
   bereits verifizierten Cert-Nutzlast). Geteilt von importPlanGeprueft (Import-Pfad, oben) UND
   verifiziereTemplateKette (Basis-Pfad) — ein Mechanismus, kein Duplikat. `grund` ist eine
   Kennung ohne Satz (Trust-1B-Schritt-3-Tests = Beweis). */
async function _verifiziereTemplateSignatur(certNutzlast, templateJws, opts) {
  const cs = (certNutzlast && (certNutzlast.credentialSubject || (certNutzlast.vc && certNutzlast.vc.credentialSubject))) || {};
  const anbieterJwk = cs.publicKeyJwk;
  if (!anbieterJwk) return { gueltig: false, grund: 'template-ohne-anbieterschluessel' };
  let tRes;
  try {
    const anbieterKey = await _jwsImportVerifyKey(anbieterJwk);
    tRes = await _verifyJWS(templateJws, anbieterKey, opts);
  } catch (e) {
    return { gueltig: false, grund: 'template-pruef-fehler:' + e.message };
  }
  if (!tRes || !tRes.gueltig) {
    return { gueltig: false, grund: 'template-signatur-ungueltig:' + ((tRes && tRes.grund) || '') };
  }
  return { gueltig: true, nutzlast: tRes.nutzlast, anbieter: cs };
}

// Volle zweistufige Kette für den Basis-Pfad: Cert gegen TA-Anker (Stufe 1, verifiziereProviderCredential)
// + templateJws gegen den Anbieter-Key aus dem Cert (geteilte Stufe 2). { gueltig, nutzlast, anbieter, grund }.
async function verifiziereTemplateKette(certJws, templateJws, opts) {
  let certRes;
  try { certRes = await verifiziereProviderCredential(certJws, opts); }
  catch (e) { return { gueltig: false, grund: 'zertifikat-pruef-fehler:' + e.message }; }
  const certAblauf = CREDENTIAL_TIME.endDate(certRes && certRes.nutzlast);
  // 1F/b2 Schonfrist: Cert ABGELAUFEN, aber Signatur war gültig (_verifyJWS prüft Signatur VOR Ablauf)
  // UND nicht widerrufen → Stufe 2 trotzdem rechnen; templateOk + abgelaufen melden. Der Aufrufer
  // (basisVorlagenVerifizieren, nur Basis) entscheidet über den Marker. Externe (importPlanGeprueft)
  // sehen weiter ein hartes gueltig:false und bleiben abgelaufen.
  if (certRes && !certRes.gueltig && certRes.abgelaufen && !certRes.widerrufen && certRes.nutzlast) {
    const t = await _verifiziereTemplateSignatur(certRes.nutzlast, templateJws, opts);
    return Object.assign({}, t, { gueltig: false, abgelaufen: true, templateOk: !!t.gueltig, certAblauf: certAblauf });
  }
  if (!certRes || !certRes.gueltig) {
    return { gueltig: false, grund: 'zertifikat-ungueltig:' + ((certRes && certRes.grund) || ''),
             abgelaufen: !!(certRes && certRes.abgelaufen), widerrufen: !!(certRes && certRes.widerrufen) };
  }
  return Object.assign({}, await _verifiziereTemplateSignatur(certRes.nutzlast, templateJws, opts), { certAblauf: certAblauf });
}

// Welches Zertifikat eine Basis-Vorlage prüft: das eine Zertifikat „vivodepot“ (Herausgeberin Vivodepot, Befunde
// TREUHAND-BEHOERDENNAME und BEHOERDEN-ZERTIFIKAT-FREMDER-SCHLUESSEL), sonst noch das alte Zertifikat ihrer Stelle (bmj/bzga),
// bis die Zeremonie es ersetzt. `v.behoerde` gehört nicht zum signierten Inhalt (_basisInhalt) und bleibt Auswahlschlüssel.
// Probe: tests/anker-und-certs-echte-kette.test.js ([A352]); U2-ADR-040, Nachtrag 07.11.2026.
function _basisCertFuer(certs, v) {
  if (!certs || !v) return null;
  return _eigenerWert(certs, 'vivodepot') || _eigenerWert(certs, v.behoerde) || null;
}

// Statische Basistemplates einmal verifizieren → IDs der bestandenen ins Set _gepruefteBasisVorlagen.
// Parameter mit Defaults (vorlagen/certs/opts), damit Tests signierte Fixtures + Test-Anker durchschicken.
// Leere Platzhalter (vor dem Embed) werden übersprungen.
async function basisVorlagenVerifizieren(vorlagen, certs, opts) {
  vorlagen = vorlagen || (typeof STANDARD_VORLAGEN !== 'undefined' ? STANDARD_VORLAGEN : []);
  certs = certs || (typeof STANDARD_VORLAGEN_CERTS !== 'undefined' ? STANDARD_VORLAGEN_CERTS : {});
  opts = opts || {};
  for (const v of vorlagen) {
    if (!v || !v.templateJws || !v.behoerde) continue;
    const cert = _basisCertFuer(certs, v);
    if (!cert) continue;
    try {
      const r = await verifiziereTemplateKette(cert, v.templateJws, opts);
      if (r.gueltig && _basisInhaltMatcht(r.nutzlast, v)) {
        _gepruefteBasisVorlagen.add(v.id);
        // 1F/b1: frühestes Cert-Ablaufdatum der GÜLTIGEN Basis-Certs merken (für die Vorwarnung).
        if (r.certAblauf && (!_basisAblaufFrueh || r.certAblauf < _basisAblaufFrueh)) _basisAblaufFrueh = r.certAblauf;
      } else if (r.abgelaufen && r.templateOk && _basisInhaltMatcht(r.nutzlast, v)) {
        // 1F/b2: Cert abgelaufen, aber Signatur + Inhalt gültig und NICHT widerrufen → veraltet (Marker),
        // nicht still entfernt. (Widerruf hätte gueltig:false OHNE abgelaufen-Schonfrist geliefert.)
        _veralteteBasisVorlagen.add(v.id);
      }
    } catch (_) {}
  }
  return _gepruefteBasisVorlagen;
}
