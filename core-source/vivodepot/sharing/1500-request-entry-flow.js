
/* ══ ZUG 7 — DIE ANFRAGE ALS EINSTIEG, VERDRAHTET ════════════════════════════════════════
   Derselbe Zuschnitt, den ein Anlass von der Startseite aus hat (`waehleAnlass`): erst das
   Depot, dann DER EINE ORT, an den die Anfrage gehört. Kein eigener Sonderweg, weil ein
   zweiter Anlege-Weg zwei Gelegenheiten wären, das Passwort verschieden zu behandeln. */
async function flowAnfrageEinstieg(umschlag) {
  let pruef = null;
  try { pruef = await anfragePruefenMitVorlagen(umschlag); } catch (e) { pruef = null; }
  const schritte = anfrageEinstiegSchritte(umschlag && umschlag.anfrage, pruef);
  if (!schritte.ok || !schritte.schritte.length) {
    /* Eine Anfrage, die durch KEIN einziges bekanntes Feld führt, ist kein Einstieg — ein
       frisch angelegtes Depot mit nichts darin wäre eine leere Zusage. Sie wird benannt. */
    if (ui && ui.toast) ui.toast(STRINGS.anfrageEmpfangenFehler, 'warn');
    return false;
  }
  _anfrageAdresseGelesen = true;   // die Anfrage ist im Einstieg; der Haken nach dem Öffnen liest die Adresse nicht noch einmal
  const weiter = (neuesDepot) => {
    _anfrageNachOeffnen = null;   // sie kommt hier ins Depot, nicht noch einmal aus betreteApp
    betreteApp();
    const r = anfrageMerken(umschlag, pruef);
    // Studio W3: das Depot entstand aus dieser Anfrage — das Absichern-Angebot holt _anfrageAbsichernNachholen nach.
    if (r.ok && neuesDepot === true && r.neu) r.eintrag.einstiegDepot = true;
    if (r.ok) oeffneAnfrage(r.eintrag.id);
  };
  if (!data) {
    /* DER STÄRKSTE VERBREITUNGSWEG, DEN ES GIBT: die Anfrage führt in ein leeres Depot und
       von dort durch genau die Felder, die sie verlangt — nicht durch 178 andere. Der Text
       sagt das VOR dem Anlegen, damit niemand ein Depot anlegt, ohne zu wissen wofür.
       Studio W3 (Durchgang von außen): der erste Satz nennt die Stelle, die fragt; dazu der Zweck und die Angaben mit Namen
       statt als nackte Zahl; ein Satz sagt, dass das Depot-Passwort ein eigenes ist. „Nicht geprüft“ steht schon hier, wenn
       die Anfrage nicht geprüft ist. Alles als Text (escapeHTML). */
    const von = String((pruef && pruef.anbieterName) || schritte.anfrage.von || '');
    // Eine Angabe je Zeile; maskiert wird der ganze Text, die Listenpunkte entstehen erst danach aus den Zeilenenden.
    const angaben = anzeigeNamenListe(schritte.schritte.map((x) => x.label), STRINGS.anzeigeSammelFeld).map((n) => String(n).replace(/\s+/g, ' ')).join('\n');
    ui.modal({
      titel: STRINGS.anfrageAnkunftTitel.replace('{von}', von),
      koerperHTML: (pruef && pruef.geprueft ? '' : '<p><span class="doku-std-badge" data-anfrage-geprueft="0">' + escapeHTML(STRINGS.anfrageUngeprueftBadge) + '</span></p>')
        + '<p><strong>' + escapeHTML(STRINGS.anfrageZweckLabel) + '</strong> ' + escapeHTML(String(schritte.anfrage.zweck || '')) + '</p>'
        + textElement('p', '', STRINGS.anfrageAnkunftAngaben)
        + (angaben ? '<ul id="anfrage-einstieg-angaben"><li>' + escapeHTML(angaben).replace(/\n/g, '</li><li>') + '</li></ul>' : '')
        // data-zwei-wege: „Depot anlegen“ (Hauptknopf) und „Mein Depot öffnen“ (Nebenknopf) gleich breit, „Abbrechen“ darunter (grundlage.css)
        + '<p data-zwei-wege>' + escapeHTML(STRINGS.anfrageAnkunftText.replace('{von}', von)) + '</p>',
      primaerLabel: STRINGS.anfrageAnkunftWeiter,
      /* Wer das Anlegen verlässt (auf dem iPhone „Verstanden“ im Hinweis zur App, sonst „Abbrechen“), steht wieder vor der Anfrage.
         Sie wartet im Speicher, bis ein Depot offen ist. Probe: tests/e2e/anfrage-iphone-weg.spec.js. */
      onPrimaer: (schliessen) => {
        schliessen(); _anfrageNachOeffnen = { umschlag, pruef };
        flowDepotAnlegen(() => weiter(true), 'anfrage', () => _ohneProzessHalt(setTimeout(() => { if (!data) flowAnfrageEinstieg(umschlag); }, 0)));
      },
      /* Befund ANFRAGE-EINSTIEG-OHNE-EIGENES-DEPOT (HOCH, 18.11.2026): wer schon ein Depot hat, kam von hier nicht hinein.
         „Mein Depot öffnen“ führt in Lage B; die geprüfte Anfrage wartet nur im Speicher und kommt nach dem Öffnen in das
         Depot (`_anfrageNachOeffnenVielleicht`, aus betreteApp). Auch wer das Fenster schließt, findet sie nach dem Öffnen. */
      zweitAktion: { label: STRINGS.btnDepotOeffnen, handler: (schliessen) => {
        schliessen(); _anfrageNachOeffnen = { umschlag, pruef }; overlayModalOeffnen(); renderCryptoOverlay();   // Overlay nach vorn: in der Vorschau liegt es sonst verdeckt (U2-ADR-463)
      } },
      onAbbrechen: () => { _anfrageNachOeffnen = { umschlag, pruef }; },
    });
  } else { weiter(false); }
  return true;
}
/* Die Anfrage, die auf ein geöffnetes Depot wartet (ANFRAGE-EINSTIEG-OHNE-EIGENES-DEPOT). Nur im Speicher, nie geschrieben,
   bevor ein Depot offen ist. `_anfrageAdresseGelesen` hält fest, dass die Adresse (`#anfrage=…`) schon in den Einstieg
   ging; dann liest der Haken sie nicht ein zweites Mal. */
