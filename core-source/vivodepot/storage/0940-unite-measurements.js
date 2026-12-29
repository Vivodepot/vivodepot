// Ein Tageswert, den eine Fassung vollständiger kennt, ersetzt den anderen mit Spur (_messwertErsetzt). Kennung und Import allein sind kein Unterschied.
function _messwertVereinen(a, b) {
  const kern = (e) => _stabilJSON([e.wert, e.einheit, e.einheitSystem, e.komponenten, e.statistik]);
  if (!_messwertCode(a.code) || kern(a) === kern(b)) return [b, b];
  let z = null;
  if (_messwertErsetzbar(b, a)) z = _messwertErsetzt(b, a);
  else if (_messwertErsetzbar(a, b)) z = Object.assign(_messwertErsetzt(a, b), { id: b.id, frueher: _messwertErsetzt(a, b).frueher.concat(Array.isArray(b.frueher) ? b.frueher : []) });
  return z ? [z, z] : [a, b];
}
const _istTafel = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
// The rule of a list with what the module says about it; null for a list that neither knows.
const _registerRegel = (k) => {
  const rule = _REGISTER_ZUSAMMENFUEHREN.find((r) => r.schluessel === k), view = _eigenerWert(MERGE_VIEW, k);
  return rule || view ? Object.assign({}, rule, { view: view || {} }) : null;
};
const _registerFelder = (regel) => (regel && regel.felder ? regel.felder() : [])
  .concat(Object.entries((regel && regel.view.labels) || {}).map(([id, t]) => ({ id, label: STRINGS[t.satz] })));
