/* LA1 (DoD-Schlußmessung Punkt 4, 19.09.2026) — was diese Anwendung nicht darstellen kann.
   Zwei Quellen, beide bereits vorhanden, keine neue Erhebung nötig:
   (a) data.sektoren trägt einen Schlüssel, den bereicheAlleLesen() nicht kennt — ein Bereich,
       den die Datei mitbringt und den diese Ausgabe nicht rendern kann.
   (b) _verwuerfeLesen() (Bereichs-Module, Angehörigen-Vorlagen, Logik- und Sprachmodule; gefüllt beim Laden) —
       ein Modul, das sich nicht einlesen ließ und dabei etwas verliert.
   Defensiv wie modulHerkunftBerechnen: ein Hinweis darf dem Empfänger nie sein Depot nehmen.
   (c) seit 23.09.2026: `_felderOhneDefinition` — s. dort. */
function _darstellungsLuecken(depot) {
  const raus = { bereichIds: [], modulAnzahl: 0, verwuerfe: [], felder: [] };
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    const sekt = d && d.sektoren;
    const bekannt = Object.create(null);
    for (const s of bereicheAlleLesen()) bekannt[s.id] = true;
    for (const b of _bereicheNichtAngewandtLesen(d)) bekannt[b.id] = true;   // Nachbau C: neutral gezeigt, also darstellbar
    /* Zwei Orte, an denen ein unbekannter Bereich liegen kann: noch in `sektoren` (Datei einer neueren Anwendung,
       bevor der Fold läuft) und — seit MIG3 (U2-ADR-187, Verwaiste retten) — in `bereicheVerwaist`, wohin der Fold
       einen Bereich stellt, den diese Anwendung nicht kennt und nicht zurückholen kann. */
    for (const quelle of [sekt, d && d.bereicheVerwaist]) {
      if (!quelle || typeof quelle !== 'object') continue;
      for (const id of Object.keys(quelle)) {
        if (bekannt[id] || raus.bereichIds.indexOf(id) !== -1) continue;
        const wert = quelle[id];
        if (wert && typeof wert === 'object' && Object.keys(wert).length > 0) raus.bereichIds.push(id);
      }
    }
  } catch (e) { /* defensiv */ }
  try {
    /* Alle Listen über EINEN Leser (22.09.2026); gezählt wird, was etwas VERLIERT, nicht jeder ignorierte Schlüssel. */
    raus.verwuerfe = _verwuerfeLesen();
    raus.modulAnzahl = raus.verwuerfe.filter((v) => v.verlust).length;
  } catch (e) { /* dito */ }
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    raus.felder = _felderOhneDefinition(d);
  } catch (e) { /* dito */ }
  return raus;
}
/* (c) EIN WERT OHNE DEFINITION IN EINEM BEKANNTEN BEREICH (23.09.2026). Quelle (a) oben prüft auf
   Bereichsebene: ein Bereich, den diese Anwendung kennt, zählt dort nie — auch wenn er Werte trägt,
   zu denen sie keine Feld-Definition hat. Genau das entsteht, wenn ein Produkt einem Bereich Felder
   hinzufügt und die Datei ihre Definitionen aus einer älteren Mitschrift liest
   (`abWerkMitschrift.bereich`, bei älteren Dateien `.bereichsErsatz`; nur beim Anlegen geschrieben): `sektorHTML` zeichnet nur, was
   eine Definition hat, der Wert stand in der Datei und erschien nirgends, ohne Hinweis.
   „Definition" heißt hier genau das, woraus `sektorHTML` zeichnet: ein Feld einer Sektion des
   Bereichs oder ein Eintrag in `feldDefinitionen` für diesen Bereich. Gezählt wird nur, was
   `feldEingetragen` als eingetragen ansieht — ein leerer Schlüssel ist kein Verlust.

   NICHT AUF UNTERFELD-EBENE — GEMESSEN, NICHT ANGENOMMEN (23.09.2026): ein Durchlauf, der auch
   unbekannte Unterfeld-Schlüssel in Listeneinträgen meldete, schlug am vollen v515-Testdepot in
   neun Bereichen an — an Strukturschlüsseln, die der Kern selbst an Einträge setzt (`id` in jeder
   Liste, `katalogStand`/`rechtsraum` an den Vorsorge-Instrumenten) und die nie als Unterfeld
   definiert sind. Eine abgeleitete Quelle für diese Schlüssel gibt es nicht; eine Handliste hier
   wäre eine Erlaubnisliste. Die Grenze steht darum als offene Befund-Kennung mit todo-Probe
   (Probe zum Feld ohne Definition, Fall „Unterfeld"), nicht still. */
function _felderOhneDefinition(d) {
  const raus = [];
  const sekt = d && d.sektoren;
  if (!sekt || typeof sekt !== 'object') return raus;
  const defs = Array.isArray(d.feldDefinitionen) ? d.feldDefinitionen : [];
  for (const s of bereicheAlleLesen()) {
    const id = s && s.id;
    const werte = id ? sekt[id] : null;
    if (!werte || typeof werte !== 'object' || Array.isArray(werte)) continue;
    const sek = SEKTOR_BY_ID[id] || s;
    const bekannt = Object.create(null);
    for (const sektion of (sek.sektionen || [])) for (const f of (sektion.felder || [])) if (f && f.id) bekannt[f.id] = true;
    for (const def of defs) if (def && def.sektorId === id && def.feldId) bekannt[def.feldId] = true;
    const ohne = Object.keys(werte).filter((k) => !bekannt[k] && feldEingetragen(null, werte[k]));
    ohne.sort();
    if (ohne.length) raus.push({ bereichId: id, feldIds: ohne });
  }
  return raus;
}
/* Der sichtbare Block — BEDINGT, anders als herkunft-marke/stand-marke: die sprechen immer,
   weil sie über EIGENE Erweiterungen der Bürgerin urteilen. Hier geht es um Inhalt, den diese
   Anwendung schlicht nicht lesen kann; er erscheint nur, wenn wirklich etwas fehlt
   (U2-ADR-145: „ein Hinweis ohne Anlass ist Rauschen"). */
function _lueckenBlockHTML(luecken) {
  const n = luecken && Array.isArray(luecken.bereichIds) ? luecken.bereichIds.length : 0;
  const m = luecken && Number.isInteger(luecken.modulAnzahl) ? luecken.modulAnzahl : 0;
  const felder = luecken && Array.isArray(luecken.felder) ? luecken.felder : [];
  if (!n && !m && !felder.length) return '';
  const saetze = [];
  if (n || m) {
    // v842 (D5): die Sätze sind aus einem Sprachmodul überschreibbar — der Satz selbst wird maskiert, die Liste auch.
    const liste = escapeHTML(listed((luecken.bereichIds || [])));
    let satz;
    if (n && m) satz = escapeHTML(STRINGS.lueckenSatzBeides).replace('{n}', String(n)).replace('{liste}', liste).replace('{m}', String(m));
    else if (n) satz = escapeHTML(STRINGS.lueckenSatzBereich).replace('{n}', String(n)).replace('{liste}', liste);
    else satz = escapeHTML(STRINGS.lueckenSatzModul).replace('{n}', String(m));
    saetze.push(satz);
  }
  if (felder.length) {
    const f = felder.reduce((summe, x) => summe + x.feldIds.length, 0);
    const liste = escapeHTML(listedGroups(felder.map((x) => x.bereichId + ' (' + listed(x.feldIds) + ')')));
    saetze.push(escapeHTML(STRINGS.lueckenSatzFelder).replace('{k}', String(felder.length)).replace('{f}', String(f)).replace('{liste}', liste));
  }
  return '<div class="luecken-hinweis" id="luecken-hinweis">' +
    '<strong>' + escapeHTML(STRINGS.lueckenTitel) + '</strong> ' + saetze.join(' ') + '</div>';
}
/* NICHT ÜBERSETZTE BEREICHE — AUSBLENDEN, NIE VERLIEREN (19.09.2026, U2-ADR-423; Spiegel des Kerns): Ein Bereich verschwindet aus der Seitenleiste, wenn
   seine Bezeichnungen in der aktiven Sprache nicht alle übersetzt sind UND nichts darin steht. Steht etwas darin, bleibt er (Rückfall und Hinweis); der Umschalter
   „Nicht übersetzte Bereiche zeigen" bringt ihn zurück. Nichts wird gelöscht, die Lese-Sicht des Bereichs bleibt erreichbar. Deutsch und Englisch sind immer
   übersetzt. Situationsblätter folgen, sobald sie ihre Texte über `textLesen` beziehen. */
