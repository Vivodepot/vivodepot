// D3: der Speicherplatz unter der Liste, dieselbe Fußnote wie in der Mappe (Warnung erst ab der Schwelle, U2-ADR-024).
function dokListeSpeicherFussHTML() {
  const b = depotGroesseBytes();
  return (b >= MAPPE_GESAMT_WARNSCHWELLE_BYTES ? '<div class="hinweis-box mappe-groesse-warnung" data-mappe-groesse-warnung>' + escapeHTML(STRINGS.mappeGroesseWarnung) + '</div>' : '') +
    '<p class="mappe-groesse mappe-groesse-fuss" data-dok-liste-groesse>' + escapeHTML(STRINGS.mappeDepotGroesse) + ' <strong>' + escapeHTML(groesseLesbar(b)) + '</strong></p>';
}
// D3: Dateien auf die Seite ziehen, eine oder viele, derselbe Weg wie in der Mappe (flowMappeDateienAblegen).
function _dokListeAblegenVerdrahten(c) {
  const flaeche = c.querySelector('[data-dok-liste-seite]');
  // Umschau: die abgelegte Datei führt erst zum Depot, wie jede Eintrage-Stelle (umschauEinrichten).
  if (!flaeche || typeof flaeche.addEventListener !== 'function' || !(Modus.darfBearbeiten() || imVorschau())) return;
  flaeche.addEventListener('dragover', (e) => { try { e.preventDefault(); flaeche.classList.add('mappe-ziehen-aktiv'); } catch (_) {} });
  flaeche.addEventListener('dragleave', () => flaeche.classList.remove('mappe-ziehen-aktiv'));
  flaeche.addEventListener('drop', (e) => {
    try { e.preventDefault(); } catch (_) {}
    flaeche.classList.remove('mappe-ziehen-aktiv');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) { if (imVorschau()) umschauEinrichten(_dokListeFilter.bereich || null, null); else flowMappeDateienAblegen(Array.from(files)); }
  });
}
/* D3: „+ Dokument“ auf der Seite „Dokumente“. Ein Blatt mit den drei Wegen aus D1 (dieselben data-dok-hinzu-weg-Knöpfe) und der Wahl des
   Bereichs als Knopfreihe wie im Ablage-Dialog der Mappe; vorgewählt ist der Bereich des gesetzten Chips, sonst „Allgemein“. Foto und
   Datei öffnen das Blatt „Neues Dokument“ (flowDokumentHinzufuegen); danach steht die Liste neu. Der Ablageort gehört zu einem Bereich:
   „Ablageort notieren“ springt in dessen Panel und klappt dort die Angaben auf; bei „Allgemein“ ist der Weg gesperrt. */
function dokListeNeuBlattHTML(bereich) {
  return '<div class="dok-hinzu dok-liste-neu-blatt"><div class="dok-hinzu-wege">' +
    '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="foto">' + svgIcon(ICONS.camera, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuFoto) + '</span></button>' +
    '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="datei">' + svgIcon(ICONS.fileText, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuDatei) + '</span></button>' +
    '<button type="button" class="btn btn-sek dok-hinzu-weg" data-dok-hinzu-weg="ort"' + (bereich === MAPPE_BEREICH_DEFAULT ? ' disabled="" aria-describedby="dok-liste-neu-ort-grund"' : '') + '>' + svgIcon(ICONS.mapPin, 'iconRow') + '<span>' + escapeHTML(STRINGS.dokHinzuOrt) + '</span></button>' +
    '</div><p class="sektor-intro dok-liste-neu-ort-grund" id="dok-liste-neu-ort-grund"' + (bereich === MAPPE_BEREICH_DEFAULT ? '' : ' hidden=""') + '>' + escapeHTML(STRINGS.dokListeOrtNurBereich) + '</p>' +
    '<div role="group" aria-labelledby="dok-liste-neu-bereich-titel"><div class="doku-label" id="dok-liste-neu-bereich-titel">' + escapeHTML(STRINGS.mappeBereichFrage) + '</div>' + mappeBereichKnopfreiheHTML(bereich) + '</div></div>';
}
function flowDokListeNeu() {
  // Umschau: „+ Dokument“ führt erst zum Depot, wie jede Eintrage-Stelle (umschauEinrichten).
  if (imVorschau()) { umschauEinrichten((_dokListeFilter && _dokListeFilter.bereich) || null, null); return; }
  const vorwahl = (_dokListeFilter && _dokListeFilter.bereich) ? _dokListeFilter.bereich : MAPPE_BEREICH_DEFAULT;
  const zu = ui.modal({ titel: STRINGS.dokHinzuTitel, koerperHTML: dokListeNeuBlattHTML(vorwahl), blatt: true,
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (sch) => sch(), ohneAbbrechen: true });
  const blatt = document.querySelector('.dok-liste-neu-blatt');
  if (!blatt) return;
  const reihe = blatt.querySelector('#mappe-bereich');
  const gewaehlt = () => { const b = reihe && reihe.querySelector('.mappe-bereich-opt.aktiv'); return b ? b.getAttribute('data-bereich') : MAPPE_BEREICH_DEFAULT; };
  const ortKnopf = blatt.querySelector('[data-dok-hinzu-weg="ort"]');
  blatt.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach((b) => {
    b.onclick = () => {
      blatt.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach((x) => x.classList.remove('aktiv'));
      b.classList.add('aktiv');
      const ohneBereich = gewaehlt() === MAPPE_BEREICH_DEFAULT;
      if (ortKnopf) {   // der Verweis auf den Grund nur, solange der Weg gesperrt ist (sonst läse ein Screenreader ihn am offenen Knopf)
        ortKnopf.disabled = ohneBereich;
        if (ohneBereich) ortKnopf.setAttribute('aria-describedby', 'dok-liste-neu-ort-grund'); else ortKnopf.removeAttribute('aria-describedby');
      }
      const grund = blatt.querySelector('#dok-liste-neu-ort-grund');
      if (grund) grund.hidden = !ohneBereich;
    };
  });
  blatt.querySelectorAll('[data-dok-hinzu-weg]').forEach((k) => {
    k.onclick = () => {
      const weg = k.getAttribute('data-dok-hinzu-weg'), bereich = gewaehlt();
      if (typeof zu === 'function') zu();
      if (weg !== 'ort') { flowDokumentHinzufuegen(bereich, weg, () => renderContent()); return; }
      if (bereich === MAPPE_BEREICH_DEFAULT) return;
      oeffneSektor(bereich);
      const hinzu = document.getElementById('content') && document.getElementById('content').querySelector('.dok-hinzu');
      const ort = hinzu && hinzu.querySelector('[data-dok-hinzu-weg="ort"]');
      if (ort && ort.getAttribute('aria-expanded') !== 'true' && typeof ort.click === 'function') ort.click();
      if (ort && typeof ort.scrollIntoView === 'function') ort.scrollIntoView({ block: 'center' });
    };
  });
}
function verdrahteDokumente(c) {
  const host = c.querySelector('#dok-liste-host');
  const chipsHost = c.querySelector('#dok-liste-chips-host');
  const neuZeichnen = () => {   // nur Chips und Liste neu, die Suche behält den Fokus
    if (chipsHost) chipsHost.innerHTML = _dokListeChipsHTML();
    if (host) host.innerHTML = dokumenteListeHTML(_dokListeFilter);
    verdrahteDokumente(c);
  };
  const zurMappe = c.querySelector('[data-dok-liste-mappe]');
  if (zurMappe) zurMappe.onclick = oeffneMappe;
  const neu = c.querySelector('[data-dok-liste-neu]');
  if (neu) neu.onclick = flowDokListeNeu;
  const bestand = c.querySelector('[data-dok-liste-bestand]');
  if (bestand) bestand.onclick = flowBestandDialog;
  const suche = c.querySelector('#dok-liste-suche');
  if (suche) suche.oninput = () => { _dokListeFilter.suche = suche.value; if (host) { host.innerHTML = dokumenteListeHTML(_dokListeFilter); _dokListeZeilenVerdrahten(host); } };
  c.querySelectorAll('[data-dok-liste-bereich]').forEach((b) => {
    b.onclick = () => { _dokListeFilter.bereich = b.getAttribute('data-dok-liste-bereich') || ''; _dokListeFilter.mitErinnerung = false; neuZeichnen(); };
  });
  c.querySelectorAll('[data-dok-liste-erinnerung]').forEach((b) => {
    b.onclick = () => { _dokListeFilter.mitErinnerung = !_dokListeFilter.mitErinnerung; neuZeichnen(); };
  });
  if (host) _dokListeZeilenVerdrahten(host);
}
// Zeile antippen: mit Datei die Vorschau, sonst das Dokument in seinem Bereich. Enter und Leertaste wie ein Klick.
function _dokListeZeilenVerdrahten(host) {
  host.querySelectorAll('[data-dok-liste-id]').forEach((row) => {
    const los = () => {
      const ref = row.getAttribute('data-mappe-id');
      if (ref) flowMappeVorschau(ref); else prueftermineSpringeZuDokument(row.getAttribute('data-dok-liste-id'));
    };
    row.onclick = los;
    row.onkeydown = (ev) => { if (ev && (ev.key === 'Enter' || ev.key === ' ')) { if (typeof ev.preventDefault === 'function') ev.preventDefault(); los(); } };
  });
}
/* Eine Datei, die ein Ablageweg ohne Datensatz in die Mappe gelegt hat (Mappe-Upload, Import), bekommt ihren Datensatz beim nächsten
   Öffnen des Depots (dokumenteVerwaisteAufnehmen, Migration). Bis dahin zeigt die Liste sie als Zeile aus der Mappe: gleiche Form,
   Vorschau über data-mappe-id. Das Zeichnen schreibt nichts, auch nicht in der Umschau oder einem nur lesbar geöffneten Depot.
   Eine Datei, auf die ein Feld zeigt (Profilfoto), ist kein Dokument und steht hier nicht. Probe: tests/dokumente-liste-d2.test.js. */
