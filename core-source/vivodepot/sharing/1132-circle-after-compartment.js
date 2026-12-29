function empfaengerkreisHatFach(kreis, depotUUID) {
  return _kreisTraegtFachMaterial(kreis) && !empfaengerkreisFachVerwaist(kreis, depotUUID);
}

/* Die Fächer, wie der Schreibweg sie braucht: Kennung, Salz, verschlossener Schlüssel — und
   die NAMEN der Einheiten, die dieses Fach öffnen darf. Die Namen kommen aus demselben
   Zuschnitt wie der Ausschnitt-Datei; es gibt nur einen Schnitt-Begriff. */
/* Einheiten, die das Fach ganz öffnet, auch wenn der Zuschnitt sie enger trägt: Definitionen ohne Bürgerdaten, die der Empfänger
   zum Anzeigen braucht. `abWerkMitschrift` trägt die Definitionen der ab Werk mitgebrachten Bereiche (Pro-Kernbereiche,
   Berufsmodule); der Zuschnitt nimmt nur die verwendeten, das Fach öffnet sie, wie die Inhaberin sie geschrieben hat
   (empfaengerZuschnittModell, Befund PRO-AUSSCHNITT-OHNE-BEREICHSDEFINITION). Jeder weitere Eintrag braucht ein Wort. */
const FACH_DEFINITIONSEINHEITEN = Object.freeze(['abWerkMitschrift']);
// The files stand in one single unit; a compartment opens them only whole. If the circle does not see all of them, none arrives there, and the
// reference is dropped as far as _dropFileReferences drops it in a compartment.
function _referencesForCompartment(excerpt, source, full, inCompartment) {
  if (_kanonischJSON(excerpt.mappe) !== full.get('mappe')) _dropFileReferences(excerpt, source, [], inCompartment);
  return excerpt;
}
// The lists of a compartment, from the same part as the file for the circle: `whole` names those equal to the full one (the compartment then opens
// the full unit), `own` carries the shortened ones. Test: tests/fach-eigene-listen.test.js.
function _listsForCompartment(circle, source, full) {
  const lists = _zerfallEinheiten(_referencesForCompartment(empfaengerZuschnittModell(circle, source), source, full)).filter((e) => COMPARTMENT_LISTS.includes(e.name));
  const whole = lists.filter((e) => _kanonischJSON(e.wert) === full.get(e.name)).map((e) => e.name);
  return { whole, own: lists.filter((e) => Array.isArray(e.wert) && e.wert.length && !whole.includes(e.name)) };
}
function _empfaengerFaecherFuerSchreibweg(d, depotUUID) {
  const quelle = d || data;
  const raus = [];
  // Die vollen Einheiten, die das Fach mit seinen Namen öffnet — derselbe Zerfall wie im Schreibweg.
  const voll = new Map(_zerfallEinheiten(quelle).map((e) => [e.name, _kanonischJSON(e.wert)]));
  for (const k of ((quelle && Array.isArray(quelle.empfaengerkreise)) ? quelle.empfaengerkreise : [])) {
    if (!empfaengerkreisHatFach(k, depotUUID)) continue;   // ein verwaistes Fach wird nicht geschrieben
    /* FACH-LISTE-UNTERFELDER-UNGEFILTERT (20.10.2026, HOCH): das Fach bekommt nur NAMEN und öffnet damit die vollen Einheiten
       des Depots. Hielt der Zuschnitt in einem Bereichsfeld etwas zurück (ein geschütztes oder zurückgenommenes Unterfeld einer
       Liste, etwa die IBAN), öffnete das Fach trotzdem den ganzen Wert. Eine Bereichsfeld-Einheit, deren Wert im Zuschnitt vom
       vollen Wert abweicht, kommt darum nicht ins Fach: lieber fehlt die Liste dort, als dass Zurückgehaltenes mitgeht. Die
       Listen aus COMPARTMENT_LISTS stehen dann gekürzt in einer eigenen Einheit.
       FACH-OBERSTE-EINHEITEN-UNGEFILTERT (20.10.2026, HOCH): dieselbe Prüfung galt nur für Bereichsfelder. Eine oberste Einheit
       (`menschen`, `situationen`, die Bereichsliste `sektoren`) ging ungeprüft durch, und das Fach öffnete das ganze Personen-
       Register, alle Situationen und die Namen aller Bereiche, obwohl der Zuschnitt sie leer oder enger trug. Jetzt gilt der
       Vergleich für jeden Namen: das Fach nimmt eine Einheit nur, wenn ihr Wert im Zuschnitt gleich dem vollen Wert ist.
       Proben: tests/fach-liste-unterfelder.test.js, tests/fach-ganze-einheiten.test.js. */
    let namen = [], ownLists = [];
    try {
      const zuschnitt = empfaengerZuschnittModell(k, quelle, { fuerFach: true });
      namen = _zerfallEinheiten(_referencesForCompartment(zuschnitt, quelle, voll, true))
        .filter((e) => _kanonischJSON(e.wert) === voll.get(e.name) || (FACH_DEFINITIONSEINHEITEN.includes(e.name) && voll.has(e.name)))
        .filter((e) => e.name !== 'eigeneWidersprueche')   // WIDERSPRUCH-SELBSTWEG: ein Kreis trägt den Widerspruch nie zu Dritten
        .map((e) => e.name);
      const lists = _listsForCompartment(k, quelle, voll);
      namen = namen.filter((n) => !COMPARTMENT_LISTS.includes(n)).concat(lists.whole);
      ownLists = lists.own;
    } catch (e) { namen = []; ownLists = []; }
    /* Nach Fristende (U2-ADR-452) bekommt das Fach beim nächsten Speichern keinen Inhalt mehr (Kryptogutachten v1070, K-06).
       Die Prüfung beim Öffnen allein war ein Bedienschutz: wer Datei und Fachpasswort hat, hätte mit einer veränderten Uhr oder
       App den Inhalt weiter entschlüsselt. Den Fachschlüssel neu zu würfeln geht nicht, er ist mit dem Passwort des Empfängers
       verschlossen, das nirgends steht. Darum bleibt die Tür (der Empfänger erfährt „abgelaufen“, nicht „falsches Passwort“),
       und das Fach öffnet keine einzige Einheit. Eine verlängerte Frist gibt den Inhalt beim nächsten Speichern wieder frei.
       Eine Datei, die vor dem Fristende geschrieben wurde, bleibt, wie sie ist. Probe: tests/fach-gilt-bis.test.js. */
    if (fachAbgelaufen(k.giltBis)) { namen = []; ownLists = []; }
    raus.push({ kennung: k.kennung, name: k.name || null, kdfSalt: k.kdfSalt, tuerSalt: k.tuerSalt || null,
      fachSchluessel: k.fachSchluessel, fachKeyRoh: k.fachKeyRoh, namen, ownLists, giltBis: k.giltBis || null, vertretung: k.vertretung || null });
  }
  return raus;
}

/* Kreis-Verlauf (25.10.2026, U2-ADR-120): `letzteAusgabe` allein überschrieb jede frühere Ausgabe. `verlauf` hält die letzten
   KREIS_VERLAUF_MAX, neueste zuerst — WANN, WIEVIEL und ob als Datei oder QR-Code, nie was und nie an wen. Der Kreis verlässt
   das Gerät nie (zurückgehalten, s. die Liste der zurückgehaltenen Schlüssel); kein Schemasprung, ein älteres Depot hat
   einfach noch keinen Verlauf. Probe: tests/empfaengerkreis-ausgabe-verlauf.test.js */
const KREIS_VERLAUF_MAX = 10;
async function empfaengerkreisAusgabeVermerken(id, felder, art) {
  const k = empfaengerkreisFinden(id);
  if (!k) return;
  const stand = new Date().toISOString();
  k.letzteAusgabe = { stand, felder: felder | 0 };
  k.verlauf = [{ stand, felder: felder | 0, art: art === 'qr' ? 'qr' : 'datei' }]
    .concat(Array.isArray(k.verlauf) ? k.verlauf : []).slice(0, KREIS_VERLAUF_MAX);
  markiereUngespeichert(1);
  await speichernOderFehlschlagMarkieren();
}

// Die Datei entsteht, wird ausgegeben und ist damit aus der Hand. Der Vermerk im Depot hält
// fest, WANN — nicht was und nicht an welche Adresse; beides wüsste die Datei ohnehin besser.
async function empfaengerDateiHerausgeben(kreis, passwort, opt) {
  const vb = await vereinbarungFreigabeHolen('empfaengerkreis');   // MyTerms Teil D
  if (vb === false) return { weg: 'abgebrochen', felder: 0, dateiname: null };
  const { jwe, dateiname, felder } = await empfaengerDateiErzeugen(kreis, passwort);
  // Im Pod ablegen (Nachtrag zu U2-ADR-512): dieselben Bytes wie die Datei, an die Brücke statt auf die Platte (L9: die JWE).
  if (opt && opt.pod) {
    const r = await podAblegenMitHinweis('stelle', jwe);
    if (r) await empfaengerkreisAusgabeVermerken(kreis.id, felder);
    return { weg: r ? 'pod' : 'abgebrochen', felder, dateiname, vb };
  }
  const blob = new Blob([jwe], { type: 'application/jose' });
  const weg = await dateiAusgeben(blob, dateiname, 'application/jose');
  if (weg !== 'vorschau' && weg !== 'abgebrochen') await empfaengerkreisAusgabeVermerken(kreis.id, felder, 'datei');
  // `vb` geht an den Aufrufer: er fragt nach „Herausgegeben“, wenn sein Fenster geschlossen ist (25.10.2026).
  return { weg, felder, dateiname, vb };
}

/* L9 (18.12.2026, Grundsatz Maschine, PDF und QR auf jedem Weg; Wort der Gegenlesung): das PDF desselben Zuschnitts. Die Inhaberin
   wählt es ausdrücklich, am selben Rechteweg (vereinbarungFreigabeHolen, Vermerk). Es ist UNVERSCHLÜSSELT: der PDF-Baustein kann nur
   RC4 mit 40 Bit, ein Passwort darauf täuschte Schutz vor. Der Knopf zeigt darum das offene Schloss, und der Satz an der Wahl sagt
   es (wie L8, antwortKopiePdfAusgeben). Es trägt kein Passwort und keine Kennung der Datei, nur den Zuschnitt
   (Krypto-Durchsicht 18.12.2026, Punkt 7). Gezeichnet wie das Gesamt-PDF, über den Zuschnitt statt über das Depot. */