let _nichtUebersetzteZeigen = false;
function nichtUebersetzteZeigenSetzenLesen(an) { _nichtUebersetzteZeigen = !!an; }
function _bezeichnungenKennungenLesen(s) {
  const raus = [];   // Name und Unterzeile eines eingebauten Bereichs setzt nur ein geprüftes Modul: nicht Teil der Forderung
  for (const se of (s.sektionen || [])) {
    raus.push(s.id + '#' + se.id + '.label');
    for (const f of (se.felder || [])) {
      const b = s.id + '.' + f.id;
      raus.push(b + '.label');
      for (const o of (f.optionen || [])) raus.push(b + '/' + o.wert + '.label');
      for (const u of (f.unterFelder || [])) for (const o of (u.optionen || [])) raus.push(b + '/' + u.id + '/' + o.wert + '.label');
    }
  }
  if (s.einfuehrungstext) raus.push(s.id + '.einfuehrungstext');
  return raus.filter((k) => _textsatzKennungBekannt(k));
}
function bereichUebersetztLesen(s) {
  const sprache = textsatzSpracheAktiv();
  if (sprache === _textsatzSpracheEingebaut() || sprache === _textsatzRueckfallspracheLesen()) return true;
  if (s.angedockt) return !!s.label;   // ein Bereich aus der Datei trägt seine Texte selbst; ohne Namen in dieser Sprache gilt er als nicht übersetzt
  return _bezeichnungenKennungenLesen(s).every((k) => textLesen(k) !== null);
}
function _bereichHatDatenLesen(s) {
  const daten = _sektorDatenFuerLesen(s.id);
  return (s.sektionen || []).some((se) => (se.felder || []).some((f) => feldEingetragen(f, feldRohwert(s.id, f, daten))));
}
/* Die eingebauten Bereiche, die das Produkt der Datei nicht trägt (Mitschrift `bereichsErsatz.ersetzt`, nur Kennungen). Fremde oder
   unbekannte Kennungen zählen nicht; eine Datei ohne die Angabe zeigt wie bisher alle Bereiche. */
function _ersetzteBereicheLesen() {
  try {
    const e = data && data.abWerkMitschrift && data.abWerkMitschrift.bereichsErsatz;
    if (!e || typeof e !== 'object' || Array.isArray(e) || !Array.isArray(e.ersetzt)) return [];
    return e.ersetzt.filter((id) => typeof id === 'string' && BEREICH_IDS_EINGEBAUT_LESEN.indexOf(id) >= 0);
  } catch (_) { return []; }
}
/* Ein ersetzter Bereich ruht nur, solange er keinen Wert trägt: ein Bereich mit Wert bleibt immer sichtbar. Gezählt wird jeder
   eingetragene Wert des Bereichs, auch einer ohne Feld der Definition (eigenes Feld, Feld einer anderen Fassung). */
function _bereichTraegtWerteLesen(s) {
  if (_bereichHatDatenLesen(s)) return true;
  const werte = _sektorDatenFuerLesen(s.id);
  return !!werte && typeof werte === 'object' && Object.keys(werte).some((k) => feldEingetragen(null, werte[k]));
}
/* Ein Bereich, dessen Felder alle Umzugsziele sind (Haustiere), ruht, solange er leer ist und die Datei eine der Angaben noch am früheren Ort
   trägt: dort steht sie, und hier stünde sonst „nicht hinterlegt“. */
function _bereichNochAmAltenOrtLesen(s) {
  const felder = (s.sektionen || []).flatMap((x) => x.felder || []);
  const umzuege = felder.map((f) => FELD_UMZUEGE.filter((u) => u.nach === s.id + '.' + f.id));
  if (!felder.length || umzuege.some((x) => !x.length)) return false;
  return umzuege.flat().some((u) => { const [b, f] = u.von.split('.'); const w = _sektorDatenFuerLesen(b); return !!w && !_leerImDokumentLesen(w[f]); });
}
function _bereichRuhtLesen(s) {
  if (_bereichNochAmAltenOrtLesen(s) && !_bereichTraegtWerteLesen(s)) return true;
  return _ersetzteBereicheLesen().indexOf(s.id) >= 0 && !_bereichTraegtWerteLesen(s);
}
function _bereicheDesProduktsLesen() {
  return bereicheAlleLesen().filter((s) => !_bereichRuhtLesen(s));
}
function bereicheSichtbarLesen() {
  return _bereicheDesProduktsLesen().filter((s) => _nichtUebersetzteZeigen || bereichUebersetztLesen(s) || _bereichHatDatenLesen(s));
}
function sidebarHTML() {
  // U2-ADR-323: alle Bereiche — die dreizehn eingebauten und die angedockten. Vorher zaehlte
  // diese Zeile die EIGENE, eingefrorene Liste auf; ein Bereich aus der Datei kam nie vor.
  const _ausgeblendet = _bereicheDesProduktsLesen().length - bereicheSichtbarLesen().length;
  return _lueckenBlockHTML(_darstellungsLuecken(data)) +
  ((_nichtUebersetzteZeigen || _ausgeblendet > 0)
    ? '<button class="nav-item nav-umschalter" data-nicht-uebersetzt-zeigen="1" aria-pressed="' + (_nichtUebersetzteZeigen ? 'true' : 'false') + '">' + escapeHTML(STRINGS.navNichtUebersetzteZeigen) + '</button>'
    : '') +
  bereicheSichtbarLesen().map(s =>
    '<button class="nav-item' + (s.id === aktiverSektorId ? ' aktiv' : '') + '"' + (s.id === aktiverSektorId ? ' aria-current="page"' : '') + ' data-sektor="' + escapeHTML(s.id) + '">' +
      escapeHTML(bereichNameLesen(s)) +
    '</button>'
  ).join('') +
  // Nachbau C (LESE-APP-MODULE-OHNE-WAHL): Bereiche eines nicht angewandten Moduls, unter ihrer Kennung, in der Reihenfolge der Datei
  _bereicheNichtAngewandtLesen(data).map((b) =>
    '<button class="nav-item' + (b.id === aktiverSektorId ? ' aktiv' : '') + '"' + (b.id === aktiverSektorId ? ' aria-current="page"' : '') + ' data-sektor="' + escapeHTML(b.id) + '">' + escapeHTML(b.id) + '</button>'
  ).join('') +
  // Situationsblätter als zusätzliche Navigation
  '<div class="nav-trenner">' + escapeHTML(STRINGS.sichtSituation) + '</div>' +
  situationenAufgeloestLesen().map(si =>
    '<button class="nav-item nav-sit" data-situation="' + escapeHTML(si.id) + '">' + escapeHTML(si.titel) + '</button>'
  ).join('') +
  // ANG1: die Angehörigen-Blätter, die diese Datei mitbringt (Mitschrift des Produkts + Vorlagen der Datei)
  (angehoerigenSituationenAlleLesen().length
    ? '<div class="nav-trenner">' + escapeHTML(STRINGS.navAngehoerigenBlaetter) + '</div>'
      + angehoerigenSituationenAlleLesen().map(si =>
        '<button class="nav-item nav-sit" data-angblatt="' + escapeHTML(si.id) + '">' + escapeHTML(si.titel) + '</button>'
      ).join('')
    : '');
}
function wireSidebar() {
  const sb = el('sidebar');
  sb.querySelectorAll('[data-nicht-uebersetzt-zeigen]').forEach(btn => btn.addEventListener('click', () => {
    nichtUebersetzteZeigenSetzenLesen(!_nichtUebersetzteZeigen);
    sb.innerHTML = sidebarHTML();
    wireSidebar();
  }));
  sb.querySelectorAll('[data-sektor]').forEach(btn => btn.addEventListener('click', () => {
    aktiverSektorId = btn.getAttribute('data-sektor');
    inhaltZeigen(sektorHTML(aktiverSektorId), btn);
  }));
  sb.querySelectorAll('[data-situation]').forEach(btn => btn.addEventListener('click', () => {
    inhaltZeigen(situationContentHTML(btn.getAttribute('data-situation')), btn);
  }));
  sb.querySelectorAll('[data-angblatt]').forEach(btn => btn.addEventListener('click', () => {
    inhaltZeigen(angehoerigenBlattHTML(btn.getAttribute('data-angblatt')), btn);
  }));
  const mk = el('nav-menue-knopf');
  if (mk && !mk.__verdrahtet) {
    mk.__verdrahtet = true;
    mk.addEventListener('click', () => navMenueSetzen(mk.getAttribute('aria-expanded') !== 'true'));
  }
}