function _dokListeDateienOhneDatensatz(opt) {
  const o = opt || {};
  if (!data || !Array.isArray(data.mappe) || !data.mappe.length || o.mitErinnerung) return [];
  const belegt = _mappeVerweiseInFeldern(data);
  for (const d of (Array.isArray(data.dokumente) ? data.dokumente : [])) if (d && d.mappeRef && typeof d.mappeRef.ref === 'string') belegt.add(d.mappeRef.ref);
  const q = _suchForm(o.suche || '').trim();
  const out = [];
  for (const m of data.mappe) {
    if (!m || typeof m.id !== 'string' || belegt.has(m.id)) continue;
    const sektorId = (m.bereich && m.bereich !== MAPPE_BEREICH_DEFAULT) ? String(m.bereich) : '';
    if (o.bereich && sektorId !== o.bereich) continue;
    const sek = SEKTOR_BY_ID[sektorId];
    const bereichLabel = (sek && sek.label) || '';
    const name = String(m.beschriftung || m.dateiname || '');
    if (q && ![name, bereichLabel].some((f) => _suchForm(f).indexOf(q) >= 0)) continue;
    const foto = /^image\//.test(String(m.mime || ''));
    out.push({ id: 'mappe:' + m.id, mappeId: m.id, name, sektorId, bereichLabel, ort: '', art: { datei: !foto, foto, ort: false },
      stufe: null, faelligAm: null, erstelltAm: m.hinzugefuegtAm || '', erinnerung: false });
  }
  return out;
}
// Die Liste samt Dateien ohne Datensatz: diese gehören zu „Zuletzt hinzugefügt“ (jüngste zuerst).
function _dokListeGruppen(opt, jetzt) {
  const l = dokumenteListe(opt, jetzt);
  const extra = _dokListeDateienOhneDatensatz(opt);
  if (!extra.length) return l;
  const zuletzt = l.zuletzt.concat(extra).sort((a, b) => String(b.erstelltAm).localeCompare(String(a.erstelltAm)));
  return { baldFaellig: l.baldFaellig, zuletzt, anzahl: l.anzahl + extra.length };
}
function _dokListeRef(z) {
  if (z.mappeId) return z.mappeId;
  const doc = dokumentLesen(z.id);
  return (doc && doc.mappeRef && typeof doc.mappeRef.ref === 'string' && mappeEintrag(doc.mappeRef.ref)) ? doc.mappeRef.ref : '';
}
// Tafel 9: die Dokumente eines Bereichs als Reihe mit „Alle n ›“ und „+“. Mit Bearbeiten-Recht steht sie immer, leer nur mit „+“
// (eine Tür für alles, Tafel 10); ohne Recht und ohne Dokument steht nichts.
function dokumenteKarteHTML(sektorId, darf) {
  const l = _dokListeGruppen({ bereich: sektorId });
  const zeilen = l.baldFaellig.concat(l.zuletzt);
  if (!zeilen.length && !darf) return '';
  let h = '<div class="sektion sektion-mappe dok-liste-karte" data-dok-liste-karte="' + escapeAttr(sektorId) + '">' +
    '<div class="dok-liste-karte-kopf"><h2 class="doku-gruppe-titel dok-liste-karte-titel">' + escapeHTML(STRINGS.mappeBereichBlockTitel) + '</h2>' +
    (zeilen.length ? '<button type="button" class="btn-dezent" data-dok-liste-alle="' + escapeAttr(sektorId) + '">' +
      escapeHTML(String(STRINGS.dokListeAlleAnzahl || '').replace('{n}', String(zeilen.length))) + ' ' + escapeHTML(uiGlyph('next')) + '</button>' : '') + '</div>' +
    '<div class="dok-liste-reihe">';
  for (const z of zeilen) {
    const ref = _dokListeRef(z);
    h += '<div class="dok-liste-kachel" role="button" tabindex="0" data-dok-liste-id="' + escapeAttr(z.id) + '"' + (ref ? ' data-mappe-id="' + escapeAttr(ref) + '"' : '') + '>' +
      '<span class="dok-liste-kachel-bild">' + _dokListeSymbolHTML(z, 'iconAdd') + '</span><span class="dok-liste-kachel-name">' + escapeHTML(z.name || '—') + '</span></div>';
  }
  // Das „+“ trägt den Namen des Hinzufügen-Blatts (Wagen D1), solange es den nicht gibt, den der Mappe.
  if (darf) h += '<button type="button" class="dok-liste-kachel dok-liste-plus" data-dok-liste-plus="' + escapeAttr(sektorId) + '" aria-label="' +
    escapeAttr(STRINGS.dokHinzuTitel || STRINGS.mappeHinzufuegen) + '"><span class="dok-liste-kachel-bild">' + svgIcon(ICONS.plus, 'iconAdd') + '</span></button>';
  return h + '</div></div>';
}
function verdrahteDokumenteKarte(c) {
  c.querySelectorAll('[data-dok-liste-karte]').forEach((k) => {
    _dokListeZeilenVerdrahten(k);
    k.querySelectorAll('[data-dok-liste-alle]').forEach((b) => { b.onclick = () => oeffneDokumente(b.getAttribute('data-dok-liste-alle')); });
    // „+“ führt zum Hinzufügen des Bereichs (Wagen D1, .dok-hinzu im Dokument-Panel): dorthin rollen, Fokus auf den ersten Weg, Ring
    // wie beim Sprung zu einem Feld. Die Person wählt den Weg selbst. Fehlt das Blatt, der Ablageweg der Mappe.
    k.querySelectorAll('[data-dok-liste-plus]').forEach((b) => {
      b.onclick = () => {
        const ziel = c.querySelector('.dok-hinzu');
        if (!ziel) { flowMappeUpload(b.getAttribute('data-dok-liste-plus')); return; }
        if (typeof ziel.scrollIntoView === 'function') ziel.scrollIntoView({ block: 'center' });
        const weg = ziel.querySelector('[data-dok-hinzu-weg]');
        if (weg && typeof weg.focus === 'function') weg.focus();
        ziel.classList.add('feld-hervorgehoben');
        _ohneProzessHalt(setTimeout(() => { try { ziel.classList.remove('feld-hervorgehoben'); } catch (e) { /* egal */ } }, 2600));
      };
    });
  });
}
function renderMappe() {
  const c = document.getElementById('content');
  const eintraege = (data && Array.isArray(data.mappe)) ? data.mappe : [];
  let html = '<div class="content-narrow" data-mappe-ziel>' +
    '<div class="bereich-kopf"><span class="ico">' + icon('folder', 'iconHeading') + '</span><h2>' + escapeHTML(STRINGS.mappeTitel) + '</h2></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.mappeEinfuehrung) +
    // „Seitenleiste" (10.08.2026), Zug 2: „Was hier hineingehört" verlässt die
    // Navigation und wird ein Verweis hier (kein eigener Sidebar-Eintrag mehr, der dasselbe versprach
    // wie die Bereiche, damals dreizehn). Seit Befund UX-DOKUMENT-ABLEGEN (30.10.2026) öffnet er als Dialog.
    (bestandsAuswahlHatLagen() ? '<p class="sektor-intro"><button class="btn-dezent" id="mappe-bestand-link">' + escapeHTML(STRINGS.navBestand) + '</button></p>' : '') +
    '<div class="bereich-aktionen"><button class="btn" id="mappe-add"><span class="ico">' + svgIcon(ICONS.plus, 'iconButton') + '</span> ' + escapeHTML(STRINGS.mappeHinzufuegen) + '</button></div>';
  if (!eintraege.length) {
    html += textElement('div', 'class="hinweis-box"', STRINGS.mappeLeer);
  } else {
    html += '<input type="search" class="mappe-suche" id="mappe-suche" placeholder="' + escapeHTML(STRINGS.mappeSuchePlatzhalter) + '">';
    html += '<div id="mappe-liste-host">' + mappeListeHTML(eintraege) + '</div>';
  }
  // U2-ADR-024: Gesamt-Speicherplatz als dezente Fuß-Notiz UNTEN — nicht als prominente Zahl über der
  // (womöglich leeren) Mappe, wo sie wie eine Eigenschaft der Mappe wirkte.
  const _mappeGroesseJetzt = depotGroesseBytes();
  // Zug 2 (Speichergrenzen, 12.08.2026) — erscheint NUR ab der Warnschwelle, an genau der Stelle,
  // an der die Bürgerin ohnehin schon die Gesamtgröße sieht. Keine dauerhafte Prozentzahl/
  // Fortschrittsleiste (Auftragsvorgabe) — sie zeigt sich, wenn sie gebraucht wird.
  if (_mappeGroesseJetzt >= MAPPE_GESAMT_WARNSCHWELLE_BYTES) {
    html += '<div class="hinweis-box mappe-groesse-warnung" data-mappe-groesse-warnung>' + escapeHTML(STRINGS.mappeGroesseWarnung) + '</div>';
  }
  html += '<p class="mappe-groesse mappe-groesse-fuss">' + escapeHTML(STRINGS.mappeDepotGroesse) +
    ' <strong>' + escapeHTML(groesseLesbar(_mappeGroesseJetzt)) + '</strong></p>';
  html += '</div>';
  c.innerHTML = html;
  const bestandLink = document.getElementById('mappe-bestand-link');
  if (bestandLink) bestandLink.onclick = flowBestandDialog;
  const add = document.getElementById('mappe-add');
  if (add) add.onclick = () => flowMappeUpload();
  // Mappe M1 (14.11.2026): Dateien lassen sich auf die Mappe ziehen, eine oder viele; derselbe Weg wie die Wahl über den Knopf.
  const flaeche = c.querySelector('[data-mappe-ziel]');
  if (flaeche) {
    flaeche.addEventListener('dragover', (e) => { try { e.preventDefault(); flaeche.classList.add('mappe-ziehen-aktiv'); } catch (_) {} });
    flaeche.addEventListener('dragleave', () => flaeche.classList.remove('mappe-ziehen-aktiv'));
    flaeche.addEventListener('drop', (e) => {
      try { e.preventDefault(); } catch (_) {}
      flaeche.classList.remove('mappe-ziehen-aktiv');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) flowMappeDateienAblegen(Array.from(files));
    });
  }
  const host = document.getElementById('mappe-liste-host');
  if (host) {
    verdrahteMappeListe(host);
    const suche = document.getElementById('mappe-suche');
    if (suche) suche.oninput = () => {
      host.innerHTML = mappeListeHTML(mappeSuche(eintraege, suche.value));   // nur die Liste neu, Fokus bleibt
      verdrahteMappeListe(host);
    };
  }
}
// Vorschau eines Eintrags: Bild im Modal, bei einem PDF Name und Größe (kein Rahmen, s. unten), sonst Hinweis.
// U2-ADR-049: Feld-Übernahme aus einem autoritativen Original. Nur Typen MIT `uebernahmeFormat` (heute IPS —
// der bestehende fhir-ips-Mapper, formats/fhir-reader.js). Liest das verbatim Original READ-ONLY und baut den bestehenden
// Import-Plan (neu/gleich/konflikt). Liefert den Plan — oder null (kein Mapper / nicht autoritativ / unlesbar).
function originalFieldsPlan(mappeId) {
  const e = mappeEintrag(mappeId);
  if (!e || !e.autoritativ) return null;
  const def = _autoritativTypDef(originalKind(e));
  if (!def || !def.uebernahmeFormat) return null;   // Lab/HDR: kein Bürgerfeld-Mapper → keine Übernahme
  const text = _autoritativKlartext(e);
  if (text == null) return null;
  return importPlan(def.uebernahmeFormat, text);
}

// UI: „Werte übernehmen" — additive Feld-Übernahme in die flachen Felder über die BESTEHENDE Vorschau
// (neu/gleich/konflikt + Anwenden). Das autoritative Original bleibt read-only und unberührt (nur gelesen).
function flowMappeWerteUebernehmen(mappeId) {
  const plan = originalFieldsPlan(mappeId);
  if (!plan || plan.ungueltig) { ui.toast(importPlanAbweisungText(plan), 'fehler'); return; }
  flowImportVorschau(plan);
}

/* Aktive Inhalte einer Datei Dritter (16.10.2026, Befund AUSGABE-AKTIVE-INHALTE-UNGEPRUEFT; Entscheidung: Hinweis mit Bestätigung,
   ihre Datei, ihre Entscheidung). Gezeigt wird nur ein echter Fund; eine Datei, die nicht prüfbar ist, bleibt still. Die Bytes
   bleiben unverändert. */
/* Amtliche Vorlagen ohne Hinweis (Entscheidung 16.10.2026): eine Datei, deren sha256 auf der Liste steht, bekommt keinen Hinweis,
   gleich aus welcher Quelle die Person sie mitbringt. Die Liste kommt aus dem Produkt (Ab-Werk), das Gerüst trägt keine. */
function _amtlicheVorlagenHashes() {
  const modul = (typeof AB_WERK_AMTLICHE_VORLAGEN !== 'undefined') ? AB_WERK_AMTLICHE_VORLAGEN : null;
  const liste = (modul && Array.isArray(modul.vorlagen)) ? modul.vorlagen : [];
  return new Set(liste.map((v) => String((v && v.sha256) || '').toLowerCase()).filter(Boolean));
}
async function mappeAktiveInhalte(e) {
  const roh = _autoritativRohBytes(e);
  if (!roh) return [];
  let r;
  try { r = ausgabeInhaltPruefen(roh, e.mime); } catch (_) { return []; }
  // Ausfüllbare Felder allein sind bei Dateien Dritter kein Fund: amtliche Formulare tragen sie fast immer, und Felder führen nichts aus.
  const aktiv = r.aktiv.filter((a) => a !== 'felder');
  if (!aktiv.length) return [];
  const amtlich = _amtlicheVorlagenHashes();
  if (amtlich.size && !aktiv.includes('schutzliste')) {
    try {
      const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', roh)), (x) => x.toString(16).padStart(2, '0')).join('');
      if (amtlich.has(h)) return [];
    } catch (_) { /* ohne Hash bleibt der Fund stehen */ }
  }
  const satz = { skript: STRINGS.mappeAktivSkript, aktion: STRINGS.mappeAktivAktion, formular: STRINGS.mappeAktivFormular,
    programm: STRINGS.mappeAktivProgramm, svgSkript: STRINGS.mappeAktivSvgSkript, typ: STRINGS.mappeAktivTyp, schutzliste: STRINGS.mappeAktivSchutzliste };
  return aktiv.map((a) => satz[a] || a);   // ein fehlender Satz verschluckt nie einen Fund
}
async function mappeAktivBestaetigen(fundeOderPromise, weiter) {
  const funde = (await fundeOderPromise) || [];
  if (!funde.length) return weiter();
  ui.modal({
    titel: STRINGS.mappeAktivTitel,
    koerperHTML: '<p>' + escapeHTML(STRINGS.mappeAktivHinweis.replace('{liste}', funde.join(STRINGS.mappeAktivTrenner))) + '</p><p>' + escapeHTML(STRINGS.mappeAktivFrage) + '</p>',
    primaerLabel: STRINGS.mappeAktivWeiter,
    onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); weiter(); },
  });
}

/* D49 (17.11.2026): die Angaben eines Dokuments in seiner Vorschau. Dateiname, Name und Bereich kommen aus dem Eintrag und gehen maskiert
   in die Seite; die Größe ist die gespeicherte Größe der Datei, sonst die des Inhalts. */