// What an entry is called in the dialog: the first filled field of `title`, or all filled ones of `line`; a point in time as a date.
function _mergeText(view, e) {
  const text = (k) => (typeof e[k] === 'string' && _IST_ZEITANGABE.test(e[k]) && datumAnzeigen(e[k])) || e[k];
  return besideEachOther((view.line || []).map(text).filter(Boolean)) || (view.title || []).map((k) => e[k]).find(Boolean) || '';
}
const _IST_ZEITANGABE = /^\d{4}-\d{2}-\d{2}(T\S*)?$/;
const _registerSchluessel = (regel, e) => (regel && regel.id && e && regel.id(e)) || _eintragSchluessel(e);
function _stabilJSON(w) {
  if (Array.isArray(w)) return '[' + w.map(_stabilJSON).join(',') + ']';
  if (w && typeof w === 'object') return '{' + Object.keys(w).sort().map((k) => JSON.stringify(k) + ':' + _stabilJSON(w[k])).join(',') + '}';
  return JSON.stringify(w === undefined ? null : w);
}
const _eintragSchluessel = (e) => (e && e.id) ? String(e.id) : 'ohne-id:' + _stabilJSON(e);
function _listenStempelLesen(rest) {
  const r = { neu: new Set(), geaendert: new Set(), entfernt: new Set(), vollstaendig: true };
  for (const st of rest) {
    if (!st || !st.eintragId || !r[st.listenAenderung]) { r.vollstaendig = false; continue; }
    r[st.listenAenderung].add(st.eintragId);
  }
  return r;
}
// Vergleicht zwei Listen gleicher Herkunft. `kA`/`kB`: die Ketten der Liste (null bei Registern ohne Kette).
// Liefert Zeilen { schluessel, art, uebernehmen?, alt, neu }:
//   art 'alt'   — ohne Rückfrage die Fassung aus `alt` (anlegen oder ersetzen)
//   art 'weg'   — ohne Rückfrage aus `neu` entfernen
//   art 'frage' — gefragt; uebernehmen 'alt' | 'neu' | 'behalten' | 'entfernen' ist die Vorbelegung
//   without `art` — nothing is written; the app only says it (`accessDiffers`)
function _eintraegePaaren(altListe, neuListe, kA, kB, regel) {
  const zeilen = [];
  const a = new Map(), b = new Map();
  for (const e of altListe || []) a.set(_registerSchluessel(regel, e), e);
  for (const e of neuListe || []) b.set(_registerSchluessel(regel, e), e);
  const immer = (e) => !!(regel && regel.immer && e && regel.immer(e));
  const p = (kA && kB) ? _urheberschaftGemeinsamerPraefix(kA, kB) : 0;
  const restA = kA ? kA.slice(p) : [], restB = kB ? kB.slice(p) : [];
  const nurAlt = kA && kB && restA.length && !restB.length;
  if (kA && kB && !restA.length && restB.length) return zeilen;   // `neu` ist bereits vorn
  const SA = _listenStempelLesen(restA), SB = _listenStempelLesen(restB);
  const chainsKnown = !!(kA && kB && SA.vollstaendig && SB.vollstaendig);
  /* A separated identifier (k1.2, _rowsWithOwnId) still stands as k1 in the stamps of before: then it is not known which row was meant.
     `stamped`: every identifier that a stamp of one side names and that a row still has. */
  const stamped = [SA, SB].flatMap((S) => [...S.neu, ...S.geaendert, ...S.entfernt]).filter((id) => a.has(id) || b.has(id));
  const separated = (id) => stamped.some((from) => id.startsWith(_sectorField(from, '')) && Number.isInteger(Number(id.slice(from.length + 1))));
  const angefasst = (S, id) => S.neu.has(id) || S.geaendert.has(id);
  for (const id of new Set([...b.keys(), ...a.keys()])) {
    let ea = a.get(id), eb = b.get(id);
    const bekannt = chainsKnown && !separated(id);
    if (ea && eb && _stabilJSON(ea) === _stabilJSON(eb)) continue;
    if (ea && eb && regel && regel.vereint) {
      // Was aus beiden Fassungen gilt, steht vor der Frage fest und hängt nicht an ihr.
      const vorher = _stabilJSON(eb);
      let accessDiffers;
      [ea, eb, accessDiffers] = regel.vereint(ea, eb);
      if (_stabilJSON(eb) !== vorher) zeilen.push({ schluessel: id, art: 'alt', schutz: true, alt: eb, neu: b.get(id), accessDiffers });
      else if (accessDiffers) zeilen.push({ schluessel: id, alt: null, neu: eb, accessDiffers });   // nothing to write, only to say
      if (_stabilJSON(ea) === _stabilJSON(eb)) continue;
    }
    if (nurAlt) { zeilen.push({ schluessel: id, art: ea ? 'alt' : 'weg', alt: ea || null, neu: eb || null }); continue; }
    if (ea && eb) {
      if (bekannt && angefasst(SA, id) && !angefasst(SB, id)) zeilen.push({ schluessel: id, art: 'alt', alt: ea, neu: eb });
      else if (bekannt && !angefasst(SA, id) && angefasst(SB, id)) continue;
      else zeilen.push({ schluessel: id, art: 'frage', uebernehmen: 'neu', alt: ea, neu: eb });
    } else if (ea) {
      if ((bekannt && SA.neu.has(id)) || immer(ea)) zeilen.push({ schluessel: id, art: 'alt', alt: ea, neu: null });
      else if (bekannt && SB.entfernt.has(id) && !angefasst(SA, id)) continue;
      else zeilen.push({ schluessel: id, art: 'frage', uebernehmen: 'behalten', alt: ea, neu: null });
    } else {
      if ((bekannt && SB.neu.has(id)) || immer(eb)) continue;
      if (bekannt && SA.entfernt.has(id) && !angefasst(SB, id)) zeilen.push({ schluessel: id, art: 'weg', alt: null, neu: eb });
      else zeilen.push({ schluessel: id, art: 'frage', uebernehmen: 'behalten', alt: null, neu: eb });
    }
  }
  return zeilen;
}
// Alle Listen und Register beider Fassungen. Jede Zeile trägt `ort` ({ sektorId, feldId } oder { register }) und `key`.
function eintraegeVergleichen(alt, neu) {
  const aus = [];
  const kette = (d, s, f) => (((d && d.urheberschaft) || {})[s] || {})[f] || [];
  const sektorIds = new Set([...Object.keys((alt && alt.sektoren) || {}), ...Object.keys((neu && neu.sektoren) || {})]);
  for (const sektorId of sektorIds) {
    const sa = (alt.sektoren || {})[sektorId] || {}, sb = (neu.sektoren || {})[sektorId] || {};
    for (const feldId of new Set([...Object.keys(sa), ...Object.keys(sb)])) {
      const def = feldDefFuer(sektorId, feldId);
      if (!def || def.typ !== 'liste') continue;
      if (!Array.isArray(sa[feldId]) && !Array.isArray(sb[feldId])) continue;
      for (const z of _eintraegePaaren(sa[feldId], sb[feldId], kette(alt, sektorId, feldId), kette(neu, sektorId, feldId))) {
        aus.push(Object.assign(z, { ort: { sektorId, feldId }, key: 'e:' + sektorId + '/' + feldId + '/' + z.schluessel }));
      }
    }
  }
  return aus.concat(_uebrigeSchluesselVergleichen(alt || {}, neu || {}));
}
/* Alles außer den Listen der Bereiche: jeder oberste Schlüssel, der in einer der beiden Fassungen steht. Eine Zeile mit `ort.pfad` steht
   für eine Angabe in einer Tafel (`{ id, w }`), eine mit `ort.register` für einen Eintrag einer Liste. */