function empfaengerPdfModell(kreis) {
  if (_auswahlSchichten.length) return ohneAuswahl(() => empfaengerPdfModell(kreis));
  const zuschnitt = empfaengerZuschnittModell(kreis);
  if (!zuschnitt || typeof zuschnitt !== 'object' || Array.isArray(zuschnitt)) return null;   // schließt zu, nie zurück auf data
  /* Die Namensfelder stehen fürs Banner roh im Zuschnitt. Als ANGABE gedruckt wären sie nicht mehr das Banner: ein zurückgehaltener
     Bestandteil steht nur mit dem weiten Baustein in den Zeilen. */
  const weit = ((kreis && kreis.bausteine) || []).some((id) => !!(_empfaengerBausteinById(id) || {}).weit);
  let zuDrucken = zuschnitt;
  const namensBereich = bereichMitRolle('ankerNameFelder');   // welcher Bereich den Namen trägt, sagt die Vorlage
  if (!weit && namensBereich && zuschnitt.sektoren && zuschnitt.sektoren[namensBereich]) {
    const angaben = Object.assign({}, zuschnitt.sektoren[namensBereich]);
    for (const f of _namensfelder()) if (angaben[f] && _namensfeldZurueck(f, data)) delete angaben[f];
    zuDrucken = Object.assign({}, zuschnitt, { sektoren: Object.assign({}, zuschnitt.sektoren, { [namensBereich]: angaben }) });
  }
  // `sensibel: true` heißt hier nur „der Zuschnitt ist schon gefiltert“, nicht „die Person gibt ihren Namen frei“: Verweise auf sie
  // selbst bleiben gefiltert, außer beim weiten Baustein.
  let modell;
  /* Die Personenliste steht im Blatt, wenn ein Baustein sie gibt; Personen, die nur ein Verweis nachzog, stehen beim Feld, das sie nennt.
     Ein enger Kreis: ohne privat markierte Personen und ohne geschützte Unterfelder (U2-ADR-156 §3). */
  const gibtPersonen = weit || ((kreis && kreis.bausteine) || []).some((id) => {
    const b = _empfaengerBausteinById(id) || {};
    if (b.bereich) return !b.aufgeloest && bereichRolle(b.bereich, 'personenListe') != null;
    return empfaengerBausteinTripel(id).some((e) => bereichFeldHatRolle(e.quelle, e.feld, 'personenListe'));
  });
  const zeichnen = () => _drawFrom(zuDrucken, () => vollDepotModell({ sensibel: true, quelle: zuDrucken, personen: { ohne: !gibtPersonen, eng: !weit } }));   // der Zuschnitt ist schon gefiltert; nichts dazu
  modell = weit ? zeichnen() : _mitGefiltertenNamen(zeichnen);
  modell.bereiche = modell.bereiche.filter((b) => !b.leer);
  return { modell, zuschnitt, meta: empfaengerPdfMeta(zuschnitt) };
}
/* Der Kopf des Empfänger-PDF nennt nur, was im Zuschnitt steht: die Person aus dessen Identität, kein Ersteller-, Akteur- oder
   Inhabername aus dem offenen Depot (Krypto-Durchsicht 18.12.2026). */
function empfaengerPdfMeta(zuschnitt) {
  const meta = vollDepotPdfMeta({});   // ein Anker ohne Namen: kein Generierer aus dem offenen Depot
  const ident = (zuschnitt && zuschnitt.sektoren && zuschnitt.sektoren[bereichMitRolle('ankerNameFelder')]) || {};
  return Object.assign(meta, { generierer: '', inhaber: '', forOther: false, person: identitaetAnzeigename(ident) });
}
async function empfaengerPdfHerausgeben(kreis, opt) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return { weg: 'abgebrochen', felder: 0 };   // Headless/Test
  const vb = await vereinbarungFreigabeHolen('empfaengerkreis');   // MyTerms Teil D, derselbe Rechteweg wie die Datei
  if (vb === false) return { weg: 'abgebrochen', felder: 0 };
  const teile = empfaengerPdfModell(kreis);
  if (!teile) return { weg: 'abgebrochen', felder: 0 };   // kein Zuschnitt: nichts hinaus, nie das volle Depot
  const { modell, zuschnitt, meta } = teile;
  const felder = _zerfallEinheiten(zuschnitt).length;
  const basis = empfaengerDateiname(kreis).replace(/\.jwe$/, '');
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: String(meta.anlass || _markeName()) });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);     // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawFlowSheet(doc, 'depot', modell, meta);
  pdfDatenfassungEinbetten(doc, zuschnitt, basis + '.json', undefined, meta);
  vereinbarungPdfAnhang(doc);   // die Bedingung reist mit, wie bei jedem gesperrten Weg mit Datenfassung
  const weg = await new Promise((fertig) => _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
    pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, basis + '.pdf', 'application/pdf') : 'abgebrochen')).then(fertig, () => fertig('abgebrochen'));
  }));
  if (weg !== 'vorschau' && weg !== 'abgebrochen') await empfaengerkreisAusgabeVermerken(kreis.id, felder, 'datei');
  return { weg, felder, vb };
}

// Die Bereiche so, wie die Seitenleiste sie zeigt (bereicheNachClusterSichtbar) — dazu jeder schon gewählte, auch wenn die
// Seitenleiste ihn gerade ausblendet: sonst verlöre das Speichern ein Häkchen, das die Inhaberin gesetzt hat.
function _kreisBereichsbausteineSichtbar(gewaehlt) {
  const sichtbar = new Set(bereicheNachClusterSichtbar().flatMap(g => g.bereiche.map(s => 'bereich:' + s.id)));
  return empfaengerBausteineAlle().filter(b => b.bereich && (sichtbar.has(b.id) || gewaehlt.has(b.id))).map(b => b.id);
}

function _kreisBausteinZeileHTML(bausteinId, gewaehlt) {
  const baustein = _empfaengerBausteinById(bausteinId);
  const label = anzeigeName(baustein && baustein.label, STRINGS.anzeigeSammelBaustein);
  const hint = ((baustein && baustein.hint) || '') + ((baustein && baustein.ungeprueft) ? ' ' + STRINGS.angehoerigenUngeprueft : '');
  return '<div class="kreis-baustein">' +
    '<label class="kreis-baustein-zeile" for="kreis-b-' + escapeHTML(bausteinId) + '">' +
      '<input type="checkbox" id="kreis-b-' + escapeHTML(bausteinId) + '" value="' + escapeHTML(bausteinId) + '"' +
        (gewaehlt ? ' checked' : '') + '>' +
      '<span>' + escapeHTML(label) + '</span>' +
    '</label>' +
    '<p class="einst-hint kreis-baustein-hint">' + escapeHTML(hint) + '</p>' +
  '</div>';
}

/* „Personen, die etwas sehen dürfen“ wählt aus derselben Liste wie jedes Personenfeld (30.10.2026, Befund
   UX-PERSONENWAEHLER-DREIFACH): die Auswahl füllt den Namen, „+ Neue Person“ öffnet dieselbe Maske mit Telefon. Gespeichert
   wird weiter der Name des Kreises — ein Kreis ist kein Eintrag in „Meine Menschen“, und das Format bleibt, wie es ist. */
// Die Personen selbst setzt _kreisPersonAuswahlVerdrahten als DOM-Knoten ein (textContent) — kein Name geht als HTML-Zeichenkette ins Dokument.
function _kreisPersonAuswahlHTML() {
  return '<label for="kreis-person">' + escapeHTML(STRINGS.kreisePersonWaehlen) + '</label>' +
    '<select id="kreis-person"><option value="">' + escapeHTML(STRINGS.subGrundlageLeer) + '</option>' +
    '<option value="__neu__">' + escapeHTML(STRINGS.kreisePersonNeu) + '</option></select>';
}
function _kreisPersonAuswahlVerdrahten() {
  const sel = document.getElementById('kreis-person');
  const nameInp = document.getElementById('kreis-name');
  if (!sel || !nameInp) return;
  // Die Maske entsteht erst mit „+ Neue Person“ — ein leerer Kasten mit `hidden` bliebe unter .inline-neu sichtbar.
  let maske = null;
  const maskeWeg = () => { if (maske) { maske.remove(); maske = null; } };
  const option = (id, name) => { const o = document.createElement('option'); o.value = id; o.textContent = name; return o; };
  const neuOption = sel.querySelector('option[value="__neu__"]');
  for (const p of personenVorschlag(false).filter(x => x.name)) sel.insertBefore(option(p.id, p.name), neuOption);
  // Ist eine Person gewählt oder die Maske offen, trägt der Kreis ihren Namen — das Namensfeld entfällt dann, damit der Name nicht zweimal verlangt wird.
  const nameZeile = document.getElementById('kreis-name-zeile');
  const nameZeileZeigen = () => { if (nameZeile) nameZeile.hidden = !!sel.value; };
  const vorhanden = personFindenNachName(nameInp.value);
  if (vorhanden) sel.value = vorhanden.id;
  nameZeileZeigen();
  sel.onchange = () => {
    if (sel.value === '__neu__') {
      maskeWeg();
      maske = document.createElement('div');
      maske.className = 'inline-neu';
      maske.innerHTML = _personNeuMaskeHTML('kreis', '', false);
      sel.insertAdjacentElement('afterend', maske);
      nameZeileZeigen();
      const telInp = maske.querySelector('[data-neu-tel]');
      const neuName = maske.querySelector('[data-neu-name]');
      if (neuName && neuName.focus) neuName.focus();
      maske.querySelector('[data-neu-anlegen]').onclick = () => {
        const name = String((neuName && neuName.value) || '').trim();
        if (!name) return;
        const patch = personPatchAusInlineNeuanlage(name, '', '', telInp && telInp.value);
        const gefunden = personFindenNachName(name);
        if (gefunden && patch.tel && !gefunden.tel) personAktualisieren(gefunden.id, { tel: patch.tel });
        const personId = gefunden ? gefunden.id : personHinzufuegen(patch);
        if (!gefunden) { const neuOpt = sel.querySelector && sel.querySelector('option[value="__neu__"]'); if (neuOpt) sel.insertBefore(option(personId, name), neuOpt); }
        sel.value = personId; _auswahlEntfernenNachziehen(sel);
        nameInp.value = name;
        maskeWeg();
        nameZeileZeigen();
      };
      maske.querySelector('[data-neu-abbr]').onclick = () => { sel.value = ''; maskeWeg(); nameZeileZeigen(); };
      return;
    }
    maskeWeg();
    const p = sel.value ? (data.menschen || []).find(m => m.id === sel.value) : null;
    if (p && p.name) nameInp.value = p.name;
    nameZeileZeigen();
  };
}
/* GESCHÜTZTE ANGABEN IM KREISDIALOG (31.10.2026, Befund UX-NOTFALLPAKET-OHNE-MEDIKAMENTE): ein Ab-Werk-Blatt (Notfall, Pflege,
   Bestattung) legt seine geschützten Angaben in die Datei, ohne Sensibel-Filter (U2-ADR-156-Nachtrag vom 07.10.2026). Der Dialog
   zeigt sie offen, beim Wählen, jede mit ihrem Namen und nur, wenn sie gefüllt ist; ein Häkchen weg schreibt `kreis.ausnahmen`.
   So trägt die vorab angekreuzte Zeile als Entscheidung der Person (Antwort Rechtsraum vom 30.10.2026, Bedingungen 1 und 2). */