/* ── H-2 (22.11.2026): ein Bereichswechsel ist sichtbar ──────────────────────────────────────────────────────────────
   Vorher tauschte ein Tipp in der Bereichsleiste nur den Inhalt darunter aus. Am Handy (unter 720 px) steht die Leiste als
   umbrechende Knopfreihe über dem Inhalt; der neue Bereich lag unter dem Bildschirmrand, und die Seite wirkte unverändert.
   Jetzt: am Handy ist die Leiste ein Menü hinter einem Knopf, der den aktuellen Bereich nennt; ein Wechsel schließt das Menü,
   setzt aria-current="page", rückt den Inhalt nach oben und gibt ihm den Fokus (der Vorleser liest den neuen Bereich). */
function _navSchmal() { return uiWidthUpTo('menuTo'); }
function navMenueKnopfHTML() {
  const s = bereicheAlleLesen().find((b) => b.id === aktiverSektorId);
  return '<button type="button" class="nav-menue-knopf" id="nav-menue-knopf" aria-expanded="false" aria-controls="sidebar">' +
    '<span class="nav-menue-label">' + escapeHTML(STRINGS.navMenueBereich) + '</span> ' +
    '<span class="nav-menue-titel" id="nav-menue-titel">' + escapeHTML(s ? s.label : (aktiverSektorId || '')) + '</span>' +
    '<span class="nav-menue-pfeil" aria-hidden="true">' + escapeHTML(uiGlyph('expand')) + '</span></button>';
}
function navMenueSetzen(offen) {
  const mk = el('nav-menue-knopf'), sb = el('sidebar');
  if (!mk || !sb) return;
  mk.setAttribute('aria-expanded', offen ? 'true' : 'false');
  sb.classList.toggle('offen', !!offen);
  if (offen) { const a = sb.querySelector('.nav-item.aktiv') || sb.querySelector('.nav-item'); if (a) a.focus(); }
}
function inhaltZeigen(html, btn) {
  const c = el('content'), sb = el('sidebar');
  hilfeZustandZuruecksetzen();
  c.innerHTML = html;
  if (sb) sb.querySelectorAll('.nav-item').forEach((b) => { b.classList.remove('aktiv'); b.removeAttribute('aria-current'); });
  if (btn) { btn.classList.add('aktiv'); btn.setAttribute('aria-current', 'page'); }
  const titel = el('nav-menue-titel');
  if (titel && btn) titel.textContent = btn.textContent;
  navMenueSetzen(false);
  c.focus({ preventScroll: true });
  if (_navSchmal() && c.scrollIntoView) c.scrollIntoView({ block: 'start' });
}
function wireTopbar() {
  // Der Sprunglink setzt den Fokus selbst und lässt location.hash unberührt: die Lese-App liest den Hash als Datenlink.
  const sprung = el('sprunglink');
  if (sprung) sprung.addEventListener('click', (e) => { e.preventDefault(); const z = el('content'); if (z) z.focus(); });
  const b = el('btn-schliessen');
  if (b) b.addEventListener('click', onSchliessen);
  const dr = el('btn-drucken');
  if (dr) dr.addEventListener('click', drucken);
  if (typeof document.querySelectorAll === 'function') document.querySelectorAll('[data-ausgabe-weg]').forEach((k) => k.addEventListener('click', () => { geoeffneteDateiAusgeben(k.getAttribute('data-ausgabe-weg')); }));
  ausgabePdfHinweisZeigen();
  const h = el('btn-hilfe');
  if (h) { h.setAttribute('aria-expanded', 'false'); h.addEventListener('click', hilfeUmschalten); }
}

/* ── H-1 (22.11.2026): die Hilfe ersetzt die Sicht nicht mehr ───────────────────────────────────────────────────────
   Vorher schrieb „Hilfe" die Hilfetexte in #content. In den Einzelsichten (Notfall, QR-PDF, QR-Bereich) gab es danach keinen
   Weg zurück zu den Angaben; „Schließen" entlädt die Daten, und der QR-Code musste neu besorgt werden. Jetzt legt sich die
   Hilfe über die Sicht: die Kinder von #content bleiben stehen (nur verborgen, mit ihren Ereignissen), und „Zurück zu den
   Angaben" oder ein zweiter Tipp auf „Hilfe" zeigt sie wieder. Ein Bereichswechsel räumt die Hilfe mit (inhaltZeigen). */
/* ── M-1 (22.11.2026): Drucken und als PDF sichern ─────────────────────────────────────────────────────────────────
   Die Hilfe sagt zu, dass man die Angaben ausdrucken und speichern kann; einen Weg gab es nicht. Jetzt: der Knopf „Drucken"
   öffnet den Druckdialog des Browsers, in dem jeder Browser auch „Als PDF sichern" anbietet. Im vollen Depot kommen ALLE
   Bereiche aufs Blatt, nicht nur der gerade gezeigte: vor dem Druck legt drucken() sie in #druck-inhalt, das nur der Druck
   zeigt, und räumt danach wieder ab. Kopf, Bereichsleiste, Knöpfe und die Hilfe bleiben vom Blatt (@media print). */
/* Was der Druck eines vollen Depots aufs Blatt legt: je sichtbarem Bereich Name und Inhalt. Die EINE Quelle für den Druck und das
   PDF-Blatt der Ausgabe (U2-ADR-535, Auflage K1): das Blatt zeigt nie mehr als der Druck. */
function druckBereiche() {
  return bereicheSichtbarLesen().map((b) => ({ id: b.id, name: bereichNameLesen(b), html: sektorHTML(b.id) }));
}
function drucken() {
  if (el('hilfe-ansicht')) hilfeSchliessen();
  const alt = el('druck-inhalt');
  if (alt) alt.remove();
  const voll = !!el('sidebar') && typeof sektorHTML === 'function';
  if (voll) {
    const d = document.createElement('div');
    d.id = 'druck-inhalt';
    // Je Bereich eine eigene <section>; sektorHTML maskiert seine Werte selbst (wie in inhaltZeigen), hier wird nichts verkettet.
    for (const b of druckBereiche()) {
      const s = document.createElement('section');
      s.className = 'druck-bereich';
      s.innerHTML = sektorHTML(b.id);
      d.appendChild(s);
    }
    const c = el('content');
    c.parentNode.insertBefore(d, c.nextSibling);
    document.body.classList.add('druck-alle');
  }
  const aufraeumen = () => {
    document.body.classList.remove('druck-alle');
    const x = el('druck-inhalt'); if (x) x.remove();
    window.removeEventListener('afterprint', aufraeumen);
  };
  window.addEventListener('afterprint', aufraeumen);
  window.print();
}