function _uebrigeSchluesselVergleichen(altRoh, neu) {
  const alt = _dokumentKennungenAngleichen(altRoh, neu);
  const aus = [];
  const leer = (w) => w == null || w === '' || (Array.isArray(w) && !w.length) || (_istTafel(w) && !Object.keys(w).length);
  const kette = (d, k) => (((d.urheberschaft || {})[k[0]] || {})[k[1]] || []);
  const register = (k, liste, regel) => { for (const z of liste) aus.push(Object.assign(z, { ort: { register: k }, key: 'e:' + k + '/' + z.schluessel, schutz: z.schutz || !!(regel && regel.immer && z.art === 'alt') })); };
  const angabe = (pfad, wa, wb, o) => {
    const opt = o || {}, id = pfad.join('/');
    if (_stabilJSON(wa) === _stabilJSON(wb) || (leer(wa) && leer(wb))) return;
    const kA = opt.kette ? kette(alt, opt.kette) : [], kB = opt.kette ? kette(neu, opt.kette) : [];
    const mitKette = !!(kA.length || kB.length);
    const da = (w) => (mitKette ? w !== undefined : !leer(w));
    const zeilen = _eintraegePaaren(da(wa) ? [{ id, w: wa }] : [], da(wb) ? [{ id, w: wb }] : [], mitKette ? kA : null, mitKette ? kB : null, opt.immer ? { immer: () => true } : null);
    for (const z of zeilen) {
      if (opt.immer && z.art === 'frage' && opt.still) continue;
      if (z.art === 'frage' && z.alt && z.neu && leer(wa) !== leer(wb)) Object.assign(z, { uebernehmen: leer(wa) ? 'neu' : 'alt', byRule: true });   // Leeren verliert gegen Ändern (A475)
      Object.assign(z, { ort: { pfad }, key: 'e:' + id });
      const def = z.art === 'frage' && z.alt && z.neu ? _angabeDef(z) : null;
      if (def) {   // as with a field of the catalogue: two coded contents become one, and what stays a question says the difference
        const united = _codedUnited(def, wb, wa);
        if (united && !united.against) {
          if (!united.adds) continue;
          Object.assign(z, { art: 'alt', alt: { id, w: united.value } });
        } else {
          const altShown = _namedFromFile(wa, alt.menschen);
          Object.assign(z, { altShown }, _turned(_importDifference(def, wb, wa, alt.menschen, [_wertTextMenschlich(def, wb), _wertTextMenschlich(def, altShown)])));
          if (united) Object.assign(z, { alt: { id, w: united.taken } }, united.adds ? { supplement: { id, w: united.value } } : {});
        }
      }
      aus.push(z);
    }
  };
  const objekt = (w) => (_istTafel(w) ? w : {});
  const zweige = (a, b) => [...new Set([...Object.keys(objekt(a)), ...Object.keys(objekt(b))])].filter(_datenSchluesselErlaubt);
  const tafel = (pfad, wa, wb, tiefe, o) => {
    if (!tiefe || !(_istTafel(wa) || _istTafel(wb)) || (wa != null && !_istTafel(wa)) || (wb != null && !_istTafel(wb))) { angabe(pfad, wa, wb, o(pfad)); return; }
    for (const k of zweige(wa, wb)) tafel(pfad.concat(k), objekt(wa)[k], objekt(wb)[k], tiefe - 1, o);
  };
  // Zwei Schalterstellungen ohne Vorbelegung: Karte und Blatt sind für andere, dort kann Zeigen wie Fehlen schaden; die Person entscheidet.
  const schalter = (pfad, ja, nein) => { if (ja !== nein) aus.push({ schluessel: pfad.join('/'), art: 'frage', offen: true, uebernehmen: 'neu', alt: { w: ja }, neu: { w: nein }, ort: { pfad }, key: 'e:' + pfad.join('/') }); };
  const grund = leeresDepot();
  const module = new Map(EINLASS_REGISTER.map((r) => [r.slot, r]));
  for (const k of zweige(alt, neu)) {
    const wa = alt[k], wb = neu[k];
    if (k === 'sektoren' || _zusammenAusgelassen(k)) continue;
    const tafelRegel = _TAFELN_ZUSAMMENFUEHREN.find((t) => t.schluessel === k);
    if (k === 'sensibelFelder') {
      // Eine Rücknahme („nicht weitergeben“) aus einer Fassung gilt danach. Eine Freigabe (`false`) wird nie übernommen.
      for (const s of zweige(wa, null)) for (const f of zweige(objekt(wa)[s], null)) {
        if (wa[s][f] === true && objekt(objekt(wb)[s])[f] !== true) aus.push({ schluessel: s + '/' + f, art: 'alt', schutz: true, withheld: true, alt: { w: true }, neu: null, ort: { pfad: [k, s, f] }, key: 'e:' + k + '/' + s + '/' + f });
      }
    } else if (CARD_COMPLETE && k === CARD_STORE) {
      const na = cardChoice(alt), nb = cardChoice(neu);
      for (const sch of CARD_SWITCHES) schalter([k, 'auswahl', sch.id], na[sch.id], nb[sch.id]);
      for (const u of zweige(wa, wb)) if (u !== 'auswahl') angabe([k, u], objekt(wa)[u], objekt(wb)[u]);
    } else if (k === 'blattFelder') {
      for (const blatt of zweige(wa, wb)) {
        const la = objekt(wa)[blatt], lb = objekt(wb)[blatt];
        if ((la != null && !Array.isArray(la)) || (lb != null && !Array.isArray(lb))) { angabe([k, blatt], la, lb); continue; }
        for (const x of new Set([...(lb || []), ...(la || [])])) schalter([k, blatt, String(x)], (la || []).includes(x), (lb || []).includes(x));
      }
    } else if (k === 'bereichssatz') {
      // null heißt „alle eingebauten Bereiche“. Beide Sätze zusammen; ein Bereich mehr verdeckt nichts.
      const satz = (Array.isArray(wa) && Array.isArray(wb)) ? wb.concat(wa.filter((x) => !wb.includes(x))) : null;
      if (Array.isArray(wb) && _stabilJSON(satz) !== _stabilJSON(wb)) aus.push({ schluessel: k, art: 'alt', alt: { w: satz }, neu: { w: wb }, ort: { pfad: [k] }, key: 'e:' + k });
    } else if (k === 'herausgenommeneModule') {
      // Herausgenommen bleibt weg, solange der Zielstand das Modul nicht trägt.
      const traegt = (h) => { const r = EINLASS_REGISTER.find((x) => x.typ === h.typ); return !!r && (Array.isArray(neu[r.slot]) ? neu[r.slot] : []).some((m) => String(r.kennung(m)) === h.kennung); };
      register(k, _eintraegePaaren((Array.isArray(wa) ? wa : []).filter((h) => h && !traegt(h)), wb, null, null, { immer: () => true }), null);
    } else if (module.has(k)) {
      // Module: fehlt eines, kommt es dazu, außer der Zielstand hat es herausgenommen; zwei Fassungen entscheidet derselbe Weg wie beim Einlesen.
      const r = module.get(k);
      const ziel = Array.isArray(wb) ? wb : [];
      for (const m of (Array.isArray(wa) ? wa : [])) {
        if (!m || ziel.some((x) => _stabilJSON(x) === _stabilJSON(m)) || _istHerausgenommen(neu, r.typ, r.kennung(m))) continue;
        let danach; try { danach = r.einbetten(ziel, m); } catch (_) { danach = ziel.concat([m]); }
        const i = danach.indexOf(m);
        if (i >= 0) aus.push({ schluessel: _eintragSchluessel(ziel[i]), art: 'alt', alt: m, neu: ziel[i] || null, ort: { register: k, modul: true }, key: 'e:' + k + '/' + aus.length });
      }
    } else if (tafelRegel) {
      const einseitig = (id) => ['alt', 'neu'].filter((x) => (Array.isArray((x === 'alt' ? alt : neu).dokumente) ? (x === 'alt' ? alt : neu).dokumente : []).some((e) => e && e.id === id)).length === 1;
      tafel([k], wa, wb, tafelRegel.tiefe, (pfad) => ({ kette: (tafelRegel.kette && pfad.length === 3) ? tafelRegel.kette(pfad[1], pfad[2]) : null, immer: tafelRegel.still, still: tafelRegel.still }));
      // Steht das Dokument nur in einer Fassung, geht sein Ablageort mit ihm und wird nicht eigens gefragt.
      if (k === 'dokumentOrte') for (let i = aus.length - 1; i >= 0; i--) {
        const z = aus[i];
        if (z.ort.pfad && z.ort.pfad[0] === k && einseitig(z.ort.pfad[1])) aus.splice(i, 1);
      }
    } else if (Array.isArray(wa) || Array.isArray(wb)) {
      if ((wa != null && !Array.isArray(wa)) || (wb != null && !Array.isArray(wb))) { angabe([k], wa, wb); continue; }
      const regel = _registerRegel(k) || (k in grund ? null : { immer: () => true });
      const zeilen = _eintraegePaaren(wa, wb, null, null, regel);
      // Der Ablageort gehört zum Dokument: steht es nur in `alt`, kommt er mit ihm.
      if (k === 'dokumente') for (const z of zeilen) if (z.alt && !z.neu) z.ablageort = objekt(alt.dokumentOrte)[z.alt.id];
      register(k, zeilen, regel);
      if (k === 'uebergabeProtokoll') for (const e of _uebergabeZweiterCode(wa, wb)) aus.push({ schluessel: e.kennung, art: 'alt', schutz: true, alt: e, neu: null, ort: { register: k }, key: 'e:' + k + '/' + e.kennung });
    } else angabe([k], wa, wb, k in grund ? null : { immer: true });
  }
  // Ein Feld ohne Kette (Altbestand, Import) oder ohne bekannte Definition: A475 vergleicht es nicht, es würde sonst still fallen.
  for (const s of zweige(alt.sektoren, neu.sektoren)) {
    const sa = objekt(objekt(alt.sektoren)[s]), sb = objekt(objekt(neu.sektoren)[s]);
    for (const f of zweige(sa, sb)) {
      const def = feldDefFuer(s, f);
      if (def && (def.typ === 'liste' || kette(alt, [s, f]).length || kette(neu, [s, f]).length)) continue;
      angabe(['sektoren', s, f], sa[f], sb[f], { kette: [s, f] });
    }
  }
  // Datei und Dokument sind für die Person eines: fehlen beide auf derselben Seite, gilt eine Frage. Eine Datei, auf die sonst etwas
  // zeigt (ein Foto, ein Dokument auf beiden Seiten), wird nicht gefragt: sie bleibt, sonst zeigte der Verweis ins Leere.
  const einseitige = aus.filter((z) => z.ort.register === 'dokumente' && z.art === 'frage' && !(z.alt && z.neu));
  const verweise = new Map([['alt', alt], ['neu', neu]].map(([seite, d]) => [seite, _mappeVerweiseInFeldern(d)]));
  for (let i = aus.length - 1; i >= 0; i--) {
    const z = aus[i];
    if (z.ort.register !== 'mappe' || z.art !== 'frage' || (z.alt && z.neu)) continue;
    const seite = z.alt ? 'alt' : 'neu', id = z[seite].id, doks = ((seite === 'alt' ? alt : neu).dokumente || []).filter((e) => e && e.mappeRef && e.mappeRef.ref === id);
    const fuehrt = doks.map((e) => einseitige.find((x) => x[seite] && x[seite].id === e.id));
    if (id && (verweise.get(seite).has(id) || fuehrt.includes(undefined))) { if (seite === 'alt') z.art = 'alt'; else aus.splice(i, 1); }
    else if (fuehrt.length === 1) { z.art = 'folgt'; z.folgt = fuehrt[0].key; }
  }
  return aus;
}
/* Eine Datei ohne Datensatz bekommt ihr Dokument beim Öffnen (dokumenteVerwaisteAufnehmen), auf jedem Gerät mit einer anderen Kennung.
   Für den Vergleich trägt das Dokument aus `alt` dann die Kennung aus `neu`, sonst stünde dieselbe Datei danach zweimal in der Liste. */