let _anfrageNachOeffnen = null;
let _anfrageAdresseGelesen = false;
/* Aus betreteApp, nur beim ersten Eintritt: liegt eine wartende Anfrage vor, kommt sie in das eben geöffnete Depot und
   öffnet sich (wie `weiter(false)`: das Depot entstand nicht aus ihr, also keine Marke `einstiegDepot`). Sonst wird die
   Adresse einmal gelesen, falls der Einstieg sie beim Start nicht bekam. Nicht im Sub-Depot, nicht in der Vorschau. */
function _anfrageNachOeffnenVielleicht() {
  if (!data || imVorschau() || imSubKontext()) return false;
  const w = _anfrageNachOeffnen;
  _anfrageNachOeffnen = null;
  if (w) {
    _anfrageAdresseGelesen = true;
    const r = anfrageMerken(w.umschlag, w.pruef);
    /* Geöffnet wird erst nach dem Öffnen-Weg: der fährt nach betreteApp die Übersicht an (`_startNachOeffnen`) und
       überdeckte die Anfrage sonst sofort. */
    if (r.ok) _ohneProzessHalt(setTimeout(() => { try { oeffneAnfrage(r.eintrag.id); } catch (_) {} }, 0));
    return !!r.ok;
  }
  if (_anfrageAdresseGelesen) return false;
  _anfrageAdresseGelesen = true;
  try { anfrageAusAdresseVielleicht().catch(() => {}); } catch (_) {}
  return false;
}
/* Die Anfrage aus der Adresse (`#anfrage=…`) — der Link-Weg aus Zug 6, am Kaltstart. Er
   liest NUR; erzeugt wird nichts, solange die Bürgerin nicht bestätigt. */
