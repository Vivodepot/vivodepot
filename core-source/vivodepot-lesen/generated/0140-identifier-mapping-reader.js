/* KENNUNG-MAPPING-LESEN:BEGIN — generierter Bereich (tools/build-kennung-mapping-region.js); Quellen: die interne Kennungs-Zuordnung (Umbau auf englische Kennungen) + vivodepot.html (_sektorenKennungenUmschreiben) */
/* Wörtlich aus dem Kern (Stufe 80→81) — hier NICHT von Hand ändern, sondern im Kern, dann
   `node tools/build-kennung-mapping-region.js`. */
/* AB_WERK_INHALT_QUELLEN:BEGIN */
const AB_WERK_INHALT_QUELLEN = Object.freeze([]);
/* AB_WERK_INHALT_QUELLEN:END */
const INHALT_MODUL_VERWORFEN = [];
const INHALT_MECHANIK = Object.freeze({});
function _eigenerWert(map, schluessel) {
  return Object.prototype.hasOwnProperty.call(map, schluessel) ? map[schluessel] : undefined;
}
function _inhaltDatenWert(d, fehlt) {
  if (Array.isArray(d)) return d.map((x) => _inhaltDatenWert(x, fehlt));
  if (!d || typeof d !== 'object') return d;
  const schluessel = Object.keys(d);
  if (schluessel.length === 1 && typeof d.wandler === 'string') {
    const f = _eigenerWert(INHALT_MECHANIK, d.wandler);
    if (typeof f !== 'function') fehlt.push(d.wandler);
    return f;
  }
  const o = {};
  for (const k of schluessel) o[k] = _inhaltDatenWert(d[k], fehlt);
  return o;
}
function inhaltAusModul(kennung, art) {
  const istListe = art !== 'objekt';
  const ziel = istListe ? [] : {};
  const verwerfen = (grund, mehr) => INHALT_MODUL_VERWORFEN.push(Object.assign({ inhalt: kennung, grund }, mehr));
  for (const m of AB_WERK_INHALT_QUELLEN) {
    if (!m || m.modulTyp !== 'inhalt' || m.inhalt !== kennung) continue;
    const e = m.eintraege;
    if (istListe ? !Array.isArray(e) : !(e && typeof e === 'object' && !Array.isArray(e))) { verwerfen('art'); continue; }
    const fehlt = [];
    const wert = _inhaltDatenWert(e, fehlt);
    if (fehlt.length) { verwerfen('mechanik', { fehlt }); continue; }
    if (istListe) { ziel.push(...wert); continue; }
    const doppelt = Object.keys(wert).filter((k) => Object.prototype.hasOwnProperty.call(ziel, k));
    if (doppelt.length) { verwerfen('doppelt', { schluessel: doppelt }); continue; }
    Object.assign(ziel, wert);
  }
  return Object.freeze(ziel);
}
let KENNUNG_MAPPING = [];
function _kennungsTabellenLesen() {
  KENNUNG_MAPPING = _tiefEingefroren(inhaltAusModul('kennungs-zuordnung', 'liste'));
}
_kennungsTabellenLesen();
function _kennungenNachschlageBauen(kennungMapping) {
  const bereichAltZuNeu = new Map();
  const topLevel = new Map();
  const listenfelder = new Map();
  for (const zeile of kennungMapping) {
    if (!zeile.kennungNeu) continue;
    if (zeile.bereichNeu) bereichAltZuNeu.set(zeile.bereichAlt, zeile.bereichNeu);
    if (!zeile.istUnterfeld) {
      topLevel.set(zeile.kennungAlt, zeile.kennungNeu.slice(zeile.bereichNeu.length + 1));
      continue;
    }
    const nachPunkt = zeile.kennungAlt.slice(zeile.bereichAlt.length + 1);
    const listenfeldAltVoll = zeile.bereichAlt + '.' + nachPunkt.split('/')[0];
    const teileNeu = zeile.kennungNeu.slice(zeile.bereichNeu.length + 1).split('/');
    if (!listenfelder.has(listenfeldAltVoll)) {
      listenfelder.set(listenfeldAltVoll, { neuerName: teileNeu[0], unterfelder: new Map() });
    }
    listenfelder.get(listenfeldAltVoll).unterfelder.set(nachPunkt.split('/')[1], teileNeu[1]);
  }
  return { bereichAltZuNeu, topLevel, listenfelder };
}
function _kennungenElementUmschreiben(element, unterfelder) {
  if (!element || typeof element !== 'object' || Array.isArray(element)) return element;
  const raus = {};
  for (const k of Object.keys(element)) raus[unterfelder.has(k) ? unterfelder.get(k) : k] = element[k];
  return raus;
}
/** Reine Funktion: `sektorenAlt` wird nicht verändert, das Ergebnis ist ein neues Objekt. */
function _sektorenKennungenUmschreiben(sektorenAlt, kennungMapping) {
  const { bereichAltZuNeu, topLevel, listenfelder } = _kennungenNachschlageBauen(kennungMapping);
  const sektorenNeu = {};
  for (const bereichAlt of Object.keys(sektorenAlt || {})) {
    const inhaltAlt = sektorenAlt[bereichAlt];
    const bereichNeu = bereichAltZuNeu.get(bereichAlt) || bereichAlt;
    if (!inhaltAlt || typeof inhaltAlt !== 'object') { sektorenNeu[bereichNeu] = inhaltAlt; continue; }
    const inhaltNeu = {};
    for (const feldAlt of Object.keys(inhaltAlt)) {
      const wert = inhaltAlt[feldAlt];
      const kennungAltVoll = bereichAlt + '.' + feldAlt;
      if (listenfelder.has(kennungAltVoll)) {
        const def = listenfelder.get(kennungAltVoll);
        inhaltNeu[def.neuerName] = Array.isArray(wert)
          ? wert.map((el) => _kennungenElementUmschreiben(el, def.unterfelder)) : wert;
      } else if (topLevel.has(kennungAltVoll)) {
        inhaltNeu[topLevel.get(kennungAltVoll)] = wert;
      } else {
        inhaltNeu[feldAlt] = wert;
      }
    }
    sektorenNeu[bereichNeu] = inhaltNeu;
  }
  return sektorenNeu;
}
/* Kennungs-Umbau (15.09.2026): dieselbe Tabelle für die Ablagen NEBEN `sektoren`. Sie sind nach
   [sektorId][feldId] geschlüsselt (Gültigkeit, Urheberschaft, Codes, Sensibel-Schalter,
   „ausdrücklich keine") bzw. tragen „sektor.feld" als Wert (`blattFelder`) oder den Bereich als
   Schlüssel (`bereichsIdentitaeten`). Stufe 81 schrieb zuerst nur `sektoren` um — ein Depot von
   vor dem Umbau behielt seine Ablaufdaten unter `feldGueltigkeit.finanzen.private_av_ablauf`,
   und der Kern suchte unter `finance.privatePensionProvisionAgreed`: die Frist war fort, ein
   gesperrtes Feld war nicht mehr gesperrt. `feldId` kann ein Listen-Selektor sein
   (`liste:<liste>:<typwert>:<unterfeld>`); der Typwert ist ein Wert und bleibt. */