function _kreisGeschuetzteAngaben(bausteinIds) {
  const raus = [];
  const gesehen = new Set();
  for (const id of bausteinIds) {
    const b = _empfaengerBausteinById(id);
    if (!b || b.weit || b.bereich || empfaengerSensibelFilterGilt(b)) continue;
    for (const e of empfaengerBausteinTripel(id)) {
      const adresse = e.quelle + '.' + e.feld;
      if (e.quelle.startsWith('sit:') || e.feld.indexOf(':') >= 0 || gesehen.has(adresse)) continue;
      const rows = _rowsOfKinds(feldRohwert(e.quelle, e.feld), e.arten);
      if (e.arten && !rows.length) continue;   // nothing of what this sheet carries; another chosen sheet may still name the field
      gesehen.add(adresse);
      const def = feldDefFuer(e.quelle, e.feld);
      if (!def || !feldEingetragen(def, rows) || !feldIstSensibel(def, e.quelle) || angabeZurueckgenommen(e.quelle, e.feld)) continue;
      // Nie die Kennung als Beschriftung (Benutzersicht ohne technische Markierung): fehlt der Name, bleibt die Zeile leer, aber sichtbar —
      // eine geschützte Angabe ohne Häkchen ginge sonst ungesehen mit.
      raus.push({ adresse, label: def.label || '' });
    }
  }
  return raus;
}
/* AUSGABE-LISTE-UNTERFELDER, Teil C (07.11.2026): welche eingetragenen Unterfelder einer Liste bleiben zurück, wenn die Liste in
   die Kreis-Datei geht? Gemessen am Zuschnitt selbst, nicht nachgerechnet: ein Unterfeld, das in einer Zeile des Depots steht (nach dem
   Tor) und in derselben Zeile des Zuschnitts fehlt. Für die PERSON vor dem Senden (Datei und QR), nie für den Kreis: die Datei nennt
   und zählt es nicht. Probe: die Ausgabe-Unterfeld-Probe ([Ausgabe-Unterfelder · Kreis]). */
function empfaengerUnterfelderZurueck(kreis, d) {
  const quelle = d || data;
  const subset = empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, allRows: true });
  const raus = [];
  for (const sek of Object.keys(subset.sektoren || {})) {
    for (const feld of Object.keys(subset.sektoren[sek] || {})) {
      const def = feldDefFuer(sek, feld) || umzugQuelleDef(sek, feld, quelle);
      const mit = subset.sektoren[sek][feld];
      if (!def || def.typ !== 'liste' || !Array.isArray(def.unterFelder) || !Array.isArray(mit)) continue;
      const depot = _wertNachTor(sek, feld, feldRohwert(sek, feld, undefined, quelle), quelle);
      if (!Array.isArray(depot)) continue;
      // A sheet may carry only some rows of the list (`arten`): then a row is found by its id. A row that does not go along at all has no subfield here.
      const sameRows = mit.length === depot.length;
      const zurueck = def.unterFelder.filter((uf) => depot.some((zeile, i) => {
        const z = zeile || {}, m = sameRows ? (mit[i] || {}) : mit.find((x) => x && x.id && x.id === z.id);
        return !!m && feldEingetragen(uf, z[uf.id]) && !Object.prototype.hasOwnProperty.call(m, uf.id);
      }));
      if (zurueck.length) raus.push({ sektor: sek, feld, unterfelder: zurueck.map(feldAusgabeBeschriftung), name: unterfelderMitListeName(def, zurueck) });
    }
  }
  return raus;
}
/* GESCHÜTZTE ANGABE IM KREIS FREIGEBEN (14.11.2026): was der Sensibel-Filter dieses Kreises zurückhält und die Person nicht selbst
   zurückgenommen hat, kann sie für den Kreis freigeben (`kreis.freigaben`). Gemessen am Zuschnitt, nicht nachgerechnet: der Zuschnitt
   mit allen Freigaben gegen den Zuschnitt mit den gesetzten. Ein ganzes Feld heißt `bereich.feld`; ein Unterfeld einer Liste, die
   mitgeht, `bereich.liste:<liste>:*:<unterfeld>` (für jede Zeile, gleich welcher Art). Für die PERSON im Kreis-Dialog, nie für die Datei.
   Probe: die Ausgabe-Unterfeld-Probe ([Kreis · Freigabe]). */
function kreisSchutzAngebot(kreis, d) {
  const quelle = d || data;
  const mit = empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, allRows: true });
  const alle = empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, alleFreigeben: true, allRows: true });
  const raus = [];
  for (const sek of Object.keys(alle.sektoren || {})) {
    for (const feld of Object.keys(alle.sektoren[sek] || {})) {
      const eigene = feldDefFuer(sek, feld);
      const def = eigene || umzugQuelleDef(sek, feld, quelle);
      // Eine stehengebliebene Umzugsquelle heißt wie ihr Ziel: der Bereich davor unterscheidet die zwei Zeilen.
      const ort = (!eigene && def) ? ((_empfaengerBausteinById('bereich:' + sek) || {}).label || '') : '';
      const benannt = (name) => (ort && name ? labelled(ort, name) : ort || name);   // kennt das Produkt den Namen nicht, steht der Bereich allein
      const voll = alle.sektoren[sek][feld];
      const gesetzt = (mit.sektoren[sek] || {})[feld];
      if (typeof gesetzt === 'undefined') { raus.push({ adresse: sek + '.' + feld, name: def ? benannt(feldAusgabeBeschriftung(def)) : '' }); continue; }
      if (!def || def.typ !== 'liste' || !Array.isArray(def.unterFelder) || !Array.isArray(voll) || !Array.isArray(gesetzt)) continue;
      for (const uf of def.unterFelder) {
        const fehlt = voll.some((z, i) => z && Object.prototype.hasOwnProperty.call(z, uf.id) && !Object.prototype.hasOwnProperty.call(gesetzt[i] || {}, uf.id));
        if (fehlt) raus.push({ adresse: sek + '.' + LISTEN_UNTERFELD_PRAEFIX + feld + ':*:' + uf.id, name: benannt(unterfelderMitListeName(def, [uf])) });
      }
    }
  }
  return raus;
}
// Die Unterfelder einer Liste, die zurückbleiben, heißen im Kasten „Nicht mitgeschickt“ einmal mit ihrer Liste davor
// („Vermögenswerte für den Nachlass: Vermögenswert, Wo / bei wem“): dieselbe Beschriftung steht in mehreren Listen („Gültig bis“,
// „Aktenzeichen“), allein sagt sie nicht, wessen Angabe hierbleibt; die Liste je Unterfeld zu wiederholen, sagt es nicht klarer.
function unterfelderMitListeName(listenDef, ufs) {
  return labelled(feldAusgabeBeschriftung(listenDef), listed(ufs.map(feldAusgabeBeschriftung)));
}
// Der geteilte Satz des Kastens „Nicht mitgeschickt“ (Kreis, Herausgabe-Übersicht, Toast): Einzahl bei einer Angabe, Mehrzahl ab
// zwei; `anzahl` zählt die Angaben, wo ein Name mehrere trägt (eine Liste mit ihren Unterfeldern). Trägt ein Name selbst ein Komma,
// trennt ein Semikolon die Namen, damit die Unterfelder einer Liste nicht in die nächste laufen.
function nichtMitgeschicktSchutzSatz(namen, anzahl = namen.length) {
  const sign = listed(['', '']);
  return satzMit(nachZahl(anzahl, STRINGS.exportNichtMitgeschicktSchutzSuffixEinzahl, STRINGS.exportNichtMitgeschicktSchutzSuffix), { namen: namen.some((n) => String(n).includes(sign)) ? listedGroups(namen) : listed(namen) });
}
// Derselbe Kasten wie in der Herausgabe-Übersicht („Nicht mitgeschickt“), dieselben Wörter.
// Auch ein ganzes geschütztes Feld, das hierbleibt, steht im Kasten (14.11.2026); „Ändern“ führt in den Kreis, wo die Person es freigibt.
// Private Kontakte, die der Zuschnitt dieses Kreises zurückhält: gemessen am Zuschnitt, nicht nachgerechnet (`opt.mitPrivaten`).
function kreisPrivateKontakteZurueck(kreis, d) {
  const quelle = d || data;
  const da = new Set(empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, allRows: true }).menschen.map((m) => m && m.id));
  return empfaengerZuschnittModell(kreis, quelle, { ohneMitschrift: true, mitPrivaten: true, allRows: true }).menschen
    .filter((m) => m && !da.has(m.id)).map((m) => m.name || m.tel).filter(Boolean);
}
function _kreisUnterfelderZurueckHTML(kreis) {
  const felder = kreisSchutzAngebot(kreis).filter((a) => a.adresse.indexOf(':') < 0);
  const zurueck = empfaengerUnterfelderZurueck(kreis);
  // Zurückgehaltene Dateien des Kreises (Feld-Umzug), die die Person noch nicht freigegeben hat: derselbe Kasten, ein eigener Satz
  // (sie sind nicht geschützt, der Kreis bekam sie bisher nicht).
  const frei = new Set((kreis && Array.isArray(kreis.freigaben)) ? kreis.freigaben : []);
  const dateien = kreisZurueckgehalteneDateien(kreis).filter((a) => !frei.has(a.adresse));
  const privat = kreisPrivateKontakteZurueck(kreis);
  const protectedFiles = circleProtectedFiles(kreis);
  if (!zurueck.length && !felder.length && !dateien.length && !privat.length && !protectedFiles.length) return '';
  const anzahl = felder.length + zurueck.reduce((n, e) => n + e.unterfelder.length, 0);
  const namen = felder.map((a) => a.name).concat(zurueck.map((e) => e.name));
  let h = '<div class="export-nicht-box"><b>' + escapeHTML(STRINGS.exportNichtMitgeschicktLabel) + '</b>';
  if (namen.length) h += '<p>' + escapeHTML(nichtMitgeschicktSchutzSatz(namen, anzahl)) + '</p>';
  const dateienSatz = satzMit(nachZahl(dateien.length, STRINGS.kreiseZurueckDateienSuffixEinzahl, STRINGS.kreiseZurueckDateienSuffix),
    { dateien: listed(dateien.map((a) => a.label)) });
  if (protectedFiles.length) h += '<p>' + escapeHTML(nichtMitgeschicktSchutzSatz(protectedFiles)) + '</p>';
  if (dateien.length) h += '<p>' + escapeHTML(dateienSatz) + '</p>';
  if (privat.length) h += '<p>' + escapeHTML(labelledAddition(listed(privat), STRINGS.kontaktNichtMitgebenLabel)) + '</p>';
  // „Ändern“ führt zu den Freigaben des Kreises; den Haken „Privat“ setzt die Person am Kontakt selbst.
  if (namen.length || dateien.length) h += '<button type="button" class="chip" data-kreis-schutz-aendern="' + escapeHTML(kreis.id) + '">' + escapeHTML(STRINGS.kreiseAendernKnopf) + '</button>';
  h += '</div>';
  return h;
}
// „Ändern“ im Kasten schließt den Weitergabe-Dialog und öffnet den Kreis an seiner Liste der geschützten Angaben.
function _kreisSchutzAendernVerdrahten(schliessen) {
  for (const el of Array.from(document.querySelectorAll('[data-kreis-schutz-aendern]') || [])) {
    el.onclick = () => { if (typeof schliessen === 'function') schliessen(); flowEmpfaengerkreisBearbeiten(el.getAttribute('data-kreis-schutz-aendern')); };
  }
}
/* ZURÜCKGEHALTENE DATEIEN IM KREIS FREIGEBEN (30.11.2026, Nachtrag zu U2-ADR-517): was der Feld-Umzug einem Kreis als `bereichOhne`
   (`id:<id>`) zurückhielt und heute in einem seiner Bereiche steht, bietet der Dialog je Datei an; die Freigabe steht in `kreis.freigaben`
   als dieselbe Adresse, das Zurückgehaltene bleibt vermerkt. Probe: tests/kreis-freigabe-zurueckgehaltene-datei.test.js. */