function mappeDetailAngabenHTML(e) {
  return '<div class="mappe-detail-angaben" data-mappe-angaben>' +
    '<p class="mappe-vorschau-datei">' + escapeHTML(e.dateiname || e.beschriftung || '') + ' · ' +
      escapeHTML(STRINGS.mappeDetailImDepot.replace('{umfang}', groesseLesbar(Number(e.groesse) || dataUrlGroesse(e.inhalt)))) + '</p>' +
    '<dl class="mappe-detail-felder">' +
      '<dt>' + escapeHTML(STRINGS.mappeDetailName) + '</dt><dd>' + escapeHTML(e.beschriftung || e.dateiname || '—') + '</dd>' +
      '<dt>' + escapeHTML(STRINGS.mappeDetailBereich) + '</dt><dd>' + escapeHTML(mappeBereichLabel(e.bereich)) + '</dd>' +
    '</dl></div>';
}
function flowMappeVorschau(id) {
  const e = mappeEintrag(id);
  if (!e) return;
  const titel = e.beschriftung || e.dateiname || STRINGS.mappeVorschauTitel;
  /* 16.09.2026 (v1-Blocker Sicherheit): Beschriftung, Dateiname und Inhalt kommen aus der Datei. Der
     Titel geht maskiert ins Modal, der Inhalt nur als passende data:-URL und maskiert ins Attribut —
     vorher stand `e.inhalt` roh in `src="…"`, und ein Anführungszeichen darin setzte `onerror`. */
  const _inhaltBild = _mappeInhaltAlsQuelle(e.inhalt, 'bild');
  const _inhaltPdf = _mappeInhaltAlsQuelle(e.inhalt, 'pdf');
  const _bildungTyp = e.autoritativ ? heldOriginalOf(originalKind(e)) : null;
  let koerperHTML;
  if (/^image\//.test(e.mime || '') && _inhaltBild) {
    koerperHTML = '<img class="mappe-vorschau-bild" src="' + escapeHTML(_inhaltBild) + '" alt="">';
  } else if (e.mime === 'application/pdf' && _inhaltPdf) {
    /* 17.11.2026 (PDF im Depot ansehen): unter Name und Größe erscheinen die Seiten als Bild, gezeichnet von der eingebetteten
       PDF-Anzeige (mappePdfSeitenZeichnen). Kein Rahmen: der frühere `blob:`-Rahmen scheiterte an der Richtlinie (Befund
       PDF-VORSCHAU-VON-CSP-BLOCKIERT, 15.10.2026, tests/e2e/pdf-vorschau-rahmen.spec.js), und die Richtlinie bleibt bis auf
       den sha256 des Blocks unverändert. Gelingt das Zeichnen nicht, steht dort der bisherige Hinweis. Name und Größe nennt die
       Angaben-Zeile darüber (D49, mappeDetailAngabenHTML), einmal. */
    koerperHTML = '<div class="mappe-pdf-seiten" data-pdf-seiten></div>';
  } else if (_hasDocumentView(e)) {
    // U2-ADR-076 (Gazelle „Renders"): das vom Aussteller gelieferte Narrative sicher rendern (Allowlist-
    // Rebuild); kein Narrative → ehrlicher Hinweis, kein Ersatztext. Der Renderer liest nur (verbatim bleibt).
    const _klartext = _autoritativKlartext(e);
    const ansicht = documentViewHTML(_klartext);   // Narrative + strukturierte Messwerte
    koerperHTML = _documentCheckHTML(_klartext) + (ansicht
      ? '<div class="mappe-narrativ">' + ansicht + '</div>'
      : textElement('div', 'class="hinweis-box"', STRINGS.mappeNarrativKeins));
  } else if (!_bildungTyp) {
    koerperHTML = textElement('div', 'class="hinweis-box"', STRINGS.mappeKeineVorschau);
  } else {
    koerperHTML = '';
  }
  /* D49 nach der freigegebenen Fassung 2 „Dokumente einfach“ (31.10.2026, Tafel 3): über dem Inhalt die Datei mit „Im Depot · Größe“, darunter
     wenige Angaben, Name und Bereich. Felder, die der Eintrag nicht trägt (Seitenzahl, Angaben des Dokuments selbst), stehen hier nicht. */
  // 05.11.2026: über dem Inhalt eines Originals steht, woher es kommt: Aussteller und Tag des Einlesens, in der Gestalt der
  // Meta-Zeile der Liste. Der Aussteller stammt aus der Datei (importAutoritativDokument), er ist keine Prüfaussage.
  if (e.autoritativ && e.aussteller) {
    const _herkunft = (e.importDatum || e.hinzugefuegtAm)
      ? STRINGS.mappeHerkunftZeile.replace('{datum}', () => datumKurz(e.importDatum || e.hinzugefuegtAm)).replace('{aussteller}', () => e.aussteller)
      : e.aussteller;
    const _herkunftHTML = '<p class="mappe-eintrag-meta" data-mappe-herkunft>' + escapeHTML(_herkunft) + '</p>';
    koerperHTML = _herkunftHTML + koerperHTML;
  }
  koerperHTML = mappeDetailAngabenHTML(e) + koerperHTML;
  // Bildungsnachweis (U2-ADR-443/445): die App prüft Siegel bzw. Beweis nicht und sagt es — wem vorgezeigt
  // wird, prüft. Ein gebackener Badge zeigt darüber sein Bild.
  if (_bildungTyp) koerperHTML += '<div class="hinweis-box">' + escapeHTML(_bildungTyp.hinweis) + '</div>';
  // v867: Gültigkeit und Status des Nachweises, aus dem Original gelesen.
  if (_bildungTyp) koerperHTML += nachweisGueltigkeitHTML(mappeNachweisGueltigkeit(e));
  // Prüfhinweis (14.10.2026): Bildung trägt ihn im Hinweis oben; FHIR und PDF nur bei erkannter Signatur. Dazu der Text zum Kopieren für die Stelle.
  const _pruefArt = mappePruefArt(e);
  // Der Fund kommt asynchron (der Hash für die amtlichen Vorlagen); der Platz steht verborgen bereit, die Knöpfe warten auf ihn.
  const _aktivFunde = mappeAktiveInhalte(e);
  koerperHTML += '<div class="hinweis-box" data-mappe-aktiv hidden></div>';
  if (_pruefArt === 'signatur') koerperHTML += textElement('div', 'class="hinweis-box"', STRINGS.mappeFremdPruefHinweis);
  if (_pruefArt) {
    koerperHTML += '<details data-pruef-kopie><summary class="einst-hint">' + escapeHTML(STRINGS.mappePruefKopieKnopf) + '</summary>' +
      // Der Text lässt sich markieren und kopieren; kein Zugriff auf die Zwischenablage.
      '<p class="einst-hint" data-pruef-kopie-text tabindex="0">' + escapeHTML(mappePruefKopieText(_pruefArt)) + '</p></details>';
  }
  // U2-ADR-049: bei einem autoritativen Original eines Typs MIT Feld-Mapper (heute IPS) und in bearbeitbarem
  // Modus optional „Werte übernehmen" anbieten — additiv in die flachen Felder, Original bleibt read-only.
  const _mDef = (e.autoritativ && Modus.darfBearbeiten()) ? _autoritativTypDef(originalKind(e)) : null;
  const _uebernahme = !!(_mDef && _mDef.uebernahmeFormat);
  if (_uebernahme) {
    koerperHTML += '<p class="einst-hint">' + escapeHTML(_mDef.uebernahmeHinweis || STRINGS.mappeUebernehmenHinweis) + '</p>' +
      '<button type="button" class="btn btn-sek" data-mappe-uebernehmen="' + escapeHTML(id) + '">' +
      svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.mappeUebernehmenKnopf) + '</button>';
  }
  // U2-ADR-086 (autoritative Originale) + Zug 4b (Auftrag „Erfolg ohne Wirkung", 08.08.2026,
  // eigene Uploads) — Herunterladen für JEDEN Eintrag mit Inhalt. Vorher nur für `autoritativ`
  // (FHIR-Import) gebaut; ein selbst abgelegtes PDF/Bild hatte nie einen Weg zurück aus der Mappe.
  if (e.inhalt) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-herunterladen="' + escapeHTML(id) + '">' +
      (e.autoritativ && ybGesundheitStandard(e) ? ybZeichenFuerQuelle('download', e) : svgIcon(ICONS.fileText)) + ' ' + escapeHTML(STRINGS.mappeHerunterladenKnopf) + '</button>';
  }
  // Verwahrung V1: neben dem Original (byte-gleich) die Hülle mit Verwahrungsnachweis.
  if (e.autoritativ && e.inhalt) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-verwahrung="' + escapeHTML(id) + '">' +
      (ybGesundheitStandard(e) ? ybZeichenFuerQuelle('download', e) : svgIcon(ICONS.fileText)) + ' ' + escapeHTML(STRINGS.mappeVerwahrungKnopf) + '</button>';
  }
  // The document of the person from the held original (22.10.2026), for the types whose format module names it (personDocumentType).
  const personType = e.inhalt ? personDocumentType(e) : null;
  if (personType) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-person-document="' + escapeHTML(id) + '">' +
      ybZeichenFuerQuelle('download', e) + ' ' + escapeHTML(STRINGS[personType.texte.button]) + '</button>';
  }
  // Maschine, PDF, QR (29.11.2026): ein Dokumenttyp mit PDF-Template auch als PDF (flowOriginalPdf).
  if (e.inhalt && originalPdfTemplate(e)) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-pdf="' + escapeHTML(id) + '">' +
      ybZeichenFuerQuelle('download', e) + ' ' + escapeHTML(STRINGS.btnPdf) + '</button>';
  }
  // U2-ADR-047: autoritative Originale sicher weitergeben (SHL-Provider-Weg, manueller Host). SMART Health
  // Links tragen FHIR — ein Bildungsnachweis (U2-ADR-443) geht über den Download oben, nicht hierüber.
  if (e.autoritativ && !heldOriginalOf(originalKind(e))) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-link="' + escapeHTML(id) + '">' +
      (ybGesundheitStandard(e) ? ybZeichenFuerQuelle('share', e) : svgIcon(ICONS.fileText)) + ' ' + escapeHTML(_linkText('knopf')) + '</button>';
  }
  // An eine Stelle senden (Nachtrag zu U2-ADR-512, 29.11.2026): nur ein FHIR-Original, dessen Art eine signiert eingelassene
  // Gegenstelle annimmt (_mappeSendenAngebot).
  if (_mappeSendenAngebot(e)) {
    koerperHTML += '<button type="button" class="btn btn-sek" data-mappe-senden="' + escapeHTML(id) + '">' +
      ybZeichenFuerQuelle('share', e) + ' ' + escapeHTML(STRINGS.austauschSendenKnopf) + '</button>';
  }
  // U2-ADR-045 (Nachtrag): jeder Mappe-Eintrag ist entfernbar — „es ist ihre Datei". Zweistufige
  // Bestätigung (ehrliche Warnung bei autoritativen Originalen) in flowMappeEntfernen.
  koerperHTML += '<button type="button" class="btn btn-sek btn-sek-warnung" data-mappe-entfernen="' + escapeHTML(id) + '">' +
    escapeHTML(STRINGS.mappeEntfernenKnopf) + '</button>';
  ui.modal({
    titel, koerperHTML, primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (s) => s(),
    ohneAbbrechen: true,
  });
  const _mbox = document.getElementById('modal-inhalt');
  if (_mbox && _mbox.querySelector) {
    if (_uebernahme) { const b = _mbox.querySelector('[data-mappe-uebernehmen]'); if (b) b.onclick = () => flowMappeWerteUebernehmen(id); }
    const bHerunterladen = _mbox.querySelector('[data-mappe-herunterladen]');
    // Jeder Weg hinaus fragt bei einem Fund einmal nach (ein Wächter in der Suite hält die drei Wege).
    if (bHerunterladen) bHerunterladen.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => (e.autoritativ ? flowMappeOriginalHerunterladen(id) : flowMappeEigenesHerunterladen(id)));
    const bVw = _mbox.querySelector('[data-mappe-verwahrung]'); if (bVw) bVw.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => flowMappeVerwahrungHerunterladen(id));
    const bEl = _mbox.querySelector('[data-mappe-person-document]'); if (bEl) bEl.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => flowPersonDocumentDownload(id));
    const bPdf = _mbox.querySelector('[data-mappe-pdf]'); if (bPdf) bPdf.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => flowOriginalPdf(id));
    const bLink = _mbox.querySelector('[data-mappe-link]'); if (bLink) bLink.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => flowDocumentLink(id));
    const bSenden = _mbox.querySelector('[data-mappe-senden]'); if (bSenden) bSenden.onclick = () => mappeAktivBestaetigen(_aktivFunde, () => flowMappeSenden(id));
    _aktivFunde.then((funde) => {
      const feld = _mbox.querySelector('[data-mappe-aktiv]');
      if (feld && funde.length) { feld.textContent = STRINGS.mappeAktivHinweis.replace('{liste}', funde.join(STRINGS.mappeAktivTrenner)); feld.hidden = false; }
    });
    const bDel = _mbox.querySelector('[data-mappe-entfernen]'); if (bDel) bDel.onclick = () => flowMappeEntfernen(id);
    const _pdfFlaeche = _mbox.querySelector('[data-pdf-seiten]');
    if (_pdfFlaeche) {
      mappePdfSeitenZeichnen(_pdfFlaeche, _inhaltPdf).then((n) => {
        if (n) return;
        _pdfFlaeche.className = 'hinweis-box';
        _pdfFlaeche.textContent = STRINGS.mappeKeineVorschau;
      });
    }
  }
}

/* PDF im Depot ansehen (17.11.2026). Die eingebettete PDF-Anzeige (pdf.js, Block pdfjs_VivodepotInline, im Kern nur
   window.vdPdfjs) zeichnet jede Seite in ein eigenes <canvas>, auf die Breite der Fläche eingepasst. Sie bekommt die Bytes
   der Datei, nie eine Adresse; sie lädt nichts nach und führt nichts aus dem PDF aus: isEvalSupported aus (kein
   new Function, CVE-2024-4367), XFA aus, kein Abruf im Worker; Schriften ohne eingebettete Daten nimmt sie vom System.
   Die Richtlinie bleibt bis auf den sha256 des Blocks unverändert (tests/pdf-anzeige-richtlinie.test.js). Liefert die Zahl
   der gezeichneten Seiten, 0 ohne Bibliothek, bei fremdem Inhalt oder einer beschädigten Datei; dann bleibt die Fläche leer. */
const PDF_ANSICHT_OPTIONEN = Object.freeze({ isEvalSupported: false, enableXfa: false, useWorkerFetch: false, useSystemFonts: true });
async function mappePdfSeitenZeichnen(ziel, inhalt) {
  const pdfjs = (typeof window !== 'undefined' && window) ? window.vdPdfjs : null;
  if (!ziel || !pdfjs || typeof pdfjs.getDocument !== 'function') return 0;
  if (typeof inhalt !== 'string' || !_MAPPE_PDF_DATA_URL.test(inhalt)) return 0;
  let dok = null;
  try {
    const roh = atob(inhalt.slice(inhalt.indexOf(',') + 1));
    const data = new Uint8Array(roh.length);
    for (let i = 0; i < roh.length; i++) data[i] = roh.charCodeAt(i);
    dok = await pdfjs.getDocument(Object.assign({ data }, PDF_ANSICHT_OPTIONEN)).promise;
    const breite = Math.max(1, ziel.clientWidth || 600);
    const dichte = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    for (let n = 1; n <= dok.numPages; n++) {
      const seite = await dok.getPage(n);
      const ansicht = seite.getViewport({ scale: (breite / seite.getViewport({ scale: 1 }).width) * dichte });
      const leinwand = document.createElement('canvas');
      leinwand.width = Math.floor(ansicht.width);
      leinwand.height = Math.floor(ansicht.height);
      leinwand.className = 'mappe-pdf-seite';
      leinwand.setAttribute('role', 'img');
      leinwand.setAttribute('aria-label', STRINGS.mappePdfSeite.replace('{n}', String(n)).replace('{von}', String(dok.numPages)));
      const ctx = leinwand.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ziel.appendChild(leinwand);
      await seite.render({ canvasContext: ctx, viewport: ansicht }).promise;
    }
    return dok.numPages;
  } catch (_) {
    ziel.textContent = '';
    return 0;
  } finally {
    if (dok && typeof dok.destroy === 'function') dok.destroy();
  }
}