function hilfeUmschalten() {
  if (el('hilfe-ansicht')) { hilfeSchliessen(); return; }
  const c = el('content');
  if (!c) return;
  Array.from(c.children).forEach((k) => { if (!k.hidden) { k.hidden = true; k.setAttribute('data-hilfe-verborgen', '1'); } });
  const sb = el('sidebar');
  if (sb) sb.querySelectorAll('.nav-item.aktiv').forEach((x) => { x.classList.remove('aktiv'); x.setAttribute('data-hilfe-aktiv', '1'); });
  const d = document.createElement('div');
  d.id = 'hilfe-ansicht';
  d.innerHTML = '<button type="button" class="btn btn-sek hilfe-zurueck vd-knopf--neben" id="btn-hilfe-zurueck">' + escapeHTML(STRINGS.hilfeZurueck) + '</button>' +
    hilfeEmpfaengerinHTML();
  c.insertBefore(d, c.firstChild);
  el('btn-hilfe-zurueck').addEventListener('click', hilfeSchliessen);
  const h = el('btn-hilfe'); if (h) h.setAttribute('aria-expanded', 'true');
  c.focus({ preventScroll: true });
  if (c.scrollIntoView) c.scrollIntoView({ block: 'start' });
}
function hilfeSchliessen() {
  const d = el('hilfe-ansicht');
  if (d) d.remove();
  const c = el('content');
  if (c) c.querySelectorAll('[data-hilfe-verborgen]').forEach((k) => { k.hidden = false; k.removeAttribute('data-hilfe-verborgen'); });
  const sb = el('sidebar');
  if (sb) sb.querySelectorAll('[data-hilfe-aktiv]').forEach((x) => { x.classList.add('aktiv'); x.removeAttribute('data-hilfe-aktiv'); });
  const h = el('btn-hilfe'); if (h) { h.setAttribute('aria-expanded', 'false'); h.focus(); }
}
function hilfeZustandZuruecksetzen() {
  const h = el('btn-hilfe'); if (h) h.setAttribute('aria-expanded', 'false');
  const sb = el('sidebar');
  if (sb) sb.querySelectorAll('[data-hilfe-aktiv]').forEach((x) => x.removeAttribute('data-hilfe-aktiv'));
}

/* ── U2-ADR-037: read-only Spiegelung der eingewanderten Template-Felder ─────
   data.feldDefinitionen[] liegt bereits im entschlüsselten Depot — die Lese-App
   rendert es nur (KEINE Prüfung, KEINE Krypto, schlafende VC-Kopie bleibt schlafend).
   Adapter auf die Lese-feldZeileHTML; nur renderbare flache Typen. Defensiv (|| []),
   kein Verlass auf Init.
   NACHTRAG 17.08.2026: hier stand „codierte Felder als Rohwert (keine Code-Aufloesung)".
   Das war kein Entwurf, sondern eine Luecke — s. `_tplDefAlsFeld` unten. */
/* ══ FÜNF TYPEN FEHLTEN (A359, Bauweg 3 — 20.08.2026) ══════════════════════════════════
   Gemessen: der Kern rendert neun angedockte Feldarten, die Lese-App kannte vier. Ein
   angedocktes `textarea`-, `mehrfachauswahl`-, `liste`-, `ref`- oder `refMehrfach`-Feld war
   beim Empfänger unsichtbar — es stand im Depot, es stand auf dem Blatt aus A389, und die
   zweite Säule zeigte es nicht.

   DER BEFUND AUS A350 LAUTETE ANDERS, und die Korrektur gehört hierher: dort stand, die
   Lese-App „kenne `feldDefinitionen` nicht". Sie kennt sie seit A276/A277 (`_tplAbschnitte`
   direkt darunter). Gemessen wurde damals ein Depot OHNE Definitionen — eine leere Messung,
   keine negative. Der wirkliche Befund ist dieser hier, und er ist kleiner.

   DER RENDERER KONNTE ES SCHON: `feldZeileHTML` behandelt Listen mit Unterfeldern und
   `ref:mappe` seit jeher — es fehlte allein die Erlaubnis in dieser Menge und die zwei
   Angaben, die der Adapter darunter fallen liess. */
const _TPL_RENDER_TYPEN = new Set(['text', 'textarea', 'zahl', 'datum', 'auswahl',
  'mehrfachauswahl', 'liste', 'ref', 'refMehrfach', 'verweis']);
/* SPIEGEL VON `_templateDefAlsFeld` IM KERN — und bis 17.08.2026 ein unvollstaendiger.
   Der Adapter liess zwei Angaben fallen, die der Kern uebernimmt, und beide entscheiden,
   WAS DER EMPFAENGER LIEST:

     `codeSystemId` -> `codeListe`. Ein Code-Slot-Feld traegt seit E1 Option C einen
       Chip-Array `[{text, code}, …]`. Ohne den Marker faellt der Wert nicht in den
       Chip-Zweig von `feldWertText`, sondern in den String-Zweig — genau der Fund
       T-CROSS-01 vom 15.07.2026, nur eine Ebene tiefer: dort traf es die eingebauten
       Code-Felder, hier die angedockten aus einem signierten Anbieter-Template.
     `optionen` -> ein `auswahl`-Feld ohne Optionsliste zeigt den ROHEN SCHLUESSEL
       statt des Labels. Dieselbe Klasse wie der Paritaets-Nachtrag vom 23.07. bei
       `mehrfachauswahl` („trauer" statt „Trauerfall").

   Die Buergerin sah die Bezeichnung, der Empfaenger eine Kennung — zwei Ansichten
   desselben Feldes, die verschieden aussagen. Dieselbe Klasse, die A273 fuer die
   Beschriftungen geschlossen hat.

   NUR DAS, WAS DER KERN AUCH UEBERNIMMT: `pflicht` bleibt draussen (die Lese-App
   bearbeitet nicht), `hint` ebenso (sie rendert keinen). Kein neuer Mechanismus —
   die Aufloesung selbst leistet `feldWertText` seit jeher, ihr fehlte nur der Marker. */
function _tplDefAlsFeld(def) {
  const typ = (def.mehrzeilig && def.typ === 'text') ? 'textarea' : def.typ;
  const f = { id: def.feldId, typ: typ, label: def.label || def.feldId };
  if (def.codeSystemId) f.codeListe = def.codeSystemId;
  if (Array.isArray(def.optionen)) f.optionen = def.optionen;
  /* A359 Bauweg 3: die zwei Angaben, ohne die drei der fünf neuen Typen nichts anzeigen —
     eine Liste ohne Unterfelder rendert keine Zeile, ein `ref` ohne Entität findet seine
     Mappe nicht. Wörtlich dieselbe Auswahl wie im Kern (`_templateDefAlsFeld`); `pflicht`
     und `hint` bleiben weiterhin draussen, weil die Lese-App nicht bearbeitet. */
  if (Array.isArray(def.unterFelder) && def.unterFelder.length) f.unterFelder = def.unterFelder;
  if (def.entitaet) f.entitaet = def.entitaet;
  // `verweis` (12.09.2026, Kern-Spiegel von `_templateDefAlsFeld`): die externe Adresse ist
  // DATEN am Feld, kein Bürgerin-Eintrag — ohne sie zeigt der Typ nur den Leer-Zustand.
  if (typeof def.ziel === 'string' && def.ziel) f.ziel = def.ziel;
  /* UND DAS SENSIBEL-FLAG, und es ist der zweite Fund dieses Bauwegs: die Lese-App hielt ein
     sensibles KERN-Feld unbedingt zurück (Befund 2 vom 12./13.08.) und zeigte das angedockte
     daneben an. Dieselbe Klasse wie die Offenlegung im Vollexport (A350 Fund 1), eine
     Anwendung weiter. Das Flag reist mit; geprüft wird es unten in `sektorHTML`, an derselben
     Stelle wie für Kern-Felder. */
  if (def.sensibel === true) f.sensibel = true;
  return f;
}
function _tplAbschnitte(sektorId) {
  const defs = (data && Array.isArray(data.feldDefinitionen))
    ? data.feldDefinitionen.filter(d => d && d.sektorId === sektorId && _TPL_RENDER_TYPEN.has(d.typ)
      // Spiegel des Kerns (Pro-DE-Fund 15.09.2026): führt der Bereich das Feld selbst, zeigt er es einmal.
      && !((SEKTOR_BY_ID[sektorId] && SEKTOR_BY_ID[sektorId].sektionen || []).some((sek) => (sek.felder || []).some((f) => f && f.id === d.feldId)))) : [];
  const gruppen = [], byLabel = Object.create(null);
  for (const d of defs) {
    const label = (d.abschnitt != null && d.abschnitt !== '') ? String(d.abschnitt) : STRINGS.templateAbschnittDefault;
    if (!byLabel[label]) { byLabel[label] = { label: label, felder: [] }; gruppen.push(byLabel[label]); }
    byLabel[label].felder.push(d);
  }
  return gruppen;
}
/* ── Der Prüfstand am Bildschirm (A318 Zug 2c) ────────────────────────────────────
   Der Stand wird EINMAL je geöffnetem Depot gerechnet (Krypto ist asynchron, das
   Zeichnen ist es nicht) und liegt hier, bis ein anderes Depot geöffnet wird. Erst
   nach dem Rechnen wird neu gezeichnet — vorher steht keine Marke da, nicht eine
   falsche. Eine Marke „wird geprüft …", die stehen bleibt, wenn die Prüfung
   fehlschlägt, wäre schlimmer als keine. */