const NEBENABLAGEN_BEREICH_FELD = Object.freeze(['feldGueltigkeit', 'feldGueltigkeitGerettet', 'urheberschaft',
  'ausdruecklichKeine', 'codes', 'sensibelFelder',
  // Klassenprüfung zum Code-Review (15.09.2026): verwaiste Werte warten unter ihrer Bereichs-ID auf
  // die Rettung — unter der alten ID fänden sie ihren Bereich nie wieder.
  'bereicheVerwaist']);
const NEBENABLAGEN_BEREICH = Object.freeze(['bereichsIdentitaeten', 'bereicheVerwaistIdentitaet']);
/* >>> FELD-UMZUG-BLOCK BEGIN — byte-gleich in vivodepot-lesen.html >>> */
/* FELD-UMZÜGE (U2-ADR-479, 03.10.2026): ein Feld zieht zwischen zwei BESTEHENDEN Bereichen um. KENNUNG_MAPPING kann das
   nicht — es bildet einen ganzen Bereich ab (`bereichAlt → bereichNeu`), ein Eintrag `identity → pets` verschöbe den ganzen
   Identitätsbereich. Darum diese eigene, kleine Tabelle und EINE Funktion, benutzt von der Schemastufe (Depot), vom
   Einlesen einer Empfänger-/Antwortdatei (nach KENNUNG_MAPPING) und, aus derselben Tabelle, von der Lese-App.
   Gezogen werden: der Wert in `sektoren`, die Nebenablagen nach [Bereich][Feld] (auch Listen-Selektoren), Kennungen in
   Zusammenstellungen, Anfragen, Kreis-Ausnahmen und Blatt-Feldern. Ein Kreis, der den alten Bereich freigibt, bekommt
   den neuen dazu — sein Umfang bleibt genau erhalten, kein anderer Kreis gewinnt etwas.
   Zwei Merkmale am Eintrag, beide nur für Kreise, die den alten Bereich haben und den neuen nicht: `kreis: 'verengen'` gibt dem Kreis den
   neuen Bereich NICHT (er verliert das Feld; der Vermerk `verengt` hält es fest, die Kreisliste sagt es einmal); `neuerBereich: true`
   gibt ihn, aber ohne `<neuer Bereich>.notiz` (das leere Feld, das der neue Bereich zusätzlich trägt).
   AUFGELÖSTE BEREICHE (BEREICHE_AUFGELOEST, U2-ADR-517): ihr Kreis bekommt keinen ganzen Zielbereich, sondern merkt sich in
   `umzugFreigabe` genau die Stellen, an die ein Wert zog. Ein Kreis des Zielbereichs, der den Wert vorher nicht sah,
   merkt ihn sich in `bereichOhne`: kein Kreis sieht nach dem Umzug mehr oder weniger als vorher.
   ABBRUCHSICHER: alles wird auf Kopien gerechnet und erst am Ende übernommen; wirft ein Schritt, bleibt der alte Stand.
   KONFLIKT: steht am Ziel schon ein anderer Wert, bleibt die Quelle stehen (kein Überschreiben, kein Verlust), außer der Eintrag
   nennt eine `ausweich`-Stelle: dann zieht der Wert samt Nebenablagen dorthin, das Ziel bleibt unberührt; ist auch die
   Ausweichstelle mit einem anderen Wert belegt, bleibt die Quelle stehen.
   DIE TABELLE STEHT IM MODUL (16.12.2026, Kern ohne Inhalte): Bereiche und Felder nennt nur das Umzugsmodul des Rezepts
   (modulTyp `feldUmzuege`: `aufgeloest`, `umzuege` je Feld `{ von, nach, … }`); ein Pro-Rezept trägt dazu sein eigenes Modul.
   Der Bau setzt die Module in den Platz unten, in Kern und Lese-App gleich. Das nackte Gerüst zieht nichts um. `sektion` am
   Eintrag ist nur Auskunft für Proben; abgelegt wird nach Bereich.Feld. */
/* AB_WERK_FELD_UMZUEGE:BEGIN */
const AB_WERK_FELD_UMZUEGE = [];
/* AB_WERK_FELD_UMZUEGE:END */
const _FELD_UMZUG_MODULE = (Array.isArray(AB_WERK_FELD_UMZUEGE) ? AB_WERK_FELD_UMZUEGE : []).filter((m) => m && typeof m === 'object');
const BEREICHE_AUFGELOEST = Object.freeze([...new Set(_FELD_UMZUG_MODULE.flatMap((m) => (Array.isArray(m.aufgeloest) ? m.aufgeloest : [])
  .filter((b) => typeof b === 'string' && b)))]);