// U2-ADR-086/U2-ADR-233: Klasse-4-Original unverändert herunterladen — Bytes rein, Bytes raus, kein
// Neubau, keine Performer-Ableitung. Liest _autoritativRohBytes (ROH, kein TextDecoder-Umweg — sonst
// verlöre ein führendes BOM sein zweites Mal, s. Kommentar dort) und reicht die Bytes unverändert an
// dateiAusgeben durch — derselbe Mechanismus wie jeder andere Datei-Export.
async function flowMappeOriginalHerunterladen(id) {
  const e = mappeEintrag(id);
  if (!e || !e.autoritativ) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return; }
  const bytes = _autoritativRohBytes(e);
  if (bytes == null) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return; }
  const basis = (String(e.beschriftung || e.dateiname || STRINGS.prueftermineNamenlos))
    .replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || STRINGS.prueftermineNamenlos;
  const mime = e.mime || _originalDefault('mime') || 'application/json';
  // Bildungsnachweise behalten ihre Endung: EDC .jsonld (U2-ADR-443), Badge .json/.jwt/.png/.svg (U2-ADR-445).
  const endung = (/\.(?:jsonld|jwt|png|svg)$/i.exec(e.dateiname || '') || ['.json'])[0].toLowerCase();
  nachweisGueltigkeitMelden(mappeNachweisGueltigkeit(e));   // v867: bei der Weitergabe dieselben Sätze wie bei der Ablage
  await dateiAusgeben(new Blob([bytes], { type: mime }), basis + endung, mime);
}

// Zug 4b (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — Gegenstück zu flowMappeOriginalHerunterladen
// für EIGENE Uploads (kein autoritatives FHIR-Original): dieselbe Data-URL, die die Vorschau schon
// zeigt, geht unverändert als Datei heraus. `dateiname` bevorzugt den ORIGINAL-Dateinamen — die
// Beschriftung ist frei editierbar und oft nicht dateisystem-tauglich (Leerzeichen/Sonderzeichen
// stören hier nicht, dateiAusgeben (Share/Download) setzt sie unverändert als `download`-Attribut).
async function flowMappeEigenesHerunterladen(id) {
  const e = mappeEintrag(id);
  if (!e || !e.inhalt) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return; }
  const blob = dataUrlZuBlob(e.inhalt);
  if (!blob) { if (ui && ui.toast) ui.toast(STRINGS.importUngueltig, 'fehler'); return; }
  await dateiAusgeben(blob, e.dateiname || e.beschriftung || STRINGS.prueftermineNamenlos, e.mime || blob.type);
}

// U2-ADR-045 (Nachtrag): Mappe-Eintrag entfernen — zweistufige Bestätigung. Autoritative Originale
// bekommen die EHRLICHE Warnung (nicht wiederherstellbar, evtl. nicht erneut anforderbar), eigene
// Uploads eine schlichte Rückfrage. Löschen heißt löschen; bereits übernommene Werte (Skalare) bleiben.
function flowMappeEntfernen(id) {
  const e = mappeEintrag(id);
  if (!e) return;
  const frage = e.autoritativ ? STRINGS.mappeEntfernenAutoritativWarnung : STRINGS.mappeEntfernenFrage;
  rueckfrageUnumkehrbar({
    titel: STRINGS.mappeEntfernenTitel,
    koerperHTML: '<p>' + escapeHTML(frage) + '</p>',
    bestaetigenLabel: STRINGS.mappeEntfernenBestaetigen,
    onBestaetigen: (schliessen) => {
      const ok = mappeEntfernen(id);
      if (ok) stillGesichertMelden(STRINGS.mappeEntferntToast, 'ok');
      schliessen();
      // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): auch in der Bereich-Ansicht neu zeichnen; vorher blieb die Zeile dort stehen.
      _mappeAnsichtNeuZeichnen();
    },
  });
}
// Nach einer Änderung an der Mappe die aktive Ansicht neu zeichnen: die Mappe selbst oder die Ansicht, in der die Liste steht.
function _mappeAnsichtNeuZeichnen() {
  if (aktiveAnsicht === 'mappe') renderMappe();
  else renderContent();
}

/* ── Das Verzeichnis der Ablagen, im Kern verschlüsselt (U2-ADR-520) ─────────────────────────────────────────────────────
   Was bei einem Dritten liegt, ist im Client verschlüsselt, auch das Verzeichnis. Die Pod-Brücke kennt keinen Schlüssel und soll
   keinen kennen; sie bittet den Kern während eines Auftrags, ihre Kopie im Pod zu öffnen oder zu verschließen (podAblegen unten).
   Schlüssel: HKDF-SHA-256 aus dem Seed im Depot (_antwortSeedHolen), mit eigener info. Der Seed ist zufällig, liegt verschlüsselt im
   Depot, bleibt beim Passwortwechsel gleich und reist mit der Depot-Datei auf ein zweites Gerät; die eigene info trennt den
   Schlüssel von jeder anderen Ableitung aus demselben Seed. Hülle: kompakte JWE, alg dir, enc A256GCM, `typ` im geschützten Kopf
   (= AAD). Ein Eintrag trägt genau VERZEICHNIS_FELDER; was der Kern hinein- und herausgibt, prüft verzeichnisListePruefen.
   Im Sub-Kontext gibt es das Verzeichnis nicht (die Brücke gehört der Person, nicht dem vertretenen Depot).
   Probe: tests/aussenablage-verzeichnis-kern.test.js. */
const VERZEICHNIS_JWE_TYP = 'vivodepot-verzeichnis+jwe';
const HKDF_INFO_AUSSENABLAGE_VERZEICHNIS_V1 = 'vivodepot/aussenablage-verzeichnis/v1';
const VERZEICHNIS_FELDER = Object.freeze(['adresse', 'art', 'stelle', 'bis', 'am', 'grant', 'ueberDienst']);
const VERZEICHNIS_ARTEN = Object.freeze(['stelle', 'link', 'eigen']);
const VERZEICHNIS_MAX_EINTRAEGE = 2000;
const VERZEICHNIS_MAX_BYTES = 1024 * 1024;

/* REIN: die Liste in genau der Form, die hinein- und hinausgeht, oder null. Fremde Felder, fremde Arten und Adressen ohne https
   weisen die ganze Liste ab: es ist fremde Eingabe aus dem Pod oder aus der Brücke. */
function verzeichnisListePruefen(liste) {
  if (!Array.isArray(liste) || liste.length > VERZEICHNIS_MAX_EINTRAEGE) return null;
  const zahlOderNull = (x) => x === null || (typeof x === 'number' && Number.isFinite(x));
  const adresseOderNull = (x) => x === null || !!podAdressePruefen(x, 'stelle');
  const raus = [];
  for (const e of liste) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (Object.keys(e).some((k) => !VERZEICHNIS_FELDER.includes(k))) return null;
    const k = {};
    for (const f of VERZEICHNIS_FELDER) k[f] = e[f] === undefined ? null : e[f];
    if (!podAdressePruefen(k.adresse, 'stelle') || !VERZEICHNIS_ARTEN.includes(k.art)) return null;
    if (k.art === 'stelle' ? !podAdressePruefen(k.stelle, 'stelle') : k.stelle !== null) return null;
    if (!zahlOderNull(k.bis) || !zahlOderNull(k.am) || !adresseOderNull(k.grant)) return null;
    if (k.ueberDienst !== null && typeof k.ueberDienst !== 'boolean') return null;
    raus.push(k);
  }
  return raus;
}

async function _verzeichnisSchluessel(ziel) {
  const seed = _antwortSeedHolen(ziel);
  try {
    const basis = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits']);
    const info = new TextEncoder().encode(HKDF_INFO_AUSSENABLAGE_VERZEICHNIS_V1);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info }, basis, 256));
  } finally { seed.fill(0); }
}

/* Liste → JWE. Wirft 'pod-verzeichnis-form' bei einer Liste, die verzeichnisListePruefen abweist. */
async function podVerzeichnisVerschluesseln(liste, ziel) {
  const l = verzeichnisListePruefen(liste);
  if (!l) throw new Error('pod-verzeichnis-form');
  const k = await _verzeichnisSchluessel(ziel);
  try { return await _jweCompactDir(JSON.stringify({ fassung: 1, ablagen: l }), k, 'verzeichnis'); } finally { k.fill(0); }
}

/* JWE → Liste. 'pod-verzeichnis-form' bei fremder Form, 'pod-verzeichnis-unlesbar', wenn der Schlüssel nicht passt (anderes Depot)
   oder das Chiffrat verändert ist. */
async function podVerzeichnisEntschluesseln(jwe, ziel) {
  const form = () => new Error('pod-verzeichnis-form');
  if (typeof jwe !== 'string' || !jwe || jwe.length > VERZEICHNIS_MAX_BYTES) throw form();
  const t = jwe.split('.');
  if (t.length !== 5 || t[1] !== '' || t.slice(2).some((x) => !/^[A-Za-z0-9_-]+$/.test(x)) || !/^[A-Za-z0-9_-]+$/.test(t[0])) throw form();
  let kopf;
  try { kopf = JSON.parse(_jwsB64uToString(t[0])); } catch (_) { throw form(); }
  if (!kopf || typeof kopf !== 'object' || Object.keys(kopf).length !== 3
    || kopf.alg !== 'dir' || kopf.enc !== 'A256GCM' || kopf.typ !== VERZEICHNIS_JWE_TYP) throw form();
  const iv = _jwsB64uToBytes(t[2]), ct = _jwsB64uToBytes(t[3]), tag = _jwsB64uToBytes(t[4]);
  if (iv.length !== 12 || tag.length !== 16) throw form();
  const k = await _verzeichnisSchluessel(ziel);
  let klar;
  try {
    const key = await crypto.subtle.importKey('raw', k, { name: 'AES-GCM' }, false, ['decrypt']);
    const voll = new Uint8Array(ct.length + tag.length);
    voll.set(ct); voll.set(tag, ct.length);
    klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(t[0]), tagLength: 128 }, key, voll);
  } catch (_) { throw new Error('pod-verzeichnis-unlesbar'); } finally { k.fill(0); }
  let o;
  try { o = JSON.parse(new TextDecoder().decode(klar)); } catch (_) { throw form(); }
  const l = o && o.fassung === 1 ? verzeichnisListePruefen(o.ablagen) : null;
  if (!l) throw form();
  return l;
}

/* Eine Bitte der Brücke um das Verzeichnis beantworten (REIN bis auf die Krypto). `d` ist die geprüfte Nachricht. Rückgabe: die
   Antwortnachricht. Nie wirft sie; ein Fehler steht als `fehler` darin. */
async function podVerzeichnisBitte(d, ziel) {
  const antwort = (typ, zusatz) => Object.assign({ typ, fassung: 1, id: d.id, nr: d.nr }, zusatz);
  const fehler = (typ, e) => antwort(typ, { fehler: String((e && e.message) || 'pod-verzeichnis-fehler').replace(/^pod-verzeichnis-/, '') });
  if (imSubKontext()) return antwort(d.typ === 'vd-pod-verzeichnis-oeffnen' ? 'vd-pod-verzeichnis-offen' : 'vd-pod-verzeichnis-verschlossen', { fehler: 'nicht-verfuegbar' });
  if (d.typ === 'vd-pod-verzeichnis-oeffnen') {
    try { return antwort('vd-pod-verzeichnis-offen', { liste: await podVerzeichnisEntschluesseln(d.daten, ziel) }); }
    catch (e) { return fehler('vd-pod-verzeichnis-offen', e); }
  }
  try { return antwort('vd-pod-verzeichnis-verschlossen', { daten: await podVerzeichnisVerschluesseln(d.liste, ziel) }); }
  catch (e) { return fehler('vd-pod-verzeichnis-verschlossen', e); }
}
const POD_VERZEICHNIS_BITTEN = Object.freeze({ 'vd-pod-verzeichnis-oeffnen': ['typ', 'fassung', 'id', 'nr', 'daten'],
  'vd-pod-verzeichnis-schliessen': ['typ', 'fassung', 'id', 'nr', 'liste'] });
const POD_VERZEICHNIS_BITTEN_JE_AUFTRAG = 24;

/* ── Im Pod ablegen (Nachtrag zu U2-ADR-512, Stufe 2) ─────────────────────────────────────────────────────────────────
   Die Anwendung öffnet die Pod-Brücke in einem eigenen Fenster und gibt ihr per postMessage genau die Bytes, die sie sonst als
   Datei ausgibt — nie Klartext, nie einen Schlüssel. Die Anwendung selbst baut keine Verbindung auf (connect-src 'none' bleibt);
   window.open und postMessage sind keine Netzaufrufe. Regeln:
   - Ziel ist fest die Adresse podBruecke der Marke (_podBrueckeUrl), je Auftrag einmal gelesen; jede Nachricht geht mit
     targetOrigin ihrer Herkunft hinaus, nie mit '*'. Ohne Adresse gibt es keinen Pod-Weg.
   - Angenommen wird nur aus genau dem geöffneten Fenster, mit genau dieser Herkunft; „bereit“ einmal, „abgelegt“ einmal und nur
     mit der eigenen id und nur den Feldern typ, fassung, id, adresse.
   - Die Adresse ist fremde Eingabe (podAdressePruefen): https, ohne Zugangsdaten, ohne Steuer- und Leerzeichen, beim Link
     höchstens 128 Zeichen wie beim Link. Gezeigt wird sie als Text, nie als Verweis.
   - Nach POD_FRIST_MS verfällt der Auftrag; das Fenster der Brücke bleibt der Person. Der Auftrag trägt `bis` (POD_RAND_MS vor
     der eigenen Frist); danach nimmt auch die Brücke keinen Klick mehr an. Ein Hochladen, das kurz vor `bis` beginnt, kann die
     Frist des Kerns überdauern; dann meldet der Kern den Ablauf, obwohl die Datei im Pod liegt (Grenze im Nachtrag).
   - In der Vorschau (und damit in der Vorführung) geht nichts in den Pod, wie beim Datei-Weg; ein Auftrag läuft zur Zeit.
   Probe: tests/pod-ablegen-kern.test.js. */
function _podBrueckeUrl() { return _markeAdresse('podBruecke'); }
/* A LINK WITH A KEY (sending and receiving, U2-ADR-146, addendum 2026-12-23). The kernel carries the way: encrypt, show the host, let the person confirm,
   receive only from the opened window and its origin, the limits of time and size. Texts, names of the messages, file name and the
   way under which a handover is recorded come from the row `link-share` of format-angaben, always the one of the build, never from a file or a loaded
   module. The names of the
   addresses stand in transfers/link-address.js; without it there is no page to pick up, no button to the deposit, and no promise that a link works once. */