let _vorlagenStand = null;         // feldId -> { zustand, anbieter, … } | null = noch nicht gerechnet
let _vorlagenStandFuer = null;     // das Depot-Objekt, zu dem der Stand gehört

function vorlagenStandZuruecksetzen() { _vorlagenStand = null; _vorlagenStandFuer = null; }

/* Rechnet den Stand für das gerade geöffnete Depot und zeichnet danach neu.
   Wirft nie: eine Anzeige, die beim Prüfen abstürzt, nähme dem Empfänger das ganze
   Depot statt nur die Marke. */
async function vorlagenStandRechnen(neuZeichnen) {
  const d = data;
  if (!d || _vorlagenStandFuer === d) return _vorlagenStand;
  try {
    const karte = await vorlagenPruefstandBerechnen(d, {});
    if (data !== d) return _vorlagenStand;            // inzwischen anderes Depot offen
    _vorlagenStand = karte;
    _vorlagenStandFuer = d;
  } catch (e) {
    if (data === d) { _vorlagenStand = Object.create(null); _vorlagenStandFuer = d; }
  }
  if (typeof neuZeichnen === 'function') { try { neuZeichnen(); } catch (e) { /* Anzeige ist Komfort */ } }
  return _vorlagenStand;
}

/* The mark of one group of fields that share one state (_templateGroupsByMark). A field without any state has NO mark: it is not an unproven template,
   it is none. */
function vorlagenMarkeHTML(felder) {
  if (!_vorlagenStand) return '';                     // noch nicht gerechnet → keine Marke
  let stand = null;
  for (const d of felder) {
    const s = _vorlagenStand[d.feldId];
    if (s) { stand = s; break; }
  }
  if (!stand) return '';
  const name = stand.anbieter ? String(stand.anbieter) : '';
  let text, klasse;
  if (stand.zustand === 'gueltig') {
    klasse = 'gueltig';
    text = name ? STRINGS.vorlageGeprueft.replace('{anbieter}', name) : STRINGS.vorlageGeprueftOhneNamen;
  } else if (stand.zustand === 'abgelaufen') {
    klasse = 'abgelaufen';
    text = name ? STRINGS.vorlageAbgelaufen.replace('{anbieter}', name) : STRINGS.vorlageAbgelaufenOhneNamen;
  } else if (stand.zustand === 'widerrufen') {
    klasse = 'widerrufen';
    text = name ? STRINGS.vorlageWiderrufen.replace('{anbieter}', name) : STRINGS.vorlageWiderrufenOhneNamen;
  } else if (stand.zustand === 'ungueltig') {
    klasse = 'ungueltig';
    text = STRINGS.vorlageUngueltig;
  } else {
    klasse = 'nicht-pruefbar';
    text = STRINGS.vorlageNichtPruefbar;
  }
  return '<p class="vorlage-marke vorlage-marke--' + klasse + '">' + escapeHTML(text) + '</p>';
}

/* The sections of templates, one per title and mark: two templates may use the same title, and the mark of one says nothing about the other. */
function _templateGroupsByMark(sektorId) {
  return _tplAbschnitte(sektorId).flatMap((g) => {
    const marks = new Map();
    for (const d of g.felder) { const m = vorlagenMarkeHTML([d]); marks.set(m, (marks.get(m) || []).concat(d)); }
    return [...marks.values()].map((felder) => ({ label: g.label, felder }));
  });
}

/* ── C1 (06.09.2026) — derselbe Cache-Mechanismus, für logikModule ─────────────────────────
   Wörtlicher Nachbau von `_vorlagenStand`/`vorlagenStandRechnen` oben — eigener Cache, weil
   die beiden Prüfstände unterschiedliche Karten sind (feldId- vs. id-Schlüssel) und ein Depot
   das eine ohne das andere tragen kann. */
let _logikModulStand = null;
let _logikModulStandFuer = null;

function logikModulStandZuruecksetzen() { _logikModulStand = null; _logikModulStandFuer = null; }

async function logikModulStandRechnen(neuZeichnen) {
  const d = data;
  if (!d || _logikModulStandFuer === d) return _logikModulStand;
  try {
    const karte = await logikModulPruefstandBerechnen(d, {});
    if (data !== d) return _logikModulStand;           // inzwischen anderes Depot offen
    _logikModulStand = karte;
    _logikModulStandFuer = d;
  } catch (e) {
    if (data === d) { _logikModulStand = Object.create(null); _logikModulStandFuer = d; }
  }
  if (typeof neuZeichnen === 'function') { try { neuZeichnen(); } catch (e) { /* Anzeige ist Komfort */ } }
  return _logikModulStand;
}

/* Die Marke zu EINEM logikModul-Eintrag (Kennung, nicht Feldliste — s. Kommentar am Prüfstand
   oben). Erwartet den ROHEN Depot-Eintrag, nicht `logik` (den `logikModulPruefenLesen`-Ertrag):
   `beleg` ist ein Provenienz-Feld, `logik` reicht es bewusst nicht durch (s. ADR C1, Abschnitt
   „zwei Klassen von Lesern") — dieselbe Trennung wie im Kern (`_modulOderVorlage`). */
function logikModulMarkeHTML(rohEintrag) {
  if (!_logikModulStand || !rohEintrag || !rohEintrag.id) return '';
  let stand = _logikModulStand[rohEintrag.id];
  if (!stand) return '';
  if (stand.content && stand.content !== _modulFingerabdruck(rohEintrag)) stand = _NOT_COVERED;
  const name = stand.anbieter ? String(stand.anbieter) : '';
  let text, klasse;
  if (stand.zustand === 'gueltig') {
    klasse = 'gueltig';
    text = name ? STRINGS.logikmodulGeprueft.replace('{anbieter}', name) : STRINGS.logikmodulGeprueftOhneNamen;
  } else if (stand.zustand === 'abgelaufen') {
    klasse = 'abgelaufen';
    text = name ? STRINGS.logikmodulAbgelaufen.replace('{anbieter}', name) : STRINGS.logikmodulAbgelaufenOhneNamen;
  } else if (stand.zustand === 'widerrufen') {
    klasse = 'widerrufen';
    text = name ? STRINGS.logikmodulWiderrufen.replace('{anbieter}', name) : STRINGS.logikmodulWiderrufenOhneNamen;
  } else if (stand.zustand === 'ungueltig') {
    klasse = 'ungueltig';
    text = STRINGS.logikmodulUngueltig;
  } else {
    klasse = 'nicht-pruefbar';
    text = STRINGS.logikmodulNichtPruefbar;
  }
  return '<p class="logikmodul-marke logikmodul-marke--' + klasse + '">' + escapeHTML(text) + '</p>';
}