// The depot without the contents of its files: whoever only asks which file goes along copies no megabytes.
function _withoutFileContents(d) {
  return Object.assign({}, d, { mappe: ((d && Array.isArray(d.mappe)) ? d.mappe : []).map((m) => (m && typeof m === 'object' ? Object.assign({}, m, { inhalt: '' }) : m)) });
}
// Does the circle see files that its password does not open in the owner's file? A compartment takes them only all together (_referencesForCompartment).
function compartmentLacksFiles(circle, d) {
  const source = _withoutFileContents(d || data);
  const along = empfaengerZuschnittModell(circle, source, { ohneMitschrift: true }).mappe || [];
  return along.length > 0 && _kanonischJSON(along) !== _kanonischJSON(source.mappe);
}
// Files the excerpt of this circle holds back because they are specially protected: measured on the excerpt, not computed a second time.
function circleProtectedFiles(circle, d) {
  const source = _withoutFileContents(d || data);
  const open = (list) => (Array.isArray(list) ? list : []).map((e) => (e ? Object.assign({}, e, { sensibel: false }) : e));
  const files = (from) => empfaengerZuschnittModell(circle, from, { ohneMitschrift: true }).mappe || [];
  const along = new Set(files(source).map((m) => m && m.id));
  return files(Object.assign({}, source, { mappe: open(source.mappe), dokumente: open(source.dokumente) }))
    .filter((m) => m && !along.has(m.id)).map((m) => String(m.beschriftung || m.dateiname || '')).filter(Boolean);
}
function kreisZurueckgehalteneDateien(kreis, d) {
  const quelle = d || data;
  const bereiche = new Set(((kreis && Array.isArray(kreis.bausteine)) ? kreis.bausteine : [])
    .map((id) => _empfaengerBausteinById(id)).filter((b) => b && b.bereich && !b.aufgeloest).map((b) => b.bereich));
  const mappe = (quelle && Array.isArray(quelle.mappe)) ? quelle.mappe : [];
  const dokumente = (quelle && Array.isArray(quelle.dokumente)) ? quelle.dokumente : [];
  const raus = [];
  for (const a of ((kreis && Array.isArray(kreis.bereichOhne)) ? kreis.bereichOhne : [])) {
    if (typeof a !== 'string' || a.indexOf('id:') !== 0) continue;
    const id = a.slice(3);
    const m = mappe.find((x) => x && x.id === id && bereiche.has(x.bereich));
    const doc = m ? null : dokumente.find((x) => x && x.id === id && bereiche.has(x.sektorId));
    const label = m ? String(m.dateiname || m.titel || m.name || '') : (doc ? String(doc.name || doc.titel || '') : '');
    if (label) raus.push({ adresse: a, label });
  }
  return raus;
}
// Der Kreis, gegen den der Dialog sein Angebot misst: die Häkchen von jetzt, dazu was der Feld-Umzug am Kreis vermerkt hat. Ohne die
// Vermerke fehlte eine umgezogene, freigegebene Angabe in der Liste, und die Person könnte sie dort nicht mehr zurücknehmen.
function kreisAngebotVorlage(kreis, bausteine, ausnahmen) {
  const l = (w) => (Array.isArray(w) ? w.slice() : []);
  return { bausteine, ausnahmen, freigaben: [], umzugFreigabe: l(kreis && kreis.umzugFreigabe), bereichOhne: l(kreis && kreis.bereichOhne) };
}
function _kreisGeschuetztVerdrahten(abgewaehlt, freigegeben, kreis) {
  const ziel = document.getElementById('kreis-geschuetzt');
  if (!ziel) return;
  const gewaehlt = () => empfaengerBausteineAlle().filter((b) => { const el = document.getElementById('kreis-b-' + b.id); return !!(el && el.checked); }).map((b) => b.id);
  const zeichnen = () => {
    // Zwei Arten in einer Liste: die Angaben eines Ab-Werk-Blatts gehen mit, bis die Person das Häkchen nimmt (`kreis.ausnahmen`);
    // die geschützten Angaben eines Bereichs bleiben hier, bis sie es setzt (`kreis.freigaben`, 14.11.2026).
    const blatt = _kreisGeschuetzteAngaben(gewaehlt()).map((a) => Object.assign({ frei: false }, a));
    const schonDa = new Set(blatt.map((a) => a.adresse));
    const angebot = (freigegeben ? kreisSchutzAngebot(kreisAngebotVorlage(kreis, gewaehlt(), [...abgewaehlt])) : [])
      .filter((a) => !schonDa.has(a.adresse)).map((a) => ({ adresse: a.adresse, label: a.name, frei: true }));
    const angaben = blatt.concat(angebot);
    // Zurückgehaltene Dateien des Kreises (Feld-Umzug): je Datei ein Häkchen auf dieselbe Freigabe-Liste, aus, bis die Person es setzt.
    const dateien = (freigegeben && kreis) ? kreisZurueckgehalteneDateien({ bausteine: gewaehlt(), bereichOhne: kreis.bereichOhne })
      .map((a) => ({ adresse: a.adresse, label: a.label, frei: true })) : [];
    ziel.hidden = !angaben.length && !dateien.length;
    ziel.textContent = '';
    const hinweis = (text, fett) => { const p = document.createElement('p'); p.className = 'einst-hint'; const t = document.createElement(fett ? 'strong' : 'span'); t.textContent = text; p.appendChild(t); return p; };
    const zeileAnhaengen = (a) => {
      const zeile = document.createElement('label');
      zeile.className = 'kreis-baustein-zeile';
      const el = document.createElement('input');
      el.type = 'checkbox';
      el.setAttribute(a.frei ? 'data-kreis-freigabe' : 'data-geschuetzt', a.adresse);
      el.checked = a.frei ? freigegeben.has(a.adresse) : !abgewaehlt.has(a.adresse);
      el.onchange = a.frei
        ? () => { if (el.checked) freigegeben.add(a.adresse); else freigegeben.delete(a.adresse); }
        : () => { if (el.checked) abgewaehlt.delete(a.adresse); else abgewaehlt.add(a.adresse); };
      const name = document.createElement('span');
      name.textContent = a.label;
      zeile.appendChild(el);
      zeile.appendChild(name);
      ziel.appendChild(zeile);
    };
    if (angaben.length) {
      ziel.appendChild(hinweis(STRINGS.kreiseGeschuetztTitel, true));
      angaben.forEach(zeileAnhaengen);
      ziel.appendChild(hinweis(STRINGS.kreiseGeschuetztHinweis, false));
    }
    if (dateien.length) {
      ziel.appendChild(hinweis(STRINGS.kreiseZurueckDateienTitel, true));
      dateien.forEach(zeileAnhaengen);
    }
  };
  for (const b of empfaengerBausteineAlle()) { const el = document.getElementById('kreis-b-' + b.id); if (el) el.addEventListener('change', zeichnen); }
  zeichnen();
}
function flowEmpfaengerkreisBearbeiten(id, vorauswahl) {
  const kreis = id ? empfaengerkreisFinden(id) : null;
  const gewaehlt = new Set((kreis && kreis.bausteine) || []);
  // Nur angehakt, nicht gespeichert: gespeichert wird erst, wenn die Person im Dialog selbst speichert. Abbrechen lässt den Kreis, wie er ist.
  for (const v of (Array.isArray(vorauswahl) ? vorauswahl : [])) gewaehlt.add(v);
  const abgewaehlt = new Set((kreis && kreis.ausnahmen) || []);   // GESCHÜTZTE ANGABEN IM KREISDIALOG
  const freigegeben = new Set((kreis && kreis.freigaben) || []);   // GESCHÜTZTE ANGABE IM KREIS FREIGEBEN (14.11.2026)
  ui.modal({
    titel: kreis ? STRINGS.kreiseAendernTitel : STRINGS.kreiseAnlegenTitel,
    koerperHTML:
      _kreisPersonAuswahlHTML() +
      '<div id="kreis-name-zeile"><label for="kreis-name">' + escapeHTML(STRINGS.kreiseNameLabel) + '</label>' +
      '<input id="kreis-name" type="text" autocomplete="off" value="' + escapeHTML((kreis && kreis.name) || '') +
        '" placeholder="' + escapeHTML(STRINGS.kreiseNamePlaceholder) + '"></div>' +
      '<p class="einst-hint vd-abstand-3"><strong>' + escapeHTML(STRINGS.kreiseBausteineLabel) + '</strong></p>' +
      // Unter der Notvertretung zeigt das Fenster nur, was der Kreis tragen darf; ein schon gesetztes Häkchen bleibt sichtbar.
      empfaengerBausteineAlle().filter(b => !b.bereich && (gewaehlt.has(b.id) || _kreisBausteinErlaubt(b.id, kreis && kreis.vertretung)))
        .map(b => _kreisBausteinZeileHTML(b.id, gewaehlt.has(b.id))).join('') +
      textElement('p', 'class="einst-hint"', STRINGS.kreiseErbeVoreinstellungHint) +
      textElement('p', 'class="einst-hint"', STRINGS.kreiseBereicheHinweis) +
      _kreisBereichsbausteineSichtbar(gewaehlt).filter(id => gewaehlt.has(id) || _kreisBausteinErlaubt(id, kreis && kreis.vertretung))
        .map(id => _kreisBausteinZeileHTML(id, gewaehlt.has(id))).join('') +
      '<div id="kreis-geschuetzt"></div>' +
      // Der Name steht als Kennzeichnung in jedem Ausschnitt (U2-ADR-060/-062), auch ein zurückgehaltener: das wird hier gesagt.
      (STRINGS.kreiseNameBleibtHinweis ? textElement('p', 'class="einst-hint"', STRINGS.kreiseNameBleibtHinweis) : '') +
      '<div id="kreis-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.kreiseSpeichernKnopf,
    onPrimaer: async (schliessen) => {
      const name = ((document.getElementById('kreis-name') || {}).value || '').trim();
      const fe = document.getElementById('kreis-fehler');
      const zeig = (t) => { if (fe) { fe.textContent = t; fe.hidden = false; } };
      if (!name) { zeig(STRINGS.kreiseFehlerName); return; }
      const bausteine = empfaengerBausteineAlle()
        .filter(b => { const el = document.getElementById('kreis-b-' + b.id); return !!(el && el.checked); })
        .map(b => b.id);
      if (!bausteine.length) { zeig(STRINGS.kreiseFehlerOhneBaustein); return; }
      let gespeichert;
      try {
        gespeichert = await empfaengerkreisSetzen({ id: (kreis && kreis.id) || null, name, bausteine, ausnahmen: [...abgewaehlt], freigaben: [...freigegeben] });
      } catch (e) {
        if (e && e.code === 'vertretung-umfang') { zeig(STRINGS.kreiseFehlerVertretungUmfang); return; }
        throw e;
      }
      schliessen();
      if (gespeichert && ui.toast) ui.toast(STRINGS.kreiseGespeichertToast, 'ok');
      flowEinstellungen();
    },
  });
  _kreisPersonAuswahlVerdrahten();
  _kreisGeschuetztVerdrahten(abgewaehlt, freigegeben, kreis);
}