function _linkShare(name) { return _eigenerWert(formatAngaben('link-share'), name); }
function _linkText(name) { return STRINGS[_eigenerWert(_linkShare('texts') || {}, name)] || ''; }
function _linkAddress(role) { const name = LINK_ADDRESS ? LINK_ADDRESS.addressName(role) : null; return name ? _markeAdresse(name) : null; }
function _pickupPage() { return _linkAddress('pickup'); }
function _depositAddress() { return _linkAddress('deposit'); }
function _empfaengerQrLeseUrl() { return _markeAdresse('empfaengerQrLesen'); }
const POD_FRIST_MS = 10 * 60 * 1000;
const POD_RAND_MS = 5000;
/* Rückprobe der eigenen Sicherung (Nachtrag zu U2-ADR-512): Die Frist beginnt nach „abgelegt“ neu. Ihr Ablauf ist kein Fehler der Ablage. */
const POD_RUECK_FRIST_MS = 60 * 1000;
const POD_RUECK_JE_MB_MS = 5000;
const POD_RUECK_FEHLER = Object.freeze(['netz', 'status', 'form', 'groesse']);
let _podLaeuft = false;
const POD_ARTEN = Object.freeze(['link', 'stelle', 'eigen']);
/* Bei einem Dritten steht neben dem Chiffrat nur, was zum Öffnen nötig ist (U2-ADR-520 Nr. 3): die Parameter der Ableitung
   (pbkdf2, depotSalt, kryptoVersion), die Kennung depotUUID (Teil der AAD des Wiederherstellungs-Codes) und die Chiffrate
   selbst. Der Ort-Hinweis für Angehörige (angehoerigenOrt) und die Zeitpunkte des eigenen Stands (stand_marke,
   gespeichert_am) bleiben in der Datei auf dem eigenen Gerät. Positivliste: was hier fehlt, verlässt das Gerät nicht.
   Dieselbe Liste prüft pod/chiffrat-pruefen.js (HUELLE) vor dem Netz; Probe tests/aussenablage-klartext-positivliste.test.js. */
const AUSSENABLAGE_HUELLE_FELDER = Object.freeze(['kryptoVersion', 'depotUUID', 'pbkdf2', 'depotSalt', 'iv', 'ct', 'einheiten',
  'umschlagTabelle', 'wiederherstellung']);
function _huelleFuerAussenablage(umschlag) {
  const aus = {};
  for (const k of AUSSENABLAGE_HUELLE_FELDER) if (Object.prototype.hasOwnProperty.call(umschlag || {}, k)) aus[k] = umschlag[k];
  return aus;
}
const POD_ANTWORT_FELDER = Object.freeze(['typ', 'fassung', 'id', 'adresse']);
/* Bei der Kind-Datei (Art `stelle` mit `opt.kind`) trägt „abgelegt“ dazu das ETag des geschriebenen Stands. Beim Ersetzen kann
   statt „abgelegt“ „konflikt“ kommen: an der Adresse liegt ein anderer Stand, nichts wurde geschrieben. */
const POD_ANTWORT_FELDER_KIND = Object.freeze(['typ', 'fassung', 'id', 'adresse', 'etag']);
const POD_KONFLIKT_FELDER = Object.freeze(['typ', 'fassung', 'id']);
/* Ein ETag, wie es die Brücke für If-Match annimmt (in der Brücke: etagGilt): in Anführungszeichen, schwach W/"…" oder stark
   "…", mit den Zeichen aus RFC 9110 (etagc, obs-text eingeschlossen), höchstens 256 Zeichen; `*` und ein ETag ohne
   Anführungszeichen nie. Beide Seiten mit demselben Muster (Probe: tests/pod-etag-kern-wie-bruecke.test.js). */
const _POD_ETAG_MUSTER = /^(W\/)?"[!#-~\x80-\xff]*"$/;
function _podEtagPruefen(s) { return typeof s === 'string' && s.length <= 256 && _POD_ETAG_MUSTER.test(s) ? s : null; }