async function anfrageAusAdresseVielleicht() {
  let roh = '';
  try { roh = (window.location && window.location.hash) || ''; } catch (e) { return false; }
  if (roh.indexOf(ANFRAGE_LINK_MARKE) < 0) return false;
  const umschlag = await anfrageAusTextAsync(roh);
  if (!umschlag) { if (ui && ui.toast) ui.toast(STRINGS.anfrageEmpfangenFehler, 'warn'); return false; }
  flowAnfrageEinstieg(umschlag);
  return true;
}

/* ANFRAGE-KAMERA (22.11.2026; U2-ADR-460 Option 1, Nachtrag: die Kamera in der Anwendung ersetzt den Kurzlink-Weg).
   Der Baustein kommt aus vivodepot-lesen.html (renderKamera) und hält dieselben drei Grenzen:
     · die Kamera öffnet NUR auf den Klick „Mit Kamera lesen“, nie beim Öffnen des Dialogs;
     · sie schließt SOFORT beim vollständigen Fund und sobald der Dialog weg ist (Kreuz, Esc, Hintergrund, Hauptknopf);
     · fehlt der Browser-Leser (BarcodeDetector) oder verweigert die Person den Zugriff, wird das gesagt, und Einfügen bleibt.
       Nichts wird aus dem Netz nachgeladen.
   Gelesen wird über denselben Leser wie beim Einfügen (anfrageAusEingabeAsync: kompakt z1., Link #anfrage=, Serie VDQR|); der Fund
   geht als Text ins Feld und den Weg des Hauptknopfs — die Signaturprüfung bleibt anfrageSignaturPruefen, unverändert.
   Probe: tests/anfrage-kamera.test.js, tests/e2e/anfrage-kamera.spec.js (Fake-Kamera).
   QR-EINGANG (30.11.2026): Derselbe Baustein liest auch den Daten-QR, den Vivodepot druckt (Serie VDQR|, anlassQrTeile), im Dialog
   „Automatisch erkennen“ (flowImportAuto, einlesenKameraArt). Eine Schleife (_anfrageKameraVerdrahten), zwei Wege; die Grenzen oben gelten für beide. */