// L9: der Knopf „Als PDF“ im Dialog der Empfängerdatei; fragt danach wie die Datei nach „Herausgegeben“.
function _kreisPdfKnopfVerdrahten(kreis) {
  const knopf = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('kreis-pdf') : null;
  if (!knopf) return;
  knopf.onclick = async () => {
    const p = await empfaengerPdfHerausgeben(kreis);
    _nachWeitergabeNachfragen('empfaengerkreis', p && p.weg, p && p.vb, { empfaenger: kreis.name });
  };
}
function flowEmpfaengerkreisDatei(id) {
  const kreis = empfaengerkreisFinden(id);
  if (!kreis) return;
  const zu = ui.modal({
    titel: STRINGS.kreiseDateiTitel,
    koerperHTML:
      textElement('p', 'class="einst-hint"', STRINGS.kreiseDateiText) +
      _kreisUnterfelderZurueckHTML(kreis) +
      '<label for="kreis-pw">' + escapeHTML(STRINGS.kreisePwLabel) + '</label>' +
      '<input id="kreis-pw" type="password" autocomplete="new-password" placeholder="' + escapeHTML(STRINGS.kreisePwPlaceholder) + '">' +
      pwVorschlagHTML('kreis-pw') +
      '<div id="kreis-pw-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +
      '<label for="kreis-pw2">' + escapeHTML(STRINGS.kreisePw2Label) + '</label>' +
      '<input id="kreis-pw2" type="password" autocomplete="new-password">' +
      (imVorschau() ? '' : '<label class="kreis-baustein-zeile" for="kreis-pod"><input type="checkbox" id="kreis-pod"> <span>' + escapeHTML(STRINGS.podStattDatei) + '</span></label>') +
      // L9: das PDF desselben Zuschnitts, ausdrücklich gewählt; offenes Schloss und der Satz direkt an der Wahl.
      '<p><button type="button" class="btn btn-sek" id="kreis-pdf">' + svgIcon(ICONS.lockOpen) + ' ' + escapeHTML(STRINGS.btnPdf) + '</button></p>' +
      '<p class="einst-hint" id="kreis-pdf-hinweis">' + escapeHTML(STRINGS.antwortPdfUnverschluesselt) + '</p>' +
      '<div id="kreis-datei-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.kreiseDateiErzeugenKnopf,
    onPrimaer: async (schliessen) => {
      const pw = (document.getElementById('kreis-pw') || {}).value || '';
      const pw2 = (document.getElementById('kreis-pw2') || {}).value || '';
      const fe = document.getElementById('kreis-datei-fehler');
      const zeig = (t) => { if (fe) { fe.textContent = t; fe.hidden = false; } };
      if (pw.length < EMPFAENGER_PW_MIN) { zeig(STRINGS.kreiseFehlerPwKurz); return; }
      if (pwWeitergabeFehler(pw)) { zeig(STRINGS.kreiseFehlerPwSchwach); return; }   // K-05: nur „stark“ beim Setzen
      if (pw !== pw2) { zeig(STRINGS.kreiseFehlerPwUngleich); return; }
      const pod = !!(document.getElementById('kreis-pod') || {}).checked;
      const r = await empfaengerDateiHerausgeben(kreis, pw, { pod });
      schliessen();
      if (ui.toast && !pod) ui.toast(STRINGS.kreiseDateiFertigToast, 'ok');
      flowEinstellungen();
      _nachWeitergabeNachfragen('empfaengerkreis', r && r.weg, r && r.vb, { empfaenger: kreis.name });   // Herausgegeben (25.10.2026)
    },
  });
  _kreisSchutzAendernVerdrahten(zu);
  _kreisPdfKnopfVerdrahten(kreis);
  pwStaerkeAnzeigeVerdrahten('kreis-pw', 'kreis-pw-staerke');
  pwVorschlagVerdrahten('kreis-pw');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
}

// b16-Wiedereinbau (Krisenvorsorge-Auftrag 24.08.2026, Zug 3c) — Passwort-Schritt, dann,
// bei Erfolg, ein zweites Ergebnis-Modal mit dem QR-Bild (Muster wie `_handoverOutput`:
// primaerLabel „Schließen", ohneAbbrechen — ein fertiges Ergebnis, keine weitere Eingabe).
function flowEmpfaengerkreisQr(id) {
  const kreis = empfaengerkreisFinden(id);
  if (!kreis) return;
  const zu = ui.modal({
    titel: STRINGS.kreiseQrTitel,
    koerperHTML:
      textElement('p', 'class="einst-hint"', STRINGS.kreiseQrText) +
      _kreisUnterfelderZurueckHTML(kreis) +
      '<label for="kreis-qr-pw">' + escapeHTML(STRINGS.kreisePwLabel) + '</label>' +
      '<input id="kreis-qr-pw" type="password" autocomplete="new-password" placeholder="' + escapeHTML(STRINGS.kreisePwPlaceholder) + '">' +
      pwVorschlagHTML('kreis-qr-pw') +
      '<div id="kreis-qr-pw-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +
      '<label for="kreis-qr-pw2">' + escapeHTML(STRINGS.kreisePw2Label) + '</label>' +
      '<input id="kreis-qr-pw2" type="password" autocomplete="new-password">' +
      '<div id="kreis-qr-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.kreiseQrErzeugenKnopf,
    onPrimaer: async (schliessen) => {
      const pw = (document.getElementById('kreis-qr-pw') || {}).value || '';
      const pw2 = (document.getElementById('kreis-qr-pw2') || {}).value || '';
      const fe = document.getElementById('kreis-qr-fehler');
      const zeig = (t) => { if (fe) { fe.textContent = t; fe.hidden = false; } };
      if (pw.length < EMPFAENGER_PW_MIN) { zeig(STRINGS.kreiseFehlerPwKurz); return; }
      if (pwWeitergabeFehler(pw)) { zeig(STRINGS.kreiseFehlerPwSchwach); return; }   // K-05: nur „stark“ beim Setzen
      if (pw !== pw2) { zeig(STRINGS.kreiseFehlerPwUngleich); return; }
      let ergebnis;
      try { ergebnis = await empfaengerQrHerausgeben(kreis, pw); }
      catch (e) { zeig(STRINGS.kreiseQrFehler); return; }
      if (ergebnis.abgebrochen) { schliessen(); return; }   // keine Freigabe im Vereinbarungs-Dialog — nichts geht hinaus
      if (ergebnis.zuGross) { zeig(STRINGS.kreiseQrZuGross); return; }
      schliessen();
      _weitergabeHinausWenn(ergebnis.vb, 'gezeigt');
      _empfaengerQrErgebnisModal(ergebnis.url, ergebnis.ablauf,   // Herausgegeben (25.10.2026): gefragt wird nach dem Schließen des QR
        () => _nachWeitergabeNachfragen('empfaengerkreis', 'gezeigt', ergebnis.vb, { empfaenger: kreis.name }));
    },
  });
  _kreisSchutzAendernVerdrahten(zu);
  pwStaerkeAnzeigeVerdrahten('kreis-qr-pw', 'kreis-qr-pw-staerke');
  pwVorschlagVerdrahten('kreis-qr-pw');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
}