function podAdressePruefen(s, art) {
  if (typeof s !== 'string' || /[\u0000- \u007f-\u009f]/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch (_) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  if (art === 'link' && u.href.length > 128) return null;
  return u;
}

function _podId() {
  const a = crypto.getRandomValues(new Uint8Array(16));
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* Ein Auftrag: öffnet die Brücke, wartet auf „bereit“, schickt die Bytes, löst mit { adresse, host } auf. `fenster` und `uhr`
   lassen sich für die Probe einspeisen; im Kern sind es window.open und setTimeout. */
/* U-5 Regel 5 (14.11.2026): Ein Pod gilt als eingerichtet, wenn ein verwaltetes Depot seine Kind-Datei im Pod hält
   (kindDateiEinrichten mit dem Ort 'pod'). Nur dann zeigt „Sicher weitergeben“ den Pod-Knopf; in der Vorschau nie. */
function podEingerichtet() {
  if (imVorschau() || !_podBrueckeUrl()) return false;
  const a = ankerDaten();
  const reg = a && Array.isArray(a.verwalteteDepots) ? a.verwalteteDepots : [];
  return reg.some((x) => !!(x && x.kindDatei && x.kindDatei.ort === 'pod'));
}
function podAblegen(art, text, opt) {
  const o = opt || {};
  if (imVorschau()) return Promise.reject(new Error('pod-vorschau'));
  const POD_BRUECKE_URL = _podBrueckeUrl();
  if (!POD_BRUECKE_URL) return Promise.reject(new Error('pod-ohne-bruecke'));
  const POD_BRUECKE_HERKUNFT = new URL(POD_BRUECKE_URL).origin;
  if (POD_ARTEN.indexOf(art) < 0) return Promise.reject(new Error('pod-art'));
  if (typeof text !== 'string' || !text) return Promise.reject(new Error('pod-leer'));
  const kind = o.kind || null;
  const ersetzen = !!(kind && kind.adresse);
  const nachtrag = !!(ersetzen && kind.nachtrag === true);   // Ersetzen mit Ablauf: nur für eine Kind-Datei im Pod ohne Ablauf
  if (kind && !(art === 'stelle' && _kindPodWebidPruefen(kind.webid) && _kindPodIstJahreswechsel(kind.ablauf)
    && (ersetzen ? !!(podAdressePruefen(kind.adresse, art) && _podEtagPruefen(kind.etag)) : kind.etag === null))) return Promise.reject(new Error('pod-kind'));
  const oeffnen = o.oeffnen || ((name) => window.open(POD_BRUECKE_URL, name));
  const ziel = o.ziel || window;
  const uhr = o.uhr || setTimeout;
  const uhrAus = o.uhrAus || clearTimeout;
  const jetzt = o.jetzt || Date.now;
  const w = oeffnen('vd-pod-bruecke');
  if (!w) return Promise.reject(new Error('pod-fenster'));
  const id = _podId();
  const bis = jetzt() + POD_FRIST_MS - POD_RAND_MS;
  let gesendet = false;
  let erledigt = false;
  let bitten = 0;
  const zurueck = !!(o.zurueck && art === 'eigen' && !kind);
  let abgelegt = null;       // nach „abgelegt“ bei der Rückprobe: Adresse und Host
  let laenge = 0;            // die gesendete Bytezahl
  let gesendetSha = null;    // SHA-256 des Puffers, gebildet vor der Übertragung (danach ist er leer)
  return new Promise((ja, nein) => {
    const ende = (fehler, wert) => {
      if (erledigt) return;
      erledigt = true;
      uhrAus(frist);
      ziel.removeEventListener('message', hoeren);
      if (fehler) nein(fehler); else ja(wert);
    };
    let frist = uhr(() => ende(new Error('pod-frist')), POD_FRIST_MS);
    function hoeren(e) {
      if (!e || e.source !== w || e.origin !== POD_BRUECKE_HERKUNFT) return;
      const d = e.data;
      if (!d || typeof d !== 'object' || d.fassung !== 1) return;
      if (d.typ === 'vd-pod-bereit' && !gesendet) {
        gesendet = true;
        const puffer = new TextEncoder().encode(text).buffer;
        if (zurueck) {
          laenge = puffer.byteLength;
          gesendetSha = crypto.subtle.digest('SHA-256', puffer.slice(0)).catch(() => null);
        }
        // Ersetzen trägt nur Adresse und ETag, keine Art und keine Stelle, beim Nachtrag dazu den Ablauf; das erste Schreiben der
        // Kind-Datei dazu WebID und Ablauf.
        const auftrag = nachtrag ? { typ: 'vd-pod-ablegen', fassung: 1, id, bis, daten: puffer, adresse: kind.adresse, etag: kind.etag, ablauf: kind.ablauf }
          : ersetzen ? { typ: 'vd-pod-ablegen', fassung: 1, id, bis, daten: puffer, adresse: kind.adresse, etag: kind.etag }
          : kind ? { typ: 'vd-pod-ablegen', fassung: 1, id, art, bis, daten: puffer, stelle: kind.webid, ablauf: kind.ablauf }
            : { typ: 'vd-pod-ablegen', fassung: 1, id, art, bis, daten: puffer };
        w.postMessage(auftrag, POD_BRUECKE_HERKUNFT, [puffer]);
        return;
      }
      /* Bitten um das Verzeichnis (U2-ADR-520): nur nach dem Auftrag, mit dessen id, mit genau den Feldern der Bitte und höchstens
         POD_VERZEICHNIS_BITTEN_JE_AUFTRAG je Auftrag; die Antwort geht nur an dieses Fenster. */
      const bitteFelder = _eigenerWert(POD_VERZEICHNIS_BITTEN, d.typ);
      if (bitteFelder) {
        if (!gesendet || d.id !== id || !Number.isInteger(d.nr) || bitten >= POD_VERZEICHNIS_BITTEN_JE_AUFTRAG) return;
        if (Object.keys(d).some((k) => bitteFelder.indexOf(k) < 0)) return;
        bitten++;
        podVerzeichnisBitte(d, o.depot).then((verzeichnisAntwort) => { if (!erledigt) w.postMessage(verzeichnisAntwort, POD_BRUECKE_HERKUNFT); });
        return;
      }
      if (ersetzen && d.typ === 'vd-pod-konflikt' && gesendet && d.id === id) {
        if (Object.keys(d).some((k) => POD_KONFLIKT_FELDER.indexOf(k) < 0)) return;
        ende(null, { konflikt: true });
        return;
      }
      /* Rückprobe: eine einzige Antwort, nur nach „abgelegt“, mit genau den benannten Feldern. Die Bytes öffnet podAblegenMitHinweis. */
      if (zurueck && d.typ === 'vd-pod-zurueck' && abgelegt && d.id === id) {
        const felder = Object.keys(d).sort().join();
        const mitBytes = felder === 'daten,fassung,id,typ' && d.daten instanceof ArrayBuffer;
        const mitFehler = felder === 'fassung,fehler,id,typ' && POD_RUECK_FEHLER.indexOf(d.fehler) >= 0;
        if (!mitBytes && !mitFehler) return;
        if (mitFehler) ende(null, Object.assign({}, abgelegt, { rueckFehler: d.fehler }));
        else if (d.daten.byteLength !== laenge) ende(null, Object.assign({}, abgelegt, { rueckFehler: 'laenge' }));
        else ende(null, Object.assign({}, abgelegt, { zurueck: d.daten, gesendetSha }));
        return;
      }
      if (d.typ !== 'vd-pod-abgelegt' || !gesendet || abgelegt || d.id !== id) return;
      if (Object.keys(d).some((k) => (kind ? POD_ANTWORT_FELDER_KIND : POD_ANTWORT_FELDER).indexOf(k) < 0)) return;
      const u = podAdressePruefen(d.adresse, art);
      if (!u) return;
      if (zurueck) {
        abgelegt = { adresse: u.href, host: u.host };
        uhrAus(frist);
        frist = uhr(() => ende(null, Object.assign({}, abgelegt, { rueckFehler: 'frist' })), POD_RUECK_FRIST_MS + Math.ceil(laenge / (1024 * 1024)) * POD_RUECK_JE_MB_MS);
        return;
      }
      if (!kind) { ende(null, { adresse: u.href, host: u.host }); return; }
      // Kind-Datei: beim Ersetzen genau die gehaltene Adresse; ohne ETag ließe sich nicht sicher weiterschreiben.
      const etag = _podEtagPruefen(d.etag);
      if (!etag || (ersetzen && u.href !== kind.adresse)) return;
      ende(null, { adresse: u.href, host: u.host, etag });
    }
    ziel.addEventListener('message', hoeren);
  });
}

/* ── An eine Stelle senden (Nachtrag zu U2-ADR-512, 29.11.2026) ───────────────────────────────────────────────────────
   Dieselbe Bauform wie „Im Pod ablegen“: die Anwendung öffnet die Austausch-Brücke in einem eigenen Fenster und gibt ihr per
   postMessage genau ein FHIR-Dokument, das die Person gewählt hat, und eine Gegenstelle aus einem signiert eingelassenen Modul
   (gegenstellenFuer). Anders als beim Pod geht das Dokument lesbar an die Stelle; das sagt die Brücke vor dem Klick. Die Anwendung
   baut keine Verbindung auf (connect-src 'none' bleibt). Regeln wie beim Pod:
   - Ziel ist fest die Adresse austauschBruecke der Marke (_austauschBrueckeUrl), je Auftrag einmal gelesen; jede Nachricht geht mit
     targetOrigin AUSTAUSCH_BRUECKE_HERKUNFT hinaus, nie mit '*'. Bringt die Marke keine Adresse, gibt es den Weg nicht (kein Knopf).
   - Angenommen wird nur aus genau dem geöffneten Fenster mit genau dieser Herkunft; „bereit“ einmal, „gesendet“ einmal, nur mit der
     eigenen id und genau den Feldern typ, fassung, id, status, ort.
   - Nach AUSTAUSCH_FRIST_MS verfällt der Auftrag; `bis` liegt AUSTAUSCH_RAND_MS davor. In der Vorschau geht nichts hinaus.
   */
function _austauschBrueckeUrl() { return _markeAdresse('austauschBruecke'); }
const AUSTAUSCH_FRIST_MS = 10 * 60 * 1000;
const AUSTAUSCH_RAND_MS = 5000;
/* Meldet sich die Brücke nicht binnen dieser Zeit mit „bereit“, ist ihre Seite nicht erreichbar (nicht ausgeliefert, kein Netz): Fenster
   zu und die Meldung austauschKeineAntwort, statt bis zur Frist zu warten. Probe: tests/austausch-senden-kern.test.js [Austausch·Kern·Bereit-Frist]. */
const AUSTAUSCH_BEREIT_MS = 30 * 1000;
const AUSTAUSCH_ANTWORT_FELDER = Object.freeze(['fassung', 'id', 'ort', 'status', 'typ']);
let _austauschLaeuft = false;
/* Am Eingang: gesendet wird nur an eine Stelle, die gegenstellenFuer für genau dieses Dokument anbietet (gleiche id und basis),
   also signiert eingelassen, gewählt, mit geprüftem Beleg und passender Art. Die Liste der verworfenen Stellen bleibt dabei,
   wie die Ausgabe sie gesetzt hat. Probe: tests/austausch-senden-kern.test.js [Austausch·Kern·Eingang]. */
function _austauschStelleAngeboten(gegenstelle, text) {
  const verworfen = GEGENSTELLEN_VERWORFEN.slice();
  try {
    return gegenstellenFuer(text).some((s) => s.id === gegenstelle.id && s.basis === gegenstelle.basis);
  } finally {
    GEGENSTELLEN_VERWORFEN.length = 0;
    for (const v of verworfen) GEGENSTELLEN_VERWORFEN.push(v);
  }
}
function austauschSenden(gegenstelle, text, art, opt) {
  const o = opt || {};
  if (imVorschau()) return Promise.reject(new Error('austausch-vorschau'));
  if (!gegenstelle || typeof gegenstelle !== 'object' || !gegenstelleModulPruefen(gegenstelle).gueltig) return Promise.reject(new Error('austausch-gegenstelle'));
  if (typeof text !== 'string' || !text || !art || gegenstelleArt(gegenstelle, text) !== art) return Promise.reject(new Error('austausch-art'));
  const AUSTAUSCH_BRUECKE_URL = _austauschBrueckeUrl();
  if (!AUSTAUSCH_BRUECKE_URL) return Promise.reject(new Error('austausch-keine-bruecke'));
  if (!_austauschStelleAngeboten(gegenstelle, text)) return Promise.reject(new Error('austausch-stelle-nicht-angeboten'));
  const AUSTAUSCH_BRUECKE_HERKUNFT = new URL(AUSTAUSCH_BRUECKE_URL).origin;
  const auftragsStelle = _gegenstelleAuftragsStelle(gegenstelle);
  const oeffnen = o.oeffnen || ((name) => window.open(AUSTAUSCH_BRUECKE_URL, name));
  const ziel = o.ziel || window;
  const uhr = o.uhr || setTimeout;
  const uhrAus = o.uhrAus || clearTimeout;
  const jetzt = o.jetzt || Date.now;
  const w = oeffnen('vd-austausch-bruecke');
  if (!w) return Promise.reject(new Error('austausch-fenster'));
  const id = _podId();
  const bis = jetzt() + AUSTAUSCH_FRIST_MS - AUSTAUSCH_RAND_MS;
  let gesendet = false;
  let erledigt = false;
  return new Promise((ja, nein) => {
    const ende = (fehler, wert) => {
      if (erledigt) return;
      erledigt = true;
      uhrAus(frist);
      uhrAus(bereitFrist);
      ziel.removeEventListener('message', hoeren);
      if (fehler) nein(fehler); else ja(wert);
    };
    // Nach der Übergabe des Auftrags kann das Dokument angekommen sein: eigene Kennung, der Hinweis sagt dann „nicht bestätigt“.
    const frist = uhr(() => ende(new Error(gesendet ? 'austausch-frist-uebergeben' : 'austausch-frist')), AUSTAUSCH_FRIST_MS);
    const bereitFrist = uhr(() => {
      if (gesendet) return;
      try { w.close(); } catch (_) { /* fremdes Fenster lässt sich nicht schließen */ }
      ende(new Error('austausch-nicht-erreichbar'));
    }, AUSTAUSCH_BEREIT_MS);
    function hoeren(e) {
      if (!e || e.source !== w || e.origin !== AUSTAUSCH_BRUECKE_HERKUNFT) return;
      const d = e.data;
      if (!d || typeof d !== 'object' || d.fassung !== 1) return;
      if (d.typ === 'vd-austausch-bereit' && !gesendet) {
        gesendet = true;
        uhrAus(bereitFrist);
        const puffer = new TextEncoder().encode(text).buffer;
        w.postMessage({ typ: 'vd-austausch-senden', fassung: 1, id, bis, gegenstelle: auftragsStelle, art, daten: puffer }, AUSTAUSCH_BRUECKE_HERKUNFT, [puffer]);
        if (o.uebergeben) o.uebergeben();
        return;
      }
      if (d.typ !== 'vd-austausch-gesendet' || !gesendet || d.id !== id) return;
      if (Object.keys(d).sort().join() !== AUSTAUSCH_ANTWORT_FELDER.join()) return;
      if (!Number.isInteger(d.status) || d.status < 0 || d.status > 599) return;
      const ort = (typeof d.ort === 'string' && /^\/[A-Za-z0-9._~\/-]{1,200}$/.test(d.ort)) ? d.ort : null;
      ende(null, { status: d.status, ort, host: new URL(gegenstelle.basis).host });
    }
    ziel.addEventListener('message', hoeren);
  });
}
/* Antworten, nach denen das Dokument angekommen sein kann (23.12.2026): 502 und 504 (die Brücke bekam auf das Dokument keine
   verlässliche Antwort). Status 0 steht in der Brücke für Abbrechen und Fehler vor dem Senden, in älteren auch für den Abbruch
   dabei: derselbe Satz, aber kein Vermerk. Probe: tests/austausch-senden-kern.test.js [Austausch·Kern·Unklar]. */
const AUSTAUSCH_VIELLEICHT_ANGEKOMMEN = Object.freeze([502, 504]);
/* Der Vermerk zu einer nicht bestätigten Weitergabe: `bestaetigung: 'offen'` am Eintrag, den die Vereinbarung (`vb`) schon angelegt
   hat, sonst an einem neuen. Keine Schemastufe: das Feld ist optional und wird beim Lesen geprüft (uebergabeBestaetigungText). */
function _austauschUnbestaetigtVermerken(gegenstelle, umfang, vb) {
  if (vb) return _weitergabeStandVermerken(vb, 'offen');
  if (imVorfuehrung()) return;
  const eintrag = herausgabeVermerkEintragen('austausch', { empfaenger: gegenstelle.name, umfang });
  if (!eintrag) return;
  eintrag.bestaetigung = 'offen';
  markiereUngespeichert(1);
}
/* Ein Auftrag zur Zeit, Hinweis beim Öffnen, Ergebnis als Toast; bei Annahme (201) der Vermerk der Weitergabe mit der Stelle als
   Empfänger, außer die Vereinbarung (`vb`) hat ihn schon angelegt. */
async function austauschSendenMitHinweis(gegenstelle, text, art, umfang, vb, opt) {
  if (_austauschLaeuft) return null;
  _austauschLaeuft = true;
  if (ui && ui.toast) ui.toast(STRINGS.austauschBrueckeGeoeffnet, 'info');
  const nichtBestaetigt = () => { if (ui && ui.toast) ui.toast(String(STRINGS.austauschNichtBestaetigt || '').replace('{stelle}', gegenstelle.name), 'fehler'); };
  // Ab der Übergabe gilt „nicht bestätigt“: Kommt die Antwort erst, wenn das Depot gesperrt ist, bleibt das stehen.
  const vorher = (vb && (_uebergabeEintragFinden(vb.kennung) || {}).bestaetigung) || null;
  try {
    const r = await austauschSenden(gegenstelle, text, art, Object.assign({}, opt, { uebergeben: () => _weitergabeStandVermerken(vb, 'offen') }));
    if (r.status === 201) {
      if (ui && ui.toast) ui.toast(String(STRINGS.austauschAngenommen || '').replace('{stelle}', gegenstelle.name), 'ok');
      _weitergabeStandVermerken(vb, null);
      if (!vb && !imVorfuehrung()) { try { herausgabeVermerkEintragen('austausch', { empfaenger: gegenstelle.name, umfang }); } catch (_) { /* ohne offenes Depot kein Vermerk */ } }
    } else if (r.status === 0 || AUSTAUSCH_VIELLEICHT_ANGEKOMMEN.includes(r.status)) {
      nichtBestaetigt();
      if (vb || r.status !== 0) { try { _austauschUnbestaetigtVermerken(gegenstelle, umfang, vb); } catch (_) { /* ohne offenes Depot kein Vermerk */ } }
    } else {
      if (ui && ui.toast) ui.toast(String(STRINGS.austauschNichtAngenommen || '').replace('{stelle}', gegenstelle.name), 'fehler');
      _weitergabeStandVermerken(vb, 'abgelehnt', vorher);
    }
    return r;
  } catch (e) {
    const uebergeben = !!e && e.message === 'austausch-frist-uebergeben';
    _weitergabeStandVermerken(vb, uebergeben ? 'offen' : 'nicht-gesendet');
    if (uebergeben) nichtBestaetigt();
    else if (ui && ui.toast) ui.toast(STRINGS.austauschKeineAntwort, 'fehler');
    return null;
  } finally { _austauschLaeuft = false; }
}
/* Die Gegenstelle wählen: eine wird direkt genommen, mehrere stehen zur Wahl. */
function _gegenstelleWaehlen(stellen, weiter) {
  if (stellen.length === 1) return weiter(stellen[0]);
  const schliessen = ui.modal({
    titel: STRINGS.austauschSendenKnopf,
    koerperHTML: stellen.map((g, i) => '<button type="button" class="btn btn-sek" data-gegenstelle="' + escapeAttr(String(i)) + '">' + escapeHTML(g.name) + '</button>').join(''),
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true,
  });
  const box = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('modal-inhalt') : null;
  if (box && box.querySelectorAll) for (const b of box.querySelectorAll('[data-gegenstelle]')) {
    b.onclick = () => { if (typeof schliessen === 'function') schliessen(); weiter(stellen[Number(b.getAttribute('data-gegenstelle'))]); };
  }
}
/* Ein FHIR-Original aus der Mappe an eine Stelle senden: nur ein Original, dessen Art eine eingelassene Gegenstelle annimmt. */
function _mappeSendenAngebot(e) {
  if (!_austauschBrueckeUrl()) return null;
  if (!e || !e.autoritativ || !e.inhalt || !ybGesundheitStandard(e)) return null;
  let text = null;
  try { const bytes = _autoritativRohBytes(e); text = bytes == null ? null : new TextDecoder('utf-8').decode(bytes); } catch (_) { text = null; }
  const istDokument = text != null && !!gegenstelleDokumentProfile(text);
  const stellen = istDokument ? gegenstellenFuer(text) : [];
  // Auch eine Stelle, die die Prüfung nicht bestanden hat, zeigt den Knopf; er nennt dann nur den Ausfall und sendet nichts.
  return (stellen.length || (istDokument && GEGENSTELLEN_VERWORFEN.length)) ? { text, stellen } : null;
}
async function flowMappeSenden(id) {
  const e = mappeEintrag(id);
  const angebot = _mappeSendenAngebot(e);
  if (!angebot) { ui.toast(STRINGS.austauschKeineStelle, 'fehler'); return; }
  const { text, stellen } = angebot;
  if (!stellen.length) { ui.toast(STRINGS.austauschStelleNichtGeprueft, 'fehler'); return; }
  const vb = await vereinbarungFreigabeHolen('austausch');   // MyTerms Teil D
  if (vb === false) return;
  _gegenstelleWaehlen(stellen, (g) => {
    const art = gegenstelleArt(g, text);
    const def = g.dokumentarten.filter((a) => a.code === art)[0];
    austauschSendenMitHinweis(g, text, art, String(e.beschriftung || '').trim() || (def ? def.anzeige : art), vb);
  });
}

/* Rückprobe der eigenen Sicherung (Nachtrag zu U2-ADR-512). 'ok': Die Kopie geht auf und ist byte-gleich mit dem Gesendeten.
   'oeffnet-nicht': Die Kopie ist da und geht nicht auf. 'offen': Die Prüfung kam nicht zustande; das sagt nichts über die Kopie. */
async function _podRueckprobeAuswerten(r) {
  if (!r || r.rueckFehler || !r.zurueck) return 'offen';
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(r.zurueck); } catch (_) { return 'offen'; }
  let e;
  try { e = await sicherungPruefen(text); } catch (_) { return 'offen'; }
  if (!e || e.gehtAuf === null) return 'offen';
  if (e.gehtAuf === false) return 'oeffnet-nicht';
  const [hier, dort] = await Promise.all([crypto.subtle.digest('SHA-256', r.zurueck), r.gesendetSha]);
  if (!dort) return 'offen';
  const a = new Uint8Array(hier), b = new Uint8Array(dort);
  return a.length === b.length && a.every((x, i) => x === b[i]) ? 'ok' : 'offen';
}

/* Gemeinsamer Ablauf der drei Knöpfe: Hinweis beim Öffnen, Ergebnis als Toast mit dem Host. Mit opt.zurueck (nur eigene Sicherung)
   kommt der Erfolg erst nach der Rückprobe. */
async function podAblegenMitHinweis(art, text, opt) {
  if (_podLaeuft) return null;   // ein Auftrag zur Zeit: ein zweiter Klick lüde dieselbe Brücke neu
  _podLaeuft = true;
  if (ui && ui.toast) ui.toast(STRINGS.podBrueckeGeoeffnet, 'info');
  try {
    const r = await podAblegen(art, text, opt);
    if (opt && opt.zurueck) {
      const urteil = await _podRueckprobeAuswerten(r).catch(() => 'offen');
      if (urteil === 'oeffnet-nicht') {
        if (ui && ui.modal) {
          ui.modal({
            titel: STRINGS.sicherungNichtBestaetigtTitel,
            koerperHTML: '<p class="modal-text" id="pod-rueckprobe-nicht-geoeffnet">' + escapeHTML(STRINGS.podRueckprobeNichtGeoeffnet) + '</p>',
            primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
          });
        }
        return r;
      }
      if (urteil === 'offen') {
        if (ui && ui.toast) ui.toast(String(STRINGS.podRueckprobeOffen || '').replace('{host}', () => r.host), 'info');
        return r;
      }
    }
    if (ui && ui.toast) ui.toast(String(STRINGS.podAbgelegtToast || '').replace('{host}', () => r.host), 'ok');
    return r;
  } catch (err) {
    const frist = err && err.message === 'pod-frist';
    if (ui && ui.toast) ui.toast(frist ? STRINGS.podFristAbgelaufen : STRINGS.podFehler, 'fehler');
    return null;
  } finally { _podLaeuft = false; }
}

/* ══ SHL-EMPFANG (L6, Nachtrag zu U2-ADR-183, 02.11.2026) ═════════════════════════════════════════════════════════════════
   Ein fremder Freigabe-Link (shlink:/) wird im Kern eingelesen. Der Kern hält den Schlüssel; die Abhol-Seite holt nur das
   Chiffrat und gibt es per postMessage zurück. Der Kern bleibt bei connect-src 'none'.
   - Der Link wird lokal gelesen (crypto/health-link-open.js): url geprüft wie beim Erzeugen (transfers/link-address.js), Schlüssel genau 32 Bytes.
   - Der Auftrag an die Abhol-Seite trägt url und flag, NIE den Schlüssel; er geht nur an PICKUP_HERKUNFT, nie an '*'.
   - Angenommen wird nur aus genau dem geöffneten Fenster mit genau dieser Herkunft, mit der eigenen id, nur mit den Feldern
     typ, fassung, id, jwe und nur bis zur Grenze in crypto/health-link-open.js.
   - Entschlüsselt wird streng (crypto/health-link-open.js): fünf Abschnitte, Kopf alg dir / enc A256GCM, kein zip, Schlüssel 32, IV 12,
     Tag 16 Bytes, importKey nicht extrahierbar, nur decrypt. Der Kopf ist die AAD.
   - Der Schlüssel lebt nur im Vorgang: nicht im Depot, nicht in IDB, nicht im Protokoll. Der Vermerk am Mappe-Eintrag trägt
     nur Host und Datum (empfangenUeber), nie die url und nie den Schlüssel.
   - In der Vorschau (und der Vorführung) öffnet sich kein Fenster.
   Bedingungen: Krypto-Durchsicht vor dem Bau. Probe: tests/shl-empfang-kern.test.js. */
// Die Abholseite ist die Abhol-Adresse der Marke, je Vorgang einmal gelesen; ohne sie gibt es keinen Abholweg.
const PICKUP_TIMEOUT_MS = 10 * 60 * 1000;
const PICKUP_MARGIN_MS = 5000;
const PICKUP_ANSWER_FIELDS = Object.freeze(['typ', 'fassung', 'id', 'jwe']);
// Je Code sein Text aus dem Modul; ein unbekannter Code bekommt den allgemeinen Satz.
function pickupErrorText(code) {
  const errors = _linkShare('errors') || {};
  return String(STRINGS[_eigenerWert(errors, code) || errors.unlesbar] || '');
}
let _pickupRunning = false;



/* Ein Auftrag an die Abhol-Seite: öffnet sie, wartet auf „bereit“, schickt url und flag, löst mit der JWE auf. `oeffnen`,
   `ziel`, `uhr` lassen sich für die Probe einspeisen. */
function linkPickup(teile, opt) {
  const o = opt || {};
  if (imVorschau()) return Promise.reject(new Error('link-vorschau'));
  if (!teile || typeof teile.url !== 'string' || !linkAddressCheck(teile.url).ok) return Promise.reject(new Error('link-adresse'));
  const PICKUP_PAGE = _pickupPage();
  if (!PICKUP_PAGE) return Promise.reject(new Error('link-ohne-abholseite'));
  const PICKUP_HERKUNFT = new URL(PICKUP_PAGE).origin;
  const oeffnen = o.oeffnen || ((name) => window.open(PICKUP_PAGE, name));
  const ziel = o.ziel || window;
  const uhr = o.uhr || setTimeout;
  const uhrAus = o.uhrAus || clearTimeout;
  const jetzt = o.jetzt || Date.now;
  const w = oeffnen(_linkShare('window'));
  if (!w) return Promise.reject(new Error('link-fenster'));
  const messages = _linkShare('messages') || {};
  const id = _podId();
  const bis = jetzt() + PICKUP_TIMEOUT_MS - PICKUP_MARGIN_MS;
  const url = teile.url;
  const flag = typeof teile.flag === 'string' ? teile.flag : '';
  let gesendet = false;
  let erledigt = false;
  return new Promise((ja, nein) => {
    const ende = (fehler, wert) => {
      if (erledigt) return;
      erledigt = true;
      uhrAus(frist);
      ziel.removeEventListener('message', hoeren);
      if (fehler) nein(fehler); else ja(wert);
    };
    const frist = uhr(() => ende(new Error('link-frist')), PICKUP_TIMEOUT_MS);
    function hoeren(e) {
      if (!e || e.source !== w || e.origin !== PICKUP_HERKUNFT) return;
      const d = e.data;
      if (!d || typeof d !== 'object' || d.fassung !== 1) return;
      if (messages.ready && d.typ === messages.ready && !gesendet) {
        gesendet = true;
        w.postMessage({ typ: messages.fetch, fassung: 1, id, url, flag, bis }, PICKUP_HERKUNFT);
        return;
      }
      if (!messages.fetched || d.typ !== messages.fetched || !gesendet || d.id !== id) return;
      if (Object.keys(d).some((k) => PICKUP_ANSWER_FIELDS.indexOf(k) < 0)) return;
      if (typeof d.jwe !== 'string' || d.jwe.length > _calledFormat('keyedLink', 'most-characters')() || d.jwe.split('.').length !== 5) return;
      ende(null, d.jwe);
    }
    ziel.addEventListener('message', hoeren);
  });
}

/* Klartext → Vorschlag für die Mappe. Eine Binary-Hülle wird nach derselben geschlossenen Typliste ausgepackt wie auf der
   Abhol-Seite; alles andere bleibt die Datei, wie sie kam (byte-treu). */
function receivedAsProposal(bytes, teile) {
  const ersatz = _dateinameWort('dateinameErsatzFreigabe'), name = String((teile && teile.label) || ersatz).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 60) || ersatz;
  const file = _calledFormat('keyedLink', 'content')(bytes);
  const inhalt = _bytesZuDataUrl(file.bytes, file.mime);
  return { beschriftung: (teile && teile.label) || '', dateiname: name + '.' + file.ending, mime: file.mime, groesse: dataUrlGroesse(inhalt), inhalt,
    documentText: file.document };
}