function _dokumentKennungenAngleichen(alt, neu) {
  const ref = (e) => (e && e.quelle === 'migration' && e.mappeRef && e.mappeRef.ref) || null;
  const neuListe = Array.isArray(neu.dokumente) ? neu.dokumente : [], altListe = Array.isArray(alt.dokumente) ? alt.dokumente : [];
  const tausch = new Map();
  for (const e of altListe) {
    const p = ref(e) && !neuListe.some((x) => x && x.id === e.id) ? neuListe.find((x) => ref(x) === ref(e)) : null;
    if (p && !altListe.some((x) => x && x.id === p.id) && ![...tausch.values()].includes(p.id)) tausch.set(e.id, p.id);
  }
  if (!tausch.size) return alt;
  const orte = {};
  for (const k of Object.keys(alt.dokumentOrte || {})) orte[tausch.get(k) || k] = alt.dokumentOrte[k];
  return Object.assign({}, alt, { dokumentOrte: orte, dokumente: altListe.map((e) => (e && tausch.has(e.id) ? Object.assign({}, e, { id: tausch.get(e.id) }) : e)) });
}
// Lesbare Zeile für den Dialog: Name der Liste und die Kurzfassung des Eintrags.
function _eintragZeileText(z, e) {
  if (!e) return '';
  if (z.ort.pfad) return _angabeText(z, e === z.alt && z.altShown ? z.altShown : e.w);
  if (z.ort.register) {
    const regel = _registerRegel(z.ort.register);
    if (!regel) return '';   // eine Liste, die der Kern nicht kennt: nur die Frage, kein Inhalt
    let t = ''; try { t = (regel.zeige ? regel.zeige(e) : _mergeText(regel.view, e)) || e.name || e.bezeichnung || e.titel || ''; } catch (_) { t = ''; }
    const mehr = (z.alt && z.neu) ? _eintragUnterschied(e, e === z.alt ? z.neu : z.alt, regel) : '';
    return mehr ? labelledAddition(t, mehr) : String(t);
  }
  const feld = z.ort.field || feldDefFuer(z.ort.sektorId, z.ort.feldId);
  try { return listenEintragZusammenfassung(feld, e) || ''; } catch (_) { return ''; }
}
/* Worin sich zwei Fassungen desselben Eintrags unterscheiden: nur die Felder, die die Zeile des Registers unter `zeigt` nennt. Von einem
   sensiblen Feld steht nur die Beschriftung da; der Dialog hat keinen Weg zum Aufdecken. */