/* ── A528 (27.08.2026) — Siebtes-Register-Interpreter, gespiegelt vom Kern ──────────────────
   Die Lese-App kannte logikModul (das Siebtes-Register-Konzept aus dem Kern, deklarative
   Baukasten-Bundles wie der Erbschein-Vorbereitungsauszug) überhaupt nicht — 0 Treffer für
   logikModul/EINLASS_REGISTER. Anders als bei A527 (Meine Menschen) gab es hier noch nie eine
   "generiertes Dokument"-Ansicht in der Lese-App, für KEIN Modul (auch PV/Vollmacht/Betreuung/
   KI nicht) — sie zeigt sonst ausschließlich rohe Feldwerte.

   GENERISCH gebaut, nicht Erbschein-spezifisch (Produktentscheidung, Siebtes-Register-Auftrag: "keine
   Verdrahtung, nirgends, sondern ein Baukasten von Elementen" — ein künftiges zweites
   logikModul soll automatisch funktionieren). bedingungAuswerten/formatSchemaAnwenden/
   _codeListeLabelLesen/_datenPrimitivLesen/datenSchemaLesen/logikModulPruefen sind
   byte-gleiche Spiegel der Kern-Funktionen (vivodepot.html) — dieselben geschlossenen Enums,
   derselbe "Baukasten-Prinzip"-Rückfall (unbekannter typ → sicherer Leerwert im Interpreter,
   aber ZURÜCKGEWIESEN beim Einlass/hier beim Lesen, nicht still ignoriert).

   NUR DREI Blocktypen: immer/crossRef/frageAntwortOderLuecke — die einzigen der ~15 Kern-
   MODUL_BLOCK_HANDLER-Typen, die OHNE eine vom Bundle mitgebrachte Funktion auskommen (reines
   JSON, U2-ADR-181). Ein Bundle mit einem anderen (im Kern gültigen, hier nicht implementierten)
   Blocktyp wird hier — ANDERS als im Kern — zurückgewiesen (geschlossene Lese-App-eigene
   Liste, LOGIK_BLOCK_TYPEN_LESEN) statt still leer zu rendern: dieselbe "Baukasten, aber
   Einlass ist scharf"-Haltung wie beim Kern, nur an der Lese-Grenze statt der Schreib-Grenze.

   SICHERHEITSKRITISCH: jedes Datenlesen-Primitiv prüft `feldIstSensibel`/`unterfeldIstSensibel`
   VOR dem Lesen (Befund 2, 12./13.08.2026) — ein Bundle darf nie ein sensibles Feld an der
   Sensibel-Zurückhaltung vorbeischmuggeln, nur weil es über ein Bundle statt den generischen
   Feld-Katalog gelesen wird (Probe zum Erbschein-Logikmodul in der Lese-App, eigener
   Rot-Beweis). */
/* LOGIK-DATEN-TYPEN:BEGIN — generierter Bereich (tools/build-logik-typen.js); Quelle: vivodepot.html LOGIK_DATEN_TYPEN */
/* ERZEUGT, nicht von Hand gepflegt. Die Liste ist die des Kerns — eine zweite, danebengepflegte
   Aufzählung lief auseinander und tat es: `listenfeldAlle` (U2-ADR-287) fehlte hier einen Tag
   lang, und ein unbekannter Typ im datenSchema weist das GANZE Bundle ab. Beide eingelassenen
   Pro-Templates waren beim Empfänger damit nicht vorhanden.

   DER ERZEUGER SCHREIBT NICHT BLIND AB: er prüft, dass die Lese-App zu jedem Typ des Kerns
   einen `case`-Zweig in `_datenPrimitivLesenLesen` hat, und schlägt fehl, wenn einer fehlt.
   Ein bloß abgeschriebener Name wäre schlimmer als der alte Zustand — die Lese-App nähme das
   Bundle dann an und ließe das Feld still leer (`default: return undefined`). Der Empfänger
   sähe ein Dokument mit Löchern und wüsste nicht, dass sie da sind. */