/* Abholen, öffnen, ablegen. Der Schlüssel bleibt in `teile` dieses Aufrufs und wird danach verworfen. */
async function linkReceive(teile, opt) {
  if (_pickupRunning) return null;
  _pickupRunning = true;
  try {
    const jwe = (opt && typeof opt.jwe === 'string') ? opt.jwe : await linkPickup(teile, opt);
    const klar = await _calledFormat('keyedLink', 'open')(jwe, teile.key);
    return receivedAsProposal(klar, teile);
  } finally {
    teile.key = '';
    _pickupRunning = false;
  }
}

/* Der Vorschlag geht in die Mappe: ein autoritatives FHIR-Dokument über denselben Weg wie die Datei, sonst über den Dialog
   „Dokument ablegen“. Vermerkt werden nur Host und Tag. */
function receivedKeep(vorschlag, host, weiter) {
  const vermerk = { host: String(host || ''), am: heuteLokal() };
  if (vorschlag.documentText) {
    let id = null;
    try { id = importAutoritativDokument(vorschlag.documentText, undefined, { empfangenUeber: vermerk }); } catch (e) { id = null; }
    if (id) { if (typeof weiter === 'function') weiter(id); return id; }
  }
  const v = Object.assign({}, vorschlag, { empfangenUeber: vermerk });
  delete v.documentText;
  flowMappeMetadaten(v, undefined, weiter);
  return null;
}

/* Der Dialog an der Einlese-Tür: Link einfügen, prüfen (lokal), abholen (Abhol-Seite), ablegen. Rückfall ohne Antwort der
   Abhol-Seite: die dort gespeicherte .jwe-Datei hier wählen; geöffnet wird sie mit dem Schlüssel aus dem eingefügten Link.
   `vorbelegt`: ein schon bekannter Link steht im Feld, sonst bleibt es leer. Der Dialog ist ein Schritt an der Einlese-Tür,
   keine eigene Sicht; darum nimmt er einen Wert und gehört nicht zu den nullstelligen Öffnern der A==B-Abnahme. */
function flowLinkReceive(vorbelegt) {
  if (imVorschau()) { ui.toast(_linkText('empfangVorschau'), 'info'); return; }
  const koerperHTML =
    '<label for="pickup-link">' + escapeHTML(_linkText('empfangFeld')) + '</label>' +
    '<input id="pickup-link" type="text" autocomplete="off" spellcheck="false" placeholder="' + escapeAttr(_linkShare('placeholder') || '') + '">' +
    '<div id="pickup-error-place"></div>' +
    '<div id="pickup-findings" hidden></div>';
  let teile = null;
  // Ein Hauptknopf je Zustand: „Link prüfen“, nach dem Prüfen „Abholen und einlesen“.
  const dialogSchliessen = ui.modal({
    titel: _linkText('empfangTitel'), koerperHTML,
    primaerLabel: _linkText('empfangPruefen'),
    onPrimaer: () => (teile ? abholen() : pruefen()),
  });
  const feld = document.getElementById('pickup-link');
  if (feld && typeof vorbelegt === 'string') feld.value = vorbelegt;
  const befund = document.getElementById('pickup-findings');
  const fehlerOrt = document.getElementById('pickup-error-place');
  const haupt = document.getElementById('m-ok');
  // Nach einem Fehlschlag ist der Schlüssel verworfen (linkReceive); teile fällt mit, „Link prüfen“ baut sie aus dem Feld neu.
  const zuruecksetzen = () => { teile = null; befund.hidden = true; befund.textContent = ''; if (haupt) { haupt.textContent = String(_linkText('empfangPruefen') || ''); haupt.disabled = false; } };
  const fehlerZeigen = (code) => {
    const k = (code === 'form' || code === 'kopf' || code === 'zip') ? 'format' : code;
    feldFehlerSetzen(feld, pickupErrorText(k), { in: fehlerOrt });
  };
  const fehlerCode = (e) => String((e && e.message) || '').replace(/^[a-z]+-/, '');
  feld.oninput = () => { if (teile) zuruecksetzen(); feldFehlerLoesen(feld); };
  const fertig = (vorschlag) => {
    if (!vorschlag) return;   // ein zweiter Aufruf, während der erste läuft (linkReceive gibt dann null)
    const host = teile ? teile.host : '';
    teile = null;
    feld.value = '';
    // Empfangen: der Dialog schließt, bevor das Ablegen die Mappe oder den Dialog der Angaben öffnet (ui.modal schließt den
    // gerade offenen Dialog, darum nicht danach). Bei einem Fehlschlag bleibt er offen und zeigt den Fehler.
    dialogSchliessen();
    receivedKeep(vorschlag, host, () => { if (typeof oeffneMappe === 'function') oeffneMappe(); });
  };
  function pruefen() {
    feldFehlerLoesen(feld);
    const r = _calledFormat('keyedLink', 'read')(feld.value);
    if (r.fehler) { zuruecksetzen(); fehlerZeigen(r.fehler); return; }
    teile = r.teile;
    befund.textContent = '';
    const zeile = (txt) => { const p = document.createElement('p'); p.textContent = txt; befund.appendChild(p); return p; };
    zeile(String(_linkText('empfangHost') || '').replace('{host}', () => teile.host));
    if (teile.label) zeile(String(_linkText('empfangBezeichnung') || '').replace('{label}', () => teile.label));
    if (teile.exp) zeile(String(_linkText('empfangAblauf') || '').replace('{datum}', () => _datumDeutsch(heuteLokal(new Date(teile.exp * 1000)))));
    zeile(_linkText('empfangVerbrauch')).className = 'einst-hint';
    const datei = document.createElement('input');
    datei.type = 'file'; datei.accept = '.jwe,application/jose'; datei.id = 'pickup-file'; datei.hidden = true;
    const dateiKnopf = document.createElement('button');
    dateiKnopf.type = 'button'; dateiKnopf.className = 'btn-dezent'; dateiKnopf.id = 'pickup-file-button';
    dateiKnopf.textContent = String(_linkText('empfangDatei') || '');
    befund.appendChild(dateiKnopf);
    befund.appendChild(datei);
    dateiKnopf.onclick = () => datei.click();
    datei.onchange = async () => {
      const f = datei.files && datei.files[0];
      if (!f || !teile || _pickupRunning) return;
      if (typeof f.size !== 'number' || f.size > _calledFormat('keyedLink', 'most-characters')()) { zuruecksetzen(); fehlerZeigen('groesse'); return; }
      try { fertig(await linkReceive(teile, { jwe: (await f.text()).trim() })); }
      catch (e) { zuruecksetzen(); fehlerZeigen(fehlerCode(e)); }
    };
    if (haupt) haupt.textContent = String(_linkText('empfangHolen') || '');
    befund.hidden = false;
  }
  async function abholen() {
    if (!teile) return;
    if (haupt) haupt.disabled = true;
    ui.toast(_linkText('empfangGeoeffnet'), 'info');
    try { fertig(await linkReceive(teile)); }
    catch (e) { zuruecksetzen(); fehlerZeigen(fehlerCode(e)); }
  }
}
/* ══ ENDE SHL-EMPFANG ══ */

/* Die eigene Sicherung im Pod: dieselben Bytes wie die Sicherungskopie-Datei (depotHerunterladen), ohne deren Folgen — die
   Kopie im Pod zählt nicht als lokal gesicherte Datei und ändert keinen Sicherungsstand. Nur im Anker; im Sub-Kontext gibt
   die Sicherung des Ankers den Ausschlag, darum dort nicht angeboten. */