function _eintragUnterschied(e, anderer, regel) {
  const teile = [], felder = _registerFelder(regel), a = anderer || {};
  for (const k of regel.view.shown || []) {
    const w = e[k], f = felder.find((x) => x.id === k);
    if (!(typeof w === 'string' || typeof w === 'number') || w === '' || w === a[k] || feldIstSensibel(f)) continue;
    const t = (regel.texte && regel.texte[k]) ? regel.texte[k](w)
      : (typeof w === 'string' && _IST_ZEITANGABE.test(w) && datumAnzeigen(w)) || _ausschnittUmAbweichung(String(w), String(a[k] == null ? '' : a[k]));
    if (t) teile.push(f && f.label ? labelled(f.label, t) : t);
  }
  const verdeckt = felder.filter((f) => f.label && feldIstSensibel(f) && _stabilJSON(e[f.id]) !== _stabilJSON(a[f.id])).map((f) => f.label);
  return listed(teile.slice(0, _MERGE_DIALOG.fields).concat(verdeckt));
}
// Ein langer Text steht als Ausschnitt um die erste Abweichung da, höchstens `excerpt` Zeichen mit den Auslassungszeichen.
function _ausschnittUmAbweichung(text, anderer) {
  const z = Array.from(text), b = Array.from(anderer), { excerpt, before, cut } = _MERGE_DIALOG;
  if (!excerpt || z.length <= excerpt) return text;
  const room = excerpt - 2 * cut.length;
  let i = 0; while (i < z.length && z[i] === b[i]) i++;
  const von = Math.max(0, Math.min(i - before, z.length - room)), bis = Math.min(z.length, von + room);
  return (von ? cut : '') + z.slice(von, bis).join('') + (bis < z.length ? cut : '');
}
// Die Beschriftungen der Felder, in denen sich zwei Fassungen unterscheiden, ohne Inhalt; ein Feld ohne Beschriftung bleibt ungenannt.
function _eintragAbweichendeFelder(z) {
  if (z.ort.pfad || !z.alt || !z.neu) return '';
  const regel = z.ort.register ? _registerRegel(z.ort.register) : null, def = z.ort.register ? null : feldDefFuer(z.ort.sektorId, z.ort.feldId);
  const felder = regel ? _registerFelder(regel) : ((def && def.unterFelder) || []);
  return listed([...new Set(felder.filter((f) => f.label && _stabilJSON(z.alt[f.id]) !== _stabilJSON(z.neu[f.id])).map((f) => f.label))]);
}
// The definition of the field a detail stands in: of an area, docked ones too, or of a table; null for any other key.
function _angabeDef(z) {
  const [k, s, f] = z.ort.pfad, regel = _TAFELN_ZUSAMMENFUEHREN.find((t) => t.schluessel === k);
  return (k === 'sektoren' ? feldDefFuer(s, f) || _angedockteFeldDef(s, f) : (regel && regel.feld ? regel.feld(s, f) : null)) || null;
}
function _angabeText(z, w) {
  const [k] = z.ort.pfad;
  if (z.offen) return w ? STRINGS.formatAngabenJa : STRINGS.formatAngabenNein;
  const regel = _TAFELN_ZUSAMMENFUEHREN.find((t) => t.schluessel === k);
  try {
    if (regel && regel.zeige && w && typeof w === 'object') return regel.zeige(w);
    const def = _angabeDef(z);
    if (def) return _wertTextMenschlich(def, w) || '';
  } catch (_) { /* ein Wert ohne lesbare Form bleibt ohne Text, die Frage steht trotzdem da */ }
  // Ohne Tafel und ohne eigene Nennung ist der Schlüssel dem Kern nicht bekannt: die Frage steht da, der Inhalt nicht.
  if (!regel && k !== 'sektoren' && !_mergeView(k).readable) return '';
  return (typeof w === 'string' || typeof w === 'number') ? String(w).slice(0, _MERGE_DIALOG.text) : '';
}
const _satzanfang = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');
function _angabeLabel(z) {
  const [k, s, f] = z.ort.pfad;
  if (k === CARD_STORE) {
    const sch = CARD_SWITCHES.find((x) => x.id === f);
    return sch ? labelled(_cardText('title'), sch.etikett()) : _cardText('title');
  }
  if (k === 'blattFelder') {
    const t = String(f || '').split('.'), def = t.length > 1 ? feldDefFuer(t[0], t.slice(1).join('.')) : null;
    return labelled(_mergeName(k), anzeigeName(def && def.label, STRINGS.anzeigeSammelFeld));
  }
  if (k === 'dokumentOrte') {
    const d = (data && Array.isArray(data.dokumente) ? data.dokumente : []).find((x) => x && x.id === s);
    return anzeigeName(d && d.name, STRINGS.prueftermineNamenlos);
  }
  const def = _angabeDef(z);
  if (def && def.label) return def.label;
  return _mergeName(k) || STRINGS.anzeigeSammelFeld;
}
function _eintragOrtLabel(z) {
  if (z.ort.pfad) return _angabeLabel(z);
  if (z.ort.register) return _mergeName(z.ort.register) || STRINGS.anzeigeSammelFeld;
  const feld = feldDefFuer(z.ort.sektorId, z.ort.feldId);
  return anzeigeName(feld && feld.label, STRINGS.anzeigeSammelFeld);
}
/* What opening the file found out about a module or an imported template, carried from `from` to its copy `to`; `slot` names the list. A module
   without a proof counts as not chosen, as when a file is opened (_depotModuleNichtGewaehltMarkieren): a copy never gains effect.
   Probe: tests/fassungen-jeder-schluessel-zusammenfuehren.test.js. */
function _carryModuleState(from, to, slot) {
  const revoked = _VORLAGE_WIDERRUF_BEIM_OEFFNEN.get(from);
  if (revoked) _VORLAGE_WIDERRUF_BEIM_OEFFNEN.set(to, revoked);
  if (!EINLASS_REGISTER.some((r) => r.slot === slot)) return;
  const print = _modulFingerabdruck(from);
  if (print && print === _modulFingerabdruck(to)) {
    const proof = modulBelegGeprueft(from), lost = modulBelegVerlust(from);
    if (proof) _modulBelegMerken(to, proof, print);
    if (lost) _MODUL_BELEG_VERLUST.set(to, lost);
    for (const set of [_ABWERK_BELEGT, _ABWERK_FRUEHER]) if (set && set.has(from)) set.add(to);
    if (_ABWERK_FRUEHER_SCHUTZ && _ABWERK_FRUEHER_SCHUTZ.has(from)) _ABWERK_FRUEHER_SCHUTZ.set(to, _ABWERK_FRUEHER_SCHUTZ.get(from));
  }
  _depotModuleNichtGewaehltMarkieren({ [slot]: [to] });
}