const LOGIK_DATEN_TYPEN_LESEN = Object.freeze(['feld', 'verbinden', 'listenfeld', 'personenNamen', 'listenfeldPersonenNamen', 'listenfeldAlle', 'listenfeldAlleVerbunden']);
/* LOGIK-DATEN-TYPEN:END */
const LOGIK_BEDINGUNG_TYPEN_LESEN = Object.freeze(['feldGleich', 'feldIn', 'listeEnthaeltTyp', 'und', 'oder', 'nicht']);
const LOGIK_FORMAT_TYPEN_LESEN = Object.freeze(['liste', 'codeListeLabel', 'zeilen']);
const LOGIK_BLOCK_TYPEN_LESEN = Object.freeze(['immer', 'crossRef', 'frageAntwortOderLuecke']);
function _logikBedingungGueltigLesen(bed, tiefe) {
  if (tiefe > 6) return false;
  if (!bed || typeof bed !== 'object' || LOGIK_BEDINGUNG_TYPEN_LESEN.indexOf(bed.typ) < 0) return false;
  if (bed.typ === 'und' || bed.typ === 'oder') {
    return Array.isArray(bed.bedingungen) && bed.bedingungen.length > 0
      && bed.bedingungen.every((b) => _logikBedingungGueltigLesen(b, tiefe + 1));
  }
  if (bed.typ === 'nicht') return _logikBedingungGueltigLesen(bed.bedingung, tiefe + 1);
  if (bed.typ === 'feldGleich') return typeof bed.feld === 'string' && !!bed.feld;
  if (bed.typ === 'feldIn') return typeof bed.feld === 'string' && !!bed.feld && Array.isArray(bed.werte);
  if (bed.typ === 'listeEnthaeltTyp') return typeof bed.feld === 'string' && !!bed.feld && typeof bed.wertFeld === 'string' && !!bed.wertFeld;
  return false;
}
// Struktur-Validierung — byte-gleicher Spiegel von logikModulPruefen (vivodepot.html), nur
// dokAusgabe schlanker (kein knopfAttr/dateiBasis/toolbarHinweisHTML — die Lese-App hat keinen
// Klickweg zum Öffnen/Herunterladen, sie rendert den Auszug direkt in den Sektor).
function logikModulPruefenLesen(modul) {
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt' };
  // Unbekannte Top-Level-Schlüssel sind harmlos (werden schlicht nicht gelesen) — anders als ein
  // unbekannter typ in datenSchema/abschnitte/bedingung/format, der das ganze Bundle zurückweist.
  if (typeof modul.id !== 'string' || !modul.id.trim()) return { gueltig: false, grund: 'id' };
  if (typeof modul.titel !== 'string' || !modul.titel.trim()) return { gueltig: false, grund: 'titel' };
  if (typeof modul.sektor !== 'string' || !SEKTOR_BY_ID[modul.sektor]) return { gueltig: false, grund: 'sektor' };
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) return { gueltig: false, grund: 'herkunft' };
  const ds = modul.datenSchema;
  if (!ds || typeof ds !== 'object' || Array.isArray(ds)) return { gueltig: false, grund: 'datenSchema' };
  for (const def of Object.values(ds)) {
    if (!def || typeof def !== 'object' || LOGIK_DATEN_TYPEN_LESEN.indexOf(def.typ) < 0) return { gueltig: false, grund: 'datenSchema' };
    if (def.typ === 'verbinden') {
      if (!Array.isArray(def.teile) || !def.teile.length
        || def.teile.some((t) => !t || !SEKTOR_BY_ID[t.sektor] || typeof t.feld !== 'string')) return { gueltig: false, grund: 'datenSchema' };
    } else if (!SEKTOR_BY_ID[def.sektor] || typeof def.feld !== 'string') {
      return { gueltig: false, grund: 'datenSchema' };
    }
    if ((def.typ === 'listenfeld' || def.typ === 'listenfeldPersonenNamen')
      && (!def.diskriminante || typeof def.diskriminante.feld !== 'string' || typeof def.diskriminante.wert !== 'string')) {
      return { gueltig: false, grund: 'datenSchema' };
    }
    if (def.typ === 'listenfeldAlleVerbunden' && !_unterfelderGueltig(def.unterfelder)) return { gueltig: false, grund: 'datenSchema' };
  }
  if (!Array.isArray(modul.abschnitte) || !modul.abschnitte.length) return { gueltig: false, grund: 'abschnitte' };
  for (const abschnitt of modul.abschnitte) {
    if (!abschnitt || !Array.isArray(abschnitt.bloecke)) return { gueltig: false, grund: 'abschnitte' };
    for (const blk of abschnitt.bloecke) {
      if (!blk || LOGIK_BLOCK_TYPEN_LESEN.indexOf(blk.typ) < 0) return { gueltig: false, grund: 'abschnitte' };
      if (blk.bedingung && !_logikBedingungGueltigLesen(blk.bedingung, 0)) return { gueltig: false, grund: 'abschnitte' };
      if (blk.format && LOGIK_FORMAT_TYPEN_LESEN.indexOf(blk.format.typ) < 0) return { gueltig: false, grund: 'abschnitte' };
    }
  }
  const da = modul.dokAusgabe;
  if (!da || typeof da !== 'object' || typeof da.h1 !== 'string' || !da.h1.trim()) return { gueltig: false, grund: 'dokAusgabe' };
  return { gueltig: true, logik: {
    id: modul.id.trim(), titel: modul.titel.trim(), sektor: modul.sektor,
    datenSchema: ds, abschnitte: modul.abschnitte,
    dokAusgabe: { h1: da.h1.trim(), herkunftText: (typeof da.herkunftText === 'string' && da.herkunftText) || '' },
  } };
}
function bedingungAuswertenLesen(bed, d) {
  if (!bed || typeof bed !== 'object') return false;
  switch (bed.typ) {
    case 'feldGleich': return d[bed.feld] === bed.wert;
    case 'feldIn': return Array.isArray(bed.werte) && bed.werte.includes(d[bed.feld]);
    case 'listeEnthaeltTyp': {
      const liste = Array.isArray(d[bed.feld]) ? d[bed.feld] : [];
      return liste.some((r) => r && r[bed.wertFeld] === bed.wert);
    }
    case 'und': return Array.isArray(bed.bedingungen) && bed.bedingungen.every((b) => bedingungAuswertenLesen(b, d));
    case 'oder': return Array.isArray(bed.bedingungen) && bed.bedingungen.some((b) => bedingungAuswertenLesen(b, d));
    case 'nicht': return !bedingungAuswertenLesen(bed.bedingung, d);
    default: return false;
  }
}
function formatSchemaAnwendenLesen(schema, wert) {
  if (!schema || typeof schema !== 'object') return String(wert);
  switch (schema.typ) {
    case 'liste': return Array.isArray(wert) ? wert.join(schema.trenner || ', ') : String(wert);
    case 'codeListeLabel': return (schema.praefix || '') + _codeListeLabelLesen(schema.sektor, schema.feld, schema.unterfeld || null, wert);
    case 'zeilen': return _zeilenFormatieren(schema, wert);
    default: return String(wert);
  }
}
// Label eines Auswahl-Werts aus der kanonischen Felddefinition — byte-gleicher Spiegel des
// Kerns (dort umbenannt von `_erbscheinFeldLabel`, war schon generisch).
function _codeListeLabelLesen(sektorId, feldId, unterfeldId, wert) {
  try {
    const sek = SEKTOR_BY_ID[sektorId];
    for (const sektion of (sek.sektionen || [])) {
      const feld = (sektion.felder || []).find((f) => f.id === feldId);
      if (!feld) continue;
      const uf = unterfeldId ? (feld.unterFelder || []).find((u) => u.id === unterfeldId) : feld;
      const o = uf && (uf.optionen || []).find((x) => x.wert === wert);
      if (o) return _optionLabelLesen(sektorId, feldId, unterfeldId, o) || wert;
    }
  } catch (e) { /* fällt auf den Rohwert zurück */ }
  return wert;
}
// Pro E3 (24.10.2026) — Spiegel der Kern-Helfer für `listenfeldAlleVerbunden`: je Zeile alle Unterfelder zu einem
// Eintrag, eine leere oder zurückgehaltene Angabe bleibt als Lücke (null) stehen und lässt nichts nachrücken.
function _unterfelderGueltig(unterfelder) {
  return Array.isArray(unterfelder) && unterfelder.length > 0 && unterfelder.every((u) => typeof u === 'string' && !!u);
}
/* Option je Zeile im Blatt (26.10.2026), wie im Kern: ein gespeicherter Auswahlwert, den diese Zeile nicht (mehr) anbietet,
   druckt keine Beschriftung: der Einzelwert trägt die Marke `_NICHT_VORGESEHEN` (der Block nennt seinen Prüfhinweis), in Listen
   steht eine Lücke. Die Lese-App kennt nur die Form {feld, wert} des Options-sichtbarWenn. */
const _NICHT_VORGESEHEN = Object.freeze({ nichtVorgesehen: true });
function _istNichtVorgesehen(w) { return !!(w && typeof w === 'object' && !Array.isArray(w) && w.nichtVorgesehen === true); }
function _wertInUnterfeldVorgesehen(uf, zeile, roh) {
  if (!uf || uf.typ !== 'auswahl') return true;
  const o = (uf.optionen || []).find((x) => x && x.wert === roh);
  const sw = o && o.sichtbarWenn;
  if (!sw || typeof sw !== 'object') return true;
  const ist = zeile ? zeile[sw.feld] : undefined;
  return Array.isArray(sw.wert) ? sw.wert.includes(ist) : ist === sw.wert;
}
// Die Kern-Signatur (Unterfeld über Bereich, Liste, Kennung) für die wörtlich übernommenen Helfer unten; die Prüfung selbst ist die
// Lese-App-eigene oben, die nur die Form {feld, wert} des Options-sichtbarWenn kennt.
function _wertInZeileVorgesehen(sektorId, listeId, unterfeldId, zeile, roh) {
  return _wertInUnterfeldVorgesehen(_listenUnterfeldDef(sektorId, listeId, unterfeldId), zeile, roh);
}
/* LOGIK-ZEILEN-HELFER:BEGIN */
/* ERZEUGT aus dem Kern (tools/build-logik-typen.js), nicht von Hand pflegen. Eine Handkopie lief auseinander:
   der Kern nannte in Schreiben an Dritte das Datum ganz und eine fehlende Angabe als Lücke, die Kopie nicht. */
