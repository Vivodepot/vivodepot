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

/* depotKennung: die depotUUID des Depots, das gerade geladen wird. Die zwei Ladewege (Datei öffnen, Sub betreten) setzen
   _chipDepotKennung vor ihrer Migration und leeren sie danach. Ohne sie (Einlesen eines fremden Depots, andere Aufrufer)
   bleibt die Kennung zufällig, damit nie zwei Depots dieselbe Kennung herleiten. */
let _chipDepotKennung = null;
function _chipKennungenNachtragen(ziel, depotKennung) {
  const sektoren = ziel && ziel.sektoren;
  if (!sektoren || typeof sektoren !== 'object') return;
  const neu = [];
  for (const sektorId of Object.keys(sektoren)) {
    const sek = sektoren[sektorId];
    if (!sek || typeof sek !== 'object') continue;
    for (const feldId of Object.keys(sek)) {
      if (!Array.isArray(sek[feldId])) continue;
      let def = null;
      try { def = feldDefFuer(sektorId, feldId); } catch (_) { def = null; }
      if (def && def.codeListe) neu.push([sek, feldId, _chipsMitKennung(sek[feldId],
        (typeof depotKennung === 'string' && depotKennung) ? depotKennung + '\u0000' + sektorId + '\u0000' + feldId : null)]);
    }
  }
  // Erst alles berechnen, dann schreiben: wirft ein Chip unterwegs, bleibt das Depot unverändert (Bedingung zur Stufe 104).
  for (const [sek, feldId, chips] of neu) sek[feldId] = chips;
}
/* Der Vermerk an einer Zeile, wenn beim Heben einer alten Fassung eine zweite Angabe übrig bleibt: Text aus dem Modul der Sprache des
   Depots, sonst der Sprache des Produkts. Er steht danach im Depot und wird nie neu geschrieben. Ohne Text stehen die Angaben allein da:
   keine geht verloren, und das Heben scheitert nie an einem fehlenden Modul. */
function _altfassungVermerk(sprache, angaben) {
  try {
    const produkt = AB_WERK_SPRACHE_PRODUKT && AB_WERK_SPRACHE_PRODUKT.sprache;
    for (const s of [typeof sprache === 'string' ? sprache.trim() : '', _vorDepotSpracheAktiv, produkt, TEXTSATZ_SPRACHE_EINGEBAUT]) {
      const grund = s && _vorDepotTextErzwingen(s, 'strings:altfassungVermerkGrund.text');
      const bitte = s && _vorDepotTextErzwingen(s, 'strings:altfassungVermerkBitte.text');
      if (grund && bitte) return grund + ' — ' + bitte.replace('{angaben}', () => angaben);
    }
  } catch (_) { /* ohne Modul die Angaben allein */ }
  return angaben;
}
/* The steps of the upgrade chain (U2-ADR-108, addendum 2026-12-24). What a step does stands here. Which areas, fields and values of an earlier
   version it concerns stands in the module `altbestand-stufen` under `stufen`, per schema stage, under the names those files carried: history, never
   aligned with today's identifiers. depotNormalisieren runs the steps of a stage at the place of that stage. The conditions and the order of the stages stay there.
   _altbestandVollstaendig stops the chain for an earlier depot before the first stage when a stage or a statement is missing; for a present
   depot a missing or wrong statement does nothing. The table comes only from modules the product was built with, never from a depot.
   Test: tests/upgrade-steps-from-module.test.js. */
const UPGRADE_STAGES = Object.freeze([25, 31, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 49, 51, 56, 57, 58, 60, 63, 75]);
const _isText = (x) => typeof x === 'string' && x !== '';
const _isTexts = (x) => Array.isArray(x) && x.length > 0 && x.every(_isText);
const _isNames = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length > 0 && Object.values(x).every(_isText);
/* What a statement must look like; `?` marks one that may be absent. */
const _UPGRADE_STATEMENT = Object.freeze({
  text: _isText, texts: _isTexts, flag: (x) => x === true,
  pairs: (x) => Array.isArray(x) && x.length > 0 && x.every((p) => _isTexts(p) && p.length === 2),
  rows: (x) => Array.isArray(x) && x.length > 0 && x.every(_isNames),
});
const _upgradeArea = (depot, id) => { const area = depot.sektoren && depot.sektoren[id]; return area && typeof area === 'object' ? area : null; };
const _upgradeReference = (value) => (typeof value === 'string' ? { ref: '', override: value } : value);
const _upgradeReferenceFilled = (one) => !!one && typeof one === 'object' && (_isText(one.ref) || (typeof one.override === 'string' && String(one.override).trim() !== ''));
const _upgradeFilled = (value) => (typeof value === 'string' ? value.trim() !== ''
  : (value != null && typeof value === 'object' && (_isText(value.ref) || (value.override != null && String(value.override).trim() !== ''))));
/* What a step cannot place stands with its name in the note of the person, and the note is then sensitive: the same rule as for the import of the
   predecessor app (U2-ADR-137, addendum 2026-12-24). The mark is set only here, together with the text, so opening the depot again never takes a later
   release of the person back. */
function _upgradeText(depot, value) {
  if (value == null) return '';
  if (Array.isArray(value)) return listedGroupsAsData(value.map((v) => _upgradeText(depot, v)).filter(Boolean));
  if (!_isHolder(value)) return String(value).trim();
  if (istCodierterWert(value)) return _upgradeText(depot, value.anzeigeName);
  if (_isReferenceForm(value)) {
    const { ref, override, ...others } = value;
    const there = [].concat(depot.menschen || [], depot.institutionen || []).find((x) => x && x.id && x.id === ref);
    return _upgradeText(depot, override) || (there && _isText(there.name) ? there.name.trim() : '') || _upgradeText(depot, others);
  }
  const parts = Object.entries(value).map(([k, v]) => [k, _upgradeText(depot, v)]).filter(([, t]) => t);
  return parts.length === 1 ? parts[0][1] : listedAsData(parts.map(([k, t]) => labelledAsData(k, t)));
}
const _isReferenceForm = (x) => _isHolder(x) && !Array.isArray(x) && (x.ref !== undefined || x.override !== undefined);
function _upgradeEmpty(value) {
  if (Array.isArray(value)) return value.every(_upgradeEmpty);
  if (_isReferenceForm(value)) return !_upgradeReferenceFilled(value);
  return value == null || (_isHolder(value) ? Object.keys(value).length === 0 : String(value).trim() === '');
}
/* Two entries are the same when they say the same, whether a name stands as a text or in the form of a person. */
function _upgradeSame(a, b) {
  const form = (x) => (Array.isArray(x) ? x.map(form).join('\n')
    : _isReferenceForm(x) ? (_isText(x.ref) ? JSON.stringify([x.ref]) : String(x.override == null ? '' : x.override).trim())
      : _isHolder(x) ? JSON.stringify(x) : String(x == null ? '' : x).trim());
  return form(a) === form(b);
}
/* The place of that note is the one the import of the predecessor app names (step `notiz`). Before the renaming it has its former name, and that
   stage takes text and mark along. The steps run with every opening, the renaming only once: a depot past it gets the name of today. */
const _RENAMING_STAGE = 81;
function _upgradeNotePlace(depot) {
  const note = B16_SCHRITTE.find((s) => s.art === 'notiz');
  const entry = note && KENNUNG_MAPPING.find((z) => z && !z.istUnterfeld && z.kennungNeu === note.sektorId + '.' + note.feldId);
  if (!entry) return null;
  return depot && !(depot.schemaVersion < _RENAMING_STAGE) ? { area: note.sektorId, field: note.feldId } : { area: entry.bereichAlt, field: entry.kennungAlt.slice(entry.bereichAlt.length + 1) };
}
/* An object as it is. A list is none: what is set on it is gone after saving. `convert` says what becomes of a list or a text that stood there. */
const _upgradeObject = (now, convert) => (_isHolder(now) && !Array.isArray(now) ? now : convert(now));
function _upgradeKeep(depot, label, value) {
  const text = _upgradeText(depot, value);
  if (!text) return;
  const place = _upgradeNotePlace(depot);
  if (!place) throw new Error('altbestand-fehlt');   // better not raised than an entry lost
  const { area, field } = place;
  const replaced = [];
  const toNote = (former) => { replaced.push(_upgradeText(depot, former)); return {}; };
  const toMarks = (former) => Object.fromEntries([].concat(former).filter(_isText).map((name) => [name, true]));
  const areas = depot.sektoren = _upgradeObject(depot.sektoren, toNote), target = areas[area] = _upgradeObject(areas[area], toNote);
  target[field] = replaced.concat(_upgradeText(depot, target[field]), labelledAsData(label, text)).filter(Boolean).join('\n');
  const marks = depot.sensibelFelder = _upgradeObject(depot.sensibelFelder, toMarks);
  (marks[area] = _upgradeObject(marks[area], toMarks))[field] = true;
}
/* The rows of a list; what stood in its place in another form goes to the note first. */
function _upgradeRows(depot, area, list, label) {
  if (Array.isArray(area[list])) return area[list];
  _upgradeKeep(depot, label, area[list]);
  return [];
}
/* Single fields beside a list that is there already: what no row says goes to the note, then the field goes. */
function _upgradeBesideList(depot, s, fields, definition) {
  const area = _upgradeArea(depot, s.area), said = area[s.list].flatMap((row) => (_isHolder(row) ? Object.values(row) : [row]));
  for (const f of fields) if (f in area) {
    if (!_upgradeEmpty(area[f]) && !said.some((x) => _upgradeSame(x, area[f]))) {
      if (!_upgradeText(depot, area[f])) continue;   // a reference without its entry has no name to write down
      _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), area[f]);
    }
    delete area[f];
  }
}
/* A row that is a bare text gets the part that the text belongs to. */
const _upgradeTextRows = (rows, as) => rows.map((row) => (_isText(row) ? { id: uuidV4(), [as]: row.trim() } : row));
function _upgradeLabel(definition, area, field) {
  const def = definition && definition(area, field);
  const group = !def && _KORB1_GRUPPEN.find((g) => Object.values(g.alt || {}).includes(field));   // a single field that became a part of a list has the name of the list
  return feldAusgabeBeschriftung(def || (group && feldDefFuer(group.sektor, group.neu))) || field;
}
/* A text that its field does not take any more stands beside it. When a different one stands there already, that one stays and this one goes to the note. */
function _upgradeAside(depot, holder, field, text, label) {
  const beside = field + '_frueher';
  if (_upgradeEmpty(holder[beside])) holder[beside] = text;
  else if (!_upgradeSame(holder[beside], text)) _upgradeKeep(depot, label(), text);
}
/* Stage 115: what earlier stages kept out of sight stands once in the note as well; its former place stays as it is. The note is sensitive from then on, and
   a circle that is not to get the place of origin does not get it by way of the note. */
function _upgradeHeldBack(depot) {
  const records = _SITUATIONSFELDER_FRUEHER.personenstand, note = _upgradeNotePlace(depot);
  for (const { area, field, person, former, source, value } of heldBackEntries(depot, PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88, records)) {
    const definition = feldDefFuer(person ? _BEREICH_ORTE.person : area, field), label = feldAusgabeBeschriftung(definition) || field;
    const name = (key) => feldAusgabeBeschriftung(((definition && definition.unterFelder) || []).find((u) => u.id === key)) || key;
    const named = (row) => (_isHolder(row) && !_isReferenceForm(row) && !istCodierterWert(row)
      ? Object.fromEntries(Object.entries(row).filter(([, x]) => x !== row.id).map(([key, x]) => [name(key), x])) : row);
    _upgradeKeep(depot, person ? listedAsData([_upgradeText(depot, { ref: person.id }), label].filter(Boolean)) : label, Array.isArray(value) ? value.map(named) : value);
    const places = [_placeOf(area, field), source, former && _placeOf(_sitNs(records.situationId), former)], noted = _placeOf(note.area, note.field);
    for (const circle of (Array.isArray(depot.empfaengerkreise) ? depot.empfaengerkreise : []).filter(_isHolder)) {
      const without = [].concat(circle.ausnahmen || []);
      // A person who is private is not told apart here: then no circle gets it.
      if ((person || without.concat(circle.bereichOhne || []).some((x) => places.includes(x))) && !without.includes(noted)) circle.ausnahmen = without.concat(noted);
    }
  }
}
/* A text against the options of its present field: a hit (value or label) stays, everything else is kept beside it. */
function _formerTextToCatalogue(feld, roh) {
  /* GEFUNDEN 18.09.2026 (Schnitt-Nachtrag): keine Definition ist kein Sonderfall des
     Options-Abgleichs, sondern seine Vorbedingung — ohne `feld` gibt es keinen Katalog, gegen
     den geprüft werden könnte. Warf bisher an `feld.optionen`, sobald ein Produkt (Pro) eine
     Definition für einen Bereich nicht (mehr) trägt, den ein altes Depot noch referenziert —
     reproduziert am v515-Testdepot in Pro: `bildung`/`verwaltung` sind für Pro seit dem Schnitt
     in keiner Quelle mehr vorhanden, das Öffnen brach vollständig ab. Grundsatz von Vivodepot:
     die Datei bringt alles mit und geht auf. Ohne Definition wird darum WEDER geraten NOCH ins
     Rettungsfeld geräumt (das wäre eine Behauptung über einen Katalog, den es hier nicht gibt) —
     der Wert reist unverändert weiter, wie er war. */
  if (!feld || typeof feld !== 'object') return { wert: roh, frueher: undefined };
  if (typeof roh !== 'string' || roh.trim() === '') return { wert: undefined, frueher: undefined };
  const s = roh.trim();
  const opts = Array.isArray(feld.optionen) ? feld.optionen : [];
  if (feld.typ === 'mehrfachauswahl') {
    const teile = s.split(',').map((t) => t.trim()).filter(Boolean);
    const treffer = [];
    let alleGetroffen = teile.length > 0;
    for (const t of teile) {
      const o = opts.find((x) => x.wert === t || (x.label && String(x.label).toLowerCase() === t.toLowerCase()));
      if (o) treffer.push(o.wert); else alleGetroffen = false;
    }
    return { wert: treffer, frueher: alleGetroffen ? undefined : s };
  }
  const o = opts.find((x) => x.wert === s || (x.label && String(x.label).toLowerCase() === s.toLowerCase()));
  return o ? { wert: o.wert, frueher: undefined } : { wert: undefined, frueher: s };
}

const _UPGRADE_STEPS = Object.freeze({
  // A coded value becomes its label.
  codeToText: { needs: { text: ['area'], texts: ['fields'] }, run(depot, s) {
    const area = _upgradeArea(depot, s.area);
    if (area) for (const f of s.fields) if (istCodierterWert(area[f])) area[f] = area[f].anzeigeName;
  } },
  // One reference becomes a list of references; an empty one disappears.
  referenceToList: { needs: { text: ['area', 'field'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || area[s.field] == null || Array.isArray(area[s.field])) return;
    const one = _upgradeReference(area[s.field]);
    if (_upgradeReferenceFilled(one)) { area[s.field] = [one]; return; }
    _upgradeKeep(depot, _upgradeLabel(definition, s.area, s.field), one);
    delete area[s.field];
  } },
  // Numbered references become the rows of a list; `blank` names a part of the row that starts empty.
  referencesToRows: { needs: { text: ['area', 'list', 'as', 'blank'], texts: ['fields'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || !s.fields.some((f) => f in area)) return;
    if (Array.isArray(area[s.list])) { _upgradeBesideList(depot, s, s.fields, definition); return; }
    const rows = [];
    for (const f of s.fields) {
      for (const one of [].concat(area[f]).map(_upgradeReference)) {
        if (_upgradeReferenceFilled(one)) rows.push({ id: uuidV4(), [s.as]: { ref: one.ref || '', override: one.override || '' }, [s.blank]: '' });
        else _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), one);
      }
      delete area[f];
    }
    if (rows.length) area[s.list] = _upgradeRows(depot, area, s.list, _upgradeLabel(definition, s.area, s.list)).concat(rows);
  } },
  // Single fields become the rows of a list, per row { part: former field }; empty ones fall away. With `prefix` every field with that beginning belongs to them.
  fieldsToRows: { needs: { text: ['area', 'list'], rows: ['rows'], 'text?': ['prefix'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area) return;
    const former = s.prefix ? Object.keys(area).filter((k) => k.indexOf(s.prefix) === 0) : s.rows.flatMap((r) => Object.values(r)).filter((k) => k in area);
    if (!former.length) return;
    if (Array.isArray(area[s.list])) { _upgradeBesideList(depot, s, former, definition); return; }
    const rows = [], taken = new Set();
    for (const r of s.rows) {
      const parts = Object.entries(r).filter(([, f]) => _upgradeFilled(area[f])).map(([part, f]) => { taken.add(f); return [part, area[f]]; });
      if (parts.length) rows.push(Object.assign({ id: uuidV4() }, Object.fromEntries(parts)));
    }
    for (const f of former) {
      if (!taken.has(f)) _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), area[f]);
      delete area[f];
    }
    if (rows.length) area[s.list] = _upgradeRows(depot, area, s.list, _upgradeLabel(definition, s.area, s.list)).concat(rows);
  } },
  // Single texts become ONE row; what is no text stands in the note.
  textsToRow: { needs: { text: ['area', 'list'], names: ['fields'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || !Object.values(s.fields).some((f) => f in area)) return;
    if (Array.isArray(area[s.list])) { _upgradeBesideList(depot, s, Object.values(s.fields), definition); return; }
    const row = Object.fromEntries(Object.entries(s.fields).map(([part, f]) => [part, area[f]]).filter(([, t]) => typeof t === 'string' && t.trim() !== ''));
    for (const f of Object.values(s.fields)) {
      if (typeof area[f] !== 'string') _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), area[f]);
      delete area[f];
    }
    if (Object.keys(row).length) area[s.list] = _upgradeRows(depot, area, s.list, _upgradeLabel(definition, s.area, s.list)).concat(Object.assign({ id: uuidV4() }, row));
  } },
  // A free text becomes the first row of a list, whole and undivided; an empty one disappears.
  textToRow: { needs: { text: ['area', 'field', 'as'] }, run(depot, s) {
    const area = _upgradeArea(depot, s.area);
    if (area && Array.isArray(area[s.field])) area[s.field] = _upgradeTextRows(area[s.field], s.as);
    if (!area || typeof area[s.field] !== 'string') return;
    const text = area[s.field].trim();
    if (text !== '') area[s.field] = [{ id: uuidV4(), [s.as]: text }]; else delete area[s.field];
  } },
  // The same, but whatever is no list becomes one: without a text an empty list, never a row without content.
  valueToRows: { needs: { text: ['area', 'field', 'as'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || !Object.prototype.hasOwnProperty.call(area, s.field)) return;
    if (Array.isArray(area[s.field])) { area[s.field] = _upgradeTextRows(area[s.field], s.as); return; }
    const text = typeof area[s.field] === 'string' ? area[s.field].trim() : '';
    if (!text) _upgradeKeep(depot, _upgradeLabel(definition, s.area, s.field), area[s.field]);
    area[s.field] = text ? [{ id: uuidV4(), [s.as]: text }] : [];
  } },
  // A text or a coded value becomes exactly one chip, also with commas in it.
  valueToChip: { needs: { text: ['area'], texts: ['fields'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (area) for (const f of s.fields) {
      const value = area[f];
      if (value == null || Array.isArray(value)) continue;
      if (istCodierterWert(value)) area[f] = [{ text: value.anzeigeName, code: { system: value.system, code: value.code } }];
      else if (typeof value === 'string' && value.trim() !== '') area[f] = [{ text: value.trim() }];
      else { _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), value); delete area[f]; }
    }
  } },
  // Telephone and mail address in one text are separated by the shared rule, in the area and in the rows of `list`. Nothing is guessed.
  splitContact: { needs: { text: ['area', 'field', 'mail', 'list'] }, run(depot, s) {
    const area = _upgradeArea(depot, s.area);
    if (!area) return;
    const split = (x) => {
      if (!x || typeof x[s.field] !== 'string' || x[s.mail]) return;
      const parts = _kontaktTelEmailTrennen(x[s.field]);
      x[s.field] = parts.tel;
      if (parts.email) x[s.mail] = parts.email;
    };
    split(area);
    if (Array.isArray(area[s.list])) area[s.list].forEach(split);
  } },
  // Parts of the rows get a new name; a free text beside the list becomes a row of its own, without a kind: that is for the person to say.
  renameRowParts: { needs: { text: ['area', 'list', 'text', 'as'], pairs: ['parts'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area) return;
    const filled = typeof area[s.text] === 'string' && area[s.text].trim() !== '';
    const rows = filled ? _upgradeRows(depot, area, s.list, _upgradeLabel(definition, s.area, s.list)) : Array.isArray(area[s.list]) ? area[s.list] : [];
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      for (const [from, to] of s.parts) if (row[from] !== undefined) {
        if (_upgradeEmpty(row[to])) row[to] = row[from];
        else if (!_upgradeEmpty(row[from]) && !_upgradeSame(row[from], row[to])) {
          if (!_upgradeText(depot, row[from])) continue;
          _upgradeKeep(depot, _upgradeLabel(definition, s.area, s.list), row[from]);
        }
        delete row[from];
      }
    }
    if (typeof area[s.text] === 'string') {
      const text = area[s.text].trim();
      if (text) rows.push({ id: uuidV4(), [s.as]: text });
      delete area[s.text];
    } else if (_upgradeText(depot, area[s.text])) {
      _upgradeKeep(depot, _upgradeLabel(definition, s.area, s.list), area[s.text]);
      delete area[s.text];
    }
    if (rows.length) area[s.list] = rows;
  } },
  // A name becomes a NEW entry of the register of institutions and a reference to it; never compared with existing ones (U2-ADR-116). With `list` in each row.
  textToInstitution: { needs: { text: ['area', 'field'], 'text?': ['list'], 'flag?': ['blankToReference'] }, run(depot, s) {
    const area = _upgradeArea(depot, s.area);
    const holders = !area ? [] : (s.list ? (Array.isArray(area[s.list]) ? area[s.list] : []) : [area]);
    for (const holder of holders) {
      if (!holder || typeof holder !== 'object' || typeof holder[s.field] !== 'string') continue;
      const name = holder[s.field].trim();
      if (!name) { if (s.blankToReference) holder[s.field] = { ref: '' }; continue; }
      if (!Array.isArray(depot.institutionen)) depot.institutionen = [];
      const id = uuidV4();
      depot.institutionen.push({ id, name });   // the kind stays open on purpose
      holder[s.field] = { ref: id };
    }
  } },
  // A field moves to another one when that one is empty; otherwise a different entry goes to the note.
  moveToEmptyField: { needs: { text: ['area', 'from', 'to'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || area[s.from] == null) return;
    if (_upgradeEmpty(area[s.to])) area[s.to] = area[s.from];
    else if (!_upgradeEmpty(area[s.from]) && !_upgradeSame(area[s.from], area[s.to])) {
      if (!_upgradeText(depot, area[s.from])) return;   // a reference without its entry has no name to write down
      _upgradeKeep(depot, _upgradeLabel(definition, s.area, s.to), area[s.from]);
    }
    delete area[s.from];
  } },
  // A text with commas becomes a choice of several options; what no option matches stays as an entry of its own.
  textToOptions: { needs: { text: ['area', 'field'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (area && typeof area[s.field] === 'string') area[s.field] = _wertAusText(definition(s.area, s.field), area[s.field]);
  } },
  // A text in a field that became a date is kept beside it, the field is emptied.
  noDateAside: { needs: { text: ['area'], texts: ['fields'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (area) for (const f of s.fields) {
      const value = typeof area[f] === 'string' ? area[f] : _upgradeText(depot, area[f]);
      if (value !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) { _upgradeAside(depot, area, f, value, () => _upgradeLabel(definition, s.area, f)); area[f] = ''; }
    }
  } },
  // A text in a field that became a choice of several is kept beside it, the choice starts empty.
  textAside: { needs: { text: ['area', 'field'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || typeof area[s.field] !== 'string') return;
    const text = area[s.field].trim();
    if (text) _upgradeAside(depot, area, s.field, text, () => _upgradeLabel(definition, s.area, s.field));
    area[s.field] = [];
  } },
  // A text in a field that became a choice: a hit stays, everything else is kept beside it.
  textToChoice: { needs: { text: ['area', 'field'] }, run(depot, s, definition) {
    const area = _upgradeArea(depot, s.area);
    if (!area || typeof area[s.field] !== 'string' || area[s.field] === '') return;
    const { wert, frueher } = _formerTextToCatalogue(definition(s.area, s.field), area[s.field]);
    area[s.field] = wert !== undefined ? wert : '';
    if (frueher !== undefined) _upgradeAside(depot, area, s.field, frueher, () => _upgradeLabel(definition, s.area, s.field));
  } },
  // Fields that start as an empty text. An area that is no object stops the chain, as before: the depot then stays as it was.
  emptyTexts: { needs: { text: ['area'], texts: ['fields'] }, run(depot, s, definition) {
    const area = depot.sektoren && depot.sektoren[s.area];
    if (area) for (const f of s.fields) if (typeof area[f] !== 'string') { _upgradeKeep(depot, _upgradeLabel(definition, s.area, f), area[f]); area[f] = ''; }
  } },
  // A text of a situation is kept beside its former field, which goes; `then` names fields that start empty.
  situationTextAside: { needs: { text: ['situationId', 'field'], 'texts?': ['then'] }, run(depot, s) {
    const situation = depot.situationen && depot.situationen[s.situationId];
    if (!situation || situation[s.field] == null) return;
    const text = _upgradeText(depot, situation[s.field]);
    if (!text && typeof situation[s.field] !== 'string') return;
    if (text) _upgradeAside(depot, situation, s.field, text, () => _upgradeLabel(situationsFeldDefFuer, s.situationId, s.field));
    delete situation[s.field];
    for (const f of s.then || []) if (typeof situation[f] !== 'string') { _upgradeKeep(depot, _upgradeLabel(situationsFeldDefFuer, s.situationId, f), situation[f]); situation[f] = ''; }
  } },
  // Two fields for the same number become one. The target wins; a different number (spaces and case do not count) goes to the note of the person: no field shows it.
  mergeSameNumber: { needs: { text: ['area', 'field', 'toArea', 'toField'] }, run(depot, s, definition) {
    const from = depot.sektoren && depot.sektoren[s.area];
    if (!from) return;
    const number = typeof from[s.field] === 'string' ? from[s.field] : _upgradeText(depot, from[s.field]);
    if (number === '') return;
    if (!depot.sektoren[s.toArea] || typeof depot.sektoren[s.toArea] !== 'object') depot.sektoren[s.toArea] = {};
    const to = depot.sektoren[s.toArea];
    const plain = (t) => String(t || '').replace(/\s+/g, '').toUpperCase();
    const there = typeof to[s.toField] === 'string' ? to[s.toField] : _upgradeText(depot, to[s.toField]);
    if (there === '') to[s.toField] = number;
    else if (plain(there) !== plain(number)) _upgradeKeep(depot, _upgradeLabel(definition, s.toArea, s.toField), number);
    from[s.field] = '';
  } },
  // The date of a field was kept as an end and is a beginning.
  endToBeginning: { needs: { text: ['area', 'field'] }, run(depot, s) {
    const g = depot.feldGueltigkeit && depot.feldGueltigkeit[s.area] && depot.feldGueltigkeit[s.area][s.field];
    if (g && typeof g === 'object' && g.bis != null && g.von == null) { g.von = g.bis; delete g.bis; }
  } },
});
/* The name that a part of a row had before stage 81 and the one it has today, and the name of a kind of document as the person reads it. */
const _renamedRowParts = (area, list) => KENNUNG_MAPPING.filter((z) => z && z.istUnterfeld)
  .map((z) => [z.kennungAlt, z.kennungNeu].map((name) => name.split('/'))).filter(([former]) => former[0] === [area, list].join('.'));