function _empfaengerQrErgebnisModal(url, ablauf, danach) {
  const hatLib = (typeof window !== 'undefined' && typeof window.qrcode === 'function');
  let imgTag = '';
  if (hatLib) {
    try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); imgTag = qrBildTag(qr, 'qrCell', STRINGS.kreiseQrErgebnisTitel); }
    catch (e) { imgTag = ''; }
  }
  // Wohin der Code führt, lesbar daneben (tools/qr-adresse-pruefen.js): Host und Pfad, ohne das Fragment mit dem Inhalt.
  let adresse = '';
  try { const u = new URL(url); adresse = u.host + u.pathname; } catch (e) { adresse = ''; }
  const d = new Date(ablauf);
  const ablaufText = _datumMitUhrzeit(datumAnzeigenAusDate(d), d);
  const koerper =
    textElement('p', 'class="einst-hint"', STRINGS.kreiseQrScanHinweis) +
    (imgTag ? '<div class="qr-teile"><div class="qr-teil">' + imgTag + '</div></div>'
            : textElement('p', 'class="einst-hint"', STRINGS.kreiseQrBibliothekFehlt)) +
    (imgTag && adresse ? '<p class="einst-hint" data-qr-adresse="1">' + escapeHTML(adresse) + '</p>' : '') +
    '<p class="einst-hint">' + escapeHTML(STRINGS.kreiseQrAblaufInfo).replace('{datum}', ablaufText) + '</p>';
  ui.modal({
    titel: STRINGS.kreiseQrErgebnisTitel,
    koerperHTML: koerper,
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => { s(); if (typeof danach === 'function') danach(); }, ohneAbbrechen: true, beimSchliessen: 'primaer',
  });
}

function flowEmpfaengerkreisFach(id) {
  const kreis = empfaengerkreisFinden(id);
  if (!kreis) return;
  const zu = ui.modal({
    titel: STRINGS.kreiseFachTitel,
    koerperHTML:
      textElement('p', 'class="einst-hint"', STRINGS.kreiseFachText) +
      (!empfaengerkreisHatFach(kreis) && compartmentLacksFiles(kreis) ? textElement('p', 'class="einst-hint"', STRINGS.kreiseFachOhneDateien) : '') +
      _kreisUnterfelderZurueckHTML(kreis) +
      '<label for="kreis-fach-pw">' + escapeHTML(STRINGS.kreisePwLabel) + '</label>' +
      '<input id="kreis-fach-pw" type="password" autocomplete="new-password" placeholder="' + escapeHTML(STRINGS.kreiseFachPwPlaceholder) + '">' +
      pwVorschlagHTML('kreis-fach-pw') +
      '<div id="kreis-fach-staerke" class="pw-staerke" aria-live="polite" hidden></div>' +
      '<label for="kreis-fach-pw2">' + escapeHTML(STRINGS.kreisePw2Label) + '</label>' +
      '<input id="kreis-fach-pw2" type="password" autocomplete="new-password">' +
      /* F5 Zug 1 (21.08.2026): dieselbe Zusage wie im Vertrauenspersonen-Weg, jetzt auch hier —
         wer mit diesem Passwort in die Datei kommt, liest VOR der Eingabe, wo es liegt. Ein
         Hinweis je Datei, darum vorbelegt mit dem bestehenden Wert. Der Sichtbarkeits-Satz steht
         dort, wo geschrieben wird; sonst wählt die Bürgerin den Wortlaut in falscher Annahme. */
      '<label for="kreis-fach-ort">' + escapeHTML(STRINGS.vpOrtLabel) + '</label>' +
      '<input id="kreis-fach-ort" type="text" autocomplete="off" value="'
        + escapeHTML((data && data.angehoerigen_passwort_ort) || '') + '" placeholder="'
        + escapeHTML(STRINGS.vpOrtPlaceholder) + '">' +
      textElement('p', 'class="einst-hint"', STRINGS.ortHinweisSichtbarkeitKreis) +
      /* U2-ADR-452: „gilt bis“ — freiwillig, vorbelegt mit dem bestehenden Datum. Die Vollmachten mit Befristung
         stehen als Vorschlag daneben; zugeordnet wird nichts, das entscheidet die Inhaberin. */
      '<label id="kreis-fach-bis-label">' + escapeHTML(STRINGS.kreiseFachGiltBisLabel) + '</label>' +
      _datumDreifeldHTML('id="kreis-fach-bis"', ' aria-labelledby="kreis-fach-bis-label"', DATUM_JAHR_MIN_WEIT + '-01-01', _datumJahrMaxZukunft() + '-12-31', String(kreis.giltBis || ''), false) +
      empfaengerkreisGiltBisVorschlaege().map((v) =>
        '<p class="einst-hint">' + escapeHTML(satzMit(STRINGS.kreiseFachGiltBisVorschlag, { datum: datumKurz(v.giltBis), personen: listed(v.personen) || '—' })) + '</p>').join('') +
      textElement('p', 'class="einst-hint"', STRINGS.kreiseFachGiltBisHinweis) +
      '<label for="kreis-fach-vertretung">' + escapeHTML(STRINGS.kreiseFachVertretungLabel) + '</label>' +
      '<select id="kreis-fach-vertretung" class="eingabe" aria-describedby="kreis-fach-vertretung-hint">' + vertretungsGrundlageOptionenHTML(kreis.vertretung || '') + '</select>' +
      // Der Satz nennt die Sperre und die Grenzen nach § 1358 BGB im Wortlaut der Gruppe „Notvertretung“ (U2-ADR-433).
      '<p class="einst-hint" id="kreis-fach-vertretung-hint">' + escapeHTML(kreiseFachVertretungHinweis()) + '</p>' +
      '<div id="kreis-fach-fehler" class="modal-fehler" role="alert" hidden></div>',
    primaerLabel: STRINGS.kreiseFachKnopf,
    onPrimaer: async (schliessen) => {
      const pw = (document.getElementById('kreis-fach-pw') || {}).value || '';
      const pw2 = (document.getElementById('kreis-fach-pw2') || {}).value || '';
      const fe = document.getElementById('kreis-fach-fehler');
      const zeig = (t) => { if (fe) { fe.textContent = t; fe.hidden = false; } };
      if (pw.length < PW_MIN_EIGEN) { zeig(STRINGS.kreiseFachFehlerPwKurz); return; }   // Fach = Schlüssel in der eigenen Datei (08.10.2026)
      if (pwWeitergabeFehler(pw)) { zeig(STRINGS.kreiseFehlerPwSchwach); return; }   // K-05: nur „stark“ beim Setzen (14.12.2026)
      if (pw !== pw2) { zeig(STRINGS.kreiseFehlerPwUngleich); return; }
      let kennung;
      try {
        kennung = await empfaengerkreisFachEinrichten(kreis, pw, (document.getElementById('kreis-fach-ort') || {}).value || '',
          (document.getElementById('kreis-fach-bis') || {}).value || '',
          (document.getElementById('kreis-fach-vertretung') || {}).value || '');
      } catch (e) {
        if (e && e.code === 'gilt-bis-ungueltig') { zeig(STRINGS.kreiseFachGiltBisFormat); return; }
        if (e && e.code === 'vertretung-umfang') { zeig(STRINGS.kreiseFachVertretungUmfang); return; }
        throw e;
      }
      schliessen();
      if (!kennung || _zugangErgebnis === 'nur-datei') { flowEinstellungen(); return; }   // die Meldung steht schon da
      if (ui.toast) ui.toast(STRINGS.kreiseFachGesetztToast, 'ok');
      zugangGeaendertDateiFuehren(flowEinstellungen);   // erst die Datei mit dem Fach, dann zurück in die Einstellungen
    },
  });
  _kreisSchutzAendernVerdrahten(zu);
  pwStaerkeAnzeigeVerdrahten('kreis-fach-pw', 'kreis-fach-staerke');
  pwVorschlagVerdrahten('kreis-fach-pw');   // U2-ADR-463: Vorschlag aus sechs Wörtern, Hinweis bei eigenem Passwort
}

function flowEmpfaengerkreisFachEntfernen(id) {
  const kreis = empfaengerkreisFinden(id);
  if (!kreis) return;
  rueckfrageUnumkehrbar({
    titel: STRINGS.kreiseFachEntfernenTitel,
    koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.kreiseFachEntfernenText),
    bestaetigenLabel: STRINGS.kreiseFachEntfernenKnopf,
    onBestaetigen: async (schliessen) => {
      const ergebnis = await empfaengerkreisFachEntfernen(id);
      schliessen();
      if (ergebnis === 'nicht' || ergebnis === 'nur-datei') { flowEinstellungen(); return; }   // die Meldung steht schon da
      if (ergebnis === 'gespeichert' && ui.toast) ui.toast(STRINGS.kreiseFachEntferntToast, 'ok');
      zugangGeaendertDateiFuehren(flowEinstellungen);   // die bisherige Datei öffnet sonst weiter mit dem Fach-Passwort
    },
  });
}

/* Rücknahme Stufe B — Bestätigung vor dem Leeren (dasselbe Muster wie
   `flowEmpfaengerkreisEntfernen`: ein Dialog, keine Rückfrage in zwei Schritten). Eine Handlung
   der Bürgerin — es gibt hier keinen automatischen Auslöser, kein Widerruf setzt diesen Weg
   in Gang. */
function flowVorlageWerteLeeren(vorlageId) {
  const eintrag = (data && Array.isArray(data.importierteVorlagen))
    ? data.importierteVorlagen.find((v) => v && v.id === vorlageId) : null;
  if (!eintrag) return;
  const titel = anzeigeName((eintrag.wortlautQuelle && eintrag.wortlautQuelle.titel) || eintrag.anbieterName, STRINGS.anzeigeSammelVorlage);
  rueckfrageUnumkehrbar({
    titel: STRINGS.vorlagenLeerenTitel,
    koerperHTML: '<p class="einst-hint">' + escapeHTML(STRINGS.vorlagenLeerenText.replace('{titel}', titel)) + '</p>',
    bestaetigenLabel: STRINGS.vorlagenLeerenKnopf,
    onBestaetigen: async (schliessen) => {
      const n = vorlageWerteLeeren(vorlageId);
      schliessen();
      markiereUngespeichert();
      stillGesichertMelden(STRINGS.vorlagenGeleertToast.replace('{n}', String(n)), 'ok');
      renderContent();
    },
  });
}

/* Stufe C (14.12.2026): der Knopf an jeder Erweiterung, die nicht ab Werk kam, und die Liste der Angaben aus entfernten
   Erweiterungen. Beides steht in den Einstellungen, wo steht, woraus das Depot besteht. */
/* data-sc trägt „<art>|<stelle>“: art leer heißt Angaben löschen (stelle in bereicheVerwaisteAlle), sonst Erweiterung entfernen
   (stelle in eingelasseneModule). Die Stelle statt der Kennung: keine technische Markierung im Markup (A485, 07.10.2026). */