function _zeileVerbinden(def, zeile, zurueckgehalten) {
  if (!zeile || typeof zeile !== 'object') return null;
  let gefuellt = false;
  const werte = def.unterfelder.map((u) => {
    const uf = _listenUnterfeldDef(def.sektor, def.feld, u);
    const roh0 = zurueckgehalten(uf) ? null : zeile[u];
    const roh = _wertInZeileVorgesehen(def.sektor, def.feld, u, zeile, roh0) ? roh0 : null;
    if (roh === undefined || roh === null || roh === '') return null;
    gefuellt = true;
    // `datumFormat: 'sprachregel'` (P05-DATUM): ein Schreiben an Dritte nennt das Datum ganz, nach der Regel `datumsformat` des
    // Textsatzes (DE „01.12.2026“, EN „01/12/2026“). DE- und EN-Vorlage tragen denselben Wert; ohne bleibt tt.mm.jj.
    if (uf && uf.typ === 'datum') return (def.datumFormat === 'sprachregel' && datumKurzAnzeige(roh, { jahrVoll: true })) || datumKurz(roh) || String(roh);
    if (uf && uf.typ === 'auswahl') return _codeListeLabelLesen(def.sektor, def.feld, u, roh);
    return String(roh);
  });
  return gefuellt ? werte : null;
}
function _zeilenFormatieren(schema, wert) {
  if (!Array.isArray(wert)) return String(wert);
  const b = Array.isArray(schema.beschriftungen) ? schema.beschriftungen : [];
  const rows = wert.map((z) => (Array.isArray(z)
    // `beschriftungDavor` (P05): die Beschriftung steht wie ein Wort vor dem Wert („ab 12.11.2026“), nicht als „ab: …“.
    // `leereWeglassen` (P05): ein fehlender Teil entfällt samt Beschriftung (im Schreiben an Dritte), statt als „—“ zu stehen.
    // `spaltenLuecken` (P05-ERREICHBAR): ein Teil, der im Schreiben nicht fehlen darf, nennt statt dessen seine Lücke
    // („— vor dem Versenden ergänzen —“), ohne Beschriftung; das geht dem Weglassen vor.
    ? z.map((w, i) => (w == null && Array.isArray(schema.spaltenLuecken) && typeof schema.spaltenLuecken[i] === 'string') ? schema.spaltenLuecken[i]
      : (w == null && schema.leereWeglassen === true) ? null
      : typeof b[i] === 'string' && b[i] ? (schema.beschriftungDavor === true ? b[i] + ' ' + (w == null ? '—' : w) : labelledInDocument(b[i], w == null ? '—' : w)) : (w == null ? '—' : String(w)))
      .filter((t) => t !== null).join(' · ')
    : String(z)));
  return typeof schema.trenner === 'string' ? rows.join(schema.trenner) : listedGroupsInDocument(rows);
}
function datumKurzAnzeige(iso) {
  if (!datumKurz(iso)) return '';
  const raus = datumAnzeigen(iso);
  return raus == null ? '' : raus;
}
function verborgenWennWertBelegt(roh) { return !(roh === undefined || roh === null || roh === ''); }
function _feldKarte(geschwister) {
  const speicher = _feldKarte.speicher || (_feldKarte.speicher = new WeakMap());
  let k = speicher.get(geschwister);
  if (!k || k.n !== geschwister.length) {
    const m = new Map();
    for (const f of geschwister) if (f && typeof f.id === 'string' && !m.has(f.id)) m.set(f.id, f);
    k = { n: geschwister.length, m };
    speicher.set(geschwister, k);
  }
  return k.m;
}
function _wirksamerWert(torId, daten, geschwister, karte, besucht) {
  const roh = daten ? daten[torId] : undefined;
  if (!karte) return roh;
  const t = karte.get(torId);
  if (!t || besucht.has(torId)) return roh;
  return _feldSichtbarIntern(t, daten, geschwister, besucht) ? roh : undefined;
}
function feldSichtbar(feld, sektorDaten, geschwister) {
  return _feldSichtbarIntern(feld, sektorDaten, geschwister, null);
}
function _feldSichtbarIntern(feld, sektorDaten, geschwister, besuchtVorher) {
  if (!feld) return true;
  if (feldNurMitWertUndLeer(feld, sektorDaten ? sektorDaten[feld.id] : undefined)) return false;
  const karte = Array.isArray(geschwister) && geschwister.length ? _feldKarte(geschwister) : null;
  const besucht = new Set(besuchtVorher || []);
  if (typeof feld.id === 'string') besucht.add(feld.id);
  const wertVon = (id) => _wirksamerWert(id, sektorDaten, geschwister, karte, besucht);
  /* U2-ADR-109 — NEGATIVES Gate, nach der Form von U2-ADR-102: `verborgenWenn` versteckt ein Feld
     NUR, wenn die Diskriminante einen der genannten Werte trägt. Fehlt sie, bleibt alles sichtbar.
     Warum nicht `sichtbarWenn` (das positive Gate, das es hier schon gibt): eine Zeile OHNE `art`
     — die es nach der Migration des Alt-Freitextes ausdrücklich gibt — würde damit ALLE
     art-abhängigen Felder verstecken. Die Bürgerin sähe eine fast leere Zeile und keinen Weg
     hinein. Genau dieser Fall war am 26.07. der Grund, U2-ADR-102 negativ zu bauen.
     Beide Formen dürfen nebeneinander stehen; ist keine gesetzt, ist das Feld sichtbar. */
  /* „Verborgen solange Feld X leer“ (Abnahme v998, Fund 7 der Gestaltungsleitung): trägt `wert` den leeren Wert (''), trifft das Tor
     auch dann, wenn die Diskriminante fehlt oder leer ist — so zeigt der Eintrag der Kinder und Schutzbefohlenen erst die Art und
     danach die übrigen Angaben. Was die Zeile schon trägt, bleibt sichtbar (der Alt-Freitext ohne Art, U2-ADR-109): nichts, was
     eingetragen ist, verschwindet hinter dem Tor. */
  if (feld.verborgenWenn) {
    const v = feld.verborgenWenn;
    if (v && typeof v === 'object') {
      const istV = wertVon(v.feld);   // wirksamer Wert: ein verborgenes Torfeld zählt als leer (SICHTBARKEIT-KASKADE)
      const liste = Array.isArray(v.wert);
      const trifft = (liste ? v.wert.includes(istV) : istV === v.wert)
        || (!verborgenWennWertBelegt(istV) && (liste ? v.wert.includes('') : v.wert === ''));   // fehlend und leer treffen den Wert ''
      // Die Ausnahme „nur wegen leer“ fragt den ROHEN Wert: ein Torfeld, das nur leer zählt, weil es selbst verborgen ist, öffnet nichts.
      const nurWegenLeer = !verborgenWennWertBelegt(sektorDaten ? sektorDaten[v.feld] : undefined);
      if (trifft && !(nurWegenLeer && feldEingetragen(feld, sektorDaten ? sektorDaten[feld.id] : undefined))) return false;
    }
  }
  if (!feld.sichtbarWenn) return true;
  const b = feld.sichtbarWenn;
  if (!b || typeof b !== 'object') return true;
  const ist = wertVon(b.feld);
  if (typeof b.minAnzahl === 'number') return Array.isArray(ist) && ist.length >= b.minAnzahl;
  return Array.isArray(b.wert) ? b.wert.includes(ist) : ist === b.wert;
}
function _listeNachTor(fdef, roh) {
  if (!fdef || fdef.typ !== 'liste' || !Array.isArray(roh)) return roh;
  const unterfelder = new Map((fdef.unterFelder || []).map((u) => [u.id, u]));
  return roh.map((zeile) => {
    if (!zeile || typeof zeile !== 'object') return zeile;
    const aus = {};
    for (const [k, v] of Object.entries(zeile)) {
      const uf = unterfelder.get(k);
      if (uf && !feldSichtbar(uf, zeile, fdef.unterFelder)) continue;
      aus[k] = (uf && uf.typ === 'liste') ? _listeNachTor(uf, v) : v;
    }
    return aus;
  });
}
/* LOGIK-ZEILEN-HELFER:END */
function _pvRefmNamenLesen(arr) { return (Array.isArray(arr) ? arr : []).map((e) => personName(e)).filter(Boolean); }
function _feldDefLesen(sektorId, feldId) {
  const sek = SEKTOR_BY_ID[sektorId];
  return (sek ? sek.sektionen : []).flatMap((s) => s.felder || []).find((f) => f.id === feldId);
}
const _feldDefOderQuelleLesen = (sektorId, feldId) => _feldDefLesen(sektorId, feldId) || umzugQuelleDef(sektorId, feldId);
const _unterfeldDefOderQuelleLesen = (sektorId, listeId, ufId) => _listenUnterfeldDef(sektorId, listeId, ufId)
  || ((umzugQuelleDef(sektorId, listeId) || {}).unterFelder || []).find((u) => u.id === ufId);