function _formerRowPart(area, list, part) {
  const found = _renamedRowParts(area, list).find(([, present]) => present[1] === part);
  return found ? found[0][1] : part;
}
function _presentRowPart(area, list, part) {
  const found = _renamedRowParts(area, list).find(([former]) => former[1] === part);
  return found ? found[1][1] : part;
}
function _kindLabel(kind, otherwise) {
  const option = (_instrumentUnterfeldDef(_ALTBESTAND_STUFEN.instrument.typFeldNeu).optionen || []).find((o) => o.wert === kind);
  return (option && option.label) || otherwise;
}
function _upgradeStatementFits(form, value) {
  if (form.endsWith('?')) return value === undefined || _upgradeStatementFits(form.slice(0, -1), value);
  return form === 'names' ? _isNames(value) : _UPGRADE_STATEMENT[form](value);
}
/* `needs`: per form the statements that must have it. */
const _upgradeStatementsFit = (needs, there) => Object.entries(needs).every(([form, names]) => names.every((name) => _upgradeStatementFits(form, _eigenerWert(there, name))));
function _upgradeStepValid(s) {
  const kind = s && typeof s === 'object' ? _eigenerWert(_UPGRADE_STEPS, s.step) : null;
  return !!kind && _upgradeStatementsFit(kind.needs, s) && Object.keys(s).every((name) => name === 'step' || Object.values(kind.needs).flat().includes(name));
}
function _upgradeStepsOf(stage) { const steps = _eigenerWert(_eigenerWert(_ALTBESTAND_STUFEN, 'stufen') || {}, stage); return Array.isArray(steps) ? steps : []; }
function _upgradeSteps(depot, stage, definition) {
  for (const s of _upgradeStepsOf(stage)) if (_upgradeStepValid(s)) _UPGRADE_STEPS[s.step].run(depot, s, definition);
}
/* The names the other stages of the chain need from their sections of the module, by their content and not only by their presence. */
const _UPGRADE_SECTIONS = Object.freeze([
  ['instrument', { text: ['typ', 'sektorId', 'liste', 'listeNeu', 'typFeld', 'typFeldNeu', 'artFeld'] }],
  ['listeAusFeldern', { text: ['sektorId', 'artFeld', 'artAls', 'refFeld', 'liste'], names: ['felder'] }],
  ['kiVerfuegung', { text: ['typ', 'typFeld', 'sektorId', 'feldId', 'von', 'nach', 'liste', 'notizFeld', 'angabeForm'], names: ['unterfelder'] }],
  ['bereichUmzug', { text: ['von', 'nach'], texts: ['felder'] }],
  ['modulAbgeloest', { text: ['id', 'idStufe81'] }],
  ['anschrift', { text: ['sektorId', 'street', 'town', 'personLine'] }],
]);
function _upgradeTablesComplete() {
  return UPGRADE_STAGES.every((stage) => _upgradeStepsOf(stage).length > 0 && _upgradeStepsOf(stage).every(_upgradeStepValid))
    && _UPGRADE_SECTIONS.every(([section, needs]) => {
      const there = _eigenerWert(_ALTBESTAND_STUFEN, section);
      return !!there && typeof there === 'object' && _upgradeStatementsFit(needs, there);
    });
}
function depotNormalisieren(d) {
  const ziel = d || data;
  if (!ziel || typeof ziel !== 'object') return ziel;
  /* Die Umzugsgruppen kommen aus dem Inhalts-Modul `korb1-gruppen` (22.12.2026). Fehlt es, höbe die Kette ein älteres Depot auf die
     heutige Stufe, ohne die flachen Altfelder umzuziehen: sie lägen unsichtbar im Depot, das als gehoben gälte. Darum vor der ersten
     Stufe Schluss: _migrationVersuchen lässt den Stand, wie er war, das Depot ist nur lesend und der Hinweis dazu erscheint.
     Probe: tests/umzugsgruppen-fehlen-altdepot.test.js. */
  if (!_KORB1_GRUPPEN.length && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('umzugsgruppen-fehlen');
  /* Dasselbe für das Umzugsmodul (`_feldUmzuegeAnwenden`). Ein Modul mit leerer Liste genügt: damit sagt ein Rezept, dass nichts umzieht.
     Probe: tests/feld-umzuege-fehlen-altdepot.test.js. */
  if (!_FELD_UMZUG_MODULE.some((m) => Array.isArray(m.umzuege)) && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('feld-umzuege-fehlen');
  /* Dasselbe für die Tabellen des Altbestands: ohne sie höbe die Kette ein älteres Depot auf die heutige Stufe, und Angaben blieben unter alten
     Kennungen liegen oder verschwänden mit ihrem alten Feld. Probe: tests/kern-raus-altbestand-modul-probe.test.js. */
  if (!_altbestandVollstaendig() && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('altbestand-fehlt');
  /* Umbauplan „Englisch vor v1" (14.09.2026): die Stufen unterhalb Schema 80→81 lesen/schreiben
     `ziel.sektoren[<alteId>][<altesFeld>]` bewusst unter der ALTEN deutschen Kennung (s.
     Kopf-Kommentar unten an der 80→81-Stufe) — aber `feldDefFuer` schlägt gegen den LAUFENDEN,
     bereits englischen Katalog nach (SEKTOR_BY_ID). Ein Katalog-Lookup mit alter Bereichs-UND
     Feld-Id lief seither ins Leere (`undefined`) und ein nachfolgender Zugriff auf
     `feld.optionen` warf — real gefunden an Schema-Stufe 55/57 (Katalog-Migrationen F4 Zug 1/3),
     14.09.2026, s. tests/akteur-bootstrap-fehler-hinweis.test.js. Dieser Helfer übersetzt über
     KENNUNG_MAPPING (dieselbe eine Tabelle, kein zweites Vokabular) NUR für den Katalog-Lookup —
     die Sektoren-Indizierung selbst bleibt an der alten Kennung, unverändert. */
  const _feldDefFuerAlt = (sektorIdAlt, feldIdAlt) => {
    const eintrag = Array.isArray(KENNUNG_MAPPING)
      ? KENNUNG_MAPPING.find((z) => z && z.bereichAlt === sektorIdAlt && z.kennungAlt === sektorIdAlt + '.' + feldIdAlt)
      : null;
    if (!eintrag) return feldDefFuer(sektorIdAlt, feldIdAlt);
    const [neuSektorId, neuFeldId] = eintrag.kennungNeu.split('.');
    /* Pro (U2-ADR-348) nimmt die dreizehn Privat-Bereiche aus SEKTOR_BY_ID — ihre Definitionen
       liegen weiter ungefiltert in SEKTOREN (s. RUHENDE BEREICHE). Ohne diesen Rückgriff warf die
       Kette beim Einlesen eines alten Privat-Exports in Pro an Stufe 55 (`feld.optionen`), und
       „Ganzes Depot" meldete „keine Angaben" (Browser-Rundlauf mit dem v515-Testdepot). */
    const def = feldDefFuer(neuSektorId, neuFeldId);
    if (def) return def;
    const sek = SEKTOREN.find((x) => x && x.id === neuSektorId);
    return sek ? sek.sektionen.flatMap((x) => x.felder || []).find((f) => f.id === neuFeldId) : undefined;
  };
  // U2-ADR-037 Stufe 2 — Schema 22 -> 23, additiv & rückwärts-tolerant: die selbst-beschreibenden
  // Feld-Definitionen leben in data.feldDefinitionen[]. Alt-Depots erhalten die leere Liste; nichts
  // geht verloren. schemaVersion ist informativ (kein Lade-Gate prüft sie) -> ein 22-App liest ein
  // 23-Depot weiter und ignoriert nur die unbekannten Felder.
  if (!Array.isArray(ziel.feldDefinitionen)) ziel.feldDefinitionen = [];
  // Schema 23 -> 24 (U2-ADR-045): autoritative Original-Ablage am Mappe-Eintrag. Bestehende Einträge
  // sind Selbst-Ablage (autoritativ:false) — additiv, idempotent, kein Datenverlust.
  if (Array.isArray(ziel.mappe)) { for (const m of ziel.mappe) { if (m && typeof m === 'object' && m.autoritativ === undefined) m.autoritativ = false; } }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 24) ziel.schemaVersion = 24;
  // Schema 24 -> 25 (E1–E3, Datenmodell-Konzept v1.2 §3): impfungen/implantate verloren ihre
  // Stub-Code-Slots (E2) — falls je ein codierter Wert entstand (praktisch unmöglich, die Listen
  // waren leere Stubs), wird er verlustfrei auf seinen anzeigeName-Klartext geflacht (defensiv).
  // laborwerte (E3) wird NICHT angefasst: Verwaisungs-Regel — Bürgerdaten werden durch Migration
  // nie gelöscht; der Wert bleibt unsichtbar im Depot und überlebt Sicherung/Round-Trip.
  _upgradeSteps(ziel, 25);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 25) ziel.schemaVersion = 25;
  // Schema 25 -> 26 (U2-ADR-051): data.codeListen[] — mitgereiste Template-Code-Listen (Reise-als-
  // Daten, Datenmodell-Konzept v1.2 §4). Additiv & rückwärts-tolerant wie feldDefinitionen (23er-Muster).
  if (!Array.isArray(ziel.codeListen)) ziel.codeListen = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 26) ziel.schemaVersion = 26;
  /* Schema 26 -> 27 (U2-ADR-062): Stufe-2-Angehörigen-Cache. Additiv: die zwei Felder defaulteten.
     `angehoerigen_passwort_ort` migriert einen etwaigen b16-Ort-Hinweis ein (früher unter den nie übernommenen Schlüsseln
     genommen); das Passwort selbst wird NIE übernommen.
     F5 Zug 2 (21.08.2026): das Defaulten von `angehoerigenCache` ist HIER entfernt und nicht nur
     in Stufe 73 getilgt. Die Messung vom 21.08. hat genau das gezeigt: ein Weglassen im
     Grundgerüst allein wirkt NICHT, weil diese Stufe das Feld bei jedem Laden sofort wieder
     anlegte. Stünde sie noch, träte Stufe 73 gegen sie an. */
  if (typeof ziel.angehoerigen_passwort_ort !== 'string') ziel.angehoerigen_passwort_ort = '';
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 27) ziel.schemaVersion = 27;
  // Schema 27 -> 28 (U2-ADR-063): eine Art-Angabe wird `mehrfachauswahl` (Array-Wert).
  // Ein gespeicherter Skalar-String → 1-Element-Array; VERWAISUNGS-REGEL: der Wert bleibt erhalten,
  // auch wenn er keiner aktuellen Option entspricht (keine Bürgerdaten-Löschung). Leerer String →
  // Feld entfällt. Bereits-Array bleibt unberührt (idempotent — ein Array matcht `typeof string` nie).
  // Welche Felder die Stufen 28 bis 32 und 39 betreffen, steht im Modul (`listeAusFeldern`); ohne Modul ist hier nichts zu tun.
  const _lf = _eigenerWert(_ALTBESTAND_STUFEN, 'listeAusFeldern') || { felder: {}, zusatz: { felder: {} } };
  const _instrument = _eigenerWert(_ALTBESTAND_STUFEN, 'instrument') || {};   // auch Stufen 29, 30, 39, 48, 52, 53, 59 und 86
  // How an entry of that kind is named in the note.
  const _kindName = () => _kindLabel(_eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, _instrument.typ) || _instrument.typ, _lf.liste);
  const _lfBereich = () => { const s = _lf.sektorId && ziel.sektoren && ziel.sektoren[_lf.sektorId]; return s && typeof s === 'object' ? s : null; };
  const _v28 = _lfBereich();
  if (_v28 && typeof _v28[_lf.artFeld] === 'string') {
    const t = _v28[_lf.artFeld].trim();
    if (t) _v28[_lf.artFeld] = [t]; else delete _v28[_lf.artFeld];
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 28) ziel.schemaVersion = 28;
  // Schema 28 -> 29 (U2-ADR-064): flache Felder werden zum liste-Record
  // (Art · Person · Form · Ablageort). VERWAISUNGS-REGEL: kein Bürgerdatum geht verloren —
  // die Art-Angabe (Array aus 27→28) → ein Eintrag je Art (mehrfach = mehrere
  // Einträge), sonst EIN Eintrag, sobald irgendein Detail (Person/Form/Ablageort) gesetzt ist. Ein
  // getrennter Zusatzsatz (eigene Person/Ablageort) wird ein eigener Eintrag mit seiner Art.
  // Das Gate-Feld BLEIBT (Existenz/„in Vorbereitung"). Flachfelder werden nach dem
  // Folden entfernt. Idempotent: liegt kein Flachfeld (mehr) vor, passiert nichts.
  const _v29 = _lfBereich();
  if (_v29) {
    const gesetzt = (felder) => Object.entries(felder).filter(([, alt]) => _v29[alt] != null);
    const zeile = (art, felder) => Object.assign(art ? { [_lf.artAls]: art } : {}, Object.fromEntries(gesetzt(felder).map(([neu, alt]) => [neu, _v29[alt]])));
    const alleFelder = [_lf.artFeld, ...Object.values(_lf.felder), ...Object.values(_lf.zusatz.felder)];
    if (alleFelder.some((alt) => _v29[alt] != null)) {
      const liste = [];
      const roh = _v29[_lf.artFeld];
      const arten = Array.isArray(roh) ? roh : [_upgradeText(ziel, roh)].filter(Boolean);
      if (arten.length) { for (const a of arten) liste.push(zeile(a, _lf.felder)); }
      else if (gesetzt(_lf.felder).length) { liste.push(zeile('', _lf.felder)); }
      if (gesetzt(_lf.zusatz.felder).length) liste.push(zeile(_lf.zusatz.art, _lf.zusatz.felder));
      if (liste.length) _v29[_lf.liste] = _upgradeRows(ziel, _v29, _lf.liste, _kindName()).concat(liste);
      for (const alt of alleFelder) delete _v29[alt];
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 29) ziel.schemaVersion = 29;
  // Schema 29 -> 30 (U2-ADR-065): `bevollmaechtigter` im Record der Stufe 29 wird refMehrfach (Array von
  // {ref,override}). VERWAISUNGS-REGEL: ein Einzel-Ref → [Einzel-Ref] (verlustfrei); ein Alt-String →
  // [{ref:'',override:String}]; ein leerer Einzel-Ref → [] (Feld entfällt beim nächsten Save).
  // vertretungsModus bleibt undefined (erscheint erst bei >1 Person). Idempotent: Array bleibt unberührt.
  const _v30 = _lfBereich();
  if (_v30 && Array.isArray(_v30[_lf.liste])) {
    for (const e of _v30[_lf.liste]) {
      if (e && e[_lf.refFeld] != null && !Array.isArray(e[_lf.refFeld])) {
        const b = e[_lf.refFeld];
        const alsObj = (typeof b === 'string') ? { ref: '', override: b } : b;
        const hat = alsObj && typeof alsObj === 'object' &&
          ((typeof alsObj.ref === 'string' && alsObj.ref !== '') || (typeof alsObj.override === 'string' && String(alsObj.override).trim() !== ''));
        if (!hat) _upgradeKeep(ziel, listedAsData([_kindName(), feldAusgabeBeschriftung(_instrumentUnterfeldDef(_presentRowPart(_instrument.sektorId, _instrument.liste, _lf.refFeld))) || _lf.refFeld]), alsObj);
        e[_lf.refFeld] = hat ? [alsObj] : [];
      }
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 30) ziel.schemaVersion = 30;
  // Schema 30 -> 31 (U2-ADR-065): das Sektorfeld vorsorge/erben wird refMehrfach (Array {ref,override}).
  // VERWAISUNGS-REGEL: Einzel-Ref → [Ref]; Alt-String → [{ref:'',override:String}]; leer → entfällt.
  _upgradeSteps(ziel, 31, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 31) ziel.schemaVersion = 31;
  // Schema 31 -> 32 (U2-ADR-071-Nachtrag): jeder Listen-Record bekommt eine STABILE `id` — Grundlage für
  // Cross-Sektor-Verweise, die ein Umsortieren der Liste überleben. Heute betrifft das den
  // Record der Stufe 29; id-lose Alt-Records bekommen eine vergeben (verlustfrei, additiv, in-place).
  const _v32 = _lfBereich();
  if (_v32 && Array.isArray(_v32[_lf.liste])) {
    for (const _r of _v32[_lf.liste]) { if (_r && typeof _r === 'object' && !_r.id) _r.id = uuidV4(); }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 32) ziel.schemaVersion = 32;
  // Schema 32 -> 33 (U2-ADR-072, Phase 3): Notfallkontakte gesundheit/hauptpflegeperson ref → refMehrfach
  // (mehrere Kontakte). VERWAISUNGS-REGEL wie erben (30→31): Einzel-Ref → [Ref]; Alt-String →
  // [{ref:'',override:String}]; leer → entfällt. Der Notfall-QR löst die Liste typ-generisch auf.
  _upgradeSteps(ziel, 33, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 33) ziel.schemaVersion = 33;
  // Schema 33 -> 34 (U2-ADR-072, Teil 2): die drei Facharzt-Slots (facharzt_1/2/3, skalare Refs)
  // werden EINE Liste `fachaerzte` {arzt (Person-Ref) · fach (Text, leer)}. Verlustfrei: jeder
  // nicht-leere Slot wird ein Eintrag mit stabiler id (wie Stufe 32, U2-ADR-071); leere Slots
  // fallen weg; danach werden die drei Skalar-Felder entfernt. Standard-Muster (Skalar→Liste).
  _upgradeSteps(ziel, 34, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 34) ziel.schemaVersion = 34;
  // Schema 34 -> 35 (U2-ADR-073, Phase 4 Teil 1): fünf verstreute Slot-Gruppen → je EINE `liste`
  // (Standard-Muster Skalar→Liste, verlustfrei, stabile id je Eintrag, leere Werte fallen weg). Nur die
  // UNGEKOPPELTEN Felder wandern — gekoppelte Singletons (Hauptwohnung, Szenario-Briefe) bleiben stehen.
  _upgradeSteps(ziel, 35, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 35) ziel.schemaVersion = 35;
  // Schema 35 -> 36 (U2-ADR-073, Phase 4 Teil 2): „Wer hängt von mir ab?" — persoenliches/abhaengige_personen
  // wird von Freitext eine Liste (allgemeine Abhängige). Verlustfrei: der bestehende Text wandert komplett in
  // den ersten Eintrag (`wer`) — bewusst KEINE Trennung an „;" (der Text ist frei). leer → Feld entfällt. Die
  // id bleibt; der crossSektor-Anmelder rendert typ-generisch. (Zuschnitt: nur dieses Feld, s. Teil-0-Befund.)
  _upgradeSteps(ziel, 36);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 36) ziel.schemaVersion = 36;
  // Schema 36 -> 37 (U2-ADR-074, Phase 5): einzelne Textfelder eines Bereichs → EIN Eintrag einer Liste (Modul: Schritt `textsToRow`,
  // ohne Modul ist hier nichts zu tun). Verlustfrei: jeder Text wandert, wie er ist, in den Eintrag; leer → Feld entfällt. Die
  // einzelnen Felder werden entfernt. Stabile Record-id.
  _upgradeSteps(ziel, 37, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 37) ziel.schemaVersion = 37;
  // Schema 37 -> 38 (E1 Option C, Chip-Mechanik 13.07.2026): die drei Code-Slot-Felder
  // (gesundheit/allergien, medikamente, krankheiten) werden vom Skalar (Freitext ODER codierter
  // Einzelwert, Paket 3) zu einem Chip-Array. Verlustfrei: der bestehende Wert wird zu GENAU EINEM
  // Chip — auch wenn er Kommas enthält (KEIN Auto-Splitting bei der Migration, dieselbe Regel wie
  // beim Chip-Input selbst: „Allergie gegen Penicillin, Hasel" bleibt EIN Eintrag).
  _upgradeSteps(ziel, 38, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 38) ziel.schemaVersion = 38;
  // Schema 38 -> 39 (U2-ADR-089, Teil A Block 1, 17.07.2026): Vorsorge-Instrument-Liste. Die bisher
  // Vollmacht-exklusive Liste `vollmachten` wird Teil der geteilten Liste `vorsorge_instrumente`
  // (unterschieden per `typ`) — jeder Record bekommt additiv `typ:'vorsorgevollmacht'`, danach
  // entfällt das alte Feld. Verlustfrei (reiner Rename+Retag, kein Skalar zu falten, stabile id
  // bleibt). Idempotent: `vollmachten` existiert nach dem ersten Durchlauf nicht mehr. Records ohne
  // `art` (heute optional, ab sofort Pflicht für NEUE/bearbeitete Einträge) werden NICHT rückwirkend
  // verändert — die Verwaisungsregel verbietet, Bestandsdaten wegen einer neuen Regel zu blockieren.
  // Additiv (Produktentscheidung 17.07.): die anderen fünf Instrumente (Testament/PV/Betreuung/
  // Sorgerecht/KI) werden NICHT migriert — ihre Flachfelder bleiben unverändert bestehen.
  const _v39 = _lfBereich();
  if (_v39 && _instrument.liste && Array.isArray(_v39[_lf.liste])) {
    const _liste39 = _v39[_lf.liste].length ? _upgradeRows(ziel, _v39, _instrument.liste, _upgradeLabel(_feldDefFuerAlt, _instrument.sektorId, _instrument.liste)) : Array.isArray(_v39[_instrument.liste]) ? _v39[_instrument.liste] : [];
    for (const _r of _v39[_lf.liste]) {
      if (!_r || typeof _r !== 'object') { _upgradeKeep(ziel, _kindName(), _r); continue; }
      _liste39.push(Object.assign({}, _r, { [_instrument.typFeld]: _instrument.typ }));
    }
    if (_liste39.length) _v39[_instrument.liste] = _liste39;
    delete _v39[_lf.liste];
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 39) ziel.schemaVersion = 39;

  // Wert einer Migrations-Notiz menschenlesbar machen (Arrays kommaweise, sonst String).
  function _wertAlsText40(w) { return Array.isArray(w) ? w.join(', ') : String(w); }
  /* ── Schema 40 (U2-ADR-096 Block E) — die KI-Verfügung zieht an ihren Ort ──────────────
     Block E stellt `kiwiz` auf die Instrument-Zeile um. Ohne diesen Schritt wäre der
     Altbestand danach UNERREICHBAR: Der Wizard liest die Zeile, die leer ist, und die
     Bürgerin sähe ein leeres Formular, während ihre Antworten unsichtbar in `verwaltung`
     liegen. Sie müsste alles neu eingeben — dieselbe Verlust-Klasse wie ein stiller
     Schlucker, nur zeitversetzt bis zum nächsten Öffnen.

     Verwaisungsregel: Es wird NUR verschoben, nichts bewertet, nichts verworfen. Ein Wert,
     der heute unplausibel aussieht, zieht trotzdem mit — Bestandsdaten werden nie wegen
     einer neuen Regel blockiert.

     Idempotent über die Quelle: Nach dem ersten Lauf gibt es keine `ki_*` in `verwaltung`
     mehr, der zweite Lauf findet nichts und legt darum auch keine zweite Zeile an. Ohne
     ki_*-Werte entsteht KEINE Zeile — eine leere wäre ein Geistereintrag, der im Regal
     eine KI-Verfügung anzeigt, die nie angelegt wurde. */
  // "Englisch vor v1": wie am Funktionskopf festgehalten, bleibt die SEKTOREN-INDIZIERUNG dieser
  // Stufe bei der alten deutschen Kennung (`verwaltung`/`vorsorge`/`vorsorge_instrumente`,
  // `ki_*`) — die Umbenennung selbst ist Sache der Schema-81-Sektoren-Stufe am Kettenende, nicht
  // jeder einzelnen Stufe unterwegs. NUR der Katalog-Lookup (`_listenFeldDef`/
  // `_listenUnterfeldDef`, beide gegen den LAUFENDEN, bereits englischen Katalog) braucht die neue
  // Kennung, exakt dieselbe Falle wie bei `_feldDefFuerAlt` am Funktionskopf beschrieben, hier nur
  // fürs Listenfeld nachgebaut (kein Helfer dafür vorhanden).
  // BERICHTIGT 16.09.2026: bis dahin fragten beide `SEKTOR_BY_ID`, den ANZEIGE-Index, nicht den
  // Katalog. In Pro ruht `advanceCare` während dieser Stufe (der Index wird erst nach der
  // Normalisierung neu gebaut) — `_kiDekl` war leer, keine KI-Zeile entstand, und die ki_*-Werte
  // blieben als Waisen in `administration`. Einmalig, weil die Stufe an der Schemazahl hängt: auch
  // Privat holte sie danach nie nach. Beide fragen jetzt `_sektorAusKatalog`.
  const _ki40 = _eigenerWert(_ALTBESTAND_STUFEN, 'kiVerfuegung');
  const _vw40 = _ki40 && ziel.sektoren && ziel.sektoren[_ki40.von];
  if (_ki40 && _vw40 && typeof _vw40 === 'object') {
    const _kiAltZuNeu40 = _ki40.unterfelder;
    /* Mass ist die DEKLARATION, nicht das Praefix. Die erste Fassung filterte auf `ki_` und traf
       damit auch die fuenf `ki_verhalten_*` — ein anderes, frueher entferntes Feature. Die landeten
       als Waisen-Schluessel in der KI-Zeile: aus `verwaltung` entfernt, wo die Lese-App sie noch
       anzeigt, und dort abgelegt, wo KEINE App sie deklariert. Ein Wert, den danach niemand mehr
       sieht. Dieselbe Klasse wie ein pauschales ID-Ersetzen: mechanisch passend, semantisch falsch.
       Ein Praefix ist keine Zugehoerigkeit. */
    const _kiDekl = new Set(((_listenFeldDef(_ki40.sektorId, _ki40.feldId) || {}).unterFelder || [])
      .map(u => u.id));
    const _kiIds = Object.keys(_vw40).filter(k => _kiDekl.has(_kiAltZuNeu40[k] || k));
    if (_kiIds.length) {
      if (!ziel.sektoren[_ki40.nach] || typeof ziel.sektoren[_ki40.nach] !== 'object') ziel.sektoren[_ki40.nach] = {};
      const _vs40 = ziel.sektoren[_ki40.nach];
      const _l40 = _upgradeRows(ziel, _vs40, _ki40.liste, _upgradeLabel(_feldDefFuerAlt, _ki40.nach, _ki40.liste));
      let _z40 = _l40.find(r => r && r[_ki40.typFeld] === _ki40.typ);
      if (!_z40) { _z40 = { id: uuidV4(), [_ki40.typFeld]: _ki40.typ }; _l40.push(_z40); }
      /* KOLLISION — belegtes Zielfeld trifft auf einen abweichenden Altwert.
         Moeglich, sobald jemand die KI-Verfuegung per Wizard ausgefuellt (flach) UND spaeter eine
         Zeile von Hand angelegt hat. Die erste Fassung dieser Migration nahm den Zielwert und
         LOESCHTE den ankommenden — spurlos. Das ist derselbe Merge-Schlucker, der am Morgen beim
         Import entschieden wurde, nur in die andere Richtung: Ein Wert, den die Buergerin selbst
         eingetragen hat, darf nicht verschwinden, weil eine Migration ihn fuer ueberfluessig haelt.
         Der Zeilenwert bleibt gueltig (die neuere, sichtbare Angabe) — der abweichende Altwert wird
         SICHTBAR an der Zeile aufgehoben. Identische Werte erzeugen KEINE Notiz; Rauschen in einem
         Hinweisfeld macht die echten Hinweise unglaubwuerdig. */
      const _konflikte40 = [];
      // The note is stored text: its signs come from the module of the stages and stay the same in every language (24.12.2026).
      const [_vor40, _nach40] = _ki40.angabeForm.split('…');
      for (const _k of _kiIds) {
        const _alt = _vw40[_k];
        const _persons40 = [].concat(_alt).some(_isHolder);
        if (_z40[_k] === undefined || (_persons40 && _upgradeEmpty(_z40[_k]))) _z40[_k] = _alt;
        else if (JSON.stringify(_z40[_k]) !== JSON.stringify(_alt)) {
          const _uf = _listenUnterfeldDef(_ki40.sektorId, _ki40.feldId, _kiAltZuNeu40[_k] || _k);
          const _name = (_uf && feldAusgabeBeschriftung(_uf)) || _k;   // die Notiz steht im Depot-Inhalt und geht mit in die Dokumente
          // Persons stand with their names in the protected note, never as an object in the remark of the row.
          if (!_persons40) _konflikte40.push(labelledAsData(_name, _vor40 + _wertAlsText40(_alt) + (_nach40 || '')));
          else if (!_upgradeSame(_z40[_k], _alt)) _upgradeKeep(ziel, _name, _alt);
        }
        delete _vw40[_k];
      }
      if (_konflikte40.length) {
        const _notiz = _altfassungVermerk(ziel.textsprache, listedGroupsAsData(_konflikte40));
        const _da40 = _isHolder(_z40[_ki40.notizFeld]) ? _upgradeText(ziel, _z40[_ki40.notizFeld]) : _z40[_ki40.notizFeld];
        _z40[_ki40.notizFeld] = _da40 ? (_da40 + ' | ' + _notiz) : _notiz;
      }
      _vs40[_ki40.liste] = _l40;
      /* Der Stempel zieht MIT. Er sagt, WER einen Wert gesetzt hat, und trägt die Provenienz
         durch Export und Angehörigen-Sicht. Ein Umzug, der ihn abschneidet, macht aus fremder
         Auskunft still eine eigene — die Klasse Fehler, gegen die T-CROSS-06 gebaut wurde.
         Die ki_*-Stempel liegen feldweise unter `verwaltung`; am Ziel ist das Listenfeld der
         Träger, also werden sie dorthin zusammengeführt (ältester zuerst). */
      const _uv = ziel.urheberschaft && ziel.urheberschaft[_ki40.von];
      if (_uv && typeof _uv === 'object') {
        const _umzug = [];
        for (const _k of _kiIds) {
          if (Array.isArray(_uv[_k])) _umzug.push(..._uv[_k]);
          delete _uv[_k];
        }
        if (_umzug.length) {
          if (!ziel.urheberschaft[_ki40.nach] || typeof ziel.urheberschaft[_ki40.nach] !== 'object') ziel.urheberschaft[_ki40.nach] = {};
          const _uz = ziel.urheberschaft[_ki40.nach];
          const _bestand = Array.isArray(_uz[_ki40.liste]) ? _uz[_ki40.liste] : [];
          _uz[_ki40.liste] = _bestand.concat(_umzug)
            .sort((a, b) => String((a && a.ts) || '').localeCompare(String((b && b.ts) || '')));
        }
      }
    }
  }
  // Bewusst die LITERALE 40, nicht SCHEMA_VERSION_AKTUELL: Diese Stufe hebt auf 40 und wird das
  // immer tun. Mit der Konstante wanderte sie beim naechsten Bump stillschweigend mit und
  // uebersprunge die dann fehlende Stufe 40→41 — die Kette haette ein Loch, das niemand sieht.
  // (Der Ketten-Test „Lueckenlosigkeit" hat genau das gefangen, als ich es falsch gebaut hatte.)
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 40) ziel.schemaVersion = 40;

  /* ── Stufe 40 → 41 (U2-ADR-104): vier Skalarfelder werden Listen, ein Kontaktfeld wird zwei ──
     EIN Bump für den ganzen Datenmodell-Block (nicht je Feld) — im migrationsfreien Fenster
     (U2-ADR-100 §8), also bevor Tester-Depots existieren.
     LEER → LEERE LISTE, nicht `[""]` und nicht `[{}]`: beide erzeugten im Listen-Editor eine
     Geisterzeile, die die Bürgerin löschen müsste. */
  _upgradeSteps(ziel, 41, _feldDefFuerAlt);   // vier Texte werden Listen (Namen im Freitext gehen in die Anmerkung, nie in einen Verweis), danach wird der Kontakt geteilt
  /* `vermieter_tel` trug Telefon UND E-Mail in einem Freitext. Getrennt nach der GEMEINSAMEN Regel
     `_kontaktTelEmailTrennen` — dieselbe, die der b16-Import benutzt. Ohne `@` bleibt das E-Mail-Feld
     leer; geraten wird nicht. Der Split läuft an BEIDEN Stellen (Hauptwohnung + jede Zeile von
     `weitere_wohnungen`), sonst liefen die beiden Sektionen auseinander. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 41) ziel.schemaVersion = 41;

  /* ── Stufe 41 → 42 (U2-ADR-109): „Kinder und Schutzbefohlene" werden EINE Liste ──
     Drei Bewegungen, alle verlustfrei:
     (1) `kind` → `person` je Zeile — der Schlüssel hiess falsch, sobald Erwachsene mit drinstehen.
     (2) `kind_beziehung` → `art`, Wert 1:1. Fünf der sechs Arten standen bereits im Enum;
         `muendel` bleibt `muendel`, die Kind-Varianten bleiben ihre.
     (3) Der Alt-Freitext `schutzbefohlene` wird EINE eigene Zeile — mit LEERER `art` und dem Text
         in `anmerkung`. NICHT zerlegen und NICHT raten: „Anna (12) und Lukas (9); Pflegekind Mia (7)"
         in Zeilen zu schneiden waere erfundene Struktur, und ihm die Art „betreuter Erwachsener"
         zu geben waere eine Behauptung — der Beispielwert nennt gemessen KINDER. Die Bürgerin
         ordnet zu; `verborgenWenn` sorgt dafür, dass bei fehlender Art nichts versteckt ist,
         sie sieht also alle Felder.
     Der Schlüssel `kindRegisterId` in `verwalteteDepots` heisst jetzt `vertreteneRegisterId`. */
  _upgradeSteps(ziel, 42, _feldDefFuerAlt);
  const _vd42 = Array.isArray(ziel.verwalteteDepots) ? ziel.verwalteteDepots : [];
  for (const _d of _vd42) {
    if (_d && typeof _d === 'object' && _d.kindRegisterId !== undefined && _d.vertreteneRegisterId === undefined) {
      _d.vertreteneRegisterId = _d.kindRegisterId; delete _d.kindRegisterId;
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 42) ziel.schemaVersion = 42;

  /* ══ Schema 42 → 43 — C10: vier Freitextfelder werden Institutions-Referenzen ══
     `gesundheit.kv_art` · `finanzen.konten[].bank` · `mobilitaet.kfz_versicherung` ·
     `sozialversicherung.pflegekasse`. Grund (Produktentscheidung, 29.07.2026): eine Kasse als getippter
     Name laesst sich nicht wiederverwenden, nicht pruefen und nicht uebersetzen — White-Label
     und Exporte brauchen die Struktur.

     DIE RICHTUNG IST EINE ENTSCHEIDUNG, KEIN BAUDETAIL (U2-ADR-116 §2). Aus dem Alt-Text
     entsteht ein NEUER Register-Eintrag, und die Referenz zeigt darauf. Es wird NIE gegen
     bestehende Eintraege gematcht.

     ABGRENZUNG ZU U2-ADR-104, die den verwandten Fall anders entschieden hat: dort ging
     `wohnungsschluessel_ort` nach `anmerkung` und NICHT nach `person`, weil ein Name im
     Freitext auf eine BESTEHENDE Person haette gematcht werden muessen — und eine falsche
     Verknuepfung ist schlimmer als keine. Hier entsteht diese Gefahr nicht: der neue Eintrag
     traegt genau den Text, der schon dastand. Das erfindet keine Zuordnung, es erhaelt den
     Wert mit Struktur. Wer beide Stellen liest, findet hier den Unterschied — sie
     widersprechen sich nicht.

     `art` bleibt LEER. Aus „AOK Bayern" auf `krankenkasse` zu schliessen waere dieselbe
     Sorte Raten, nur eine Ebene tiefer; die Buergerin ordnet zu. */
  _upgradeSteps(ziel, 43);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 43) ziel.schemaVersion = 43;

  /* ══ Schema 43 → 44 — U2-ADR-116 §7: `pflegedienst_kontakt` geht in `pflegedienst` auf ══
     Beide trugen `entitaet:'institution'` im selben Sektor — zweimal dieselbe Institution, kein
     Institution-und-Ansprechperson-Paar. Die Ansprechperson liegt seit §6 in „Meine Menschen".

     DER ZIELWERT GEWINNT NIE STILL. Steht in `pflegedienst` schon etwas, bleibt es stehen und der
     Alt-Wert wird NICHT verworfen — er behält seinen alten Schlüssel, und das ALT_LABEL_REGISTER
     trägt die Frage dazu. Zwei verschiedene Dienste zu einem zusammenzuziehen wäre dasselbe Raten,
     gegen das U2-ADR-104 entschieden hat; und Bürgerdaten löscht eine Migration nie
     (Verwaisungsregel).

     Idempotent: nach dem Umzug ist der Alt-Schlüssel weg, ein zweiter Lauf findet nichts. */
  _upgradeSteps(ziel, 44);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 44) ziel.schemaVersion = 44;

  /* ══ Schema 44 → 45 — U2-ADR-120: data.uebergabeProtokoll[] wird angelegt ══
     Additiv & rückwärts-tolerant wie feldDefinitionen (23er-Muster)/codeListen (26er-Muster):
     Alt-Depots erhalten die leere Liste, nichts geht verloren. EIGENSTÄNDIG neben
     delegationsGeschichte (die bleibt unverändert — sie gehört zu verwalteteDepots, einem
     anderen, engeren Gegenstand). */
  if (!Array.isArray(ziel.uebergabeProtokoll)) ziel.uebergabeProtokoll = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 45) ziel.schemaVersion = 45;

  /* ══ Schema 45 → 46 — U2-ADR-121 Punkte 2+5+6+10 (Zug 4+5): rechtsraum + katalogStand am
     Instrument, mit Bestandsdaten-Backfill ══
     Jedes `vorsorge_instrumente`-Record bekommt zwei neue Felder: `rechtsraum` (welcher
     Rechtsraum für DIESES Instrument gilt — Instrument-Eigenschaft, kein Depot-Attribut, Punkt 2)
     und `katalogStand` (welche AB_WERK_RECHTSRAUM_DE-Version beim Erstellzeitpunkt galt, Punkt 5 —
     ein späterer Paragrafen-Wechsel darf ein bereits erzeugtes Instrument nicht rückwirkend
     umdeuten). Beide leben AUSSCHLIESSLICH innerhalb des vorsorge-Sektors (Teil von `data` → `ct`
     in depotSerialisieren) — nie in Dateistruktur/Kopfdaten (Punkt 10, von Anfang an so gebaut,
     kein nachträglicher Härtungsschritt).

     BACKFILL (Punkt 6): ein bestehendes Instrument ohne `rechtsraum` entstand vor Einführung
     dieses Felds — sinngemäß nach dem dataAbsentReason-Muster (U2-ADR-105/107): der Wert wird
     nicht stillschweigend erfunden, sondern EXPLIZIT als Annahme markiert. `rechtsraum` bekommt
     'DE' (einziger bisher ausgelieferter Rechtsraum), `rechtsraumAngenommen: true` markiert das
     als Rückwirkungs-Annahme, nicht als bestätigte Tatsache. `katalogStand` bleibt `null` — welche
     Katalog-Version beim TATSÄCHLICHEN Erstellzeitpunkt galt, ist für Alt-Instrumente nicht
     rekonstruierbar; erfinden wäre schlimmer als eine ehrliche Lücke (Kellerwand 3, Unbekannt-Skip).
     Additiv, idempotent (ein bereits gestempeltes Record hat `rechtsraum` gesetzt und wird
     übersprungen), keine Pflichtmigration, kein Datenverlust (Verwaisungsregel). */
  /* Diese Stufe läuft bei JEDEM Laden (ungegatet). Seit Stufe 81 liegt die Liste unter
     `advanceCare.provisionInstruments` — beide Formen werden gestempelt, sonst bliebe jede nach dem
     Umbau geladene Zeile ohne Rechtsraum. */
  const _listen46 = [];
  for (const o of (_eigenerWert(_ALTBESTAND_STUFEN, 'annahmeRechtsraum') || { listen: [] }).listen) {
    const _sek46 = ziel.sektoren && ziel.sektoren[o.sektorId];
    if (_sek46 && Array.isArray(_sek46[o.feldId])) _listen46.push(_sek46[o.feldId]);
  }
  // R1 (09.10.2026): die Annahme ist der Rechtsraum der Zusammenstellung, in der die Datei geöffnet wird (in jedem bisher
  // ausgelieferten Produkt „DE“), kein fester Code. Ohne ihn bleibt die Zeile ungestempelt. Stufe 52 legt danach noch Zeilen an
  // und stempelt sie mit derselben Regel, sonst trügen sie den Vermerk erst nach dem zweiten Öffnen.
  const _assumeJurisdiction = (row) => {
    if (!row || typeof row !== 'object' || row.rechtsraum != null || !_rechtsraumDerZusammenstellung()) return;
    row.rechtsraum = _rechtsraumDerZusammenstellung();
    row.rechtsraumAngenommen = true;
    if (row.katalogStand === undefined) row.katalogStand = null;
  };
  for (const _liste46 of _listen46) _liste46.forEach(_assumeJurisdiction);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 46) ziel.schemaVersion = 46;

  /* ══ Schema 46 → 47 — U2-ADR-121 Posten 8 (Zug 6): data.rechtsraumModule[] wird angelegt ══
     Additiv & rückwärts-tolerant wie feldDefinitionen (23er-Muster)/codeListen (26er-Muster):
     Alt-Depots erhalten die leere Liste, nichts geht verloren. */
  if (!Array.isArray(ziel.rechtsraumModule)) ziel.rechtsraumModule = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 47) ziel.schemaVersion = 47;

  /* ══ Schema 47 → 48 — „F3" (09.08.2026): `art`='gesundheit'/'general' waren nie
     eigene Instrumente, sondern UMFANG — längst als 22 `vm_*`-Kästchen gebaut (U2-ADR-089).
     Migration, kein Verlust (Verwaisungsregel): jeder Bestandseintrag wird überführt, nicht
     gelöscht. `gesundheit` → art:'vorsorge' + die drei Gesundheitssorge-Kästchen + alle vier
     Freiheitsentzug-Optionen (BMJ-Wortlaut Abschnitt 1). `general` → art:'vorsorge' + ALLE 19
     ja/nein-Kästchen + Freiheitsentzug — „General" heißt vollumfänglich. Die zwei Freitext-
     Kästchen (vm_vermoegen_ausschluss, vm_weitere_regelungen) sind keine Vollmachtsgewährung,
     bleiben unangetastet. `artMigriertAus` ist eine additive Herkunfts-Spur (wie
     `rechtsraumAngenommen`), kein bürgersichtbares Feld.

     `betreuung` bleibt bewusst UNVERÄNDERT — der Begriff ist rechtlich leer (kein
     Rechtsinstitut), aber welchen der drei echten Umfänge die Bürgerin meinte, ist aus dem
     Bestand nicht rekonstruierbar. Ein falsch geratener Vollmachtsumfang wäre schlimmer als
     eine offene Frage (Auftragswortlaut) — das Schema zeigt stattdessen einen sichtbaren
     Prüfhinweis (Feld `art_betreuung_hinweis`).

     Additiv/idempotent: nur `typ:'vorsorgevollmacht'`-Einträge, nur bei art gesundheit/general,
     und nur LÜCKEN werden gefüllt — ein bereits (abweichend) gesetztes vm_*-Feld bleibt stehen. */
  const _vi48 = ziel.sektoren && ziel.sektoren[_instrument.sektorId] && ziel.sektoren[_instrument.sektorId][_instrument.liste];
  if (Array.isArray(_vi48)) {
    // Welche Angaben je alter Art gesetzt werden und welche Art danach gilt, steht im Modul (`umfangAusArt`).
    const _um48 = _eigenerWert(_ALTBESTAND_STUFEN, 'umfangAusArt') || { felderJeArt: {} };
    for (const _r48 of _vi48) {
      if (!_r48 || typeof _r48 !== 'object' || !_instrument.typ || _r48[_instrument.typFeld] !== _instrument.typ) continue;
      const _felder48 = _eigenerWert(_um48.felderJeArt, _r48[_instrument.artFeld]);
      if (!_felder48) continue;   // jede andere Art — nichts zu migrieren
      for (const _f48 of _felder48) if (_r48[_f48] == null || _r48[_f48] === '') _r48[_f48] = 'ja';
      if (!Array.isArray(_r48[_um48.auswahlFeld]) || !_r48[_um48.auswahlFeld].length) {
        _upgradeKeep(ziel, _kindName(), _r48[_um48.auswahlFeld]);
        _r48[_um48.auswahlFeld] = _um48.auswahl.slice();
      }
      _r48.artMigriertAus = _r48[_instrument.artFeld];
      _r48[_instrument.artFeld] = _um48.artNeu;
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 48) ziel.schemaVersion = 48;

  /* ══ Schema 48 → 49 — „F4 und F5" Zug 2/4 (09.08.2026): `gdb_merkmale`
     (sozialversicherung) wird `mehrfachauswahl` (§ 3 SchwbAwV, acht abschließend benannte
     Merkzeichen). Bis Zug 2 trug das Feld `typ:'text'` mit `beispiel: 'G, RF'` — ein
     Komma-getrennter Mehrfachwert ALS EINZELNER STRING war das vorgesehene Format. Reale
     Alt-Depots können also genau so einen String tragen; der generische mehrfachauswahl-
     Renderer wickelt einen Alt-Skalar nur als EIN Array-Element ein — „G, RF" träfe dann
     keine der acht Checkboxen, und ein nachfolgendes Speichern hätte den Wert überschrieben
     (stille Verwaisung). Migration nutzt darum `_wertAusText` — DIESELBE Komma-Split- und
     Options-Aufloesungs-Logik, die der Import-Zweig bereits einsetzt (kein zweiter
     Algorithmus). Unzugeordneter Rest bleibt als eigener Freitext-Eintrag stehen
     (Verwaisungsregel — nichts wird verworfen, nur nicht als bekanntes Merkzeichen erkannt).
     `unterhalt.richtung` (text → auswahl, gleicher Zug) braucht KEINE Migration: `auswahl`
     ist Einzelwert, der Renderer-Fallback (`o.wert === roh`) trifft den Alt-String direkt. */
  _upgradeSteps(ziel, 49, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 49) ziel.schemaVersion = 49;

  /* ══ Schema 49 → 50 — „F6" Zug 2 (10.08.2026): Krisenvorsorge wird ein
     eigenständiger Bereich statt einer Sektion unter `verwaltung`. Die 24 `ks_*`-Felder
     BEHALTEN ihre ID — nur ihr Sektor-Schlüssel im gespeicherten Datenobjekt ändert sich.
     U2-ADR-050 (Verwaisungsregel): das ist ein VERSCHIEBEN, kein Löschen — jeder gesetzte
     Wert zieht mit um, der alte Schlüssel wird geleert (nicht bloß dupliziert, sonst trüge
     das Depot denselben Wert doppelt und ein künftiges Bearbeiten an der alten Stelle wäre
     wieder möglich, obwohl sie aus dem Datenmodell entfernt ist). Additiv/idempotent: läuft
     nur, wenn `verwaltung` noch einen der 24 Schlüssel trägt. */
  const _bu50 = _eigenerWert(_ALTBESTAND_STUFEN, 'bereichUmzug');   // { von, nach, felder }
  const _alt50 = _bu50 && ziel.sektoren && ziel.sektoren[_bu50.von];
  if (_alt50 && typeof _alt50 === 'object') {
    if (!ziel.sektoren[_bu50.nach] || typeof ziel.sektoren[_bu50.nach] !== 'object') ziel.sektoren[_bu50.nach] = {};
    for (const _id50 of _bu50.felder) {
      if (Object.prototype.hasOwnProperty.call(_alt50, _id50)) {
        const _nach50 = ziel.sektoren[_bu50.nach];
        if (_upgradeEmpty(_nach50[_id50])) _nach50[_id50] = _alt50[_id50];
        else if (!_upgradeSame(_nach50[_id50], _alt50[_id50])) _upgradeKeep(ziel, _upgradeLabel(_feldDefFuerAlt, _bu50.nach, _id50), _alt50[_id50]);
        delete _alt50[_id50];
      }
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 50) ziel.schemaVersion = 50;

  /* ══ Schema 50 → 51 — „F6" Zug 3 (10.08.2026): `ks_wasser_haltbar` und
     `ks_lebensmittel_haltbar` werden `typ:'datum'` (hängt den Bereich an M1s Ampel-Übersicht —
     Haltbarkeit ist genau der Fall, für den sie gebaut wurde). Bis hierhin trugen beide
     `typ:'text'`, und ein Alt-Wert wie „wird alle 6 Monate erneuert" ist KEIN Datum — eine
     Wiederkehr-Regel, kein Prüftermin. U2-ADR-050 (Verwaisungsregel): ein solcher Wert zieht
     in ein eigenes Rettungsfeld (`_frueher`) um, das Original wird geleert, damit das neue
     Datumsfeld nicht einen unparsbaren String zeigt. Ein Alt-Wert, der bereits die ISO-Form
     TT-MM-JJJJ trägt (denkbar, wenn jemand ihn schon als Datum eingetragen hatte), bleibt
     unverändert stehen — dort ist nichts zu retten. */
  _upgradeSteps(ziel, 51);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 51) ziel.schemaVersion = 51;

  /* ══ Schema 51 → 52 — „Tote Leitfelder" (11.08.2026, erweitert 19.09.2026, dod-stand#B8/
     UMBAU_RUECKSTAND-Entscheidung nach Messung): `vollmacht_vorhanden`,
     `patientenverf_vorhanden`, `betreuungsverfuegung`, `sorgerechtsverfuegung` und
     `testament_vorhanden` sind seit U2-ADR-100 tote Flachfeld-Gates — kein Wizard schreibt sie
     mehr (vvwiz/bwwiz sind ersatzlos entfallen), es gibt keinen Nachbauweg mehr für ein
     Bestandsdepot, das sie noch trägt (anders als bei pvwiz/W-8 Zug 3, wo ein erneuter
     Wizard-Durchlauf die Zeile nachträglich anlegt). Produktentscheidung: 'ja' zieht als echte
     Instrument-Zeile um — DIESELBE Regel wie beim b16-Import (`instrumentRows` in migrations/earlier-app.js,
     inklusive ihrer Detailfelder), keine zweite Kopie der Zuordnung. Dedup gegen eine bereits
     vorhandene Zeile desselben Typs (z. B. aus einer manuellen Eintragung). Ein Wert, der nicht
     'ja' ist (typischerweise 'nein'/'plant'), ist im Zeilen-Modell nicht eindeutig abbildbar —
     keine Zeile heißt zugleich „nie gefragt" und „bewusst verneint" — und zieht ins
     Rettungsfeld `<gate>_frueher` (U2-ADR-050).

     KORREKTUR 19.09.2026: `testament` war hier bis dahin ausgenommen, mit der Begründung
     „bereits mit Schema 39 migriert (eigener, älterer Weg)" — GEMESSEN FALSCH. Schema 38→39
     migriert nur die alte `vollmachten`-Liste (Vollmacht-spezifisch), nie `testament_*`. Ein
     konstruiertes Alt-Depot mit `testament_vorhanden:'ja'` verlor diesen Wert vor der Korrektur
     spurlos beim Normalisieren — kein Wurf, kein Hinweis, s. `tests/fixtures/migrations-stufen.js`
     Stufe 52 und `tests/migration-vorsorge-flachfelder-instrument-zeile.test.js`. Die
     Testament-Ausnahme ist ersatzlos entfernt; `instrumentRows`/`B16_INSTRUMENT_IMPORT`
     decken testament wie jeden anderen Typ ab. */
  const _v52 = _instrument.liste && ziel.sektoren && ziel.sektoren[_instrument.sektorId];
  if (_v52 && typeof _v52 === 'object') {
    /* Kennungs-Umbau (15.09.2026): `instrumentRows` in migrations/earlier-app.js schreibt die Zeile in der Form nach
       Stufe 81 (`instrument`), die Liste hier steht noch im Altschema (`typ`). Verglichen wird
       darum der Typ beider Formen — sonst griffe der Dedup nicht, und aus einem Gate entstand
       eine zweite Zeile. Stufe 81 benennt danach nur noch `typ` um. */
    // L4 (20.09.2026): die Tabelle B16_INSTRUMENT_IMPORT traegt die NEUEN Codes, eine bereits vorhandene
    // Zeile desselben Typs (z. B. aus Stufe 38->39) traegt noch den ALTEN — verglichen wird darum nach
    // der Uebersetzung beider, sonst entstuende neben der vorhandenen Zeile eine zweite (Duplikat).
    const _typ52 = (r) => { const t = r && (r[_instrument.typFeld] != null ? r[_instrument.typFeld] : r[_instrument.typFeldNeu]); return _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, t) || t; };
    const _neu52 = EARLIER_APP_FUNCTIONS.instrumentRows(_v52, new Set(), null, _instrument.typFeldNeu, ziel);   // the key of that time, also in a product without the area
    const _liste52 = _neu52.length ? _upgradeRows(ziel, _v52, _instrument.liste, _upgradeLabel(_feldDefFuerAlt, _instrument.sektorId, _instrument.liste)) : Array.isArray(_v52[_instrument.liste]) ? _v52[_instrument.liste] : [];
    /* EVERY ENTRY STAYS (24.12.2026). Without a row of the kind the new row is added. The empty parts of the one row of the kind are filled. What differs
       from it, or belongs to no single row, and an answer that makes no row, stands in the note. */
    for (const _def of B16_INSTRUMENT_IMPORT) {
      const _rec = _neu52.find((r) => r[_instrument.typFeldNeu] === _def.typ);
      const _rows = _liste52.filter((r) => _typ52(r) === _def.typ);
      if (_rec && !_rows.length) { delete _rec._ausGate; _assumeJurisdiction(_rec); _liste52.push(_rec); }
      else if (_rec) for (const [_altK, _uf] of Object.entries(_def.felder)) {
        if (!Object.prototype.hasOwnProperty.call(_rec, _uf)) continue;
        const _keys = [_uf, _formerRowPart(_instrument.sektorId, _instrument.liste, _uf)];   // a row of that time may carry either name
        const _there = _rows.map((r) => _keys.map((k) => r[k]).find((x) => !_upgradeEmpty(x)));
        if (_there.some((x) => x !== undefined && _upgradeSame(x, _rec[_uf]))) continue;
        if (_rows.length === 1 && _there[0] === undefined) { for (const k of _keys) delete _rows[0][k]; _rows[0][_uf] = _rec[_uf]; }
        else _upgradeKeep(ziel, listedAsData([_kindLabel(_def.typ, _def.gate), feldAusgabeBeschriftung(_instrumentUnterfeldDef(_uf)) || _altK]), _rec[_uf]);
      }
      const _answer = _upgradeText(ziel, _v52[_def.gate]);
      if (_answer.toLowerCase() !== 'ja') _upgradeKeep(ziel, _kindLabel(_def.typ, _def.gate), _answer);
      for (const _k of [_def.gate, ...Object.keys(_def.felder)]) delete _v52[_k];
    }
    if (_liste52.length) _v52[_instrument.liste] = _liste52;
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 52) ziel.schemaVersion = 52;

  /* ══ Schema 52 → 53 — „Nachlese F8/M1" (11.08.2026), Zug 1: `vm_gesundheit_
     freiheitsentzug` war das einzige `mehrfachauswahl`-Feld unter den 20 Vollmacht-Ja/Nein-
     Punkten — eine `mehrfachauswahl` kennt „gesetzt"/„nicht gesetzt", nicht „ja"/„nein". Bei
     Unterbringung, Bettgittern und Zwangsmaßnahmen ist genau das der Unterschied zwischen einer
     offenen Frage und einer getroffenen Entscheidung. Vier neue `typ:'auswahl'`-Felder
     (dasselbe Kästchen-Muster ja/nein wie die anderen 19) ersetzen es. Migration additiv: ein
     gewählter Wert wird 'ja'; ein NICHT gewählter Wert bleibt UNGESETZT, nie 'nein' — die
     Auftragsgrenze ausdrücklich: „Ein heute nicht gesetztes Kästchen ist 'offen', nicht 'nein'".
     Das alte Feld wird geleert (Verwaisungsregel U2-ADR-050: der Sachverhalt ist vollständig in
     die vier neuen Felder übergegangen, ein verwaistes Array wäre nur noch Verwirrung). Läuft
     über ALLE `vorsorgevollmacht`-Zeilen (mehrere Vollmachten sind möglich). */
  const _af53 = _eigenerWert(_ALTBESTAND_STUFEN, 'auswahlZuFeldern') || { felder: {} };
  const _vi53 = ziel.sektoren && ziel.sektoren[_instrument.sektorId] && ziel.sektoren[_instrument.sektorId][_instrument.liste];
  if (Array.isArray(_vi53)) {
    for (const _zeile of _vi53) {
      if (!_zeile || !_instrument.typ || _zeile[_instrument.typFeld] !== _instrument.typ) continue;
      const _alt53 = Array.isArray(_zeile[_af53.feld]) ? _zeile[_af53.feld] : null;
      if (!_alt53) continue;
      const _yes53 = 'ja';
      for (const _wert of _alt53) {
        const _neuesFeld = _eigenerWert(_af53.felder, _wert);
        // An answer that the person gave stays; a choice without a field of its own, or against that answer, stands in the note.
        if (_neuesFeld && (_upgradeEmpty(_zeile[_neuesFeld]) || _zeile[_neuesFeld] === _yes53)) _zeile[_neuesFeld] = _yes53;
        else _upgradeKeep(ziel, _kindName(), _wert);
      }
      delete _zeile[_af53.feld];
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 53) ziel.schemaVersion = 53;

  // „Aufenthaltstitel" (11.08.2026): sechs neue, rein additive identitaet-Felder
  // (aufenthaltstitel_art/_nr/_ausgestellt/_gueltig/_behoerde/_aktenzeichen) — kein Alt-Feld,
  // kein Wertumbau (U2-ADR-100 §8: additive Felder brauchen keinen Wertumbau). Der Schema-Bump
  // bringt trotzdem seine Probe mit (U2-ADR-108-Kettenwächter).
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 54) ziel.schemaVersion = 54;

  /* ══ Schema 54 → 55 — „F4 — die siebzehn verbliebenen Katalogfelder" (11.08.2026),
     Zug 1: sechs Freitextfelder werden geschlossene Kataloge. EXAKTER Treffer (case-insensitiv,
     `wert` oder `label`) wird übernommen; alles andere zieht VOLLSTÄNDIG ins `<feldId>_frueher`-
     Rettungsfeld (U2-ADR-050) — kein Parsen von Bürgerfreitext, nur Treffer oder Rettung. Bei
     `mehrfachauswahl` (einkommensart) wird auf Komma gesplittet (dasselbe Muster wie
     `_wertAusText`/gdb_merkmale) und JEDER Teil geprüft; Treffer bleiben im Array, sobald auch nur
     EIN Teil nicht traf, zieht der GESAMTE Ursprungstext zusätzlich ins Rettungsfeld — so bleibt
     die volle Ursprungsformulierung nachprüfbar, auch wenn ein Teil schon automatisch übernommen
     wurde. */
  // Welche Felder es sind, steht im Modul (`kataloge`: Bereiche und Situationen, jeweils mit den Kennungen von damals).
  const _kataloge55 = _eigenerWert(_ALTBESTAND_STUFEN, 'kataloge') || { bereiche: [], situationen: [] };
  for (const { sektorId, feldId } of _kataloge55.bereiche) {
    const sekt = ziel.sektoren && ziel.sektoren[sektorId];
    if (!sekt || typeof sekt !== 'object' || typeof sekt[feldId] !== 'string') continue;
    const def = _feldDefFuerAlt(sektorId, feldId);
    const { wert, frueher } = _formerTextToCatalogue(def, sekt[feldId]);
    /* Strukturell abgesichert, nicht nur durch die heutige Kurzschlußauswertung (18.09.2026,
       Code-Review): ohne `def` (fehlende Definition) ist `wert` zwar heute immer gesetzt (der
       Rohwert selbst, s. _formerTextToCatalogue), aber `def.typ` gälte trotzdem als Bedingung —
       ein späterer Umbau von _formerTextToCatalogue, der dort `undefined` zurückgäbe, risse
       denselben Absturz an dieser einen Stelle lautlos wieder auf. */
    sekt[feldId] = wert !== undefined ? wert : (def && def.typ === 'mehrfachauswahl' ? [] : '');
    if (frueher !== undefined) _upgradeAside(ziel, sekt, feldId, frueher, () => _upgradeLabel(_feldDefFuerAlt, sektorId, feldId));
  }
  for (const { situationId, feldId } of _kataloge55.situationen) {
    const sit = ziel.situationen && ziel.situationen[situationId];
    if (!sit || typeof sit !== 'object' || typeof sit[feldId] !== 'string') continue;
    const def = situationsFeldDefFuer(situationId, feldId);
    const { wert, frueher } = _formerTextToCatalogue(def, sit[feldId]);
    sit[feldId] = wert !== undefined ? wert : '';
    if (frueher !== undefined) _upgradeAside(ziel, sit, feldId, frueher, () => _upgradeLabel(situationsFeldDefFuer, situationId, feldId));
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 55) ziel.schemaVersion = 55;

  /* ══ Schema 55 → 56 — „F4", Zug 2 (11.08.2026): `botschaft` wird ein
     Institutions-Verweis, dasselbe C10-Muster wie `kv_art`/`kfz_versicherung`/`pflegekasse`
     (U2-ADR-116 §7). KEIN Komma-Split (U2-ADR-104) — der ganze Alt-Text wird EIN Name. */
  _upgradeSteps(ziel, 56);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 56) ziel.schemaVersion = 56;

  /* ══ Schema 56 → 57 — „F4", Zug 3 (11.08.2026): fünf Felder trugen zwei
     Sachverhalte gemischt in einem Freitext. Anders als Zug 1 wird HIER NICHT versucht, den
     Alt-Wert zu trennen — „Es wird nicht geraten, welcher Teil welcher ist" (Auftrag). Der
     GESAMTE Alt-Wert zieht ins `_frueher`-Rettungsfeld, alle neuen Felder starten leer.
     `fuehrerschein` (mehrfachauswahl) unterscheidet Alt-Text (String) von Katalogwert (Array)
     schon am Typ — unconditional sicher. `schulabschluss`/`studium`/`pflegegeld` behalten
     denselben Feld-Namen für den Katalogwert (auch ein String!) — OHNE Options-Abgleich würde
     ein bereits gültiger Katalogwert bei jedem erneuten depotNormalisieren()-Lauf (jedes Laden!)
     erneut als „unmigrierter Alt-Text" gelesen und stumm ins Rettungsfeld geräumt. Darum DIESELBE
     Options-Abgleich-Logik wie Zug 1 (_formerTextToCatalogue) — ein Treffer bleibt stehen, kein
     endloses Wieder-Migrieren. */
  _upgradeSteps(ziel, 57, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 57) ziel.schemaVersion = 57;

  /* ══ Schema 57 → 58 — „F4", Zug 4 (11.08.2026): „Name ist Name" — zwei Felder für
     dieselbe Namenswahl werden eins. `heirat_namenswahl` (identitaet) bleibt und wird Katalog
     (Options-Abgleich wie Zug 3, idempotent). `heirat_name` (Situationsblatt hauskauf) entfällt
     — sein Bestandswert zieht in ein EIGENES Rettungsfeld, wird NICHT mit dem von
     heirat_namenswahl zusammengeführt und NICHT nach identitaet.nachname geschrieben. */
  _upgradeSteps(ziel, 58, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 58) ziel.schemaVersion = 58;

  /* ══ Schema 58 → 59 — „M3 Eintrag-Bezug" (Weg B, 11.08.2026): bestehende
     dokument.felder[]-Referenzen auf ein Listenfeld bekommen, WO eindeutig auflösbar, eine
     zeilenId (stabile Zeilen-id, U2-ADR-071-Nachtrag) statt nur sektorId/feldId. Zwei Wege,
     KEIN Raten sonst (Auftragsvorgabe):
       (a) doc.typ trifft den Diskriminanten einer vorsorge_instrumente-Zeile
           (_vorsorgeInstrumentZeileFuerStandardTyp — derselbe Weg wie bei der Neuanlage).
       (b) sonst, wenn die Ziel-Liste HEUTE genau eine Zeile trägt — auch das ist eindeutig,
           der Auftrag erlaubt das ausdrücklich („Feld ohne Liste" vs. „Listenfeld mit genau
           einer Zeile" sind beide migrierbar).
     Alle anderen Fälle (0 oder ≥2 Zeilen, kein Diskriminant-Treffer) bleiben UNVERÄNDERT
     feld-basiert — das Rettungsfeld-Muster (U2-ADR-050): das Dokument bleibt genauso
     auffindbar wie heute, keine Zeile wird geraten. Idempotent: eine Referenz, die schon eine
     zeilenId trägt, wird nicht erneut angefasst — ein zweiter Lauf verändert nichts mehr. */
  const _dok59 = Array.isArray(ziel.dokumente) ? ziel.dokumente : [];
  for (const _d59 of _dok59) {
    if (!_d59 || !Array.isArray(_d59.felder)) continue;
    for (const _ref59 of _d59.felder) {
      if (!_ref59 || typeof _ref59 !== 'object' || _ref59.zeilenId) continue;
      const _liste59 = ziel.sektoren && ziel.sektoren[_ref59.sektorId] && ziel.sektoren[_ref59.sektorId][_ref59.feldId];
      if (!Array.isArray(_liste59)) continue;                     // kein Listenfeld → unverändert
      let _zeile59 = null;
      /* ALTE KENNUNG, NEUER KATALOG (16.09.2026) — diese Stufe läuft vor der Umbenennungsstufe am
         Kettenende: `_ref59` trägt die Kennungen der alten Datei (`vorsorge`/`vorsorge_instrumente`),
         der Katalog kennt nur noch die neuen. Die Rollenfrage fand darum in keinem Produkt etwas, Weg
         (a) griff nie, und eine Referenz auf zwei oder mehr Instrumente blieb ohne Zeile. Übersetzt
         wird NUR für die Rollenfrage, über KENNUNG_MAPPING — dieselbe Bauart wie `_feldDefFuerAlt`
         oben; die Daten selbst bleiben an der alten Kennung, die Zeilen (`typ`, `art`) ebenso.
         Trägt eine Referenz schon die neue Kennung, findet die Tabelle nichts und sie wird
         unverändert gefragt. Rot-Beweis: tests/migration-59-alte-kennung.test.js. */
      const _neu59 = Array.isArray(KENNUNG_MAPPING)
        ? KENNUNG_MAPPING.find((z) => z && !z.istUnterfeld && z.kennungAlt === _ref59.sektorId + '.' + _ref59.feldId)
        : null;
      const [_rolleS59, _rolleF59] = _neu59 ? _neu59.kennungNeu.split('.') : [_ref59.sektorId, _ref59.feldId];
      // PERMANENTER Rest in der Grundlinie dieser Ratsche (Deckel 1, nicht 0,
      // Begründung dort UND hier): diese Zeile prüft, wie der ALTE Bankvollmacht-Code an DIESER
      // Stelle der Kette historisch aussah, bevor die L4-Umbenennung (Stufe 84->85) je lief —
      // sie darf NIE auf den neuen Code umgeschrieben werden, sonst prüfte sie ihr eigenes
      // Ergebnis statt die Migration (20.09.2026).
      if (bereichFeldHatRolle(_rolleS59, _rolleF59, 'instrumenteListe') && _d59.typ) {
        const _art59 = _instrument.dokumentMitArt || {};   // ein Dokument, das als Zeile desselben Typs mit eigener Art steht
        _zeile59 = _art59.typ && _d59.typ === _art59.typ
          ? (_liste59.find(z => z && z[_instrument.typFeld] === _instrument.typ && z[_instrument.artFeld] === _art59.art) || null)
          : (_liste59.find(z => z && _instrument.typFeld && z[_instrument.typFeld] === _d59.typ) || null);
      }
      if (!_zeile59 && _liste59.length === 1 && _liste59[0] && _liste59[0].id) _zeile59 = _liste59[0];
      if (_zeile59 && _zeile59.id) _ref59.zeilenId = _zeile59.id;
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 59) ziel.schemaVersion = 59;

  /* ══ Schema 59 → 60 — „Ausbildung und Betreuerbestellung", Zug 1 (12.08.2026):
     `bildung.ausbildung` trug Beruf, Institution und Jahr in einem Freitextfeld — dieselbe
     Trennung wie bei schulabschluss/studium/pflegegeld (Schema 57), DIESELBE idempotente
     Options-Abgleich-Logik (Schritt `textToChoice`, s. dort): ein bereits gültiger Katalogwert
     bleibt bei jedem erneuten depotNormalisieren()-Lauf stehen, kein endloses Wieder-Migrieren
     (die Idempotenz-Falle aus F4 Zug 3 — ein zweiter Lauf darf einen frisch migrierten
     Katalogwert NICHT wieder als „unmigrierten Alt-Text" lesen und ins Rettungsfeld räumen). */
  _upgradeSteps(ziel, 60, _feldDefFuerAlt);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 60) ziel.schemaVersion = 60;

  /* ══ Schema 60 → 61 — „Ausdrücklich keine" (12.08.2026), Zug 4: neuer, rein
     additiver Namensraum `data.ausdruecklichKeine`. Legt NUR den leeren Namensraum an — setzt
     NIE einen Feld-Eintrag. Keine der fünf bislang leeren IPS-Pflichtbereiche
     (allergien/medikamente/krankheiten/voroperationen/implantate) wird zu „ausdrücklich keine"
     migriert; Leere bleibt Leere = „noch nicht beantwortet". Eine Migration, die aus Leere eine
     Aussage macht, wäre der schlimmstmögliche Ausgang dieses Auftrags (Auftrag Zug 4) — dieser
     Block ist die ausdrückliche Belege dafür, nicht nur implizit richtiges Verhalten. */
  if (!ziel.ausdruecklichKeine || typeof ziel.ausdruecklichKeine !== 'object') ziel.ausdruecklichKeine = {};
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 61) ziel.schemaVersion = 61;

  /* ══ Schema 61 → 62 — „Die Ereignis-Achse" (13.08.2026), Zug 1: neues, rein
     additives Feld `ereignisAnlaesse` an data.dokumente[]-Einträgen (EREIGNIS_ACHSE_FELDER,
     ereignisMarkieren/dokumentEreignisSchliessen). Dieser Block setzt es NIRGENDS — keinem
     Bestandsdokument wird ein Ereignis-Anlass rückwirkend zugewiesen; das wäre erfunden (ein
     Familienstandswechsel/Todesfall/Betreuungsbeginn, den es nie gab). Derselbe Grundsatz wie
     bei „Ausdrücklich keine" (60→61, direkt oberhalb): additiv heißt additiv, Leere bleibt
     Leere. Diese Zeilen sind die ausdrückliche Belege dafür — kein Bestandsdokument bekommt
     hier ein `ereignisAnlaesse`-Array angehängt (bleibt schlicht `undefined`, wie jedes neue
     optionale Feld an einem alten Datensatz). Rot-Beweis: tests/ereignis-achse-zug1.test.js. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 62) ziel.schemaVersion = 62;

  /* ══ Schema 62 → 63 — „Die Rentenversicherungsnummer wird aufgelöst" (14.08.2026):
     finanzen.dt_rentenversicherungsnr und sozialversicherung.rentenversicherungsnummer waren zwei
     Felder für denselben Sachverhalt (beide auf social_insurance_number gemappt, in zwei
     verschiedenen VCs). sozialversicherung.rentenversicherungsnummer bleibt das einzige Feld;
     finanzen zeigt es fortan als Cross-Sektor-Lese-Sicht (CROSS_SEKTOR_FELDER, s. dort). Nur
     finanzen befüllt: der Wert wandert nach sozialversicherung. Beide befüllt, gleicher Wert
     (Leerzeichen-/Groß-Klein-normalisiert): sozialversicherung behält ihren eigenen Wert, kein
     Rettungsfeld. Beide befüllt, VERSCHIEDENER Wert: sozialversicherung behält ihren Wert (die
     Bürgerin sieht ihn dort unverändert weiter), der abweichende finanzen-Wert wird NICHT
     stillschweigend verworfen, sondern geht in die Notiz der Person
     (Verwaisungs-Regel, U2-ADR-050) — Rot-Beweis: tests/rv-nummer-vereinheitlichung.test.js. */
  _upgradeSteps(ziel, 63);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 63) ziel.schemaVersion = 63;

  /* ══ Schema 63 → 64 — EINE Stufe für ZWEI Umbauten, und das ist der Grund für ihren Schnitt.
     Auftrag „Die Bereichsliste wird ein andockbares Register" (Zug 3) plus der Nachtrag
     „M1-generisch wird mitgebaut" (17.08.2026). Getrennt geschnitten wären es zwei Stufen und
     29 Stellen; gemeinsam ist es EINE Stufe und 15 (A286 §2e/§2f). Und die Stufe ist der
     eigentliche Gegenstand: jede bleibt dauerhaft in der Kette JEDES Bürgerdepots und ist auf
     Dauer eine Zusicherung, die gehalten werden muss.

     ── TEIL A · Bereichsdaten überleben ihren Bereich (U2-ADR-050, Rettungsfeld-Muster) ──
     Die Nutzlast ist nach Bereichs-ID geschlüsselt (`data.sektoren[<id>]`). Sobald die
     Bereichsliste austauschbar wird, kann ein Schlüssel auftauchen, den die laufende Liste
     nicht kennt — weil ein Bereichsmodul wegfällt, widerrufen wird oder abläuft.

     DIE ZUSICHERUNG LAUTET: UMZUG, KEINE LÖSCHUNG. Unbekannte Bereichsdaten wandern nach
     `data.bereicheVerwaist[<id>]` und bleiben dort vollständig liegen. Kommt der Bereich
     zurück, wandern sie zurück — und zwar OHNE vorhandene Werte zu überschreiben, denn in der
     Zwischenzeit kann die Bürgerin dort etwas eingetragen haben.

     WARUM DAS NICHT NUR EINE STUFE, SONDERN EIN LAUF BEI JEDEM ÖFFNEN IST: eine Migrationsstufe
     läuft einmal gegen den Stand von heute. Der Fall, den sie abfangen soll, entsteht aber
     SPÄTER — wenn ein Modul verschwindet. Eine Stufe allein wäre eine Zusicherung, die genau
     dann nicht greift, wenn sie gebraucht wird. Die Stufe legt darum den Slot an; die Rettung
     selbst steht unten in `_bereicheVerwaisteRetten` und läuft bei jedem Laden.

     ── TEIL B · M1 generisch: Gültigkeit als Eigenschaft JEDER Felddefinition ──
     Bis dahin wussten die eingebauten Ablauf-Felder einzeln, von wann bis wann sie gelten —
     jedes für sich gebaut (A138/A148/A151). Ein angedocktes Feld konnte es nie, und genau das
     ist der Zweck.

     DIE ZAHL 19 STAND HIER UND WAR NIE RICHTIG (A329, berichtigt am 19.08.2026). Gemessen
     waren es 15; nach A320 (zwei tote Listen-Marken gefallen) 13, nach dem Umzug aus M1 Zug 5
     sind es 14. Sie beschrieb damit keinen Stand, den es je gab. Statt eine falsche Zahl durch
     eine zu ersetzen, die beim nächsten Feld wieder falsch ist, steht hier gar keine mehr:
     die geltende Zahl misst `tests/feld-marke-laeuft-ab.test.js` am Baum, und sie ist dort
     mit ihrer Rechenkette begründet. Eine Zahl im Kommentar hat keinen Wächter — genau darum
     ist sie zwei Umbauten lang unbemerkt falsch geblieben.

     GEBAUT WIRD DIE MARKE, NICHT DIE ÜBERFÜHRUNG. Die Gültigkeit sitzt neben der Nutzlast in
     `data.feldGueltigkeit[<sektorId>][<feldId>] = { von, bis }`; ein Bestandsdepot hat dort
     schlicht nichts, und ein Feld ohne Eintrag verhält sich exakt wie heute. Die bestehenden
     Datumsfelder werden VON DIESER STUFE NICHT umgeschrieben — das fasst Bürgerdaten an und
     war eine eigene Produktentscheidung. Sie ist am 18.08.2026 gefallen und liegt als
     Stufe 64 → 65 dahinter (U2-ADR-148).

     WARUM EIN EIGENER NAMENSRAUM UND KEIN FELD IM SEKTOR-OBJEKT: `data.sektoren[<id>]` hält
     Werte flach nach `feldId`. Ein Zusatzschlüssel dort — etwa `<feldId>__gueltigBis` — wäre
     ein zweiter Wert-Slot im selben Raum und liefe jedem Export, jedem Mapping und jedem
     Vollständigkeits-Zähler als echtes Feld über den Weg. Der eigene Namensraum ist dieselbe
     Bauart wie `urheberschaft` (M2) und aus demselben Grund billig: Abwesenheit liest korrekt
     als „keine Gültigkeit angegeben".

     Rot-Belege: tests/bereiche-verwaist-und-gueltigkeit.test.js */
  if (!ziel.bereicheVerwaist || typeof ziel.bereicheVerwaist !== 'object' || Array.isArray(ziel.bereicheVerwaist)) {
    ziel.bereicheVerwaist = {};
  }
  // U2-ADR-187 (01.09.2026) — Existenz-Zusicherung wie oben, keine Migration des Inhalts: ein
  // Bestandsdepot hat hier schlicht nichts, `_sektorIndexNeuBauen`/`_bereicheVerwaisteRetten`
  // füllen laufend nach.
  if (!ziel.bereichsIdentitaeten || typeof ziel.bereichsIdentitaeten !== 'object' || Array.isArray(ziel.bereichsIdentitaeten)) {
    ziel.bereichsIdentitaeten = {};
  }
  if (!ziel.bereicheVerwaistIdentitaet || typeof ziel.bereicheVerwaistIdentitaet !== 'object' || Array.isArray(ziel.bereicheVerwaistIdentitaet)) {
    ziel.bereicheVerwaistIdentitaet = {};
  }
  if (!ziel.feldGueltigkeit || typeof ziel.feldGueltigkeit !== 'object' || Array.isArray(ziel.feldGueltigkeit)) {
    ziel.feldGueltigkeit = {};
  }
  if (!Array.isArray(ziel.feldDefinitionenVerwaist)) ziel.feldDefinitionenVerwaist = [];
  _proIdentitaetUebernehmen(ziel);   // VOR der Rettung: sonst parkt sie pro-identitaet erst als verwaist
  _bereicheVerwaisteRetten(ziel, _upgradeKeep);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 64) ziel.schemaVersion = 64;

  /* ══ Schema 64 → 65 — M1 Zug 5 / Zug 2 (18.08.2026): DER UMZUG ══════════════════════════
     Vierzehn Ablauf-Felder ziehen von `data.sektoren[<bereich>][<feld>]` nach
     `data.feldGueltigkeit[<bereich>][<feld>].bis`. 63→64 hat den Slot angelegt und
     ausdrücklich KEINEN Bestandswert angefasst (U2-ADR-144 §4); diese Stufe holt das nach,
     nachdem am 18.08.2026 als Produktentscheidung festgelegt wurde, dass die vierzehn umziehen.

     DAS KRITERIUM IST DIE MARKE, NICHT EINE LISTE VON FELD-IDS. Eine Liste hier wäre die
     Nachpflege-Stelle, an der die Erkennungstabelle sieben Tage hinterherlief (U2-ADR-144 §2)
     — und sie wüsste nichts von einem angedockten Feld, das die Marke mitbringt.

     DIE KONFLIKTREGEL, entschieden: Trägt ein Feld gleichzeitig einen Bereichswert UND einen
     abweichenden Eintrag in `feldGueltigkeit`, gewinnt der Eintrag am ZIELORT — er liegt
     bereits im Zielformat. Der Bereichswert geht ins Rettungsfeld
     (`feldGueltigkeitGerettet`, U2-ADR-050). **`von` wird nicht angefasst**, auch wenn `bis`
     überschrieben würde. Keine Mechanik über das Rettungsfeld hinaus.

     DER NAMENSRAUM IST WEITER ALS VIERZEHN (A317): `depotNormalisieren` filtert die inneren
     Schlüssel von `feldGueltigkeit` nicht, eine geladene Datei kann also Schlüssel mitbringen,
     die der heutige Katalog nicht kennt. Diese Stufe fasst AUSSCHLIESSLICH `[bereich][feld]`
     der markierten Felder an — sie überschreibt nichts Fremdes und verwirft nichts.

     EIN UNLESBARER ALT-WERT WIRD GERETTET, NICHT VERFORMT. `feldGueltigkeitLesen` nimmt nur
     ISO-Daten; ein Bestandswert, der keines ist (Freitext aus einer alten Fassung), würde am
     Zielort unsichtbar. Er geht darum ebenfalls ins Rettungsfeld — sichtbar bleibt er dadurch
     nicht, aber verloren ist er auch nicht.

     IDEMPOTENT: Der Bereichsschlüssel wird nach dem Umzug entfernt; ein zweiter Lauf findet
     nichts mehr vor.

     Rot-Belege in der Suite. */
  if (!ziel.feldGueltigkeitGerettet || typeof ziel.feldGueltigkeitGerettet !== 'object'
      || Array.isArray(ziel.feldGueltigkeitGerettet)) {
    ziel.feldGueltigkeitGerettet = {};
  }
  /* "Englisch vor v1" (14.09.2026): diese Stufe steht VOR der Schema-80→81-Kennungs-Umschreibung —
     `ziel.sektoren` traegt an dieser Stelle der Kette darum noch die ALTEN deutschen Bereichs-/
     Feld-Ids (dieselbe Konvention wie `_feldDefFuerAlt` oben: der Katalog-Lookup (hier: welches
     Feld traegt die Marke `laeuftAb`) nutzt den LAUFENDEN, englischen Katalog — die DATEN-Adresse
     bleibt an der historischen Kennung). Ohne diese Übersetzung schlug `ziel.sektoren[_s65.id]`
     mit dem heutigen (englischen) Bereichs-Id fehl, fuer praktisch jeden umbenannten Sektor —
     ein stiller No-op, gefunden am 14.09.2026. */
  const _alt65Fuer = (sektorIdNeu, feldIdNeu) => {
    const eintrag = Array.isArray(KENNUNG_MAPPING)
      ? KENNUNG_MAPPING.find((z) => z && z.kennungNeu === sektorIdNeu + '.' + feldIdNeu)
      : null;
    if (!eintrag) return { sektorId: sektorIdNeu, feldId: feldIdNeu };
    return { sektorId: eintrag.bereichAlt, feldId: eintrag.kennungAlt.slice(eintrag.bereichAlt.length + 1) };
  };
  if (ziel.sektoren && typeof ziel.sektoren === 'object') {
    for (const _s65 of bereicheAlle()) {
      for (const _sek65 of (_s65.sektionen || [])) {
        for (const _f65 of (_sek65.felder || [])) {
          if (!feldMarkenPruefen(_f65.marken).marken.includes('laeuftAb')) continue;
          /* Die Stufe ist ungegatet und läuft bei jedem Laden — nach Stufe 81 steht ein flacher
             Wert an der NEUEN Adresse (Import, Rundlauf). Beide Adressen werden geräumt. */
          const _alt81 = _alt65Fuer(_s65.id, _f65.id);
          const _orte65 = [_alt81];
          if (_alt81.sektorId !== _s65.id || _alt81.feldId !== _f65.id) _orte65.push({ sektorId: _s65.id, feldId: _f65.id });
          for (const _ort65 of _orte65) {
          const _sd65 = ziel.sektoren[_ort65.sektorId];
          if (!_sd65 || typeof _sd65 !== 'object') continue;
          if (!Object.prototype.hasOwnProperty.call(_sd65, _ort65.feldId)) continue;
          const _alt65 = _sd65[_ort65.feldId];
          const _iso65 = (typeof _alt65 === 'string' && _erParseIso(_alt65) != null) ? _alt65.slice(0, 10) : null;
          /* IMPORT-DATUM: a file from before this stage goes the way it always went. In a later one a text stands here because feldRohwertSetzen put it
             here; without an end beside it, it is what the field shows and stays. */
          const _end65 = ((ziel.feldGueltigkeit || {})[_s65.id] || {})[_f65.id];
          if (ziel.schemaVersion >= 65 && !_isCalendarDay(_alt65) && typeof _alt65 === 'string' && _alt65.trim() && !(_end65 && _end65.bis)
              && (!(ziel.schemaVersion >= 81) || (_ort65.sektorId === _s65.id && _ort65.feldId === _f65.id))) continue;
          delete _sd65[_ort65.feldId];                 // der alte Platz wird geräumt, immer
          if (_alt65 == null || _alt65 === '') continue;
          const _retten65 = () => {
            if (!ziel.feldGueltigkeitGerettet[_s65.id]) ziel.feldGueltigkeitGerettet[_s65.id] = {};
            ziel.feldGueltigkeitGerettet[_s65.id][_f65.id] = _alt65;
          };
          if (_iso65 == null) { _retten65(); continue; }
          if (!ziel.feldGueltigkeit || typeof ziel.feldGueltigkeit !== 'object') ziel.feldGueltigkeit = {};
          const _pro65 = ziel.feldGueltigkeit[_s65.id];
          const _da65 = _pro65 && _pro65[_f65.id];
          if (_da65 && typeof _da65 === 'object' && _da65.bis) {
            if (_da65.bis !== _iso65) _retten65();      // der Zielort gewinnt, `von` bleibt unberührt
            continue;
          }
          if (!_pro65) ziel.feldGueltigkeit[_s65.id] = {};
          const _e65 = ziel.feldGueltigkeit[_s65.id][_f65.id];
          const _neu65 = {};
          if (_e65 && typeof _e65 === 'object' && _e65.von) _neu65.von = _e65.von;
          _neu65.bis = _iso65;
          ziel.feldGueltigkeit[_s65.id][_f65.id] = _neu65;
          }
        }
      }
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 65) ziel.schemaVersion = 65;

  /* ══ Schema 66 — der Zertifikat-Slot (A337/A345, 19.08.2026) ═══════════════════════
     ENTSCHIEDEN AM 19.08.2026: der signierte Beleg reist im Depot mit, damit ein
     Empfänger ihn nachprüfen kann. Bis dahin legte `importierteVorlagen[]` nur das
     ERGEBNIS einer Prüfung ab — die Lese-App hatte nichts zu prüfen.

     DIESE STUFE ERFINDET KEINEN BELEG. Bestandseinträge stammen aus einer Zeit, in
     der er nicht aufgehoben wurde; ein nachträglich zusammengesetzter wäre eine
     Fälschung. Sie tragen `beleg: null` — und zwar AUSDRÜCKLICH, nicht als fehlendes
     Feld: „kein Beleg vorhanden" ist eine Aussage, „Feld nicht da" ist keine.

     DER NAMENSRAUM IST WEITER ALS DER KATALOG (A317): `depotNormalisieren` filtert
     die inneren Schlüssel nicht. Diese Stufe fasst je Eintrag AUSSCHLIESSLICH den
     Schlüssel `beleg` an und lässt alles andere unberührt.

     IDEMPOTENT: ein Eintrag, der `beleg` bereits trägt (auch `null`), wird nicht
     angefasst — ein zweiter Lauf überschreibt keinen echten Beleg mit `null`.

     EINE STUFE, NICHT ZWEI: sie fährt gemeinsam mit dem Zerfall in Feld-Einheiten.
     Ein neuer Schlüssel ist eine Migrationsstufe; wäre der Beleg nachgereicht worden,
     bliebe sie für immer als zweite in der Kette jedes Depots.

     Rot-Belege in der Suite. */
  if (Array.isArray(ziel.importierteVorlagen)) {
    for (const _v66 of ziel.importierteVorlagen) {
      if (!_v66 || typeof _v66 !== 'object') continue;
      if (Object.prototype.hasOwnProperty.call(_v66, 'beleg')) continue;   // idempotent
      _v66.beleg = null;
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 66) ziel.schemaVersion = 66;
  /* ══ STUFE 66 → 67 — DIE EINE MIGRATIONSSTUFE DER KETTE (Auftrag 2, 20.08.2026) ══════════
     Vier Änderungen ändern gespeicherte Dateien. Sie gehen ZUSAMMEN, nicht in vier Stufen:
     vier Stufen wären vier Rückweg-Proben am Bestandsdepot, und die Depot-Datei liegt allein
     beim Bürger — ein Verlust dort ist endgültig.

     a) Der Schlüssel für behaltene Zusammenstellungen (Auftrag 4 füllt ihn, angelegt wird er
        HIER — sonst wäre er eine zweite Stufe).
     b) Das Übergabe-Protokoll bekommt versionierte Format-Kennungen (F2): `export:json` wird
        `export:json@1`. Unbekannte Wege bleiben unverändert — ein Protokoll-Eintrag wird nie
        verworfen, nur weil sein Format heute nicht mehr im Register steht.
     c) Die Vertretungsgrundlage im Klartext-Eintrag eines Sub-Depots (vor dem 20.08.2026) bleibt
        UNVERÄNDERT stehen — die Stufe setzt nichts um, merkt nichts vor und löscht nichts. Solche
        Einträge gab es nur in internen Testfassungen (vor dem 20.08.2026 wurde keine Fassung
        ausgeliefert); `subDepotVertrauenOeffnen` öffnet ein solches Sub-Depot nicht, sondern
        meldet `sub-vor-stufe-67` (SUB-SONDERLOCKEN S11, Entscheidung 06.10.2026 mit Wort der
        Gegenlesung; vorher ein händischer Umzug mit Vormerkung, der einzige Sonderweg dieser Art).
     d) Die Kennungsform (Zug 1) schreibt NICHTS um. Gemessen vor dem Bau: kein eingelassenes
        Modul kann heute ein Feld erfinden, also existiert kein gespeicherter Feld-Bezeichner
        in der alten Form. Das gehört hier vermerkt, damit später niemand eine fehlende
        Umschreibung für ein Versehen hält.

     Rot-Belege in der Suite. */
  if (!Array.isArray(ziel.zusammenstellungen)) ziel.zusammenstellungen = [];
  if (Array.isArray(ziel.uebergabeProtokoll)) {
    for (const _u67 of ziel.uebergabeProtokoll) {
      if (!_u67 || typeof _u67 !== 'object') continue;
      if (typeof _u67.herkunft !== 'string' || !_u67.herkunft.startsWith('export:')) continue;
      const _weg67 = _u67.herkunft.slice('export:'.length);
      if (_weg67.indexOf('@') >= 0) continue;                       // idempotent
      const _def67 = (typeof formatKennungAufloesen === 'function') ? formatKennungAufloesen(_weg67) : null;
      if (_def67) _u67.herkunft = 'export:' + formatKennung(_def67);
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 67) ziel.schemaVersion = 67;
  /* ══ STUFE 67 → 68 — DER ORT FÜR ANFRAGEN (Kette, Auftrag 7, Zug 6 — 20.08.2026) ═════════
     Auftrag 4 hat den Bereich „Wer hat Sie gefragt" gebaut und AUSDRÜCKLICH keinen Schlüssel
     angelegt; die Entscheidung, ob eine Anfrage überhaupt behalten werden muss, war diesem
     Auftrag zugewiesen. Sie ist gefallen: JA. Die drei Zustände sind Aussagen über die Zeit —
     „beantwortet" ist eine Aussage über etwas Vergangenes, und was beim Schliessen der
     Anwendung verschwindet, kann nie beantwortet gewesen sein.

     EINE STUFE FÜR AUFTRAG 7 UND 8, wie die Übergabe es verlangt: Auftrag 8 (der Rückweg)
     schreibt in EINTRÄGE dieses Arrays (der Vermerk, dass und wann geantwortet wurde), nicht
     in einen weiteren Depot-Schlüssel. Er braucht darum keine zweite Stufe.

     SIE SCHREIBT NICHTS UM und legt nur den Schlüssel an — es gibt keinen Bestand, den sie
     umformen könnte: vor dieser Stufe konnte keine Anfrage im Depot landen.

     Rot-Belege in der Suite. */
  if (!Array.isArray(ziel.anfragen)) ziel.anfragen = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 68) ziel.schemaVersion = 68;

  /* ══ STUFE 68 → 69 — DER SLOT FÜR ANGEDOCKTE BEREICHE (A389, Zug 2 — 20.08.2026) ═══════
     Das fünfte Einlass-Register braucht seinen Platz im Depot, wie `anfragen` ihn in 67→68
     bekam und `formatModule` seinerzeit. Mehr tut diese Stufe nicht.

     SIE SCHREIBT NICHTS UM, UND DAS IST HIER EINE AUSSAGE, KEINE BEQUEMLICHKEIT. Der Fall,
     um den es geht — Schlüssel in `data.sektoren[<id>]`, die die laufende Bereichsliste
     nicht kennt —, hat seine Stufe bereits: 63→64 (U2-ADR-144, Rettungsfeld-Muster
     U2-ADR-050). Sie legte `bereicheVerwaist`/`feldDefinitionenVerwaist` an, und die
     Rettung selbst läuft seither bei JEDEM Öffnen (`_bereicheVerwaisteRetten`), weil der
     Fall später entsteht als jede Stufe. **Eine zweite Stufe für dieselbe Zusicherung wäre
     genau die zweite Migration, die die Regel „eine Stufe, nicht zwei" verbietet** — und
     sie hätte nichts zu tun, was 63→64 nicht schon tut.

     WAS DIESE STUFE ÄNDERT, ist die Richtung, in der die Rettung wirkt: Ab jetzt kann ein
     Bereich ZURÜCKKOMMEN, weil ein Bündel ihn mitbringt. Der Rückweg war seit 63→64 gebaut
     und konnte bis heute nie eintreten.

     Rot-Belege in der Suite. */
  if (!Array.isArray(ziel.bereichsModule)) ziel.bereichsModule = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 69) ziel.schemaVersion = 69;

  /* ══ STUFE 69 → 70 — DIE LESER-KENNUNG WIRD VERSIONIERT (F1, 20.08.2026) ═══════════════
     Die Auflage aus U2-ADR-151 wird mit dem dritten und vierten Leser fällig: `json` und
     `vcard-erste` heissen ab jetzt `json@1` und `vcard-erste@1`. Diese Stufe zieht die
     gespeicherten Module nach.

     SIE IST HEUTE LEER, UND GENAU DARUM LÄUFT SIE JETZT. Gemessen: kein Modul ist
     ausgeliefert, `formatModule` ist in jedem Bestandsdepot ein leeres Array. Nach dem ersten
     ausgelieferten Modul trägt dieselbe Stufe echte Bürgerdaten um — dieselbe Überlegung, die
     bei der Bereichsschicht die Entscheidung getragen hat.

     SIE SCHREIBT NUR UM, WAS SIE AUFLÖSEN KANN. Eine unbekannte Kennung bleibt unverändert
     stehen: ein Modul, dessen Leser diese Anwendung nicht kennt, ist ein Befund für den
     Einlassweg und kein Anlass, den gespeicherten Wert zu überschreiben. Idempotent — die
     zweite Fahrt findet nur noch versionierte Kennungen und lässt sie in Ruhe.

     Rot-Belege: tests/leser-kennung-versioniert.test.js */
  if (Array.isArray(ziel.formatModule)) {
    for (const _m70 of ziel.formatModule) {
      if (!_m70 || typeof _m70 !== 'object') continue;
      /* Schutz-Wagen S6 (05.10.2026): ein signiertes Modul wird nie umgeschrieben — die Ladeprüfung vergleicht die signierten Bytes,
         wie sie signiert sind. Der Leser kennt die alte Kennung als feste frühere Kennung (FORMAT_LESER, fruehereKennungen). */
      if (_m70.beleg) continue;
      if (typeof _m70.leser !== 'string' || !_m70.leser) continue;
      if (typeof leserKennungHeute !== 'function') continue;
      const heute = leserKennungHeute(_m70.leser);
      if (heute && heute !== _m70.leser) _m70.leser = heute;
    }
  }
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 70) ziel.schemaVersion = 70;

  /* Schema 70 -> 71 (U2-ADR-156, 21.08.2026): `data.empfaengerkreise[]` — je Eintrag EIN
     Empfänger mit seinen Bausteinen. Rein additiv: ein Bestandsdepot bekommt eine leere
     Liste, und eine leere Liste heisst genau das, was sie sagt — es ist noch kein Kreis
     eingerichtet. Kein Wert wird umgeschrieben, keiner gelesen.

     WARUM ÜBERHAUPT EINE STUFE, wo ein Default in `depotNormalisieren` gereicht hätte: Der
     Schlüssel trägt künftig, WER etwas bekommt. Eine Stufe macht im Depot sichtbar, ab wann
     die Liste geführt wird — ein stillschweigend aufgetauchter Schlüssel liesse offen, ob
     „leer" nie eingerichtet oder verloren bedeutet. Genau die Frage, die bei
     `angehoerigenCache` einmal offen war.

     Rot-Belege in der Suite. */
  if (!Array.isArray(ziel.empfaengerkreise)) ziel.empfaengerkreise = [];
  // WIDERSPRUCH-SELBSTWEG (07.11.2026): immer da, auch leer — s. leeresDepot. Additiv, ohne Schema-Stufe.
  if (!Array.isArray(ziel.eigeneWidersprueche)) ziel.eigeneWidersprueche = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 71) ziel.schemaVersion = 71;

  /* Schema 71 -> 72 (U2-ADR-157, 21.08.2026): `data.blattFelder` — was die Bürgerin selbst
     auf ein Angehörigen-Blatt gehoben hat. Rein additiv; eine leere Tafel heisst genau das,
     was sie sagt: sie hat noch nichts dazugenommen.

     WARUM EIN EIGENER SCHLÜSSEL und nicht eine Marke an der Definition: die Definition
     gehört dem MODUL, das Heben der BÜRGERIN. Stünde beides an derselben Stelle, überschriebe
     die nächste Lieferung des Anbieters ihre Entscheidung — und genau das darf hier nicht
     passieren.

     Rot-Belege: tests/blatt-vorschlag-und-heben.test.js */
  if (!ziel.blattFelder || typeof ziel.blattFelder !== 'object') ziel.blattFelder = {};
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 72) ziel.schemaVersion = 72;

  /* Schema 72 -> 73 (F5 Zug 2, 21.08.2026): `data.angehoerigenCache` wird GETILGT.

     WARUM EINE STUFE UND NICHT NUR EIN WEGLASSEN IM GRUNDGERÜST: gemessen am 21.08. — Stufe 1
     jener Messung entfernte das Feld aus `leeresDepot()`, und die Suite meldete genau EINEN
     Roten: „ein gefülltes Depot kommt Feld für Feld zurück" sah `angehoerigenCache: null` als
     DAZUGEKOMMEN. Die 26→27-Stufe legte es sofort wieder an. Ohne eine tilgende Stufe trügen
     Bestandsdepots die Abschrift weiter — ein Chiffrat, das niemand mehr öffnen kann, und das
     bei jedem Speichern mitreist.

     ES IST EIN ECHTES LÖSCHEN, und das ist hier richtig: der Wert ist ein Schnappschuss, der
     mit einem Passwort verschlüsselt ist, für das es keinen Eingang mehr gibt. Ihn zu behalten
     hiesse, Bürgerdaten in einer Form aufzubewahren, die niemand mehr lesen kann. Der ZUSCHNITT
     bleibt erhalten (`angehoerigenCacheModell`), die Daten selbst standen ohnehin im Depot —
     die Abschrift war eine Kopie, kein Original. Kein Feld der Bürgerin geht verloren.

     Rot-Belege: tests/f5-zug2-abschrift-entfaellt.test.js */
  if (typeof ziel.angehoerigenCache !== 'undefined') delete ziel.angehoerigenCache;
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 73) ziel.schemaVersion = 73;

  /* Schema 73 -> 74 — DER GEMEINSAME BUMP AM ENDE DES SCHNITTS (Laufzettel „Der Schnitt"/
     „Nacht 22./23.08.2026", A492: eine Migrationsstufe trägt alle sechs Glieder).

     KEINE EIGENE REFORMIERUNG HIER: alle sechs Glieder liefen als UNBEDINGTE, additive
     Funktionen ohne eigenes `schemaVersion`-Gate — `_korb1MehrwertigMigrieren` (Glied 3), die
     Rechtsraum-Erweiterung des Textsatz-Schlüssels (Glied 4, additiv über `data.rechtsraum`),
     die Objekt-Form von `bereiche` (Glied 5, nur die AUTOREN-Form eines Moduls) und die
     Sprachvarianten an `feldDefinitionen[].label` (Glied 6, additiv über `def.beschriftungen`)
     ändern keinen Bestandswert, der eine Migration bräuchte, um weiter zu funktionieren — ein
     Depot aus Schema 73 verhält sich nach dieser Zeile zeichengleich wie vorher, nur die
     Zahl steigt. Dieser Bump markiert allein: „ein Kern, der alle sechs Glieder trägt, hat
     dieses Depot zuletzt gelesen." Gültigkeitsbeginn (Glied 1) und die Bereichsschicht
     (Glied 2, A286) liefen ebenso additiv/unbedingt — keines der sechs Glieder verlangte für
     sich eine eigene Stufe. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 74) ziel.schemaVersion = 74;

  /* Schema 74 -> 75 (Auftrag „Die Feld-Remarkierung", 23.08.2026) — `finanzen.bav_rentenbeginn`
     wechselt die Marke von `laeuftAb` auf `giltAb` (der Wert war nie ein Ablauf, sondern immer
     ein Beginn — s. Kommentar am Feld). BEIDE Marken schreiben den Rohwert NICHT in den Sektor,
     sondern nach `data.feldGueltigkeit[sektorId][feldId]` — `laeuftAb` nach `.bis`, `giltAb` nach
     `.von` (U2-ADR-144/A445). Ein Bestandsdepot, das dieses Feld je befüllt hat, trägt seinen
     Wert darum unter `.bis` — ohne diese Stufe würde er beim nächsten Lesen (das jetzt `.von`
     erwartet) unsichtbar, nicht weil er gelöscht wäre, sondern weil am falschen Schlüssel
     gesucht würde. GEMESSEN, nicht vermutet: `feldRohwert`/`feldRohwertSetzen` sind die EINZIGEN
     Lese-/Schreibstellen für ein `laeuftAb`/`giltAb`-Feld (Kommentar an `sektorFeldSetzen`); ein
     Wert, der unter `.bis` liegt, existiert für den `giltAb`-Lesepfad schlicht nicht. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 75) {
    _upgradeSteps(ziel, 75);
    ziel.schemaVersion = 75;
  }

  /* Schema 75 -> 76 (U2-ADR-246, 04.09.2026): `data.situationsModule[]` und
     `data.situationFeldDefinitionen[]` — angedockte Situationen und ihre eigenen Feld-
     Definitionen (das achte Einlass-Register, wörtlicher Spiegel von `bereichsModule`/
     `feldDefinitionen`, Stufe 68→69 oben). Additiv & rückwärts-tolerant wie dort: ein
     Alt-Depot erhält zwei leere Listen, nichts geht verloren.

     Rot-Belege: tests/situations-modul-andockbar.test.js */
  if (!Array.isArray(ziel.situationsModule)) ziel.situationsModule = [];
  if (!Array.isArray(ziel.situationFeldDefinitionen)) ziel.situationFeldDefinitionen = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 76) ziel.schemaVersion = 76;

  /* Schema 76 -> 77 (U2-ADR-250, 04.09.2026): `data.wizardsModule[]` — angedockte Assistenten
     (das neunte Einlass-Register, wörtlicher Spiegel von `situationsModule`, Stufe 75→76 oben).
     Additiv & rückwärts-tolerant wie dort: ein Alt-Depot erhält eine leere Liste, nichts geht
     verloren. Kein zweiter Slot (kein Analog zu `situationFeldDefinitionen`) — ein
     Assistenten-Schritt trägt sein Feld immer inline, keine externe Vorlagen-Übersetzung nötig
     (s. Kopfkommentar bei `wizardsModulPruefen`).

     Rot-Belege: tests/wizards-modul-andockbar.test.js */
  if (!Array.isArray(ziel.wizardsModule)) ziel.wizardsModule = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 77) ziel.schemaVersion = 77;

  /* Schema 77 -> 78 (U2-ADR-251, 04.09.2026): `data.ereignisAchseModule[]` — angedockte
     Ereignis-Achse-Einträge (das zehnte Einlass-Register, wörtlicher Spiegel von
     `wizardsModule`, Stufe 76→77 oben). Additiv & rückwärts-tolerant wie dort: ein Alt-Depot
     erhält eine leere Liste, nichts geht verloren. Kein zweiter Slot — ein Eintrag trägt nie
     externen Vorlagen-Inhalt, dieselbe Charakteristik wie bei Assistenten.

     Rot-Belege: tests/ereignis-achse-modul-andockbar.test.js */
  if (!Array.isArray(ziel.ereignisAchseModule)) ziel.ereignisAchseModule = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 78) ziel.schemaVersion = 78;

  /* Schema 78 -> 79 (U2-ADR-288, 05.09.2026): der Erbschein-Vorbereitungsauszug erreichte seit
     dem Siebtes-Register-Umbau (27.08.2026) kein reales Depot mehr — der Docking-Mechanismus war
     bewiesen, der Weg dorthin fehlte (s. `_erbscheinVorbereitungAbWerkEinlassen`). Diese Stufe
     schließt ihn RÜCKWIRKEND, für jedes bestehende Depot, nicht nur für neu angelegte (die
     bekommen ihn bereits über `depotAnlegen()`).
     ANDERS ALS JEDE ANDERE STUFE HIER bewusst NUR EINMAL, gebunden an den Versionssprung selbst,
     nicht bei jedem Laden: dies fügt keine strukturelle Grundform hinzu (wie `wizardsModule = []`
     oben, die für immer sicher wiederholbar ist), sondern konkreten INHALT — eine Bürgerin, die
     das Modul nach dieser einen Nachlieferung selbst entfernt, muss das auch bleiben dürfen. Der
     Versionssprung selbst ist die Einmaligkeits-Schranke: ein Depot, das die Stufe schon einmal
     durchlaufen hat, steht bereits auf Schema 79 und durchläuft den Rumpf nie wieder — unabhängig
     davon, was danach mit `logikModule` geschieht.

     Rot-Belege: tests/erbschein-ab-werk-einlass.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 79) {
    // Schema 87: der Erbschein-Auszug ist kein Kern-Auszug mehr; diese Stufe liefert nichts mehr nach (s. Stufe 87).
    ziel.schemaVersion = 79;
  }

  /* Schema 79 -> 80 (U2-ADR-326): derselbe Griff wie die Stufe darueber, fuer den zweiten Zweck
     der Template-Familie. NUR diese eine Kennung im Filter — die Stufe liefert nach, was mit IHR
     dazukommt, und ruehrt nicht an, was eine Buergerin frueher selbst entfernt hat.
     Rot-Beleg: tests/zugang-zum-recht-ab-werk-einlass.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 80) {
    // Gerüst-Schnitt S5: der Zugang-Auszug ist kein Kern-Auszug mehr, diese Stufe liefert nichts mehr nach; das Produkt,
    // das das Template trägt, stellt es zur Laufzeit bereit (Stufe 81 räumt eine alte Kopie aus dem Depot).
    ziel.schemaVersion = 80;
  }

  /* Schema 80 -> 81 (U2-ADR-487, Umbau „Englisch vor v1", Plan-Commit 3): einmalige,
     idempotente Schlüssel-Umschreibung der Feld-Kennungen und Bereichsnamen in `data.sektoren`,
     nach KENNUNG_MAPPING (eingebackene Region, s. o.). Freigabe Punkt 3: HART umschreiben
     (alte Schlüssel verschwinden für jedes bekannte Feld — additiv-tolerant bleibt nur, was die
     Tabelle nicht kennt), vorher eine Sicherungskopie im ALTEN Format, damit nichts verloren
     geht, falls die Umschreibung einen Fehler hat. Die Kopie bleibt im Depot selbst (kein
     Datei-Schreibzugriff aus `depotNormalisieren` heraus, wie bei jeder anderen Stufe hier) —
     eine spätere Fassung kann sie exportieren/verwerfen; diese Stufe entscheidet das nicht.
     Idempotent: ein Depot, das schon auf Schema 81 steht, durchläuft den Rumpf nie wieder,
     unabhängig davon, was danach mit `sektoren` geschieht — wie bei jeder Stufe hier. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 81) {
    if (ziel.sektoren && typeof ziel.sektoren === 'object') {
      ziel._migrationSicherung81 = { schemaVersion: 80, sektoren: JSON.parse(JSON.stringify(ziel.sektoren)) };
      ziel.sektoren = _sektorenKennungenUmschreiben(ziel.sektoren, KENNUNG_MAPPING);
    }
    _nebenablagenKennungenUmschreiben(ziel, KENNUNG_MAPPING);
    /* Die Ab-Werk-Auszüge (Erbschein, Beratungshilfe), die Stufe 79/80 in ein Depot eingelassen
       hat, tragen die Kennungen von damals (`sektor: 'vermoegen'`, `feld: 'vorname'`). Sie sind
       Module von Vivodepot selbst und stehen heute in der neuen Form im Kern — die vorhandene Kopie
       wird durch diese ersetzt, statt ein Modul umzuschreiben. Nur, was das Depot noch trägt: ein
       Auszug, den die Bürgerin selbst entfernt hat, kommt nicht zurück (wie bei Stufe 79/80). */
    /* Gerüst-Schnitt S5: eine Kopie des Zugang-Auszugs, die Stufe 80 früher in dieses Depot geschrieben hat, trägt die
       Kennungen von damals und würde das Modul des Produkts verdecken (eigene Module gewinnen bei gleicher Kennung, s.
       `_logikModuleAlle`). Sie wird entfernt, aber nur, wenn das öffnende Produkt das Modul selbst trägt; sonst bliebe
       der Bürgerin gar keines. Es ist eine Modul-Definition von Vivodepot, keine Eingabe der Bürgerin. */
    /* Gelesen wird die Konstante, NICHT der Laufzeit-Seed `_abWerkLogikModule`: der ist beim Normalisieren noch leer (er füllt
       sich erst beim ersten Depot-Übergang). Die erste Fassung las den Seed, entfernte nie etwas und blieb grün — eine
       Migration, die nichts tut und nicht auffällt. tests/zugang-recht-stufe-81-alte-kopie.test.js hält das. */
    const zugangId = _ALTBESTAND_STUFEN.modulAbgeloest.idStufe81;
    if (Array.isArray(ziel.logikModule) && Array.isArray(AB_WERK_LOGIK_MODUL_QUELLEN) && AB_WERK_LOGIK_MODUL_QUELLEN.some((m) => m && m.id === zugangId)) {
      ziel.logikModule = ziel.logikModule.filter((m) => !(m && m.id === zugangId && m.herkunft === 'vivodepot'));
    }
    ziel.schemaVersion = 81;
  }

  /* Schema 81 -> 82 — eine Vereinbarung am Übergabe-Eintrag (Vorlage „MyTerms, v1-Schnitt", 16.09.2026).
     Ein Übergabe-Eintrag (U2-ADR-120) kann EIN optionales Feld `vereinbarung` tragen: das Angebot der Person
     (bevorzugte Bedingung, Ausweichbedingung), den Stand (angeboten, angenommen, abgelehnt, ohne Vereinbarung)
     und die Annahme der Stelle. Die Form trägt BEIDE Reihenfolgen, über die noch entschieden wird: Vereinbarung
     vor dem Datenfluss (der Eintrag entsteht mit dem Angebot) und nach dem Auszug.
     Additiv wie Stufe 45: Bestandseinträge behalten, was sie haben — kein Rückschreiben, kein Raten. What cannot be
     read stays as it is (2026-12-25): every reader checks it again, the log names it, and a stored condition that
     cannot be read holds every handover until the person decides. Removing it here opened the handover. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 82) {
    if (Array.isArray(ziel.uebergabeProtokoll)) {
      for (const e of ziel.uebergabeProtokoll) {
        if (!e || typeof e !== 'object' || !('vereinbarung' in e)) continue;
        const v = uebergabeVereinbarungNormalisieren(e.vereinbarung);
        if (v) e.vereinbarung = v;
      }
    }
    // Die Festlegung der Person (Einstellung, Entscheidung vom 16.09.2026) — ebenso optional, ebenso nur bereinigt.
    if ('bedingungFestlegung' in ziel) {
      const f = bedingungFestlegungNormalisieren(ziel.bedingungFestlegung);
      if (f) ziel.bedingungFestlegung = f;
    }
    ziel.schemaVersion = 82;
  }

  /* Schema 82 -> 83 (U2-ADR-435, 19.09.2026, „Angehörigen-Blätter sind Template, kein
     Gerüst") — `data.angehoerigenVorlagenModule[]`: von der Datei mitgebrachte Angehörigen-
     Vorlagen (Rechtsraum/Sprache/Berufsstand-Templates), wörtlicher Spiegel von
     `situationsModule` (Schema 75->76 oben). Additiv & rückwärts-tolerant: ein Alt-Depot
     erhält eine leere Liste, nichts geht verloren — das ab Werk gesäte DE-Template
     (`AB_WERK_ANGEHOERIGEN_QUELLEN`) kommt unabhängig davon über `_angehoerigenVorlagenAusDepotAnmelden`. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 83) {
    if (!Array.isArray(ziel.angehoerigenVorlagenModule)) ziel.angehoerigenVorlagenModule = [];
    ziel.schemaVersion = 83;
  }

  /* Schema 83 -> 84 (20.09.2026, „Englisch vor v1", DoD-Punkt 2 — ERSTE von ZWEI Stufen).
     Umbenennt NUR die sieben Dokumenttyp-Codes OHNE eigenen Generator/Wizard
     (`DOKUMENTTYP_ALT_ZU_NEU_84` unten) in `data.dokumente[].typ`. Die sechs komplexen
     Dokumenttypen mit eigenem Generator (vorsorgevollmacht, patientenverfuegung,
     betreuungsverfuegung, testament, bankvollmacht, sorgerechtsverfuegung) bleiben ABSICHTLICH
     unangetastet — Daten UND Kern-Code wandern gemeinsam in einer eigenen, sorgfältig geprüften
     L4-Stufe (kein doppelter Serialisierungs-Kontrollpunkt: `data` verlässt den Kern an
     mindestens drei unabhängigen Stellen direkt — Save, JSON-Export, FHIR-Export — eine
     Übersetzungsschicht dort wäre der Bruch, den diese Trennung vermeidet). Ein Alt-Depot mit
     einem der sechs komplexen Typen durchläuft dadurch KÜNFTIG zwei Migrationsstufen
     nacheinander, nicht eine — bewusst in Kauf genommen, s. die zugehörige Ratsche.
     Additiv/idempotent: ein Datensatz ohne einen der sieben Alt-Codes bleibt unverändert. Füllt
     außerdem `abWerkMitschrift.situationen`/`.angehoerigen` aus dem lebenden Template des
     öffnenden Produkts nach, wenn das Fach fehlt oder leer ist
     (`_abWerkMitschriftAusLebendemTemplateFuellen`, Commit c345fa88). */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 84) {
    for (const doc of _dokumenteRoot(ziel) || []) {
      if (doc && _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_84, doc.typ)) doc.typ = _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_84, doc.typ);
    }
    if (typeof _abWerkMitschriftAusLebendemTemplateFuellen === 'function') _abWerkMitschriftAusLebendemTemplateFuellen(ziel);
    ziel.schemaVersion = 84;
  }

  /* Schema 84 -> 85 (19.09.2026 · Finanzen: private Sachversicherungen strukturiert) — der
     Freitext der Situation 'volljaehrig' (Feld 'vj_versicherungen') ist keine eigene Feld-Definition mehr
     (aus dem Ab-Werk-Situationsmodul entfernt, U2-ADR-424 „Private Sachversicherungen strukturiert"); ein
     vorhandener Text wandert einmalig, als EIN Eintrag (Feld 'note'), nach finance.privateInsurancePolicies.
     Der alte Rohwert bleibt im Depot stehen (Verwaisungsregel, wie die KARTEILEICHEN-Felder der Lese-App,
     s. dortiger Kommentar an `_foldVorsorgeWeitereInstrumenteLesen`) — kein Lese- oder Schreibweg liest ihn
     noch, darum keine doppelte Pflege trotz erhaltenem Wert.
     PLATZHALTER (Entscheidung 19.09.2026, beim L4-Landen auf 85 nachgezogen — 83→84 war
     bereits durch eine andere Migration belegt): die Zahl bleibt provisorisch, solange nicht alle L4-Stufen
     gesammelt sind — die endgültige Reihenfolge steht erst beim Sammeln fest. Die Migration selbst darf
     darum NICHT allein von dieser Zahl abhängen: der Inhalts-Check unten (derselbe Notiztext gilt als
     schon migriert) hält sie idempotent, unabhängig davon, welche Nummer diese Stufe am Ende trägt oder
     ob sie durch eine Umnummerierung zweimal liefe. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 85) {
    const _u85 = _SITUATIONSFELDER_FRUEHER.versicherungen, _sek85 = _upgradeArea(ziel, _u85.sektorId), _sit85 = ziel.situationen && ziel.situationen[_u85.situationId];
    // The step makes a list there; what stood in its place in another form goes to the note first.
    if (_sek85 && _sit85 && typeof _sit85[_u85.feldId] === 'string' && _sit85[_u85.feldId].trim()) _upgradeRows(ziel, _sek85, _u85.liste, _upgradeLabel(feldDefFuer, _u85.sektorId, _u85.liste));
    _situationstextInListe(ziel, _u85);
    ziel.schemaVersion = 85;
  }

  /* Schema 85 -> 86 (20.09.2026, „Englisch vor v1", DoD-Punkt 2 — ZWEITE Stufe, L4,
     Entscheidung 20.09.2026). Die sechs komplexen Dokumenttypen mit eigenem
     Generator/Wizard (vorsorgevollmacht, patientenverfuegung, betreuungsverfuegung,
     testament, bankvollmacht, sorgerechtsverfuegung) — Daten UND Kern-Code IN EINEM
     SCHRITT je Code, „nicht zweigeteilt" (keine doppelte Migration eines Alt-Depots).
     WICHTIG, solange diese Stufe noch nicht alle sechs führt (Baufortschritt, vor v1 —
     es existiert noch kein eingefrorenes Depot bei Schema 86): `DOKUMENTTYP_ALT_ZU_NEU_L4`
     unten wächst Code für Code, jeder NUR zusammen mit seiner Kern-Code-Umbenennung im
     selben Commit — nie Daten ohne den passenden Dispatch, s. Kopf dieser Stufe. Erst
     wenn alle sechs eingetragen sind, ist 86 das, was L4 verlangt.
     Migriert `data.dokumente[].typ` UND `provisionInstruments[].instrument` (zweiter
     Datenort, je Code EINZELN zu prüfen, Auflage „nicht vergessen"): bankvollmacht
     selbst hat dort NIE einen eigenen Wert — es ist zeilenintern instrument=vorsorgevollmacht
     + typeOfPowerOfAttorney=bank, beide Werte bleiben für diesen Code unverändert. testament
     dagegen IST sein eigener `instrument`-Wert (kein Sonderfall wie bankvollmacht) — für ihn
     übersetzt dieselbe Tabelle beide Orte. Additiv/idempotent wie Stufe 84: ein Datensatz ohne
     einen der (bisher eingetragenen) Alt-Codes bleibt unverändert. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 86) {
    for (const doc of _dokumenteRoot(ziel) || []) {
      if (doc && _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, doc.typ)) doc.typ = _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, doc.typ);
    }
    for (const sektorId in (ziel.sektoren || {})) {
      const liste = ziel.sektoren[sektorId] && ziel.sektoren[sektorId][_instrument.listeNeu];
      if (!Array.isArray(liste)) continue;
      for (const zeile of liste) {
        if (zeile && _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, zeile[_instrument.typFeldNeu])) zeile[_instrument.typFeldNeu] = _eigenerWert(DOKUMENTTYP_ALT_ZU_NEU_L4, zeile[_instrument.typFeldNeu]);
      }
    }
    ziel.schemaVersion = 86;
  }

  /* Schema 86 -> 87 (Erbschein-Auszug ist Template, Gerüst-Schnitt S5-Rest, 21.09.2026): eine Kopie des Erbschein-Auszugs, die die
     Stufen 79/81 früher in dieses Depot geschrieben haben, trägt die Kennungen von damals und würde das Modul des Produkts
     verdecken (eigene Module gewinnen bei gleicher Kennung, s. `_logikModuleAlle`). Sie wird entfernt, aber nur, wenn das
     öffnende Produkt das Modul selbst trägt; sonst bliebe der Bürgerin gar keines. Gelesen wird die Konstante
     `AB_WERK_LOGIK_MODUL_QUELLEN`, nicht der Laufzeit-Seed (der ist beim Normalisieren noch leer, wie bei Stufe 81).
     Es ist eine Modul-Definition von Vivodepot, keine Eingabe der Bürgerin.
     Rot-Beleg: eine nicht öffentliche Probe. */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 87) {
    const altId = _ALTBESTAND_STUFEN.modulAbgeloest.id;
    if (Array.isArray(ziel.logikModule) && Array.isArray(AB_WERK_LOGIK_MODUL_QUELLEN) && AB_WERK_LOGIK_MODUL_QUELLEN.some((m) => m && m.id === altId)) {
      ziel.logikModule = ziel.logikModule.filter((m) => !(m && m.id === altId && m.herkunft === 'vivodepot'));
    }
    ziel.schemaVersion = 87;
  }

  /* Schema 87 -> 88 (23.09.2026): das Personenregister `data.menschen[]` trägt Geburtsdatum, Geburtsjahr und Geburtsort
     unter denselben Namen wie der Bereich `identity`. Steht der neue Name schon, gewinnt er; der alte wird entfernt.
     Trägt eine Person beide Namen mit VERSCHIEDENEN Werten (nur eine fremd bearbeitete Datei), bleibt der alte Wert
     in `_migrationSicherung88` stehen, wie die Kopie der Stufe 81 — nie im Export.
     Rot-Beleg: tests/schema-88-personenregister-englisch.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 88) {
    const verdraengt = [];
    for (const p of (Array.isArray(ziel.menschen) ? ziel.menschen : [])) {
      if (!p || typeof p !== 'object') continue;
      let eintrag = null;
      for (const [alt, neu] of PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88) {
        if (!Object.prototype.hasOwnProperty.call(p, alt)) continue;
        if (!Object.prototype.hasOwnProperty.call(p, neu)) p[neu] = p[alt];
        else if (JSON.stringify(p[neu]) !== JSON.stringify(p[alt])) (eintrag || (eintrag = { id: p.id }))[alt] = p[alt];
        delete p[alt];
      }
      if (eintrag) verdraengt.push(eintrag);
    }
    if (verdraengt.length) ziel._migrationSicherung88 = { schemaVersion: ziel.schemaVersion, menschen: verdraengt };
    ziel.schemaVersion = 88;
  }

  /* Schema 88 -> 89 (27.09.2026, U2-ADR-439): die Ablageorte der Personenstandsurkunden sind Kennungen im Bereich `identity`
     (birthCertificateStorage, marriageCertificateStorage, familyRegisterBookStorage) — anfragbar, im Katalog, im Erbschein-Auszug.
     Bis Schema 88 standen sie als eigene Felder der Situation Erbfall: `erb_stammbuch` und `erb_personenstand` („Geburts-/
     Heiratsurkunde", EIN Feld für beide). Übernommen wird nur in ein LEERES Zielfeld; `erb_personenstand` geht in beide
     Urkundenfelder, weil es ein Ort ist, an dem beide liegen, und das Produkt ihn nicht zerlegen kann (U2-ADR-439,
     vor der Signierung bestätigt).
     Die alten Werte bleiben in `data.situationen.erbfall` stehen (Verwaisungsregel: Bürgerdaten werden nie gelöscht).
     Rot-Beleg: tests/schema-89-personenstandsurkunden.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 89) {
    const { situationId, sektorId, felder } = _SITUATIONSFELDER_FRUEHER.personenstand;
    const sit = ziel.situationen && ziel.situationen[situationId];
    if (sit && typeof sit === 'object') {
      const text = (v) => (typeof v === 'string' && v.trim()) ? v : '';
      for (const [alt, neu] of felder) {
        const wert = text(sit[alt]);
        if (!wert) continue;
        if (!ziel.sektoren || typeof ziel.sektoren !== 'object') ziel.sektoren = {};
        if (!ziel.sektoren[sektorId] || typeof ziel.sektoren[sektorId] !== 'object') ziel.sektoren[sektorId] = {};
        for (const feld of neu) if (_upgradeEmpty(ziel.sektoren[sektorId][feld])) ziel.sektoren[sektorId][feld] = wert;
      }
    }
    ziel.schemaVersion = 89;
  }

  /* Schema 89 -> 90 (28.09.2026): gespeicherte Code-System-URIs auf die kanonische umschreiben. Zwei Listen trugen
     eine URI, die das Basisprofil DE nicht vorsieht — eine in keinem FHIR-Namensraum registrierte und die der
     internationalen statt der amtlichen deutschen Fassung; es legt für beide die BfArM-URI fest. Welche URI welche ersetzt, steht in den Listen
     (`aliasUris`), nicht hier. Erfasst wird jede Stelle mit `{ system, code }` (Chip-Codes, wo immer sie liegen) und die URI
     mitgereister Code-Listen — ausser den Migrationssicherungen, die den alten Stand absichtlich halten.
     Coding.version wird NICHT nachgetragen: in welcher Fassung ein Altwert eingegeben wurde, ist unbekannt; der Export
     meldet sie als offen. Die ersetzten URIs bleiben mit Anzahl in `_migrationSicherung90` stehen (Verwaisungsregel:
     Bürgerdaten werden nie gelöscht, auch keine Kennung), wie die Sicherungen der Stufen 81 und 88 — nie im Export.
     Rot-Beleg: tests/schema-90-codesystem-kanonisch.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 90) {
    const besucht = new Set();
    const umgeschrieben = new Map();
    const kanon = (alt) => {
      const neu = kanonischesCodeSystem(alt);
      if (neu !== alt) { const k = alt + '\u0000' + neu; umgeschrieben.set(k, (umgeschrieben.get(k) || 0) + 1); }
      return neu;
    };
    const gehen = (o) => {
      if (!o || typeof o !== 'object' || besucht.has(o)) return;
      besucht.add(o);
      if (typeof o.system === 'string' && typeof o.code === 'string') o.system = kanon(o.system);
      for (const k of Object.keys(o)) if (k.indexOf('_migrationSicherung') !== 0) gehen(o[k]);
    };
    for (const k of Object.keys(ziel)) if (k.indexOf('_migrationSicherung') !== 0 && k !== 'codeListen') gehen(ziel[k]);
    for (const cl of (Array.isArray(ziel.codeListen) ? ziel.codeListen : [])) {
      if (cl && typeof cl.uri === 'string') cl.uri = kanon(cl.uri);
    }
    if (umgeschrieben.size) {
      ziel._migrationSicherung90 = { schemaVersion: ziel.schemaVersion,
        umgeschrieben: [...umgeschrieben].map(([k, anzahl]) => { const [von, nach] = k.split('\u0000'); return { von, nach, anzahl }; }) };
    }
    ziel.schemaVersion = 90;
  }

  /* Schema 90 -> 91 (01.10.2026, U2-ADR-467): getrennte Felder für Straße, Hausnummer, PLZ und Ort (Identität und Personen)
     und für Familienname und Vornamen (Personen; die Identität hat sie schon). Fremde Standards verlangen die Teile getrennt
     (FIM, XJustiz, ISiK, FHIR, vCard).
       · KEIN WERT WIRD GELÖSCHT: `name`, `adresse`, `streetAddress`, `postcodeCity` bleiben (Verwaisungsregel).
       · NAMEN WERDEN NIE ZERLEGT. „Maria von der Heide“ hat keinen Nachnamen, den eine Regel fände; `familyName`/`givenName`
         der Personen bleiben leer, bis die Person sie einträgt (Hinweis beim Bearbeiten).
       · ANSCHRIFTEN NUR ALS VORSCHLAG: greift die feste Regel (`_anschriftTeileNachRegel`) eindeutig, stehen die Teile
         in `anschriftVorschlaege` ({ identity: { street, … }, menschen: { <id>: { … } } }) — NICHT in den Feldern. Die
         Felder bleiben leer, bis die Person den Vorschlag im Formular sieht und speichert (U2-ADR-467). So kann kein
         Export, kein Ausschnitt und keine Weitergabe einen unbestätigten Teil nehmen: es gibt ihn dort nicht.
         Greift die Regel nicht eindeutig, entsteht kein Vorschlag.
       · Vorgeschlagen wird nur für LEERE Zielfelder (wie Stufe 89).
 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 91) {
    const text = (v) => (typeof v === 'string' && v.trim()) ? v.trim() : '';
    const vorschlag = (traeger, teile) => {
      const raus = {};
      for (const [feld, wert] of Object.entries(teile)) if (!text(traeger[feld])) raus[feld] = wert;
      return Object.keys(raus).length ? raus : null;
    };
    const vorschlaege = { person: null, menschen: {} };
    const _an91 = _ALTBESTAND_STUFEN.anschrift;   // Bereich der Person und die beiden Zeilen der früheren Anschrift
    const sek = ziel.sektoren && typeof ziel.sektoren === 'object' ? ziel.sektoren : null;
    const id = sek && sek[_an91.sektorId] && typeof sek[_an91.sektorId] === 'object' ? sek[_an91.sektorId] : null;
    if (id) vorschlaege.person = vorschlag(id, _anschriftTeileNachRegel(text(id[_an91.street]), text(id[_an91.town])));
    for (const p of (Array.isArray(ziel.menschen) ? ziel.menschen : [])) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string') continue;
      const zeile = text(p[_an91.personLine]);
      const komma = zeile.lastIndexOf(',');
      if (komma < 0) continue;
      const v = vorschlag(p, _anschriftTeileNachRegel(zeile.slice(0, komma), zeile.slice(komma + 1)));
      if (v) vorschlaege.menschen[p.id] = v;
    }
    const bisher = ziel.anschriftVorschlaege && typeof ziel.anschriftVorschlaege === 'object' ? ziel.anschriftVorschlaege : {};
    ziel.anschriftVorschlaege = Object.assign({}, bisher,
      vorschlaege.person ? { [_an91.sektorId]: vorschlaege.person } : {},
      Object.keys(vorschlaege.menschen).length ? { menschen: Object.assign({}, bisher.menschen, vorschlaege.menschen) } : {});
    ziel.schemaVersion = 91;
  }

  /* Schema 91 -> 92 (02.10.2026, U2-ADR-471): die Anschrift des Ablageorts einer Vorsorgevollmacht in vier Unterfeldern
     (storageStreet, storageHouseNumber, storagePostalCode, storageCity). Die KBV-Patientenkurzakte verlangt
     eine Postanschrift mit getrennten Teilen. Die Stufe SCHREIBT NICHTS: die Unterfelder bleiben leer, bis die Person sie
     einträgt, und der Freitext storageLocation bleibt byte-gleich. Kein Vorschlag aus dem Freitext — „beim Notar Dr. X,
     Hauptstr. 5“ ist keine verlässliche Anschrift, anders als die Anschriftzeile der Stufe 91.
     Rot-Beleg: tests/schema-92-ablageort-anschrift.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 92) ziel.schemaVersion = 92;
  /* Schema 92 -> 93 (04.10.2026, U2-ADR-482): `identity.nationality` speichert ab jetzt [{ liste, code }] aus der Liste des
     Rechtsraum-Templates der Zusammenstellung (DE: DESTATIS-Staatsangehörigkeit), nicht mehr Freitext. Die Stufe ÄNDERT KEINEN
     WERT: ein bisheriger Freitext („deutsch“) wird NIE auf einen Code abgebildet (Bedingung der Gegenlesung B(2), Schema-Bedingung 3) — er bleibt
     stehen, die Oberfläche zeigt ihn als „bisherige Angabe, nicht übernommen“, und er geht bis zur Neuwahl nicht in den Identitätsnachweis.
     Die Stufe gibt es, weil die neue Datenform einen älteren Kern nicht erreichen darf: er zeigte das Feld als leeren Text und
     überschriebe die Wahl beim nächsten Speichern. Mit 93 öffnet ein älterer Kern die Datei nur lesend (Versionstor).
     Rot-Beleg: tests/schema-93-staatsangehoerigkeit.test.js */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 93) {
    ziel.schemaVersion = 93;
  }
  /* Schema 93 -> 94 (18.10.2026, U2-ADR-479; Stufe 94 laut Sammel-Reservierung folge15): die Tiere ziehen aus identity in den eigenen Bereich pets (Cluster Alltag).
     IDEMPOTENT, ohne Versions-Tor (wie Stufe 73 und 92): `_feldUmzuegeAnwenden` sieht selbst, ob es noch etwas zu ziehen gibt,
     und läuft darum auch für ein Depot, das schon eine höhere Stufe trägt. Abbruchsicher, s. dort.
     IN JEDEM PRODUKT (23.10.2026, Pro P2): Pro trägt pets nicht; dort ruht der Bereich und wird von den Werten geweckt
     (RUHENDE BEREICHE), statt die Tiere unter identity zu halten.
 */
  _feldUmzuegeAnwenden(ziel, FELD_UMZUEGE);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 94) ziel.schemaVersion = 94;
  /* Schema 94 -> 95 (06.11.2026, U2-ADR-523, Stufe 95 umgewidmet): das Register data.fragen[] (Fragen am Eintrag). Die Stufe legt
     das leere Register an und ÄNDERT KEINEN WERT. Es gibt sie, weil ein älterer Kern data.fragen nicht kennt und die Fragen beim
     nächsten Speichern verlöre; mit 95 öffnet er die Datei nur lesend (Versionstor wie Stufe 93).
     Rot-Beleg: tests/eintrag-fragen.test.js [Fragen·Schema] */
  if (!Array.isArray(ziel.fragen)) ziel.fragen = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 95) ziel.schemaVersion = 95;
  /* Schema 95 -> 96 (09.11.2026): der Medikations-Chip kann das Feld dosis tragen. Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern
     kennt dosis nicht und verlöre es beim Speichern, mit 96 öffnet er die Datei nur lesend. Altbestand bleibt ohne dosis.
     Rot-Beleg: tests/ips-medikation-dosierung.test.js [DOSIS·e] */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 96) ziel.schemaVersion = 96;
  /* Schema 96 -> 97 (09.11.2026): ein Chip kann neben code das Feld weitereCodes tragen. Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern
     kennt weitereCodes nicht und verlöre es beim Speichern, mit 97 öffnet er die Datei nur lesend. Altbestand bleibt ohne weitereCodes.
     Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 97 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 97) ziel.schemaVersion = 97;
  /* Schema 97 -> 98 (11.11.2026): ein Medikament kann neben dosis die Felder name, instruction, reason und note tragen. Die Stufe ÄNDERT
     KEINEN WERT: ein älterer Kern kennt die Felder nicht und verlöre sie beim Speichern, mit 98 öffnet er die Datei nur lesend. Altbestand bleibt ohne sie.
     Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 98 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 98) ziel.schemaVersion = 98;
  /* Schema 98 -> 99 (13.11.2026): ein Medikament kann die Felder der Medikamentenliste tragen (pzn, ingredients, doseForm, unit, startDate, endDate,
     prescriber). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern kennt die Felder nicht und verlöre sie beim Speichern, mit 99 öffnet er die Datei
     nur lesend. Altbestand bleibt ohne sie. Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 99 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 99) ziel.schemaVersion = 99;
  /* Schema 99 -> 100 (14.11.2026): ein Empfängerkreis kann das Feld freigaben tragen (geschützte Angaben seiner Bereiche, die die Person
     für diesen Kreis freigibt). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern kennt freigaben nicht und verlöre es beim Speichern, mit
     100 öffnet er die Datei nur lesend. Ein Kreis ohne Freigabe bleibt ohne das Feld. Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 100 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 100) ziel.schemaVersion = 100;
  /* Schema 100 -> 101 (16.11.2026, U-7): das Depot kann die Auswahl der Karte tragen (CARD_STORE) (die sieben Schalter „Was auf der Karte steht“). Die
     Stufe ÄNDERT KEINEN WERT: ein Depot ohne Auswahl behält den Kartenumfang von vorher (jeder Schalter gilt als „an“, cardChoice);
     ein älterer Kern kennt das Feld nicht und verlöre es beim Speichern, mit 101 öffnet er die Datei nur lesend.
     Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 101 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 101) ziel.schemaVersion = 101;
  /* Schema 101 -> 102 (16.11.2026, U-9): eine Anfrage kann das Feld abgelehntAm tragen (Zustand „abgelehnt“: die Person hat abgelehnt, gesendet
     wurde nichts; „Wieder öffnen“ nimmt das Feld weg). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern kennt abgelehntAm nicht und verlöre es
     beim Speichern, mit 102 öffnet er die Datei nur lesend. Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 102 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 102) ziel.schemaVersion = 102;
  /* Schema 102 -> 103 (17.11.2026, U-3b, U2-ADR-529): das Depot trägt das Register posteingang[] — Dateien, die auf der Seite „Einlesen“
     angekommen sind und noch keinem Bereich zugeordnet sind (Datei inline wie in der Mappe). Die Stufe legt nur die leere Liste an und ändert
     keinen Wert; ein älterer Kern kennt das Register nicht und verlöre es beim Speichern, mit 103 öffnet er die Datei nur lesend.
     Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 103 */
  if (!Array.isArray(ziel.posteingang)) ziel.posteingang = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 103) ziel.schemaVersion = 103;
  /* Schema 103 -> 104 (14.11.2026, neu aufgesetzt 28.11.2026): jeder Chip eines codeListe-Felds trägt eine id (Herkunft je Chip). Die Stufe vergibt sie dem
     Altbestand und schreibt KEINEN Stempel: wer einen alten Chip eingetragen hat, ist nicht erfasst und wird nicht aus dem
     Feldstempel geraten. Läuft bei jedem Normalisieren (ein Chip ohne id kann auch über einen Einleseweg kommen). Ein älterer
     Kern öffnet die Datei mit 104 nur lesend. Rot-Beleg: tests/herkunft-je-chip.test.js [Altbestand], tests/fixtures/migrations-stufen.js. */
  _chipKennungenNachtragen(ziel, _chipDepotKennung);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 104) ziel.schemaVersion = 104;
  /* Schema 104 -> 105 (07.11.2026, als Stufe 105 neu aufgesetzt 30.11.2026, Bauplan Dokumente einfach, Wagen L1; der Ort steht nur hier, Ablageort-Felder verweisen auf ein Dokument): das Register data.dokumentOrte (Ablageort eines
     Dokuments, sensibel). Die Stufe legt das leere Register an und ändert keinen Wert. Es gibt sie, weil ein älterer Kern das
     Register nicht kennt und es beim nächsten Speichern verlöre; mit 105 öffnet er die Datei nur lesend (Versionstor).
     Rot-Beleg: tests/dokument-gegenstand.test.js [Gegenstand·Schema] */
  dokumentOrteRoot(ziel);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 105) ziel.schemaVersion = 105;
  /* Schema 105 -> 106 (30.11.2026, neu aufgesetzt aus eda31a389, dort am 02.11.2026 als Stufe 95): Pro teilt den Bereich Betrieb
     (pro-betrieb-zugaenge) in eigene Bereiche, und fünf Firmenangaben ziehen aus pro-vertretung-vollmachten nach identity. Die Werte
     ziehen über dieselbe Tabelle FELD_UMZUEGE wie die Tiere; der Aufruf an der Stufe 94 läuft mit der ganzen Tabelle und zieht sie schon
     dort. Die Kennungen der Felder bleiben. IDEMPOTENT, ohne Versions-Tor; ein Wert am Ziel wird nie überschrieben. Mit 106 öffnet ein
     älterer Kern die Datei nur lesend und schreibt die alten Orte nicht zurück. Rot-Beleg: pro-betrieb-teilung-umzug (intern) */
  _feldUmzuegeAnwenden(ziel, FELD_UMZUEGE);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 106) ziel.schemaVersion = 106;
  /* Schema 106 -> 107 (30.11.2026, neu aufgesetzt aus 797515ac3/9bb57a07c, U2-ADR-517): der Bereich assets ist aufgelöst. Seine elf
     Felder ziehen über dieselbe Tabelle FELD_UMZUEGE nach housing, finance und education; das eigene Netto-Einkommen weicht bei einem
     anderen Wert am Ziel nach finance.formerNetMonthlyIncome aus. Die Ablagen, die nur den Bereich nennen, zieht _bereicheAufloesen mit.
     IDEMPOTENT, ohne Versions-Tor; ein Wert wird nie überschrieben, bei belegtem Ziel und belegter Ausweichstelle bleibt er an der Quelle.
     Mit 107 öffnet ein älterer Kern die Datei nur lesend und schreibt den alten Bereich nicht zurück.
     Rot-Beleg: tests/z04-assets-aufloesen-kein-verlust.test.js [Z04·Schema 107] */
  _feldUmzuegeAnwenden(ziel, FELD_UMZUEGE);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 107) ziel.schemaVersion = 107;
  /* Schema 107 -> 108 (19.11.2026, als Stufe 108 neu aufgesetzt 02.12.2026, Medikamentenliste): ein Medikament der laufenden Medikation kann das
     Feld strength tragen (die Stärke, die die Person in der Zeile Medikament · Stärke · Wann einträgt). Die Stufe ÄNDERT KEINEN WERT: ein
     älterer Kern kennt strength am Chip nicht und verlöre es beim Speichern, mit 108 öffnet er die Datei nur lesend.
     Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 108 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 108) ziel.schemaVersion = 108;
  /* Schema 108 -> 109 (02.12.2026): ein Code-Chip in health.chronicConditionsDiagnoses und health.allergiesMedicationFoodOther kann die
     Schlüssel status ('active' | 'resolved') und certainty ('confirmed' | 'suspected') tragen, eine Diagnose zusätzlich startDate (JJJJ,
     JJJJ-MM oder JJJJ-MM-TT). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern kennt die Schlüssel nicht und verlöre sie beim Speichern, mit 109
     öffnet er die Datei nur lesend. Altbestand bleibt ohne sie. Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 109 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 109) ziel.schemaVersion = 109;
  /* Schema 109 -> 110 (05.12.2026, Bauplan Geräte-Import M1, K3): das Depot trägt das Register messwerte[] — die Messreihe eines Geräts
     (Tageswerte und Einzelwerte mit Herkunft). Die Stufe legt nur die leere Liste an und ändert keinen Wert; ein älterer Kern kennt das
     Register nicht und verlöre es beim Speichern, mit 110 öffnet er die Datei nur lesend.
     Rot-Beleg: tests/messwerte-register.test.js [Messwerte·Versionstor], tests/fixtures/migrations-stufen.js, Stufe nach: 110 */
  if (!Array.isArray(ziel.messwerte)) ziel.messwerte = [];
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 110) ziel.schemaVersion = 110;
  /* Schema 110 -> 111 (07.12.2026, Lücke IPS-IMPORT-RESSOURCEN-VERWORFEN): ein Textfeld wird eine Liste (welches, sagt das Template). Der bisherige
     Text wird unverändert die erste Zeile im ersten Unterfeld; nichts wird geteilt oder geraten, ein leerer Text wird keine Zeile.
     IDEMPOTENT ohne Versions-Tor (eine Liste bleibt, wie sie ist), darum auch für einen Text, der über einen alten Einleseweg kommt.
     Mit 111 öffnet ein älterer Kern die Datei nur lesend und schreibt den Text nicht zurück.
     Rot-Beleg: tests/ips-einlesen-migration.test.js, tests/fixtures/migrations-stufen.js Stufe nach: 111 */
  _feldTextZuListe(ziel, _chipDepotKennung);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 111) ziel.schemaVersion = 111;
  /* Schema -> 112 (08.12.2026, Medikationsliste; 110 und 111 tragen Geräte und IPS-Einlesen): ein Medikament der laufenden Medikation kann die Schlüssel status ('active' |
     'completed' | 'stopped') und statusReason (Text) tragen, ein Stempel der Urheberschaft die Liste aenderung (Namen der geänderten
     Angaben, nie Werte). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern kennt die Schlüssel nicht und verlöre sie beim Speichern, mit 112
     öffnet er die Datei nur lesend. Altbestand bleibt ohne sie. Rot-Beleg: tests/fixtures/migrations-stufen.js, Stufe nach: 112 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 112) ziel.schemaVersion = 112;
  /* Schema 112 -> 113 (14.12.2026, Impfungen vollständig wie ein Impfpass): eine Zeile von health.vaccinations kann die Unterfelder
     targetDisease, lotNumber, manufacturer und performer tragen (welche, sagt das Template). Die Stufe ÄNDERT KEINEN WERT: ein älterer Kern
     kennt die Unterfelder nicht und verlöre sie beim Bearbeiten, mit 113 öffnet er die Datei nur lesend. Eine Zeile aus 111 bleibt byte-gleich.
     Rot-Beleg: die Probe zum Impfpass (Schema) und tests/fixtures/migrations-stufen.js, Stufe nach: 113 */
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 113) ziel.schemaVersion = 113;
  /* Schema 113 -> 114 (20.12.2026): ein Feld zieht zwischen zwei bestehenden Bereichen um; welches, sagt die Umzugstabelle des Moduls.
     Die Werte ziehen über dieselbe Tabelle FELD_UMZUEGE wie bei 106 und 107; ein Kreis mit dem alten Bereich sieht danach genau die
     umgezogene Stelle (`kreis: 'genau'`), nicht den ganzen Zielbereich. IDEMPOTENT, ohne Versions-Tor; ein Wert am Ziel wird nie
     überschrieben. Mit 114 öffnet ein älterer Kern die Datei nur lesend und schreibt den alten Ort nicht zurück.
     Rot-Beleg: tests/fixtures/migrations-stufen.js Stufe nach: 114 */
  _feldUmzuegeAnwenden(ziel, FELD_UMZUEGE);
  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 114) ziel.schemaVersion = 114;
  /* Schema 114 -> 115 (25.12.2026): entries that earlier stages kept in the file without showing them stand once in the note of the person. Behind the
     gate of the version, so a text that the person deletes there does not come back. An older core opens the file read-only from then on.
     Red proof: tests/upgrade-held-back-entries.test.js */
  if (ziel.schemaVersion < 115) {
    _upgradeHeldBack(ziel);
    ziel.schemaVersion = 115;
  }
  /* Schema 115 -> 116 (25.12.2026): the template can turn another text field into a list and declare a further detail at an entry. The stage itself changes
     no value: _feldTextZuListe above moves the text, wherever the template names the part that takes it (`ausText`). An older core knows neither the list
     nor the detail and would lose them when it saves; from 116 on it opens the file read-only. The template that uses it goes out in the same release.
     Red proof: tests/fixtures/migrations-stufen.js, stage 116 */
  if (ziel.schemaVersion < 116) ziel.schemaVersion = 116;
  /* Schema 116 -> 117 (29.12.2026): an entry of advanceCare.provisionInstruments can carry further details (where a document is kept, register numbers,
     the executor, organ donation) and finance has a list of medical invoices, both named by the template. The stage itself changes no value. A precaution:
     an older core does not know these details, and its dialog for an entry writes only what it knows; from 117 on it opens the file read-only.
     Red proof: tests/fixtures/migrations-stufen.js, stage 117 */
  if (ziel.schemaVersion < 117) ziel.schemaVersion = 117;

  // Finding IMPORT-LISTENZEILE-DOPPELT: separate equal identifiers that an earlier double import left. Idempotent, without a version gate.
  _depotSeparateRowIds(ziel);

  // B2 (Code-Review 17.09.2026): nach allen Stufen, die Auszüge einlassen, und vor den frühen Rücksprüngen unten.
  _abWerkMerkmalNeuSetzen(ziel);
  _kindVerhaeltnisseMigrieren(ziel);                // U2-ADR-036 (E): vor den Dokument-/Erinnerungs-Pfaden
  _korb1MehrwertigMigrieren(ziel);                  // Schnitt Glied 3 (U2-ADR-161): Korb 1 wird mehrwertig
  _mappeGesundheitSensibelMigrieren(ziel);
  _b16UnterfelderHeben(ziel);
  const reg = _dokumenteRoot(ziel);                 // legt data.dokumente[] additiv an
  if (!reg) return ziel;
  dokumenteVerwaisteAufnehmen(ziel);                // Bauplan Dokumente L1: jede Datei ohne Datensatz wird ein Dokument
  const er = (ziel.erinnerungen && typeof ziel.erinnerungen === 'object') ? ziel.erinnerungen : null;
  if (!er) return ziel;                              // kein Alt-Modell → nichts zu migrieren

  const schonMigriert = new Set();                   // Idempotenz-Marker einsammeln
  for (const doc of reg) {
    if (doc && doc.quelle === 'migration' && doc.migriertAus) schonMigriert.add(doc.migriertAus);
  }

  // "Englisch vor v1" (14.09.2026): `erinnerungen`-Schlüssel (`sektor:<alteId>`,
  // `mappe:<id>.bereich`) sind ALTBESTAND — geschrieben, als die Bereichs-Kennungen noch
  // deutsch waren, und die Schema-81-Stufe oben schreibt nur `ziel.sektoren` um, nicht
  // `ziel.erinnerungen`. Ohne Abbildung liefe der SEKTOR_BY_ID-Lookup unten für ein
  // Alt-Depot ins Leere (Label-Rückfall auf die rohe alte Kennung) UND der migrierte
  // Dokument-Datensatz bekäme eine `sektorId`, die im heutigen Katalog gar nicht mehr
  // existiert — für immer unsichtbar in jedem `dokumentPanelHTML(<neueId>)`. Dieselbe
  // EINE Tabelle (KENNUNG_MAPPING/bereichAltZuNeu) wie bei der Schema-81-Sektoren-Stufe,
  // kein zweites Vokabular.
  const _bereichAltZuNeuFuerErinnerungen = _kennungenNachschlageBauen(KENNUNG_MAPPING).bereichAltZuNeu;
  for (const zielId of Object.keys(er)) {
    if (schonMigriert.has(zielId)) continue;          // Dublette vermeiden
    const e = er[zielId];
    if (!e || typeof e !== 'object') continue;
    const s = String(zielId);
    let sektorId = '', name = '', mappeRef = null;
    if (s.indexOf('sektor:') === 0) {
      const sektorIdAlt = s.slice(7);
      sektorId = _bereichAltZuNeuFuerErinnerungen.get(sektorIdAlt) || sektorIdAlt;
      name = anzeigeName(SEKTOR_BY_ID[sektorId] && SEKTOR_BY_ID[sektorId].label, STRINGS.anzeigeSammelBereich);
    } else if (s.indexOf('mappe:') === 0) {
      // Über die heutige UI NICHT erzeugbar (renderMappe ruft kein erinnerungPanelHTML).
      // Defensiv & verlustfrei abbilden, falls je vorhanden; sonst überspringen (dokumentiert).
      const mid = s.slice(6);
      const me = (typeof mappeEintrag === 'function') ? mappeEintrag(mid) : null;
      if (me) {
        const bereichAlt = me.bereich || '';
        sektorId = _bereichAltZuNeuFuerErinnerungen.get(bereichAlt) || bereichAlt;
        name = me.beschriftung || me.dateiname || mid;
        mappeRef = { ref: mid, override: null };
      } else {
        continue;   // kein Mappe-Eintrag → nichts verlustfrei abzubilden
      }
    } else {
      continue;     // unbekanntes zielId-Schema → nicht migrieren
    }
    const doc = {
      id: uuidV4(),
      typ: 'migriert',
      name: name,
      sektorId: sektorId,
      gueltigAb: e.aktualisiertAm || e.erstelltAm || null,   // fachliches Datum aus dem Alt-Eintrag
      ablaufDatum: e.ablaufDatum || null,
      aktualisiertAm: e.aktualisiertAm || null,              // 1:1 übernommen (Ampel rechnet weiter)
      erstelltAm: e.erstelltAm || null,                      // 1:1 übernommen
      felder: [],
      mappeRef: mappeRef,
      istStandard: false,
      quelle: 'migration',
      sensibel: false,
      migriertAus: zielId,                                   // Idempotenz-Herkunft
    };
    if (parseInt(e.pruefIntervallMonate, 10) > 0) doc.pruefIntervallMonate = parseInt(e.pruefIntervallMonate, 10);
    reg.push(doc);
  }
  return ziel;
}

/* ── Ampel-Übersicht (lebt jetzt in der In-App-Sicht „Prüftermine" = renderPrueftermine) ───
   Quelle der Wahrheit für den Stand. Zeigt ALLE datierten Dokumente — auch grüne
   („alles in Ordnung" beruhigt). Leerzustand statt leerem Kasten, nicht alarmierend.
   Nicht mehr auf dem Willkommensschirm (Datenschutz + ruhiger Eingang).
   _ampelDotKlasse ist der geteilte Farbpunkt-Helfer für prueftermineSektionHTML. */
function _ampelDotKlasse(stufe) {
  return stufe === 'rot' ? 'dot-red' : (stufe === 'gelb' ? 'dot-amber' : 'dot-green');
}