function _stufeCKnopfHTML(wert, label) {
  return textElement('button', 'type="button" class="btn-sek" data-sc="' + escapeHTML(wert) + '"', label);
}
function _erweiterungEntfernenKnopfHTML(m, stelle) {
  return !_entfernbareModule(m.typ, m.kennung).raus.length ? '' : ' ' + _stufeCKnopfHTML(1 + '|' + stelle, STRINGS.erweiterungEntfernenKnopf);
}
function _verwaisteAngabenHTML() {
  const liste = bereicheVerwaisteAlle();
  if (!liste.length) return '';
  return textElement('h4', '', STRINGS.verwaistAbschnittTitel) + liste.map((b, stelle) => {
    const kopf = [b.label, b.herausgeberName, b.entferntAm ? STRINGS.verwaistEntferntAm.replace(/{datum}/, () => datumKurz(b.entferntAm)) : '']
      .filter(Boolean).join(' · ');
    return textElement('p', '', [kopf].concat(b.felder.map((f) => labelled(f.label, _antwortWertText(f.wert)))).join(' · '))
      + _stufeCKnopfHTML('|' + stelle, STRINGS.verwaistLoeschenKnopf);
  }).join('');
}
function flowErweiterungEntfernen(stelle) {
  const m = eingelasseneModule()[stelle];
  if (!m) return;
  rueckfrageUnumkehrbar({
    titel: STRINGS.erweiterungEntfernenTitel,
    koerperHTML: textElement('p', '', STRINGS.erweiterungEntfernenText.replace(/{name}/, () => m.name)),
    bestaetigenLabel: STRINGS.erweiterungEntfernenKnopf,
    onBestaetigen: async (schliessen) => {
      erweiterungEntfernen(m.typ, m.kennung, null);
      schliessen();
      markiereUngespeichert();
      flowEinstellungen();
    },
  });
}
function flowVerwaisteAngabenLoeschen(stelle) {
  const b = bereicheVerwaisteAlle()[stelle];
  if (!b) return;
  rueckfrageUnumkehrbar({
    titel: STRINGS.verwaistLoeschenTitel,
    koerperHTML: textElement('p', '', STRINGS.verwaistLoeschenText.replace(/{name}/, () => b.label)),
    bestaetigenLabel: STRINGS.verwaistLoeschenKnopf,
    onBestaetigen: async (schliessen) => {
      verwaisteAngabenLoeschen(b.id);
      schliessen();
      markiereUngespeichert();
      flowEinstellungen();
    },
  });
}

function flowEmpfaengerkreisEntfernen(id) {
  const kreis = empfaengerkreisFinden(id);
  if (!kreis) return;
  rueckfrageUnumkehrbar({
    titel: STRINGS.kreiseEntfernenTitel,
    koerperHTML: textElement('p', 'class="einst-hint"', STRINGS.kreiseEntfernenText),
    bestaetigenLabel: STRINGS.kreiseEntfernenKnopf,
    onBestaetigen: async (schliessen) => {
      const gespeichert = await empfaengerkreisEntfernen(id);
      schliessen();
      if (gespeichert && ui.toast) ui.toast(STRINGS.kreiseEntferntToast, 'ok');
      flowEinstellungen();
    },
  });
}

function _kreisZeileHTML(kreis) {
  const bausteine = (kreis.bausteine || []).map(id => { const b = _empfaengerBausteinById(id); return anzeigeName(b && b.label, STRINGS.anzeigeSammelBaustein); });
  /* Was die Zeile über die letzte Ausgabe sagt: WANN, und WIEVIEL darin stand. Die Zahl ist
     die Zahl der Einheiten der erzeugten Datei — die einzige Rückmeldung, an der die Bürgerin
     merkt, dass ein Häkchen wirklich etwas bewegt hat. */
  const stand = (kreis.letzteAusgabe && kreis.letzteAusgabe.stand)
    ? STRINGS.kreiseStandAusgabe.replace('{datum}', datumKurz(kreis.letzteAusgabe.stand))
      + (kreis.letzteAusgabe.felder
          ? ' · ' + STRINGS.kreiseFelderZahl.replace('{zahl}', String(kreis.letzteAusgabe.felder))
          : '')
    : STRINGS.kreiseStandNie;
  // Die früheren Ausgaben, eingeklappt: der erste Eintrag des Verlaufs ist die letzte Ausgabe darüber, darum ab dem zweiten.
  const frueher = (Array.isArray(kreis.verlauf) ? kreis.verlauf : []).slice(1, 1 + uiMeasure('circleHistoryRows'));   // so viele frühere zeigt die Zeile
  // Jede Verlaufszeile ist reiner Text: Datum und Zahl stammen aus der Depotdatei und gehen maskiert in den Textknoten.
  const verlaufZeile = (v) => (v && v.art === 'qr' ? STRINGS.kreiseVerlaufQr : STRINGS.kreiseVerlaufDatei)
    .replace('{datum}', datumKurz(v && v.stand)).replace('{zahl}', String((v && v.felder) | 0));
  const verlaufHTML = frueher.length
    ? '<details class="einst-hint"><summary>' + escapeHTML(STRINGS.kreiseVerlaufTitel) + '</summary><ul>' +
        frueher.map((v) => '<li>' + escapeHTML(verlaufZeile(v)) + '</li>').join('') +
      '</ul></details>'
    : '';
  const hatFach = empfaengerkreisHatFach(kreis);
  const fachText = hatFach ? STRINGS.kreiseFachAktiv
    : (empfaengerkreisFachVerwaist(kreis) ? STRINGS.kreiseFachVerwaist : STRINGS.kreiseFachInaktiv);
  const verengtOffen = (Array.isArray(kreis.verengt) ? kreis.verengt : []).some((e) => e && e.gesehen === false)
    && !(kreis.bausteine || []).includes('bereich:' + _BEREICH_ORTE.person);   // hat der Kreis die Identität inzwischen, ist nichts mehr zu sagen
  const verengtHTML = verengtOffen
    ? '<div class="hinweis-box" role="note" data-kreis-verengt="' + escapeHTML(kreis.id) + '"><p>' + escapeHTML(STRINGS.kreiseVerengtHinweis) + '</p>' +
        '<button type="button" class="btn btn-sek" data-kreis-identitaet-freigeben="' + escapeHTML(kreis.id) + '">' + escapeHTML(STRINGS.kreiseVerengtIdentitaetKnopf) + '</button> ' +
        '<button type="button" class="btn btn-sek" data-kreis-verengt-gesehen="' + escapeHTML(kreis.id) + '">' + escapeHTML(STRINGS.kreiseVerengtGesehenKnopf) + '</button></div>'
    : '';
  const kopfHTML = '<div class="kreis-zeile" data-kreis="' + escapeHTML(kreis.id) + '">' +
    '<div class="kreis-kopf"><strong>' + escapeHTML(kreis.name) + '</strong></div>' +
    '<p class="einst-hint">' + escapeHTML(bausteine.join(' · ')) + '</p>';
  // Fertiges, oben maskiertes Markup wird einzeln angehängt, nicht zwischen Tags verkettet.
  return [kopfHTML, verengtHTML,
    '<p class="einst-hint">' + escapeHTML(fachText) + '</p>' +
      (hatFach && compartmentLacksFiles(kreis) ? textElement('p', 'class="einst-hint"', STRINGS.kreiseFachOhneDateien) : '') +
    '<p class="einst-hint">' + escapeHTML(stand) + '</p>' + verlaufHTML +
    '<div class="kreis-knoepfe">' +
      (hatFach
        ? '<button type="button" class="btn btn-sek" data-kreis-fach-weg="' + escapeHTML(kreis.id) + '">' +
            escapeHTML(STRINGS.kreiseFachEntfernenKnopf) + '</button>'
        : '<button type="button" class="btn btn-sek" data-kreis-fach="' + escapeHTML(kreis.id) + '">' +
            svgIcon(ICONS.shield) + ' ' + escapeHTML(STRINGS.kreiseFachKnopf) + '</button>') +
      '<button type="button" class="btn btn-sek" data-kreis-datei="' + escapeHTML(kreis.id) + '">' +
        svgIcon(ICONS.fileDown) + ' ' + escapeHTML(STRINGS.kreiseDateiKnopf) + '</button>' +
      (_empfaengerQrLeseUrl() ? '<button type="button" class="btn btn-sek" data-kreis-qr="' + escapeHTML(kreis.id) + '">' +
        svgIcon(ICONS.qrCode) + ' ' + escapeHTML(STRINGS.kreiseQrKnopf) + '</button>' : '') +
      '<button type="button" class="btn btn-sek" data-kreis-aendern="' + escapeHTML(kreis.id) + '">' +
        escapeHTML(STRINGS.kreiseAendernKnopf) + '</button>' +
      '<button type="button" class="btn btn-sek" data-kreis-entfernen="' + escapeHTML(kreis.id) + '">' +
        escapeHTML(STRINGS.kreiseEntfernenKnopf) + '</button>' +
    '</div>' +
  '</div>'].join('');
}

/* D.4 (Rest-Sichten, 26.08.2026) — welche Abschnitte offen bleiben, wenn flowEinstellungen()
   das ganze Modal NEU rendert. Jede Empfängerkreis-Handlung (anlegen/ändern/Fach setzen/
   entfernen) UND der Modul-Einlass rufen flowEinstellungen() nach ihrer eigenen Handlung
   erneut auf, um den ganzen Modal-Körper zu aktualisieren (Zeilen mit `flowEinstellungen();`
   weiter unten) — ohne dieses Gedächtnis fiele der gerade benutzte Abschnitt bei jeder Handlung
   wieder auf "zu" zurück, und der nächste Klick (z. B. "Fach einrichten" direkt nach dem
   Anlegen des Kreises) träfe einen unsichtbaren Knopf hinter einem frisch geschlossenen
   <details>. Reines Sitzungsgedächtnis (kein Speichern, überlebt keinen Neustart). */
const _einstOffenSchluessel = new Set();

/* Hülle für kollabierbare Einstellungen-Abschnitte:
   <details class="einst-abschnitt" data-einst-key="…"><summary>
   <span class="einst-abschnitt-titel">Titel</span><span class="einst-abschnitt-status">
   Kurzstatus</span></summary>Körper</details>. Bewusst eine EIGENE, schlichte Hülle statt der
   Karten-Familie (.feldgruppen-karte/.situation-block/.anfragen-ort) — Einstellungen sind keine
   Datenkarten (s. CSS-Kommentar bei .einst-abschnitt). `kurzstatus` ist optional: nicht jeder
   statische Info-/Aktions-Abschnitt (Sichern & Wiederherstellen, Passwort, Schnellstart,
   Rechtliches) hat einen je-Depot-Zustand, der sich in einem Wort zusammenfassen liesse — ohne
   Kurzstatus bleibt die Zeile auf den Titel beschränkt. `schluessel` ist ein stabiler, von der
   Sprache unabhängiger Bezeichner (nicht der Titeltext) — er überlebt einen Textsatz-Wechsel und
   dient verdrahteEinstellungen() zum Wiederherstellen des offen/zu-Zustands (s. o.). */
