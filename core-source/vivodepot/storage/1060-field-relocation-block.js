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