async function podSicherungAblegen() {
  if (imSubKontext() || imVorschau() || !data) { if (ui && ui.toast) ui.toast(STRINGS.podFehler, 'fehler'); return null; }
  bearbeitungSpeichern();
  const umschlag = await depotSerialisieren();
  // Ohne Ort-Hinweis und ohne Zeitpunkte des Stands (U2-ADR-520 Nr. 3); der Speicher führt seinen eigenen Zeitstempel.
  return podAblegenMitHinweis('eigen', dateiMitMagic(JSON.stringify(_huelleFuerAussenablage(umschlag), null, 2)), { zurueck: true });
}

/* ── SHL-Provider-Test-Affordance (U2-ADR-047) ───────────────────────────────────
   Erzeugt aus einem autoritativen Mappe-Eintrag die verschlüsselte Datei (JWE, lokal — kein Netz)
   zum Sichern + baut nach MANUELLER Eingabe der HTTPS-Ablage-URL den shlink:/-Freigabe-Link.
   Umgeht bewusst den offenen Upload-Stub (linkUploadBlocked), OHNE die Offline-Invariante zu
   brechen: die Datei wird lokal gesichert, extern hochgeladen, die URL von Hand eingetragen.
   `teile` wird EINMAL erzeugt und für Datei UND Link genutzt (sonst passt der Schlüssel nicht
   zur hochgeladenen Datei). Experimentell — SHL-Krypto wartet auf externe Prüfung. */
async function flowDocumentLink(id) {
  const e = mappeEintrag(id);
  if (!e || !e.autoritativ || !ybGesundheitStandard(e)) { ui.toast(_linkText('nurAutoritativ'), 'fehler'); return; }   // nur Gesundheit (13.10.2026), s. documentLinkParts
  const vb = await vereinbarungFreigabeHolen(_linkShare('way'));   // MyTerms Teil D
  if (vb === false) return;
  let teile;
  // Das PDF desselben Eintrags als zweite Datei, wo der Typ eines hat (Krypto-RbB SHL zweiter Manifest-Eintrag, 18.12.2026).
  let pdf = null;
  let pdfFehlt = false;   // Auflage Krypto A1: scheitert das PDF, sagt der Dialog es; der Link geht nicht still ohne PDF hinaus
  try { pdf = await originalPdfBlob(id); } catch (_) { pdf = null; pdfFehlt = true; }
  try { teile = await documentLinkParts(id, { label: e.beschriftung, pdf }); }
  catch (err) { ui.toast(anzeigeSatz(err, STRINGS.importUngueltig), 'fehler'); return; }
  // U2-ADR-120: nur NACH dem Schliessen erfassen (nicht sofort ein zweites Modal über der sichtbaren
  // SHL-URI öffnen — sie soll erst kopiert werden können). Additiv, kein Eingriff in crypto/health-link.js/
  // documentLinkParts/die JWE selbst (Guardrail xShare Deliverable 4, One-Time-Share/SHL-Pfad).
  let _lastLink = null;   // { host, einmalig, bis, kennung } des zuletzt gebauten Links
  let _ablageKennung = null;   // der Eintrag mit dem Lösch-Code, wenn die Ablage einen gab (Nachtrag U2-ADR-183)
  _linkDialog(teile, {
    titel: _linkText('titel'),
    // Yellow Button One-Time Share (Nachtrag U2-ADR-400): verborgen, bis die Ablage erkannt ist (SHL-EINMALIG-OHNE-TRAEGER).
    // U-5 Regel 1 (14.11.2026): kein Erklärabsatz; die Schritte und Beschriftungen tragen den Dialog.
    vorHTML: (ybGesundheitStandard(e) ? '<p id="link-share-yb-zeichen" hidden>' + ybZeichenFuerQuelle('share', e) + '</p>' : '') +
      (pdfFehlt ? '<p class="vd-hinweis" id="link-share-pdf-fehlt">' + escapeHTML(STRINGS.exportGesamtPdfFehlt) + '</p>' : ''),
    gueltigBis: _linkText('gueltigBis'),
    loeschCodeAblegen: (host, loesch, exp) => uebergabeAblageVermerken({ kennung: (vb && vb.kennung) || _ablageKennung, host, loesch, umfang: _linkScope(e.beschriftung, teile), weg: formatHerkunftKennung(_linkShare('way')), exp }),
    linkGebaut: (uri, info) => { _weitergabeHinausWenn(vb, 'gesendet'); _lastLink = info || {}; if (_lastLink.kennung) _ablageKennung = _lastLink.kennung; },
    geschlossen: () => { if (_lastLink) _nachWeitergabeNachfragen(_linkShare('way'), 'gesendet', vb, Object.assign({ umfang: _linkNoteScope(_linkScope(e.beschriftung, teile), _lastLink) }, _ablageKennung ? { kennung: _ablageKennung } : {})); },
    wegWahl: true,   // QP B7: beide Freigabewege zur Wahl, der direkte vorgewählt; mit zwei Dateien zeigt der Dialog keine Wahl
  });
}

/* Die Gültig-Zeile eines erzeugten Freigabe-Links (Befund SHL-GUELTIG-NAN, 06.11.2026): der Satz mit dem Kalendertag der
   Ablaufzeit, die der Link trägt (der Link übernimmt `teile.exp`). `exp` ist ein Zeitpunkt; die Bürgerin liest einen
   Kalendertag, also lokal: läuft der Link um 23:00Z ab, ist das in Berlin bereits der Folgetag (Posten 21). Ohne Ablaufzeit als
   Zahl gibt es keine Zeile, nie „NaN“. Der Dialog setzt sie erst, wenn der Link gebaut ist. */
function _linkValidLine(teile, satz) {
  const exp = teile && teile.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || typeof satz !== 'string' || !satz) return '';
  return satz.replace('{datum}', datumAnzeigenAusDate(new Date(exp * 1000)));
}
/* Der Dialog eines Freigabe-Links, geteilt von „Sicher weitergeben“ (flowDocumentLink) und „Link senden“ (flowLinkSenden, L1b):
   verschlüsselte Datei sichern, Ablage öffnen, Adresse eintragen, Host bestätigen, Link bauen. `opt.vorHTML` ist schon maskiert.
   Das Ergebnis zeigt den Link, „Link kopieren“ und einen QR desselben Links (L1b, nach der Vorschau vom 19.10.2026). */
function _linkDialog(teile, opt) {
  const o = opt || {};
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(6))).map((b) => b.toString(16).padStart(2, '0')).join('');
  const dateiname = _fileNamePart('link-share', 'filePrefix') + rnd + '.jose';
  // `exp` ist ein Zeitpunkt; die Bürgerin liest aber einen Kalendertag — also lokal (Posten 21). Ohne Ablaufzeit als Zahl
  // kein Tag, nie „NaN“ (Befund SHL-GUELTIG-NAN); die Zusage am Ergebnis und der Vermerk nehmen denselben Tag.
  const bis = (teile && typeof teile.exp === 'number' && Number.isFinite(teile.exp)) ? heuteLokal(new Date(teile.exp * 1000)) : '';
  const koerperHTML =
    (o.vorHTML || '') +
    '<p><strong>' + escapeHTML(_linkText('schritt1')) + '</strong></p>' +
    '<button type="button" class="btn btn-sek" id="link-share-datei">' + svgIcon(ICONS.fileText) + ' ' + escapeHTML(_linkText('dateiKnopf')) + '</button> ' +
    // U-5 Regel 5 (14.11.2026): der Pod-Knopf nur, wenn ein Pod eingerichtet ist (podEingerichtet).
    (podEingerichtet() && !Array.isArray(teile.jwes) ? '<button type="button" class="btn btn-sek" id="link-share-pod">' + escapeHTML(STRINGS.podAblegenKnopf) + '</button>' : '') +
    '<p class="vd-abstand-4"><strong>' + escapeHTML(_linkText('schritt2')) + '</strong></p>' +
    // U2-ADR-183 Schritt 3: ein ECHTER Link (Top-Level-Navigation), kein window.open()/Skript-Aufruf —
    // ein Browser-Seitenwechsel per Klick ist kein `connect-src`-Vorgang und bricht die Offline-
    // Zusage der App selbst nicht (vivodepot.html macht dabei zu keinem Zeitpunkt einen Netzaufruf).
    // Satz 5 (Blatt zur Einwilligung vom 28.11.2026, freigegeben 03.12.2026): eine Zeile über dem Knopf, was auf der Ablage-Seite folgt.
    (_depositPage() ?
    '<p class="vd-hinweis" id="link-share-einwilligung-hinweis">' + escapeHTML(_linkText('ablageEinwilligungHinweis')) + '</p>' +
    '<a class="btn btn-sek" href="' + escapeHTML(_depositPage()) + '" target="_blank" rel="noopener noreferrer">' +
      svgIcon(ICONS.globe) + ' ' + escapeHTML(_linkText('ablageOeffnenKnopf')) + '</a>' : '') +
    '<label for="link-share-url">' + escapeHTML(_linkText('urlLabel')) + '</label>' +
    // 260 Zeichen: die Adresse (höchstens 128) oder der Rückgabe-Text der Ablage mit Lösch-Code (Nachtrag U2-ADR-183).
    '<input id="link-share-url" type="text" inputmode="url" autocomplete="off" maxlength="260" placeholder="https://…">' +
    (o.wegWahl && !Array.isArray(teile.jwes) ? _linkWayHTML() : '') +
    // Mehrere Dateien je Link, 18.12.2026: nur der Manifest-Weg; die Angabe steht im Dialog, _linkWayChosen liest sie.
    (Array.isArray(teile.jwes) ? '<span id="link-weg-fest" data-weg="manifest" hidden></span>' : '') +
    '<button type="button" class="btn" id="link-share-bauen">' + escapeHTML(_linkText('bauenKnopf')) + '</button>' +
    '<div id="link-share-ergebnis"></div>';   // die Gültig-Zeile erst nach dem gebauten Link (Befund SHL-GUELTIG-NAN, 06.11.2026)
  ui.modal({
    titel: o.titel, koerperHTML, primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (s) => { s(); if (typeof o.geschlossen === 'function') o.geschlossen(); },
    ohneAbbrechen: true, beimSchliessen: 'primaer',
  });
  const box = document.getElementById('modal-inhalt');
  if (!box || !box.querySelector) return;
  const bDatei = box.querySelector('#link-share-datei');
  /* Mehrere Dateien, 18.12.2026: EINE .jose-Datei, je Zeile eine JWE; die Ablage-Seite schickt sie als datei und datei2 in einem
     Aufruf. Eine Datei bleibt byte-gleich wie bisher. */
  if (bDatei) bDatei.onclick = () => {
    const blob = Array.isArray(teile.jwes) ? new Blob([teile.jwes.join('\n') + '\n'], { type: 'application/jose' }) : new Blob([teile.jwe], { type: 'application/jose' });
    dateiAusgeben(blob, dateiname, 'application/jose');
  };
  // Im Pod ablegen (Nachtrag zu U2-ADR-512): dieselbe JWE; die Adresse aus dem Pod landet im Feld, Host-Bestätigung wie von Hand.
  const bPod = box.querySelector('#link-share-pod');
  if (bPod) bPod.onclick = async () => {
    const r = await podAblegenMitHinweis('link', teile.jwe);
    const feld = box.querySelector('#link-share-url');
    if (r && feld) feld.value = r.adresse;
  };
  const bBauen = box.querySelector('#link-share-bauen');
  ['direkt', 'manifest'].forEach((w) => { const t = box.querySelector('#link-weg-' + w); if (t) t.onclick = () => _linkWaySet(box, w); });
  // Aufklapper und Info-Blatt gibt es nur mit der Wahl; „Link senden“ zeichnet keine und ruft die Bausteine darum nicht auf.
  if (o.wegWahl) weitereAngabenVerdrahten(box);
  let _confirmed = null;   // die Adresse, deren Host die Halterin bestätigt hat (SHL-ABLAGE-URL-UNGEPRUEFT)
  if (bBauen) bBauen.onclick = () => {
    const feld = box.querySelector('#link-share-url');
    const roh = String((feld && feld.value) || '').trim();
    const out = box.querySelector('#link-share-ergebnis');
    if (!out) return;
    const zeichen = box.querySelector('#link-share-yb-zeichen');
    if (zeichen) zeichen.hidden = true;   // sichtbar erst wieder, wenn der neue Link auf die erkannte Ablage zeigt
    // Erst den Host zeigen und bestätigen lassen, dann den Link bauen. Eine ungültige Adresse fällt unten in die Fehlermeldung.
    const vorab = linkReturnRead(roh);
    if (vorab.ok && _confirmed !== roh) {
      _linkHostConfirm(out, vorab.host, () => { _confirmed = roh; bBauen.onclick(); });
      return;
    }
    let link;
    try { link = _calledFormat('keyedLink', 'build-from-return')(Object.assign({}, teile, { weg: _linkWayChosen(box) }), roh); }
    catch (err) {
      if (feld) feldFehlerLoesen(feld);
      out.innerHTML = '';
      if (feld) feldFehlerSetzen(feld, _linkText('urlFehler'), { in: out });
      else out.textContent = _linkText('urlFehler');
      return;
    }
    if (feld) feldFehlerLoesen(feld);
    const einmalig = linkOneTime(link.url);
    // Der Link für Menschen trägt die Abholseite davor: ein Klick lädt die Datei im Browser herunter.
    _linkCopyAndQr(out, _calledFormat('keyedLink', 'with-page')(link.uri, _pickupPage()));
    _linkPromiseShow(out, einmalig, bis);
    if (zeichen) zeichen.hidden = einmalig !== 'ja';
    const gueltig = _linkValidLine(teile, o.gueltigBis);
    if (gueltig && out.appendChild) {
      const p = document.createElement('p'); p.className = 'einst-hint einst-hint--spaced'; p.textContent = gueltig;
      out.appendChild(p);
    }
    // Der Lösch-Code geht an den Übergabe-Eintrag (immer angelegt, Nachtrag U2-ADR-120), nie in den Link oder den QR.
    const kennung = (link.loesch && typeof o.loeschCodeAblegen === 'function') ? o.loeschCodeAblegen(link.host, link.loesch, teile.exp) : null;
    if (typeof o.linkGebaut === 'function') o.linkGebaut(link.uri, { host: vorab.host, einmalig, bis, kennung });
  };
}