// `iconHtml` (optional, fünfter Parameter): ungeschnittenes SVG, VOR dem Titeltext, sichtbar auch
// im ZUGEKLAPPTEN Zustand (steht im <summary>, nicht im Körper) — für den einen Abschnitt, dessen
// Auffindbarkeit NICHT vom Lesen des deutschen Titels abhängen darf (Modul-Einlass, s. Aufrufer).
// Kein Aufrufer außer diesem einen übergibt ihn — die übrigen Abschnitte bleiben unverändert.
// `art` (optional, sechster Parameter, Austausch 11.11.2026): dieselbe Hülle für die Gruppen vor der Herausgabe. `art.daten` ist
// einer der festen Namen in _EINST_ABSCHNITT_DATEN (dann trägt die Hülle `data-<name>` statt `data-einst-key`), `art.offen`
// sagt, ob sie offen steht; der offen/zu-Stand der Einstellungen bleibt davon unberührt.
const _EINST_ABSCHNITT_DATEN = Object.freeze(['export-gruppe', 'h-traegt']);
function _einstAbschnittHTML(schluessel, titel, kurzstatus, koerperHtml, iconHtml, art) {
  const andere = !!(art && _EINST_ABSCHNITT_DATEN.includes(art.daten));
  const offen = (andere ? !!art.offen : _einstOffenSchluessel.has(schluessel)) ? ' open' : '';
  return '<details class="einst-abschnitt" ' + (andere ? 'data-' + art.daten : 'data-einst-key') + '="' + escapeHTML(schluessel) + '"' + offen + '>' +
    '<summary><span class="einst-abschnitt-titel">' + (iconHtml || '') + escapeHTML(titel) + '</span>' +
    (kurzstatus ? '<span class="einst-abschnitt-status">' + escapeHTML(kurzstatus) + '</span>' : '') +
    '</summary>' + koerperHtml + '</details>';
}

/* Bedingung für Weitergaben (MyTerms v1-Schnitt, Teile B und D, 16.09.2026). Die Festlegung ist eine
   Einstellung der Person; ohne sie ändert sich an keiner Ausgabe etwas. Kein „MyTerms" in der Oberfläche. */
const _TERMS_SECTION = 'bedingung';
const _termsLift = async () => { await bedingungFestlegen(null); flowEinstellungen(); };
const _BEDINGUNG_GESPEICHERT = '=';   // der Wert einer gespeicherten Bedingung in der Auswahl; keine Kennung beginnt so
function bedingungAbschnittHTML() {
  const { terms: f, unreadable } = _storedTerms();
  const trenner = ' · ';
  const kurzstatus = f ? (f.bevorzugt.kennung + (f.ausweich ? trenner + f.ausweich.kennung : '')) : unreadable ? STRINGS.termsUnreadableState : STRINGS.einstBedingungKurzstatusKeine;
  const katalog = bedingungskatalog();
  // Eine gespeicherte Bedingung, die der geltende Katalog nicht kennt, steht mit Kennung und Quelle in der Auswahl und ist gewählt.
  const kurz = (q) => q.replace(/^https:\/\/|\/$/g, '');
  const zeilen = (b) => (b && !_bedingungImKatalog(b)
    ? [{ wert: _BEDINGUNG_GESPEICHERT, text: b.kennung + trenner + kurz(b.quelle), gewaehlt: true }] : [])
    .concat(katalog.eintraege.map((e) => ({ wert: e.kennung, text: e.kennung + (e.beispiel ? ' (' + STRINGS.bedingungBeispielMarke + ')' : ''),
      gewaehlt: !!b && b.kennung === e.kennung && b.quelle === e.quelle })));
  const auswahl = (id, b) => '<select id="' + escapeAttr(id) + '" class="eingabe">' +
    '<option value="">' + escapeHTML(STRINGS.bedingungKeine) + '</option>' +
    zeilen(b).map((z) => '<option value="' + escapeHTML(z.wert) + '"' + (z.gewaehlt ? ' selected' : '') + '>' + escapeHTML(z.text) + '</option>').join('') +
    '</select>';
  const quellen = Array.from(new Set((f ? [f.bevorzugt, f.ausweich].filter(Boolean) : []).concat(katalog.eintraege).map((e) => e.quelle)));
  const koerper =
    [STRINGS.bedingungHinweis].concat(unreadable ? STRINGS.termsUnreadableHint : []).map((text) => textElement('p', 'class="einst-hint"', text)).join('') +
    (unreadable ? _stufeCKnopfHTML(_TERMS_SECTION, STRINGS.termsLift) : '') +
    '<div class="feld"><label for="einst-bedingung-bevorzugt">' + escapeHTML(STRINGS.bedingungBevorzugtLabel) + '</label>' +
      auswahl('einst-bedingung-bevorzugt', f && f.bevorzugt) + '</div>' +
    '<div class="feld"><label for="einst-bedingung-ausweich">' + escapeHTML(STRINGS.bedingungAusweichLabel) + '</label>' +
      auswahl('einst-bedingung-ausweich', f && f.ausweich) +
      '<div id="einst-bedingung-fehler" class="feld-inline-fehler" role="alert" hidden></div></div>' +
    '<p class="einst-hint">' + textFolgeHTML(escapeHTML(STRINGS.bedingungKatalogHinweis),
      quellen.map((q) => '<a href="' + escapeHTML(q) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(quellen.length > 1 ? kurz(q) : STRINGS.bedingungQuelleLink) + '</a>').join(trenner)) + '</p>';
  return _einstAbschnittHTML(_TERMS_SECTION, STRINGS.einstAbschnittBedingung, kurzstatus, koerper);
}
function _bedingungAuswahlVerdrahten() {
  const bev = document.getElementById('einst-bedingung-bevorzugt');
  const aus = document.getElementById('einst-bedingung-ausweich');
  if (!bev || !aus) return;
  // Der Stand beim Zeichnen: worauf „gespeichert“ in den zwei Feldern zeigt, auch nachdem die Person etwas anderes gewählt hat.
  const gespeichert = _storedTerms().terms;
  const wahl = (feld, b) => (feld.value === _BEDINGUNG_GESPEICHERT ? b : feld.value) || null;
  const anwenden = async (nurAusweich) => {
    if (nurAusweich && !bev.value) return;   // aufgehoben wird die Festlegung nur an der bevorzugten Bedingung
    modalFeldFehlerLoeschen('einst-bedingung-ausweich', 'einst-bedingung-fehler');
    if (bev.value && bev.value !== _BEDINGUNG_GESPEICHERT && bev.value === aus.value) {
      modalFeldFehlerZeigen('einst-bedingung-ausweich', 'einst-bedingung-fehler', STRINGS.bedingungGleichFehler, true);
      return;
    }
    try { await bedingungFestlegen(wahl(bev, gespeichert && gespeichert.bevorzugt), bev.value ? wahl(aus, gespeichert && gespeichert.ausweich) : null); }
    catch (e) { modalFeldFehlerZeigen('einst-bedingung-ausweich', 'einst-bedingung-fehler', anzeigeSatz(e), true); }
  };
  bev.onchange = () => anwenden(false);
  aus.onchange = () => anwenden(true);
}

function empfaengerkreiseAbschnittHTML() {
  const liste = empfaengerkreiseListe();
  const kurzstatus = STRINGS.einstKreiseKurzstatus.replace('{n}', String(liste.length));
  const koerper =
    textElement('p', 'class="einst-hint"', STRINGS.kreiseHinweis) +
    textElement('p', 'class="einst-hint"', STRINGS.kreiseZweiWegeHinweis) +
    (liste.length ? liste.map(_kreisZeileHTML).join('')
                  : textElement('p', 'class="einst-hint"', STRINGS.kreiseLeer)) +
    '<button type="button" class="btn btn-sek" id="einst-kreis-anlegen">' + svgIcon(ICONS.users) + ' ' +
      escapeHTML(STRINGS.kreiseAnlegenKnopf) + '</button>';
  return _einstAbschnittHTML('kreise', STRINGS.kreiseAbschnitt, kurzstatus, koerper);
}

/* F5 Zug 2 (21.08.2026): `flowVertrauenspersonEinrichten` und `flowVertrauenspersonEntfernen`
   sind mit ihrem Abschnitt entfallen. Ihre Rolle — ein zweites Passwort setzen, seinen Ort
   hinterlegen, den Zugang wieder wegnehmen — trägt `flowEmpfaengerkreisFach` /
   `flowEmpfaengerkreisFachEntfernen`. */

/* Die Ausgangsprüfung am Herkunftsort (Spezifikation 34.7, md5 aa468bfa): steht die Angabe im aufgelösten Text nicht, wird sie beim Anzeigen ERGÄNZT — ein ausgeliefertes
   Produkt verweigert die Anzeige nicht, die Bürgerin trüge den Schaden für einen Fehler, den sie nicht gemacht hat. Die Ergänzung ist NICHT die einzige Prüfung und
   keine stille Reparatur: beim Erzeugen weist der Konfektionierer ein Rezept ohne die Angabe ab (tools/lib/herkunftsort-angaben.js, `rezeptPruefen`), die
   Anwesenheitsregel weist den Text ab (`_herkunftsortAngabeFehlt`), und jede Ergänzung steht in _HERKUNFTSORT_ERGAENZT. `text` ist der Wert von STRINGS[schluessel]. */
const _HERKUNFTSORT_ERGAENZT = [];
function _herkunftsortAusgabe(schluessel, text) {
  const vorhanden = typeof text === 'string' ? text : '';   // ohne Sprache (nacktes Gerüst) liefert STRINGS keinen Text: dann steht nur die Angabe da
  const fehlt = [];
  for (const p of HERKUNFTSORT_ANGABEN.schluessel[schluessel] || []) {
    const wert = p === '{urheberin}' ? HERKUNFTSORT_ANGABEN.urheberin.marke : p === '{lizenz}' ? HERKUNFTSORT_ANGABEN.lizenz : null;
    if (wert && vorhanden.indexOf(wert) < 0 && fehlt.indexOf(wert) < 0) fehlt.push(wert);
  }
  if (!fehlt.length) return vorhanden;
  _HERKUNFTSORT_ERGAENZT.push({ schluessel, fehlt });
  return vorhanden ? vorhanden + ' · ' + fehlt.join(' · ') : fehlt.join(' · ');
}