const FELD_UMZUEGE = Object.freeze(_FELD_UMZUG_MODULE.flatMap((m) => (Array.isArray(m.umzuege) ? m.umzuege : []))
  .filter((u) => u && typeof u.von === 'string' && typeof u.nach === 'string' && u.von.indexOf('.') > 0 && u.nach.indexOf('.') > 0)
  .map((u) => Object.freeze(Object.assign({}, u))));
function _isHolder(x) { return !!x && typeof x === 'object'; }
function _placeParts(address) { return address.split('.'); }
function _placeOf(area, field) { return area + '.' + field; }
function _feldUmzugKennung(k, von, nach) {
  if (typeof k !== 'string' || k.indexOf(von) !== 0) return k;
  const rest = k.slice(von.length);
  return (rest === '' || /^[\[/.:]/.test(rest)) ? nach + rest : k;
}
/* STEHENGEBLIEBENE QUELLE (Befund KREIS-KONFLIKT-SENSIBEL, 20.12.2026): im Konflikt bleibt der Wert am alten Ort, dort beschreibt ihn kein
   Template mehr. Er behält die Definition seines Ziels samt Unterfeldern, mit der eigenen Kennung. Kennt das Produkt das Ziel nicht, gilt die
   Angabe als geschützt. `defVon(bereich, feld)`: die Auflösung des Lesers; `geschuetzt(def, bereich, feld)`: das Ziel ist es nach Vorgabe oder Entscheidung der Person. */
function _umzugQuelleDef(bereich, feld, defVon, geschuetzt) {
  const u = FELD_UMZUEGE.find((x) => x.von === bereich + '.' + feld);
  if (!u) return undefined;
  const ziele = [u.nach, u.ausweich].filter((z) => typeof z === 'string').map((z) => _placeParts(z));
  const defs = ziele.map(([b, f]) => defVon(b, f));
  const schutz = !defs[0] || ziele.some(([b, f], i) => geschuetzt(defs[i], b, f));
  return Object.assign({}, defs[0], { id: feld }, schutz ? { sensibel: true } : {});
}
/* VERENGUNG: ein Feld zieht in einen Bereich, den der Kreis NICHT hat. Der Kreis behält seine Bereiche und verliert das Feld; der Vermerk
   hält fest, welche Felder (gesammelt, nicht je Feld ein Eintrag) und ob die Person es schon gesehen hat. Wiederholbar: ein Feld steht höchstens einmal. */
function _kreisVerengtVermerken(alt, feld) {
  const liste = Array.isArray(alt) ? alt.slice() : [];
  if (liste.some((e) => e && Array.isArray(e.felder) && e.felder.includes(feld))) return liste;
  const i = liste.findIndex((e) => e && e.gesehen === false && Array.isArray(e.felder));
  if (i >= 0) liste[i] = Object.assign({}, liste[i], { felder: liste[i].felder.concat(feld) });
  else liste.push({ felder: [feld], gesehen: false });
  return liste;
}
function _feldUmzuegeAnwenden(obj, umzuege) {
  if (!obj || typeof obj !== 'object') return obj;
  const liste = Array.isArray(umzuege) ? umzuege : FELD_UMZUEGE;
  for (const u of liste) {
    const [vb, vf] = _placeParts(u.von); let [nb, nf] = _placeParts(u.nach);
    const sek = obj.sektoren && typeof obj.sektoren === 'object' ? obj.sektoren : null;
    const quelle = sek && sek[vb] && typeof sek[vb] === 'object' && Object.prototype.hasOwnProperty.call(sek[vb], vf) ? sek[vb][vf] : undefined;
    const leer = (w) => w === undefined || w === null || (Array.isArray(w) && !w.length) || w === '';
    const wertAn = (bb, ff) => sek && sek[bb] && typeof sek[bb] === 'object' ? sek[bb][ff] : undefined;
    const zielWert = wertAn(nb, nf);
    // Konflikt: verschiedene Werte bleiben, wie sie sind; derselbe Wert an beiden Orten zieht als einer um (F5, 30.11.2026)
    const gleich = quelle !== undefined && !leer(zielWert) && JSON.stringify(quelle) === JSON.stringify(zielWert);
    if (quelle !== undefined && !leer(zielWert) && !gleich) {
      if (typeof u.ausweich !== 'string') continue;             // ohne Ausweichstelle: nichts anfassen
      const [ab, af] = _placeParts(u.ausweich);
      const ausweichWert = wertAn(ab, af);
      if (!leer(ausweichWert) && JSON.stringify(ausweichWert) !== JSON.stringify(quelle)) continue;   // auch die Ausweichstelle belegt: nichts anfassen
      nb = ab; nf = af;                                         // der Wert zieht samt Nebenablagen an die Ausweichstelle
    }
    const neu = {};                                             // alles auf Kopien, übernommen erst am Ende
    if (quelle !== undefined) {
      const vonBereich = Object.assign({}, sek[vb]); delete vonBereich[vf];
      const nachBereich = Object.assign({}, (sek[nb] && typeof sek[nb] === 'object') ? sek[nb] : {}); nachBereich[nf] = quelle;
      neu.sektoren = Object.assign({}, sek, { [vb]: vonBereich, [nb]: nachBereich });
    }
    const feldPasst = (f) => f === vf || (typeof f === 'string' && f.indexOf('liste:' + vf + ':') === 0);
    const feldNeu = (f) => f === vf ? nf : 'liste:' + nf + f.slice(('liste:' + vf).length);
    for (const abl of NEBENABLAGEN_BEREICH_FELD) {
      const a = obj[abl];
      if (!a || typeof a !== 'object' || !a[vb] || typeof a[vb] !== 'object') continue;
      const felder = Object.keys(a[vb]).filter(feldPasst);
      if (!felder.length) continue;
      const vonB = Object.assign({}, a[vb]); const nachB = Object.assign({}, a[nb] || {});
      for (const f of felder) {
        if (!Object.prototype.hasOwnProperty.call(nachB, feldNeu(f))) nachB[feldNeu(f)] = vonB[f];
        else if (abl === 'sensibelFelder' && vonB[f] === true) nachB[feldNeu(f)] = true;   // ein Schutz wird beim Umzug nie schwächer
        delete vonB[f];
      }
      neu[abl] = Object.assign({}, a, { [vb]: vonB, [nb]: nachB });
    }
    const umk = (k) => _feldUmzugKennung(k, u.von, nb + '.' + nf);
    if (Array.isArray(obj.zusammenstellungen)) neu.zusammenstellungen = obj.zusammenstellungen.map((z) => (z && Array.isArray(z.kennungen)) ? Object.assign({}, z, { kennungen: z.kennungen.map(umk) }) : z);
    if (Array.isArray(obj.anfragen)) neu.anfragen = obj.anfragen.map((q) => (q && Array.isArray(q.felder)) ? Object.assign({}, q, { felder: q.felder.map((f) => (f && typeof f.kennung === 'string') ? Object.assign({}, f, { kennung: umk(f.kennung) }) : f) }) : q);
    if (Array.isArray(obj.empfaengerkreise)) {
      const aufgeloest = BEREICHE_AUFGELOEST.indexOf(vb) >= 0;
      // `kreis: 'genau'` (16.12.2026): ein Umzug zwischen zwei bestehenden Bereichen nimmt denselben Weg wie ein aufgelöster Bereich.
      // Der Kreis des alten Bereichs sieht genau die umgezogene Stelle (`umzugFreigabe`), nicht den ganzen Zielbereich; ein Kreis,
      // der nur den Zielbereich hat, sieht den umgezogenen Wert nicht (`bereichOhne`).
      const genau = aufgeloest || u.kreis === 'genau';
      const ziel = nb + '.' + nf;
      const dazu = (l0, a) => { const l = Array.isArray(l0) ? l0.slice() : []; if (!l.includes(a)) l.push(a); return l; };
      neu.empfaengerkreise = obj.empfaengerkreise.map((k) => {
        if (!k || typeof k !== 'object') return k;
        const b = Array.isArray(k.bausteine) ? k.bausteine.slice() : k.bausteine;
        let ausn = Array.isArray(k.ausnahmen) ? k.ausnahmen.map(umk) : undefined;
        const mehr = {};
        if (genau && Array.isArray(b) && b.includes('bereich:' + vb)) {
          // Ein aufgelöster Bereich hängt nie den ganzen Zielbereich an: der Kreis sieht genau die Stellen, an die seine Werte zogen.
          if (quelle !== undefined) mehr.umzugFreigabe = dazu(k.umzugFreigabe, ziel);
        } else if (genau && Array.isArray(b) && b.includes('bereich:' + nb) && quelle !== undefined && !gleich) {
          // Gegenrichtung: ein Kreis des Zielbereichs sah den Wert vorher nicht und sieht ihn auch danach nicht.
          mehr.bereichOhne = dazu(k.bereichOhne, ziel);
        } else if (Array.isArray(b) && b.includes('bereich:' + vb) && !b.includes('bereich:' + nb)) {
          if (u.kreis === 'verengen') {
            mehr.verengt = _kreisVerengtVermerken(k.verengt, u.nach);   // VERENGUNG: der Kreis bekommt den Zielbereich NICHT, er verliert das Feld und erfährt es
          } else {
            b.push('bereich:' + nb);
            if (u.neuerBereich === true) {                             // NOTIZ: das leere Feld des neuen Bereichs kommt nicht still dazu
              ausn = ausn || [];
              if (!ausn.includes(nb + '.notiz')) ausn.push(nb + '.notiz');
            }
          }
        }
        if (Array.isArray(b) && b.includes('bereich:' + nb) && !b.includes('bereich:' + vb) && (u.kreis === 'verengen' || u.neuerBereich === true)) {
          ausn = ausn || [];                                           // der Kreis hat nur den Zielbereich: das umgezogene Feld bleibt ihm verborgen, sein Umfang gleich
          if (!ausn.includes(u.nach)) ausn.push(u.nach);
        }
        // Ein Kreis, der den Wert zurückhält (`bereichOhne`), sah ihn vorher nicht: eine liegengebliebene Freigabe zieht nicht mit um.
        const haelt = (x) => !!mehr.bereichOhne && typeof x === 'string' && (_feldUmzugKennung(x, ziel, '') !== x || x.indexOf(nb + '.liste:' + nf + ':') === 0);
        // `freigaben` (Schema 100): ein Unterfeld steht als Selektor `bereich.liste:<feld>:<art>:<unterfeld>` und zieht mit seiner Liste um.
        const umkF = (x) => { const m = typeof x === 'string' ? /^([^.]+)\.liste:([^:]+):(.*)$/.exec(x) : null;
          return (m && m[1] === vb && feldPasst(m[2])) ? nb + '.liste:' + feldNeu(m[2]) + ':' + m[3] : umk(x); };
        return Object.assign({}, k, { bausteine: b }, ausn ? { ausnahmen: ausn } : {},
          Array.isArray(k.freigaben) ? { freigaben: [...new Set(k.freigaben.map(umkF))].filter((x) => !haelt(x)) } : {}, mehr);
      });
    }
    if (obj.blattFelder && typeof obj.blattFelder === 'object') {
      const bf = {};
      for (const [blatt, w] of Object.entries(obj.blattFelder)) bf[blatt] = Array.isArray(w) ? w.map(umk) : w;
      neu.blattFelder = bf;
    }
    Object.assign(obj, neu);                                    // erst jetzt: der ganze Umzug oder keiner
  }
  _bereicheAufloesen(obj, liste);
  return obj;
}
/* AUFGELÖSTER BEREICH, die Ablagen, die nur den BEREICH nennen (Z04, Weg 13). Der Zielbereich ist der, in den die meisten
   Felder ziehen (aus der Umzugstabelle, keine zweite Tabelle; für `assets` Wohnen).
   - dokumente[]: `felder[]` und `leitfeld` ziehen mit ihrem Feld; `sektorId` geht an den Bereich des Leitfelds, wenn es umzog,
     sonst (kein Leitfeld, oder eines außerhalb) an den Zielbereich.
   - feldDefinitionen[], importierteVorlagen[], mappe[].bereich: an den Zielbereich.
   - bereichssatz[]: der aufgelöste Eintrag entfällt, der Zielbereich steht darin.
   - bereichsIdentitaeten / bereicheVerwaistIdentitaet: der Schnappschuss entfällt. Ein eingebauter Bereich trägt keinen.
   Kreise wie bei den Feldern: ein Dokument oder eine Mappe-Datei, die den Bereich wechselt, steht als `id:<id>` in
   `umzugFreigabe` (Kreis des aufgelösten Bereichs) bzw. `bereichOhne` (Kreis des neuen Bereichs, der sie vorher nicht sah). */
function _aufgeloesterZielbereich(vb, umzuege) {
  const n = {};
  let best = null;
  for (const u of umzuege) {
    if (_placeParts(u.von)[0] !== vb) continue;
    const b = _placeParts(u.nach)[0];
    n[b] = (n[b] || 0) + 1;
    if (!best || n[b] > n[best]) best = b;
  }
  return best;
}
function _bereicheAufloesen(obj, umzuege) {
  if (!_isHolder(obj)) return obj;
  for (const vb of BEREICHE_AUFGELOEST) {
    const zb = _aufgeloesterZielbereich(vb, umzuege);
    if (!zb) continue;
    const sekNach = obj.sektoren && typeof obj.sektoren === 'object' ? obj.sektoren : null;
    const verweis = (v) => {
      if (!_isHolder(v) || typeof v.sektorId !== 'string' || typeof v.feldId !== 'string') return v;
      // Konflikt ohne Ausweichstelle: der Wert blieb im aufgelösten Bereich stehen, also bleibt auch der Verweis auf ihn.
      if (v.sektorId === vb && sekNach && sekNach[vb] && typeof sekNach[vb] === 'object' && Object.prototype.hasOwnProperty.call(sekNach[vb], v.feldId)) return v;
      const k = umzuege.reduce((x, u) => _feldUmzugKennung(x, u.von, u.nach), _placeOf(v.sektorId, v.feldId));
      const i = k.indexOf('.');
      return k === _placeOf(v.sektorId, v.feldId) ? v : Object.assign({}, v, { sektorId: k.slice(0, i), feldId: k.slice(i + 1) });
    };
    const gezogen = [];
    const neu = {};
    const sek = obj.sektoren && typeof obj.sektoren === 'object' ? obj.sektoren : null;
    if (sek && sek[vb] && typeof sek[vb] === 'object' && !Object.keys(sek[vb]).length) { neu.sektoren = Object.assign({}, sek); delete neu.sektoren[vb]; }   // die leere Hülle bleibt nicht stehen
    if (Array.isArray(obj.dokumente)) {
      neu.dokumente = obj.dokumente.map((doc) => {
        if (!_isHolder(doc)) return doc;
        const d = Object.assign({}, doc);
        if (Array.isArray(doc.felder)) d.felder = doc.felder.map(verweis);
        if (doc.leitfeld) d.leitfeld = verweis(doc.leitfeld);
        if (doc.sektorId === vb) {
          d.sektorId = (d.leitfeld && doc.leitfeld && doc.leitfeld.sektorId === vb && d.leitfeld.sektorId !== vb) ? d.leitfeld.sektorId : zb;
          gezogen.push(['id:' + doc.id, d.sektorId]);
        }
        return d;
      });
    }
    const anZiel = (name, schluessel, merken) => {
      if (!Array.isArray(obj[name])) return;
      neu[name] = obj[name].map((e) => {
        if (!e || typeof e !== 'object' || e[schluessel] !== vb) return e;
        if (merken) gezogen.push(['id:' + e.id, zb]);
        return Object.assign({}, e, { [schluessel]: zb });
      });
    };
    anZiel('feldDefinitionen', 'sektorId', false);
    anZiel('importierteVorlagen', 'sektorId', false);
    anZiel('mappe', 'bereich', true);
    if (Array.isArray(obj.bereichssatz) && obj.bereichssatz.includes(vb)) {
      neu.bereichssatz = obj.bereichssatz.filter((b) => b !== vb);
      if (!neu.bereichssatz.includes(zb)) neu.bereichssatz.push(zb);
      // Jeder Bereich, in dem danach ein umgezogener Wert steht, gehört in die Auswahl; sonst wäre der Wert unsichtbar.
      for (const u of umzuege) {
        if (_placeParts(u.von)[0] !== vb) continue;
        for (const ziel of [u.nach, u.ausweich]) {
          if (typeof ziel !== 'string') continue;
          const [b, f] = _placeParts(ziel);
          if (sekNach && sekNach[b] && typeof sekNach[b] === 'object' && Object.prototype.hasOwnProperty.call(sekNach[b], f) && !neu.bereichssatz.includes(b)) neu.bereichssatz.push(b);
        }
      }
    }
    // Die leere Hülle des aufgelösten Bereichs bleibt auch in den Nebenablagen nicht stehen.
    for (const abl of NEBENABLAGEN_BEREICH_FELD) {
      const a = obj[abl];
      if (a && typeof a === 'object' && !Array.isArray(a) && a[vb] && typeof a[vb] === 'object' && !Object.keys(a[vb]).length) { neu[abl] = Object.assign({}, a); delete neu[abl][vb]; }
    }
    for (const name of ['bereichsIdentitaeten', 'bereicheVerwaistIdentitaet']) {
      const a = obj[name];
      if (a && typeof a === 'object' && !Array.isArray(a) && Object.prototype.hasOwnProperty.call(a, vb)) { neu[name] = Object.assign({}, a); delete neu[name][vb]; }
    }
    if (gezogen.length && Array.isArray(obj.empfaengerkreise)) {
      const dazu = (liste, a) => { const l = Array.isArray(liste) ? liste.slice() : []; if (!l.includes(a)) l.push(a); return l; };
      neu.empfaengerkreise = obj.empfaengerkreise.map((k) => {
        if (!k || typeof k !== 'object' || !Array.isArray(k.bausteine)) return k;
        const kk = Object.assign({}, k);
        for (const [id, nach] of gezogen) {
          if (k.bausteine.includes('bereich:' + vb)) kk.umzugFreigabe = dazu(kk.umzugFreigabe, id);
          else if (k.bausteine.includes('bereich:' + nach)) kk.bereichOhne = dazu(kk.bereichOhne, id);
        }
        return kk;
      });
    }
    Object.assign(obj, neu);
  }
  return obj;
}
/* <<< FELD-UMZUG-BLOCK END <<< */
/* Entries that an earlier stage kept in the file at a place that nobody sees (stage 65: a validity that is no date; 88: a second birth entry of a
   person; 89: a former field of a situation; since 94: the source of a move whose target was filled). Only what differs from the entry that stands there today:
   an empty target was emptied by the person. Pure; the core writes them once (stage 115), the reader says that something is there.
   `personKeys`: pairs of former and present key; `records`: { situationId, sektorId, felder } of the module. Result: [{ area, field, value }]: the field of today it belongs to, with `person` for a person, `former` for the key in the situation,
   `source` for the address before a move. */
function heldBackEntries(depot, personKeys, records) {
  const object = (x) => (_isHolder(x) && !Array.isArray(x) ? x : {});
  const empty = (x) => x == null || (_isHolder(x) ? !Object.keys(x).length : String(x).trim() === '');
  const form = (x) => (_isHolder(x) ? JSON.stringify(x) : String(x).trim());
  const differs = (value, there) => !empty(value) && !empty(there) && form(value) !== form(there);
  const areas = object(depot.sektoren), out = [];
  for (const [area, fields] of Object.entries(object(depot.feldGueltigkeitGerettet))) for (const [field, value] of Object.entries(object(fields))) {
    const today = object(object(object(depot.feldGueltigkeit)[area])[field]).bis;
    if (!empty(value) && form(value) !== form(today === undefined ? '' : today)) out.push({ area, field, value });
  }
  const persons = (Array.isArray(depot.menschen) ? depot.menschen : []).filter(_isHolder);
  const former = object(depot._migrationSicherung88).menschen;
  for (const kept of persons.concat(Array.isArray(former) ? former : [])) for (const [key, present] of personKeys) {
    const person = persons.find((p) => kept && p.id === kept.id);
    if (person && differs(kept[key], person[present])) out.push({ field: present, person, value: kept[key] });
  }
  const situation = object(object(depot.situationen)[records.situationId]), target = object(areas[records.sektorId]);
  for (const [key, fields] of records.felder) for (const field of fields) {
    if (differs(situation[key], target[field])) out.push({ area: records.sektorId, field, former: key, value: situation[key] });
  }
  for (const move of FELD_UMZUEGE) {
    const [[fromArea, fromField], [area, field]] = [move.von, move.nach].map((place) => _placeParts(place)), value = object(areas[fromArea])[fromField];
    if (differs(value, object(areas[area])[field])) out.push({ area, field, source: move.von, value });
  }
  return out;
}
function _feldSchluesselUmschreiben(bereichAlt, feldAlt, nach) {
  if (typeof feldAlt !== 'string') return feldAlt;
  if (feldAlt.startsWith('liste:')) {
    const t = feldAlt.slice('liste:'.length).split(':');
    const def = t.length === 3 ? nach.listenfelder.get(bereichAlt + '.' + t[0]) : null;
    return def ? 'liste:' + def.neuerName + ':' + t[1] + ':' + (def.unterfelder.get(t[2]) || t[2]) : feldAlt;
  }
  const voll = bereichAlt + '.' + feldAlt;
  if (nach.listenfelder.has(voll)) return nach.listenfelder.get(voll).neuerName;
  return nach.topLevel.has(voll) ? nach.topLevel.get(voll) : feldAlt;
}
/** Schreibt die Nebenablagen von `depot` an Ort und Stelle um; `sektoren` bleibt unberührt. */
function _nebenablagenKennungenUmschreiben(depot, kennungMapping) {
  if (!depot || typeof depot !== 'object') return depot;
  const nach = _kennungenNachschlageBauen(kennungMapping);
  const bereich = (b) => nach.bereichAltZuNeu.get(b) || b;
  for (const name of NEBENABLAGEN_BEREICH_FELD) {
    const alt = depot[name];
    if (!alt || typeof alt !== 'object' || Array.isArray(alt)) continue;
    const neu = {};
    for (const b of Object.keys(alt)) {
      const inhalt = alt[b];
      if (!inhalt || typeof inhalt !== 'object' || Array.isArray(inhalt)) { neu[bereich(b)] = inhalt; continue; }
      const ziel = neu[bereich(b)] || (neu[bereich(b)] = {});
      for (const f of Object.keys(inhalt)) ziel[_feldSchluesselUmschreiben(b, f, nach)] = inhalt[f];
    }
    depot[name] = neu;
  }
  for (const name of NEBENABLAGEN_BEREICH) {
    const alt = depot[name];
    if (!alt || typeof alt !== 'object' || Array.isArray(alt)) continue;
    const neu = {};
    for (const b of Object.keys(alt)) neu[bereich(b)] = alt[b];
    depot[name] = neu;
  }
  if (depot.blattFelder && typeof depot.blattFelder === 'object' && !Array.isArray(depot.blattFelder)) {
    for (const blatt of Object.keys(depot.blattFelder)) {
      const liste = depot.blattFelder[blatt];
      if (!Array.isArray(liste)) continue;
      depot.blattFelder[blatt] = liste.map((k) => {
        if (typeof k !== 'string' || k.indexOf('.') < 1) return k;
        const i = k.indexOf('.');
        const b = k.slice(0, i);
        return bereich(b) + '.' + _feldSchluesselUmschreiben(b, k.slice(i + 1), nach);
      });
    }
  }
  /* Code-Review 15.09.2026 (K2–K6) — weitere Ablagen, die Bereiche oder Felder benennen:
     K2 `bereichssatz` (Bereichsauswahl beim Anlegen): bliebe er alt, filterte `bereicheAlle()` jeden
        eingebauten Bereich weg — Seitenleiste leer, alle Werte unerreichbar.
     K5 `empfaengerkreise[].ausnahmen` ('bereich.feld'): bliebe die Ausnahme alt, ginge ein ausdrücklich
        ausgeschlossenes Feld an den Empfänger.
     K3 `feldDefinitionen[]`/`feldDefinitionenVerwaist[]` (`sektorId`): angedocktes Feld und Wert trennten sich.
     K4 `dokumente[]` (`sektorId`, `felder[]`, `leitfeld`): Prüftermin und „zum Feld" verlören ihr Feld.
     K6 `zusammenstellungen[].kennungen`, `anfragen[].felder[].kennung` ('bereich.feld[zeile].unterfeld'). */
  const unterfeldNeu = (b, liste, u) => {
    const def = nach.listenfelder.get(b + '.' + liste);
    return def && def.unterfelder.has(u) ? def.unterfelder.get(u) : u;
  };
  const kennungNeu = (k) => {
    const m = typeof k === 'string' ? /^([^.[\]]+)\.([^.[\]]+)(?:\[([^\][]+)\]\.([^.[\]]+))?$/.exec(k) : null;
    if (!m || !nach.bereichAltZuNeu.has(m[1])) return k;
    const [, b, feldTeil, zeile, unter] = m;
    const feld = feldTeil.indexOf(':') >= 0 ? feldTeil : _feldSchluesselUmschreiben(b, feldTeil, nach);   // Anbieter-Namensraum: fremdes Feld
    return bereich(b) + '.' + feld + (zeile != null ? '[' + zeile + '].' + unterfeldNeu(b, feldTeil, unter) : '');
  };
  const verweisNeu = (ref) => {
    if (!ref || typeof ref !== 'object' || typeof ref.sektorId !== 'string' || !nach.bereichAltZuNeu.has(ref.sektorId)) return ref;
    const b = ref.sektorId;
    const raus = Object.assign({}, ref, { sektorId: bereich(b) });
    if (typeof ref.feldId === 'string' && !/^instrument:/.test(ref.feldId)) raus.feldId = _feldSchluesselUmschreiben(b, ref.feldId, nach);
    if (typeof ref.unterfeldId === 'string' && typeof ref.feldId === 'string') raus.unterfeldId = unterfeldNeu(b, ref.feldId, ref.unterfeldId);
    return raus;
  };
  if (Array.isArray(depot.bereichssatz)) depot.bereichssatz = depot.bereichssatz.map((b) => (typeof b === 'string' ? bereich(b) : b));
  // `freigaben` (Schema 100) trägt dieselben Adressen wie `ausnahmen`, ein Unterfeld als Selektor.
  for (const kreis of (Array.isArray(depot.empfaengerkreise) ? depot.empfaengerkreise : [])) {
    for (const liste of ['ausnahmen', 'freigaben']) {
      if (!kreis || !Array.isArray(kreis[liste])) continue;
      kreis[liste] = kreis[liste].map((k) => {
        if (typeof k !== 'string' || k.indexOf('.') < 1) return k;
        const i = k.indexOf('.');
        const b = k.slice(0, i);
        return nach.bereichAltZuNeu.has(b) ? bereich(b) + '.' + _feldSchluesselUmschreiben(b, k.slice(i + 1), nach) : k;
      });
    }
  }
  for (const name of ['feldDefinitionen', 'feldDefinitionenVerwaist']) {
    if (!Array.isArray(depot[name])) continue;
    depot[name] = depot[name].map((d) => (d && typeof d.sektorId === 'string' && nach.bereichAltZuNeu.has(d.sektorId)
      ? Object.assign({}, d, { sektorId: bereich(d.sektorId) }) : d));
  }
  for (const doc of (Array.isArray(depot.dokumente) ? depot.dokumente : [])) {
    if (!doc || typeof doc !== 'object') continue;
    if (typeof doc.sektorId === 'string') doc.sektorId = bereich(doc.sektorId);
    if (Array.isArray(doc.felder)) doc.felder = doc.felder.map(verweisNeu);
    if (doc.leitfeld) doc.leitfeld = verweisNeu(doc.leitfeld);
  }
  /* Klassenprüfung zum Code-Review (15.09.2026), dieselbe Klasse an zwei weiteren Stellen:
     `mappe[].bereich` — die Datei erscheint im Bereich, dessen ID sie trägt;
     `importierteVorlagen[].sektorId` — der Bereich, in den die Vorlage ihre Felder gelegt hat. */
  for (const m of (Array.isArray(depot.mappe) ? depot.mappe : [])) {
    if (m && typeof m.bereich === 'string') m.bereich = bereich(m.bereich);
  }
  for (const v of (Array.isArray(depot.importierteVorlagen) ? depot.importierteVorlagen : [])) {
    if (v && typeof v.sektorId === 'string') v.sektorId = bereich(v.sektorId);
  }
  for (const z of (Array.isArray(depot.zusammenstellungen) ? depot.zusammenstellungen : [])) {
    if (z && Array.isArray(z.kennungen)) z.kennungen = z.kennungen.map(kennungNeu);
  }
  for (const a of (Array.isArray(depot.anfragen) ? depot.anfragen : [])) {
    if (a && Array.isArray(a.felder)) a.felder = a.felder.map((f) => (f && typeof f.kennung === 'string' ? Object.assign({}, f, { kennung: kennungNeu(f.kennung) }) : f));
  }
  /* MIG1 (19.09.2026 — die nie gebaute systematische Probe aus dem K2-K6-Bericht vom
     15.09.2026, dort selbst als offen benannt: „Fremde Logikmodule mit alten Kennungen im Kern
     (Entscheidung offen)"). Drei weitere Register verweisen mit `sektor`/`sektorId` auf einen
     BESTEHENDEN Katalog-Bereich und werden von ihrer eigenen `*ModulPruefen`-Funktion GEGEN DEN
     KATALOG geprüft — anders als bereichsModule/situationsModule/wizardsModule (definieren neue,
     eigene Bereiche/Situationen/Schritte, referenzieren keinen bestehenden) oder textsatzModule/
     stellensatzModul (kein Bereichsbezug). Blieb ein Verweis hier auf der alten Kennung stehen,
     lehnte die jeweilige Prüfung das ganze Modul als „Bereich existiert nicht" ab — ein
     Bestandsmodul verschwand vollständig, nicht nur ein Feld. */
  for (const m of (Array.isArray(depot.logikModule) ? depot.logikModule : [])) {
    // _logikModulKennungenUmschreiben liefert bei Aenderung eine NEUE Kopie (reine Funktion,
    // Kommentar an ihrer Definition) — die Stelle im Array muss darum ersetzt werden, ein
    // Objekt-Merge wie bei `doc`/`m` oben reicht hier nicht.
    const gehoben = _logikModulKennungenUmschreiben(m, kennungMapping);
    if (gehoben !== m) depot.logikModule[depot.logikModule.indexOf(m)] = gehoben;
  }
  for (const fm of (Array.isArray(depot.formatModule) ? depot.formatModule : [])) {
    if (fm && typeof fm.sektor === 'string') fm.sektor = bereich(fm.sektor);
  }
  for (const em of (Array.isArray(depot.ereignisAchseModule) ? depot.ereignisAchseModule : [])) {
    if (!em || !Array.isArray(em.eintraege)) continue;
    for (const e of em.eintraege) {
      if (!e || typeof e.sektorId !== 'string' || !nach.bereichAltZuNeu.has(e.sektorId)) continue;
      const b = e.sektorId;
      e.sektorId = bereich(b);
      if (typeof e.feldId === 'string') e.feldId = _feldSchluesselUmschreiben(b, e.feldId, nach);
      if (typeof e.unterFeldId === 'string' && typeof e.feldId === 'string') e.unterFeldId = unterfeldNeu(b, e.feldId, e.unterFeldId);
    }
  }
  return depot;
}
/* Ein logikModul (Siebtes Register) aus einer Datei von vor dem Umbau verweist mit den Kennungen
   von damals auf Bereiche und Felder (`sektor`, `feld`, `unterfeld`, `diskriminante.feld`).
   Liefert eine umgeschriebene KOPIE — oder dasselbe Objekt, wenn nichts zu heben war. Der Kern
   ersetzt seine eigenen Ab-Werk-Auszüge in Stufe 81 durch die heutige Fassung; die Lese-App, die
   nur liest, hebt beim Öffnen jedes Modul einer alten Datei hierüber. */
function _logikModulKennungenUmschreiben(modul, kennungMapping) {
  if (!modul || typeof modul !== 'object') return modul;
  const nach = _kennungenNachschlageBauen(kennungMapping);
  let geaendert = false;
  const unterfeldNeu = (b, liste, u) => {
    const def = nach.listenfelder.get(b + '.' + liste);
    return def && def.unterfelder.has(u) ? def.unterfelder.get(u) : u;
  };
  const heben = (o) => {
    if (Array.isArray(o)) return o.map(heben);
    if (!o || typeof o !== 'object') return o;
    const raus = {};
    for (const k of Object.keys(o)) raus[k] = heben(o[k]);
    if (typeof o.sektor === 'string' && nach.bereichAltZuNeu.has(o.sektor)) {
      const b = o.sektor;
      raus.sektor = nach.bereichAltZuNeu.get(b);
      if (typeof o.feld === 'string') {
        raus.feld = _feldSchluesselUmschreiben(b, o.feld, nach);
        if (typeof o.unterfeld === 'string') raus.unterfeld = unterfeldNeu(b, o.feld, o.unterfeld);
        if (o.diskriminante && typeof o.diskriminante.feld === 'string') {
          raus.diskriminante = Object.assign({}, raus.diskriminante, { feld: unterfeldNeu(b, o.feld, o.diskriminante.feld) });
        }
      }
      geaendert = true;
    }
    return raus;
  };
  const kopie = Object.assign({}, modul);
  if (typeof modul.sektor === 'string' && nach.bereichAltZuNeu.has(modul.sektor)) {
    kopie.sektor = nach.bereichAltZuNeu.get(modul.sektor); geaendert = true;
  }
  if (modul.datenSchema) kopie.datenSchema = heben(modul.datenSchema);
  return geaendert ? kopie : modul;
}
/* KENNUNG-MAPPING-LESEN:END */