let _anfrageKameraStrom = null;
let _anfrageKameraLaeuft = false;
function anfrageKameraStoppen() {
  _anfrageKameraLaeuft = false;
  try { if (_anfrageKameraStrom) _anfrageKameraStrom.getTracks().forEach((t) => t.stop()); } catch (e) { /* egal */ }
  _anfrageKameraStrom = null;
}
function anfrageKameraMoeglich() {
  return !!(typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
    && typeof BarcodeDetector !== 'undefined';
}
/* Ein gelesener QR-Inhalt → Stand der Sammlung. Teile einer Serie (VDQR|) werden ohne Doppel gesammelt, bis die Anfrage vollständig
   ist; jeder andere Inhalt wird allein gelesen. Ohne Kamera prüfbar. */
async function anfrageKameraFund(gesammelt, roh) {
  const t = String(roh == null ? '' : roh).trim();
  if (!t) return { fertig: false, text: null, gesammelt, grund: null };
  if (t.startsWith('VDQR|')) {
    const neu = gesammelt.indexOf(t) < 0 ? gesammelt.concat([t]) : gesammelt;
    const text = neu.join('\n');
    const g = await anfrageAusEingabeAsync(text);
    if (g.ok) return { fertig: true, text, gesammelt: neu, grund: null };
    return { fertig: false, text: null, gesammelt: neu, grund: g.grund, empfangen: g.empfangen || neu.length, gesamt: g.gesamt || 0 };
  }
  const g = await anfrageAusEingabeAsync(t);
  return g.ok ? { fertig: true, text: t, gesammelt, grund: null } : { fertig: false, text: null, gesammelt, grund: 'keine-anfrage' };
}
/* Die Wege, die den Kamera-Baustein nutzen (QR-EINGANG, 30.11.2026): Anfrage und Einlesen. Je Weg: das Präfix der Kennungen im
   Dialog, das Lesen eines Fundes (ohne Kamera prüfbar) und der Schritt nach dem vollständigen Fund. Die Texte stehen im Textsatz. */
const KAMERA_ANFRAGE = {
  praefix: 'anfrage',
  /* Die Kennungen stehen je Weg als feste Attribute, nicht aus dem Präfix zusammengesetzt: eine feste Kennung bleibt prüfbar
     (tools/doppelte-ids-pruefen.js). Sie müssen zum Präfix passen; _anfrageKameraVerdrahten sucht über praefix. */
  kennung: { start: 'id="anfrage-kamera-start"', video: 'id="anfrage-kamera-video"', meldung: 'id="anfrage-kamera-meldung"' },
  fund: (gesammelt, roh) => anfrageKameraFund(gesammelt, roh),
  fertig: (text) => {
    const feld = document.getElementById('anfrage-text');
    if (feld) feld.value = text;
    const ok = document.getElementById('m-ok');
    if (ok) ok.click();
  },
  texte: () => ({ sucht: STRINGS.anfrageKameraSucht, keinTreffer: STRINGS.anfrageKameraKeineAnfrage }),
};
function anfrageKameraHTML(art) {
  const w = art || KAMERA_ANFRAGE;
  const moeglich = anfrageKameraMoeglich();
  let h = '';
  if (moeglich) {
    h += '<p><button type="button" class="btn btn-sek" ' + w.kennung.start + '>';
    h += escapeHTML(STRINGS.anfrageKameraLesen);
    h += '</button></p><video ' + w.kennung.video + ' playsinline muted hidden></video>';
  }
  h += '<p class="einst-hint" ' + w.kennung.meldung + ' role="status">';
  h += escapeHTML(moeglich ? '' : STRINGS.anfrageKameraGehtNicht);
  h += '</p>';
  return h;
}
/* Die EINE Kamera-Schleife für Anfrage und Einlesen (QR-EINGANG, 30.11.2026). Ohne Argument geht sie den Weg der Anfrage; das Einlesen
   gibt seinen Weg mit (einlesenKameraArt). Name und Aufruf der Anfrage bleiben, damit sie sich unverändert verhält. */
function _anfrageKameraVerdrahten() {
  const art = arguments[0] || KAMERA_ANFRAGE;
  const knopf = document.getElementById(art.praefix + '-kamera-start');
  if (!knopf) return;
  const video = document.getElementById(art.praefix + '-kamera-video');
  const meldung = document.getElementById(art.praefix + '-kamera-meldung');
  if (meldung && !meldung.textContent) meldung.hidden = true;
  const sagen = (t) => { if (meldung) { meldung.textContent = t; meldung.hidden = false; } };
  knopf.addEventListener('click', async () => {
    if (_anfrageKameraLaeuft) return;
    if (!anfrageKameraMoeglich()) { sagen(STRINGS.anfrageKameraGehtNicht); return; }
    let strom;
    try { strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { sagen(STRINGS.anfrageKameraAbgelehnt); return; }
    if (!video || !video.isConnected) { try { strom.getTracks().forEach((t) => t.stop()); } catch (e) { /* egal */ } return; }
    _anfrageKameraStrom = strom; _anfrageKameraLaeuft = true;
    knopf.disabled = true;
    video.hidden = false;
    video.srcObject = strom;
    try { await video.play(); } catch (e) { /* Autoplay-Politik — das Bild bleibt trotzdem stehen */ }
    const texte = art.texte();
    sagen(texte.sucht);
    const leser = new BarcodeDetector({ formats: ['qr_code'] });
    let gesammelt = [];
    const schleife = async () => {
      if (!_anfrageKameraLaeuft) return;
      if (!video.isConnected) { anfrageKameraStoppen(); return; }   // der Dialog ist zu: die Kamera sofort mit
      try {
        const treffer = await leser.detect(video);
        for (const tr of treffer) {
          const f = await art.fund(gesammelt, tr.rawValue);
          gesammelt = f.gesammelt;
          if (f.fertig) {
            anfrageKameraStoppen();                                  // Fund vollständig: Kamera SOFORT zu
            art.fertig(f.text);
            return;
          }
          if (f.grund === 'unvollstaendig') sagen(STRINGS.anfrageKameraTeile.replace('{i}', String(f.empfangen)).replace('{n}', String(f.gesamt)));
          else if (f.grund) sagen(texte.keinTreffer);
        }
      } catch (e) { /* ein einzelner Bildfehler beendet das Lesen nicht */ }
      if (_anfrageKameraLaeuft) setTimeout(schleife, 250);
    };
    schleife();
  });
}

/* Eine Anfrage annehmen — Datei, Link oder eingefügter QR-Text. EIN Weg für alle drei; die
   Prüfung läuft danach, und ihr Ergebnis wird am Eintrag festgehalten, nicht neu geraten.
   Dazu die Kamera (ANFRAGE-KAMERA, oben): sie liest den QR und legt den Text in dasselbe Feld. */
function flowAnfrageEmpfangen() {
  /* Die Beschriftung steht sichtbar über dem Feld und sagt, was hinein gehört; sie ist zugleich der zugängliche Name des Feldes. */
  const koerper = textElement('p', '', STRINGS.anfrageEinfuehrung) +
    '<label class="feld-label" for="anfrage-text">' + escapeHTML(STRINGS.anfrageTextLabel) + '</label>' +
    '<textarea id="anfrage-text" class="feld-input" rows="6"></textarea>' +
    anfrageKameraHTML();
  ui.modal({
    titel: STRINGS.anfrageEmpfangenCta,
    koerperHTML: koerper,
    primaerLabel: STRINGS.anfrageEmpfangenCta,
    onPrimaer: async (schliessen) => {
      anfrageKameraStoppen();
      const el = document.getElementById('anfrage-text');
      /* EIN Leser für Datei, Link und QR-Serie (Auftrag 8): mehrere gescannte Rahmen, einer
         je Zeile. Fehlt ein Teil, wird GESAGT welcher — nicht stumm ein Rest gelesen. */
      const gelesen = await anfrageAusEingabeAsync(el ? el.value : '');
      if (!gelesen.ok) {
        if (ui && ui.toast) {
          // v929: „zu neu“ ist eine eigene Meldung, nicht „keine Anfrage“.
          const _abl = (gelesen.grund === 'unvollstaendig') ? null : anfrageAblehnungsGrund(el ? el.value : '');
          const _ablText = _abl ? importAnzeigeText(importAnzeigeModell('anfrage', _abl)) : '';
          if (gelesen.grund !== 'unvollstaendig' && _abl && _abl.grund === 'anfrage-zu-neu' && _ablText) importAnzeigeZeigen(_ablText);
          else ui.toast(gelesen.grund === 'unvollstaendig'
            ? STRINGS.anfrageTeileFehlen.replace('{liste}', listed((gelesen.fehlend || []))).replace('{n}', String(gelesen.gesamt || 0))
            : STRINGS.anfrageEmpfangenFehler, 'warn');
        }
        return;
      }
      const umschlag = gelesen.umschlag;
      let pruef = null;
      try { pruef = await anfrageSignaturPruefen(umschlag); } catch (e) { pruef = null; }
      const r = anfrageMerken(umschlag, pruef);
      schliessen();
      if (!r.ok) { if (ui && ui.toast) ui.toast(STRINGS.anfrageEmpfangenFehler, 'warn'); return; }
      stillGesichertMelden(STRINGS.anfrageEmpfangenOk.replace('{von}', r.eintrag.von), 'ok');
      // v929: Felder und Schlüssel, die die Prüfung verworfen hat (ohne Zweck, ohne Kennung, doppelt, unbekannt), werden genannt.
      const _anfrageVerworfenText = importAnzeigeText(importAnzeigeModell('anfrage', anfragePruefen(umschlag.anfrage)));
      importAnzeigeZeigen(_anfrageVerworfenText);
      oeffneAnfrage(r.eintrag.id);
    },
  });
  _anfrageKameraVerdrahten();
}

/* DER EIGENE SCHRITT vor dem Herausgeben — nur bei einer UNGEPRÜFTEN Anfrage.
   Nicht überspringbar (der weiterführende Knopf bleibt gesperrt, bis bestätigt ist) und nicht
   vorbelegt (das Kästchen ist leer). Eine geprüfte Anfrage geht direkt weiter. */
async function flowAnfrageAntworten(shown) {
  // Checked again at the moment of answering; what was shown can be older than the certificate or the request is valid.
  const stored = shown && anfrageEintragFuerId(shown.id), eintrag = stored ? await _checkRequestNow(stored) : null;
  if (!eintrag || anfrageZustand(eintrag) === 'abgelaufen') { renderContent(); return; }
  const modell = await anfrageBestaetigungModell(eintrag.anfrage, { geprueft: eintrag.geprueft });
  if (!modell) return _anfrageHerausgeben(eintrag);
  const wohinHTML = modell.wohin.map(w => '<li>' + escapeHTML(
    (w.was === 'von' ? STRINGS.anfrageWohinVon : w.was === 'an' ? STRINGS.anfrageWohinAn : STRINGS.anfrageWohinSchluessel)
    + ' ' + w.wert) + '</li>').join('');
  const koerper = '<p>' + escapeHTML(modell.text) + '</p>' +
    '<ul class="export-geht-liste" id="anfrage-wohin">' + wohinHTML + '</ul>' +
    '<label class="feld-label"><input type="checkbox" id="anfrage-bestaetigt"> ' +
    escapeHTML(modell.bestaetigung) + '</label>';
  ui.modal({
    titel: modell.titel,
    koerperHTML: koerper,
    primaerLabel: STRINGS.anfrageUngeprueftWeiterCta,
    onPrimaer: (schliessen) => {
      const box = document.getElementById('anfrage-bestaetigt');
      if (!box || !box.checked) return;          // nicht überspringbar
      schliessen();
      _anfrageHerausgeben(eintrag);
    },
  });
  // NICHT vorbelegt: der weiterführende Knopf ist gesperrt, bis das Kästchen gesetzt wird.
  const box = document.getElementById('anfrage-bestaetigt');
  const knopf = document.getElementById('m-ok');
  if (knopf) knopf.disabled = true;
  if (box) box.onchange = () => { if (knopf) knopf.disabled = !box.checked; };
}
/* Die Beschriftung im Freigabe-Dialog einer Anfrage ist die, die die Stelle in der Lese-App liest (beide lesen
   `fieldTexts` aus der Zeile `answer` der Format-Angaben): wer freigibt, sieht dieselben Worte wie wer empfängt — nicht den Katalognamen des Feldes, der für das
   Eintragen geschrieben ist („Gesundheitssorge — allgemein entscheiden") und zwei Zeilen „Ablageort" zeigte (Kalt-Lesetest
   26.09.2026). Fehlt eine Kennung hier, bleibt der Katalogname. */
function _anfrageBeschriftung(e) {
  const k = e && e.kennung && _eigenerWert(formatAngaben('answer').fieldTexts || {}, e.kennung);
  return k ? (_textLesenOderRueckfall('strings:' + k + '.text', null)) : null;
}
/* Die Zeilen der Übersicht für die Felder verwiesener Personen, je Person gruppiert (Zwischentitel „Name · Feld“). Je
   verlangtes Feld eine Zeile mit dem Wert, der hinausgeht, abwählbar; was die Person nicht führt, steht als Zeile mit
   `fehlt: true` und ist nicht abwählbar. Gilt nach der Leseregel noch die bisherige Anschrift (nur wenn alle vier Teile
   verlangt sind), steht sie als EINE Zeile statt der vier Teile. Die Werte kommen aus `_antwortPersonFelder`, also genau
   aus dem, was die Antwort trüge. Schlüssel: '<kennung>|people.person/<feld>|<ref>'. Nur für Felder in der Auswahl. */
function anfragePersonZeilen(anfrage, kennungen) {
  const g = anfragePruefen(anfrage);
  if (!g.gueltig) return [];
  const register = MENSCHEN_REGISTER_FELD.unterFelder;
  const feldName = (name) => {
    const id = Object.keys(PERSON_REGISTER_UNTERFELDER).find((x) => _eigenerWert(PERSON_REGISTER_UNTERFELDER, x) === name);
    const u = register.find((x) => x.id === (name === 'anschrift' ? 'adresse' : id));
    return (u && feldAusgabeBeschriftung(u)) || name;
  };
  const zeilen = [];
  for (const f of g.anfrage.felder) {
    if (!f.personFelder || (kennungen && kennungen.indexOf(f.kennung) < 0)) continue;
    // Derselbe eine Weg wie jede Kennung einer Anfrage: ein Feld einer Stelle oder ein gesperrtes trägt keine Personenzeilen.
    if (anfrageVorlagenfeldPruefen(f.kennung, null, data).art !== 'normal') continue;
    const def = kennungFeldDef(f.kennung);
    const feldLabel = _anfrageBeschriftung({ kennung: f.kennung }) || anzeigeName(def && def.label, STRINGS.anzeigeSammelFeld);
    for (const m of _anfrageVerweisMenschen(f.kennung)) {
      const gruppe = personName({ ref: m.id }) + ' · ' + feldLabel;
      const werte = {};
      _antwortPersonFelder(werte, personZurAusgabe(m), f.personFelder);
      const fehlend = werte.fehlend || [];
      const schluessel = (k) => f.kennung + '|' + k + '|' + m.id;
      if (werte.anschrift) zeilen.push({ schluessel: schluessel(PERSON_REGISTER_KENNUNG + '/anschrift'), gruppe, label: labelled(feldName('anschrift'), werte.anschrift) });
      for (const k of f.personFelder) {
        const name = k.slice(PERSON_REGISTER_KENNUNG.length + 1);
        if (werte.anschrift && ANSCHRIFT_TEILE.indexOf(name) >= 0) continue;
        if (fehlend.indexOf(k) >= 0) { zeilen.push({ schluessel: schluessel(k), gruppe, label: feldName(name), fehlt: true }); continue; }
        const w = werte[name];
        const anzeige = (w === true) ? STRINGS.jaHaekchen : (w === false) ? STRINGS.anfragePersonFeldNein : String(w);
        zeilen.push({ schluessel: schluessel(k), gruppe, label: labelled(feldName(name), anzeige) });
      }
    }
  }
  return zeilen;
}
/* Die Personen, auf die ein Feld verweist und die mitgehen dürfen („Privat“ nicht), in der Reihenfolge des Depots. Gelesen
   wird nur für die Übersicht; hinaus geht hier nichts. */
function _anfrageVerweisMenschen(kennung) {
  const ds = zusammenstellungDatensatz([kennung], null, { sensibel: true });
  const refs = [];
  const sammeln = (x) => {
    if (Array.isArray(x)) { for (const y of x) sammeln(y); return; }
    if (!x || typeof x !== 'object') return;
    if (typeof x.ref === 'string' && x.ref && refs.indexOf(x.ref) < 0) refs.push(x.ref);
    for (const v of Object.values(x)) if (v && typeof v === 'object') sammeln(v);
  };
  for (const e of (ds.felder || [])) sammeln(e.roh);
  const menschen = (data && Array.isArray(data.menschen)) ? data.menschen : [];
  return refs.map((ref) => menschen.find((x) => x && x.id === ref)).filter((m) => m && !personWithheld(m));
}
/* Sentence and choice for a missing detail above the selection of an answer (answerQuestionModel). Nothing is chosen in advance. What the person
   chose is held by `_anfrageHerausgeben`; when the overview is drawn again, `kopfVerdrahten` sets it. */
function answerQuestionHTML(m) {
  if (!m) return '';
  // Every value is escaped; built as a list of parts, nothing raw beside a tag.
  const teile = ['<div id="answer-question" data-answer-question="', escapeAttr(m.kind), '">',
    '<p class="einst-hint" id="answer-question-text">', escapeHTML(m.text), '</p>'];
  if (m.kind === 'choice') {
    teile.push('<label class="feld-label" for="answer-question-choice">', escapeHTML(m.label), '</label>',
      '<select id="answer-question-choice" class="feld-input">', _auswahlPlatzhalterHTML(true));   // Platzhalter aus der einen Quelle aller Auswahlfelder
    for (const w of m.values) teile.push('<option value="', escapeAttr(w.wert), '">', escapeHTML(w.label), '</option>');
    teile.push('</select>');
    if (m.keep) {
      teile.push('<label class="export-uebersicht-zeile"><input type="checkbox" id="answer-question-keep"> ',
        escapeHTML(m.keep), '</label>');
    }
  }
  teile.push('</div>');
  return teile.join('');
}
/* Was nach der Ausgabe einer Antwort geschieht, je Datensatz (Gegenlesung 23.11.2026, G1): die Übernahme einer Wahl ins Depot
   erst, wenn die Antwort hinausging. Gelesen in _anfrageAntwortSchreiben (beantwortet). */
const ANTWORT_NACH_AUSGABE = new WeakMap();
async function _anfrageHerausgeben(eintrag) {
  const umschlag = _anfrageUmschlagAusEintrag(eintrag);
  const kennungen = await anfrageAuswahlKennungen(umschlag);
  const question = answerQuestionModel(umschlag.anfrage);
  const choice = { value: '', keep: false };
  flowExportUebersicht({
    kopfHTML: question ? () => answerQuestionHTML(question) : undefined,
    kopfVerdrahten: question ? (box) => {
      const sel = box.querySelector('#answer-question-choice');
      if (sel) { sel.value = choice.value; sel.onchange = () => { choice.value = sel.value; }; }
      const ueb = box.querySelector('#answer-question-keep');
      if (ueb) { ueb.checked = choice.keep; ueb.onchange = () => { choice.keep = !!ueb.checked; }; }
    } : undefined,
    kennungen,
    abwahl: _anfrageAbwahl.id === eintrag.id ? [..._anfrageAbwahl.aus] : [],
    zuwahl: _anfrageAbwahl.id === eintrag.id ? [..._anfrageAbwahl.ein] : [],   // sensibel und in der Ansicht angehakt (P4)
    stelle: String(eintrag.von || (eintrag.anfrage && eintrag.anfrage.von) || ''),   // P1
    beschriftung: _anfrageBeschriftung,
    titel: eintrag.anfrage.zweck,
    zusatzZeilen: anfragePersonZeilen(umschlag.anfrage, kennungen),
    aufFortfahren: async (o) => {
      const mitWahl = (question && question.kind === 'choice' && choice.value) ? Object.assign({}, o, { answerChoice: choice.value }) : o;
      const ds = await anfrageAntwortDatensatzGeprueft(umschlag, mitWahl);
      if (ds && o && o._auswahl) AUSWAHL_DER_ANTWORT.set(ds, o._auswahl);
      /* Die Übernahme ins Depot erst, wenn die Antwort hinausging (Gegenlesung 23.11.2026, G1): bricht die Person danach ab,
         bleibt ihre Angabe unverändert; in einem Nur-lesen-Zustand gibt es das Häkchen nicht, und ein Fehler beim Schreiben
         hält die Antwort nicht auf. */
      if (ds && mitWahl !== o && choice.keep && _answerChoiceMayBeKept()) {
        ANTWORT_NACH_AUSGABE.set(ds, () => answerChoiceKeep(question.format, choice.value));
      }
      _anfrageAntwortAusgeben(eintrag, ds);
      return ds;
    },
  });
}
