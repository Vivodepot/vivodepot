'use strict';
/* ════════════════════════════════════════════════════════════════════════
   E2E-Helfer (Teil 7) — gemeinsame Reise-Bausteine
   ────────────────────────────────────────────────────────────────────────
   Selektoren stammen 1:1 aus dem clean-rebuild (statisches Shell + Render-IDs):
   Welcome Lage A #w-anlegen/#w-anfangen/#w-datei/#w-notfall · Lage B (crypto-overlay)
   #co-pw/#w-oeffnen/#co-angehoerige/#co-notfall · Depot-Anlage seit Strang 2 Commit A
   über Vorschau (#w-anfangen) → Topbar-Passwort-Hinweis (#tb-pw-hinweis → flowDepotAnlegen)
   → „Depot anlegen“ mit Namen (A1/D46: der alte #tb-speichern-Knopf ist entfernt; der namenlose Dialog
   #pw-neu/#pw-neu2 entfiel am 07.11.2026) · App-Shell #app.an, #content, Sidebar [data-sektor], Topbar
   #tb-modus-select/#tb-einstellungen · Sektor-Edit #b-bearb/[data-edit]/#b-fertig ·
   Assistent #wiz-fertig/#wiz-abbr (seit U-AS eine Seite) · Modal #modal-rueck/#m-ok.
   ════════════════════════════════════════════════════════════════════════ */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { GEBACKENE_PRODUKT_PFADE, GEBACKENES_PRIVAT_DE_OHNE_BEREICHE_PFAD } = require('./global-setup.js');

const REPO_ROOT = path.join(__dirname, '..', '..');

/* Schnitt-Nachtrag (18.09.2026): Standard ist ein PRODUKT, das nackte Gerüst fordert man
   ausdrücklich an — dieselbe Symmetrie wie ladeKern()/ladeKern({blank:true}) im Node-Testweg.
   Vorher lud jede Spec, die oeffneApp() unbesehen rief, die rohe Datei — seit BUERGERMODUL_
   BUENDEL entfernt ist, hat die keine nativen Bereiche mehr (bereicheAlle()===0, gewollt).
   Die vier KERN_URL_*-Konstanten zeigen auf die von globalSetup einmalig gebackenen Dateien
   (tests/e2e/global-setup.js); KERN_URL_NACKT bleibt die rohe Kern-Datei, für eine Spec, die
   das Gerüst selbst prüfen will (z. B. gegen bereicheAlle()===0). */
const KERN_URL_NACKT = 'file://' + require('../../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenPfad(path.join(__dirname, '..', '..', 'vivodepot.html'));
// Das Gerüst mit dem Bereichs-Katalog und sonst ohne Modul: ohne den Katalog legt der Kern kein Depot an.
let _nacktMitKatalog = null;
function kernUrlNacktMitKatalog() {
  if (!_nacktMitKatalog) {
    const text = require('../produkt-test-backen.js').geruestMitModulArten(fs.readFileSync(KERN_URL_NACKT.slice('file://'.length), 'utf8'), ['bereicheNativ']);
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'geruest-katalog-'));
    process.once('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
    _nacktMitKatalog = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(_nacktMitKatalog, require('../../tools/lib/csp-nach-bau.js').cspNachBau(text));
  }
  return 'file://' + _nacktMitKatalog;
}
const KERN_URL_PRIVAT_DE = 'file://' + GEBACKENE_PRODUKT_PFADE['privat-de'];
// Deutsches Produkt OHNE Bereichs-Module (S8): Sprache und Eingangsschirm da, kein Bereich — für „Depot ohne Bündel".
const KERN_URL_PRIVAT_DE_OHNE_BEREICHE = 'file://' + GEBACKENES_PRIVAT_DE_OHNE_BEREICHE_PFAD;
const KERN_URL_PRIVAT_EN = 'file://' + GEBACKENE_PRODUKT_PFADE['privat-en'];
const KERN_URL_PRO_DE = 'file://' + GEBACKENE_PRODUKT_PFADE['pro-de'];
const KERN_URL_PRO_EN = 'file://' + GEBACKENE_PRODUKT_PFADE['pro-en'];

// file://-URL der Single-File-App — Standard ist das Produkt privat-de (s. Kommentar oben),
// nicht mehr die rohe Datei. Rückwärtskompatibler Name: bestehende Stellen, die KERN_URL lesen,
// bekommen jetzt das Produkt statt des nackten Gerüsts.
const KERN_URL = KERN_URL_PRIVAT_DE;

// Zug 1 (Auftrag „Depot ist Datei", 08.08.2026): der Anlege-Weg holt jetzt ein Dateiziel
// (showSaveFilePicker) direkt beim Anlegen, nicht erst beim ersten Speichern — headless
// Chromium zeigt dafür keinen nativen Dialog, der Aufruf bliebe sonst unbeantwortet hängen.
// Default-Attrappe mit dem echten Schreibweg (createWritable/write/close), kein App-Bypass.
// Ein Test, der ein ANDERES Verhalten braucht (z. B. FSA bewusst abgeschaltet, wie
// 10-speicher-fehlschlag-sichtbar.spec.js Fall A), überschreibt sie NACH oeffneApp() per
// page.evaluate() auf der bereits geladenen Seite — addInitScript wirkt nur auf künftige
// Loads und würde sonst in Registrierungsreihenfolge wieder zurückgesetzt.
async function fsaStandardAttrappeEinrichten(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({
        name: 'e2e-helfer.vivodepot',
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      }),
    });
  });
}

// App laden und auf den Welcome-Screen (Lage A) warten.
//
// `url` ist optional und zeigt per Vorgabe auf die Kern-Datei im Arbeitsbaum. Der Parameter
// entstand fuer U2-ADR-321 (Abnahme gegen das AUSGELIEFERTE Nativ): dort ist die A-Seite eine
// EINGEFRORENE vivodepot.html aus der Historie (Commit 37038011, v501), die parallel zum
// heutigen Kanon in einem zweiten Kontext geladen wird — der native Bestand im Arbeitsbaum
// verschwindet mit dem Schnitt, die A-Seite muss darum von aussen kommen. Rueckwaertskompatibel:
// jeder bestehende Aufruf `oeffneApp(page)` bleibt unveraendert.
async function oeffneApp(page, { url = KERN_URL, willkommen = '#w-anlegen' } = {}) {
  await fsaStandardAttrappeEinrichten(page);
  await page.goto(url);
  // Kanon: „Depot anlegen“ (#w-anlegen) ist der Hauptknopf. Ausgelieferte Altstände (die A-Seite der A/B-Abnahmen) tragen noch
  // „Was möchten Sie erledigen?“ (#w-anlass); wer einen Altstand öffnet, sagt das mit willkommen: WILLKOMMEN_ALTSTAND. Nie beides zugleich.
  await page.waitForSelector(willkommen, { state: 'visible' });
}

// Neues Depot anlegen. Seit Strang 2 Commit A gibt es keinen „Depot anlegen"-Knopf mehr
// auf dem Erst-Schirm — der Weg führt passwortlos in die Vorschau (#w-anfangen) und von dort
// über den Topbar-Passwort-Hinweis (#tb-pw-hinweis) in den Anker-Dialog. „Setup-first"
// (vivodepot.html:12636): der Klick ruft flowDepotAnlegen() → Identitäts-Dialog mit Vorname +
// Nachname (BEIDE Pflicht im Anker) + Passwort + Bestätigung, also die Felder
// #id-vorname/#id-nachname/#id-pw/#id-pw2, bestätigt über #m-ok.
// (Früher: name-loses flowPasswortSetzen mit #pw-neu/#pw-neu2. Dieser Helfer wurde am 2026-07-02
//  nachgezogen, nachdem die erste CI-Probe die veraltete Selektor-Erwartung als 11 Timeouts
//  sichtbar machte — kein App-Fehler, nur der Test hing dem Umbau hinterher.)
/* Die Anlege-Aufforderung: der obere Hinweis (`data-anlegen-weg`) ODER die Karte „Sie sehen sich gerade um" im Inhalt (ihr Knopf). Je Ansicht steht genau eine.
   `#tb-pw-hinweis` steht daneben für ausgelieferte Altstände (die A-Seite der nativ-A/B-Abnahmen, v501): dort trägt der Hinweis noch kein
   `data-anlegen-weg`. Am Kanon ist es dasselbe Element, die Zählung „genau eine" ändert sich nicht. */
const ANLEGE_WEG_KANON = ':is([data-anlegen-weg], [data-bereich-leer="vorschau"] [data-umschau-eintragen])';
// Ältere ausgelieferte Stände: der Hinweis oben ohne `data-anlegen-weg`. Er ist nur dann der Weg, wenn der Stand keinen der Kanon-Wege zeigt;
// Zwischenstände tragen Hinweis UND Karte, dort gilt weiter die Karte (wie vor dieser Ergänzung).
const ANLEGE_WEG_ALTSTAND = '#tb-pw-hinweis';
const ANLEGE_WEG = ':is([data-anlegen-weg], #tb-pw-hinweis, [data-bereich-leer="vorschau"] [data-umschau-eintragen])';
// Eigene Frist für das Warten auf die Aufforderung: ohne sie wartet der Schritt bis zur Testgrenze (in den A/B-Abnahmen 900 s) und nennt den Grund nicht.
// Großzügig bemessen, damit sie unter Last nicht reißt; gewöhnliche Proben begrenzt weiter ihre eigene Testgrenze.
const ANLEGE_WEG_FRIST_MS = 60_000;
// Der Willkommensschirm ausgelieferter Altstände (vor „Einstieg nach Zustand“, 13.10.2026): Hauptknopf „Was möchten Sie erledigen?“.
const WILLKOMMEN_ALTSTAND = '#w-anlass';
/* Zielbild 01 (Umbau 05.11.2026): im Anlegen-Fenster stehen zuerst die sechs Wörter als Raster und die Probe; das Passwort-Feld
   (#id-pw) erscheint erst nach „Lieber ein eigenes Passwort“ (#id-pw-eigen-weg). Reisen mit festem Passwort gehen diesen Weg;
   in Dialogen ohne den Weg (Sub-Depot, übrige Passwort-Dialoge) steht das Feld schon da, dann tut der Helfer nichts. */
async function eigenesPasswortWaehlen(page) {
  await page.waitForSelector('#id-pw', { state: 'attached' });
  if (await page.isVisible('#id-pw')) return;
  await page.click('#id-pw-eigen-weg');
  await page.waitForSelector('#id-pw', { state: 'visible' });
}

/* NAMENS-DIALOG NUR OHNE PICKER (02.12.2026): bis hierher wartete depotAnlegen fest 1,5 s auf #datei-name. Der Dialog erscheint aber
   nur ohne Datei-Picker (_dateizielFuerAnlegenSichern in vivodepot.html, Fähigkeitsprüfung hatDateiSpeichernPicker: 'showSaveFilePicker'
   in window), und die Standard-Attrappe (fsaStandardAttrappeEinrichten) stellt den Picker in fast jeder Reise bereit: die 1,5 s liefen
   bei jedem Anlegen ungenutzt ab. Jetzt stellt der Helfer dieselbe Fähigkeitsfrage wie die App: mit Picker kein Warten, ohne Picker
   wartet er auf einen von zwei Zuständen und bestätigt den Dialog nur, wenn er kommt. Probe: tests/e2e-helfer-dateiname-warten.test.js.
   OHNE PICKER KEIN SICHERER DIALOG (Entscheid 02.12.2026): auch ohne Picker fragt die App nicht, wenn sie intern speichert
   (_depotAusPasswortFinalisieren ruft _dateizielFuerAnlegenSichern nur ohne internerSpeicherModus) oder der Name schon steht
   (_dateiNameSicherstellen: zweites Anlegen in derselben Seite). Darum ein Wettlauf in EINER Seitenabfrage: #datei-name sichtbar,
   oder das Anlegen ist ohne Dialog fertig. Fertig heißt: der Anker-Dialog ist zu (#id-vorname fehlt) UND die Status-Pille steht
   (#tb-save-status ohne hidden; renderSaveStatus zeigt sie nur in einer echten Sitzung, nie in der Umschau). Der Anker-Dialog geht in
   den Namens-Dialog über, solange das Depot noch nicht angelegt ist (der Name wird VOR depotAnlegen() erfragt): in diesem Übergang
   steht die Pille noch nicht, und der Namens-Dialog wird zuerst geprüft. #tb-pw-hinweis taugt nicht als Merkmal: er ist in der
   Umschau schon verborgen, wenn die Karte im Inhalt den Weg zum Anlegen trägt (_pwHinweisStellen). */
async function dateiNamenDialogBestaetigen(page) {
  const picker = await page.evaluate(() => 'showSaveFilePicker' in window);
  if (picker) return false;
  const lage = await page.waitForFunction(() => {
    const name = document.getElementById('datei-name');
    if (name && name.getClientRects().length) return 'dialog';
    const pille = document.getElementById('tb-save-status');
    if (!document.getElementById('id-vorname') && pille && !pille.hidden) return 'fertig';
    return false;
  }, null, { timeout: ANLEGE_WEG_FRIST_MS }).then((h) => h.jsonValue()).catch((e) => {
    throw new Error('dateiNamenDialogBestaetigen: weder #datei-name noch ein fertiges Depot nach ' + (ANLEGE_WEG_FRIST_MS / 1000) + ' s ('
      + String((e && e.message) || e).split('\n')[0] + ')');
  });
  if (lage !== 'dialog') return false;
  await page.click('#m-ok');
  return true;
}

async function depotAnlegen(page, { name = 'Maria Mustermann', pw = 'e2e-passwort-123' } = {}) {
  const teile = String(name).trim().split(/\s+/);
  const vorname = teile[0] || 'Maria';
  const nachname = teile.slice(1).join(' ') || 'Mustermann';        // Anker verlangt Nachname (Pflicht)
  await page.click('#w-anfangen');                                  // Lage A → Vorschau (passwortlos)
  await page.waitForSelector('#app.an', { state: 'attached' });
  // :visible, sonst nähme der Wartepunkt den ersten Treffer, den verborgenen Hinweis
  await page.waitForSelector(ANLEGE_WEG + ':visible', { state: 'attached', timeout: ANLEGE_WEG_FRIST_MS }).catch((e) => {
    throw new Error('depotAnlegen: Anlege-Aufforderung nicht gefunden: weder #tb-pw-hinweis noch data-anlegen-weg noch die Umschau-Karte, nach '
      + (ANLEGE_WEG_FRIST_MS / 1000) + ' s; Stand der Seite: ' + page.url() + ' (' + String((e && e.message) || e).split('\n')[0] + ')');
  });
  // Genau EINE Anlege-Aufforderung je Ansicht (Hinweis oben ODER Karte im Inhalt): so prüft jede Reise die Regel nebenbei mit.
  const wege = await page.locator(ANLEGE_WEG_KANON + ':visible').count();
  if (wege > 1) throw new Error('Anlege-Aufforderungen in dieser Ansicht: ' + wege + ' (erwartet: genau eine)');
  await page.click((wege === 1 ? ANLEGE_WEG_KANON : ANLEGE_WEG_ALTSTAND) + ':visible');                   // Vorschau → Anker-Dialog (flowDepotAnlegen)
  await page.waitForSelector('#id-vorname', { state: 'visible' });
  await page.fill('#id-vorname', vorname);
  await page.fill('#id-nachname', nachname);
  await eigenesPasswortWaehlen(page);                               // Zielbild 01: das Passwort-Feld steht erst beim eigenen Passwort da
  await page.fill('#id-pw', pw);
  await page.fill('#id-pw2', pw);                                   // Bestätigung (Pflicht, == pw)
  await page.click('#m-ok');
  // Zug 1 (Auftrag „Depot ist Datei", 08.08.2026): der Anlege-Weg holt jetzt ein Dateiziel VOR
  // dem Anlegen. Auf FSA (Default-Attrappe aus oeffneApp) läuft das ohne sichtbaren Dialog durch;
  // hat ein Test FSA bewusst abgeschaltet, fragt hier EINMALIG der Nicht-FSA-Namens-Dialog
  // (#datei-name) — dann mit dem vorgeschlagenen Namen bestätigen. dateiNamenDialogBestaetigen fragt die Seite, statt zu warten.
  await dateiNamenDialogBestaetigen(page);
  await page.waitForSelector('#tb-pw-hinweis', { state: 'hidden' }); // reale Sitzung: Onboarding-Hinweis weg
  await page.waitForSelector('#app.an', { state: 'attached' });
  await einmalDialogeSchliessen(page);                              // U2-ADR-095 + Wiedereinstieg, s. u.
  // Der Anlege-Weg landet OHNE Sidebar-Klick direkt auf `identitaet` (s. Kommentar an
  // `feldgruppenKartenOeffnen`) — ohne diesen Aufruf bliebe eine Reise, die hier direkt ein
  // `identitaet`-Feld füllt (statt erst `oeffneSektor` zu rufen), an der eingeklappten Statuskarte hängen.
  await feldgruppenKartenOeffnen(page);
  return { name, pw, vorname, nachname };
}

/* DEPOT ANLEGEN OHNE DIE KLICKS DES ANLEGE-DIALOGS (Entscheid 02.12.2026, E2E-Laufzeit). Für Reisen, die das Anlegen nur als Ausgangslage
   brauchen und den Erststart nicht selbst prüfen. Derselbe Endzustand wie depotAnlegen, über dieselben Kern-Schritte:
   1. „Erst umsehen“ (#w-anfangen) wie im Klickweg: die Umschau ist auch dort der Ort, aus dem angelegt wird.
   2. _ankerAusIdentitaetFinalisieren(vorname, nachname, pw) über die Testfläche: genau das, was das Absenden des Anlege-Dialogs in
      flowDepotAnlegen (onFertig) tut — Dateiziel über den Picker (die Attrappe aus oeffneApp), depotAnlegen, Inhaberin und Namen,
      erstes Schreiben.
   3. Dann der Rückweg des sichtbaren Anlege-Wegs: die Karte im Inhalt öffnet ihren Bereich (umschauEinrichten), sonst wie flowDepotAnlegen (nachher) Ansicht „erledigen“.
   Schritt 2 des Anlegens (Wiederherstellungs-Code) entfällt wie bei „Später einrichten“ im Klickweg, dem Weg, den depotAnlegen nimmt.
   Nicht geprüft wird hier, was depotAnlegen nebenbei mitprüft: genau eine Anlege-Aufforderung je Ansicht, die Felder des Anlege-Dialogs,
   die Einmal-Dialoge der Anlege-Reihe. Diese Reisen bleiben auf depotAnlegen.
   Ohne Testfläche (ausgeliefertes Produkt, Altstand) oder ohne Datei-Picker geht der Helfer den Klickweg: dort fragt die App den
   Dateinamen in einem Dialog, den nur der Klickweg bedient. Gleichwertigkeit: tests/e2e/depot-anlegen-schnell-gleichwertig.spec.js. */
async function depotAnlegenSchnell(page, { name = 'Maria Mustermann', pw = 'e2e-passwort-123' } = {}) {
  const teile = String(name).trim().split(/\s+/);
  const vorname = teile[0] || 'Maria';
  const nachname = teile.slice(1).join(' ') || 'Mustermann';
  const schnell = await page.evaluate(() => !!(window.__vdOeffentlich && typeof window.__vdOeffentlich._ankerAusIdentitaetFinalisieren === 'function')
    && 'showSaveFilePicker' in window).catch(() => false);
  if (!schnell) return depotAnlegen(page, { name, pw });
  await page.click('#w-anfangen');                                  // Lage A → Umschau, wie im Klickweg
  await page.waitForSelector('#app.an', { state: 'attached' });
  // Rückweg wie im Klickweg: der sichtbare Anlege-Weg bestimmt, wohin die App danach geht. Die Karte im Inhalt
  // ([data-umschau-eintragen], umschauEinrichten) führt an ihren Bereich zurück, der Hinweis oben ([data-anlegen-weg]) auf „Erledigen“.
  // Eine Karte, die ein Feld anspringt, geht den Klickweg (der Feld-Rückweg liegt nicht auf der Testfläche).
  const ziel = await page.evaluate((sel) => {
    const el = Array.from(document.querySelectorAll(sel)).find((e) => e.getClientRects().length);
    if (!el) return null;
    const karte = el.closest('[data-umschau-eintragen]') || (el.matches('[data-umschau-eintragen]') ? el : null);
    if (!karte) return { sektor: null, feld: null };
    return { sektor: karte.getAttribute('data-umschau-sektor') || null, feld: karte.getAttribute('data-umschau-feld') || null };
  }, ANLEGE_WEG_KANON);
  if (!ziel || ziel.feld) return depotAnlegen(page, { name, pw });
  const ergebnis = await page.evaluate(async ({ v, n, p, sektor }) => {
    const o = window.__vdOeffentlich;
    const r = await o._ankerAusIdentitaetFinalisieren(v, n, p);
    if (r === null) return 'kein Dateiziel';                          // wie im Klickweg: ohne Ziel kein Depot
    if (sektor) { o.betreteApp(); o.oeffneSektor(sektor); }          // umschauEinrichten: zurück an den Bereich
    else { o.betreteApp(); o.aktiveAnsicht = 'erledigen'; o.renderSidebar(); o.renderContent(); }   // flowDepotAnlegen ohne eigenes Ziel
    return 'ok';
  }, { v: vorname, n: nachname, p: pw, sektor: ziel.sektor });
  if (ergebnis !== 'ok') throw new Error('depotAnlegenSchnell: ' + ergebnis);
  await page.waitForSelector('#tb-pw-hinweis', { state: 'hidden' });
  await page.waitForSelector('#app.an', { state: 'attached' });
  // Steht nach dem ersten Schreiben ein Einmal-Dialog (Wiedereinstieg u. a.), räumt ihn derselbe Helfer ab wie im Klickweg.
  // Ist der Dialog-Host frei, kommt aus diesem Weg nichts mehr: das erste Schreiben ist abgeschlossen, Schritt 2 entfällt.
  if (await page.locator('#modal-rueck.an').count()) await einmalDialogeSchliessen(page);
  await feldgruppenKartenOeffnen(page);
  return { name, pw, vorname, nachname };
}

/* Endzustand nach dem Anlegen, für den Vergleich Klickweg gegen depotAnlegenSchnell (tests/e2e/depot-anlegen-schnell-gleichwertig.spec.js).
   Liest nur; den Zustand der App über die Testfläche, den Rest am DOM. */
async function anlegeEndzustand(page, { vorname, nachname }) {
  return page.evaluate(({ vorname, nachname }) => {
    const o = window.__vdOeffentlich;
    const anker = o.ankerDaten() || {};
    const roh = JSON.stringify(anker.sektoren || {});
    const pille = document.getElementById('tb-save-status');
    const inhalt = document.getElementById('content');
    const aktiv = document.querySelector('[data-sektor].aktiv, [data-sektor][aria-current="page"], [data-ansicht].aktiv, [data-ansicht][aria-current="page"]');
    return {
      appAn: !!document.querySelector('#app.an'),
      umschau: o.imVorschau(),
      pwHinweisVerborgen: !!(document.getElementById('tb-pw-hinweis') || {}).hidden,
      dialogOffen: !!document.querySelector('#modal-rueck.an'),
      ansicht: o.aktiveAnsicht,
      sektor: o.aktiverSektorId,
      seitenleisteAktiv: aktiv ? (aktiv.getAttribute('data-sektor') || aktiv.getAttribute('data-ansicht')) : null,
      inhaltGezeichnet: !!(inhalt && inhalt.children.length),
      pilleSichtbar: !!(pille && !pille.hidden),
      speicherZustand: (o.saveStatusModell() || {}).zustand,
      inhaberinGesetzt: !!anker.inhaberPersonId,
      namenInDaten: roh.includes(JSON.stringify(vorname)) && roh.includes(JSON.stringify(nachname)),
    };
  }, { vorname, nachname });
}
// Sichern in die gebundene Datei, wie „Sichern“ in der Status-Pille (depotInDateiSichern); für die Probe der Dateibindung.
async function inDateiSichern(page) {
  await page.evaluate(() => window.__vdOeffentlich.depotInDateiSichern());
}

/* Sicherungskopie über das Depot-Menü, wie von Hand: danach steht die Speicheranzeige im Ruhezustand. Ohne Sicherungskopie steht sie rot
   (Entscheidung 17.11.2026). Für Proben, die ausdrücklich den Ruhezustand des Kopfs messen; die Speicher-Attrappe richtet oeffneApp ein. */
async function sicherungskopieAnlegen(page) {
  await page.click('#tb-depot-pille');
  await page.locator('#tb-depot-menue-sicherungskopie').click();
  await page.waitForSelector('#wiedereinstieg-hinweis', { state: 'visible' });
  await page.click('#m-ok');
  await page.waitForSelector('#tb-save-status.ist-gespeichert', { state: 'attached' });
  await page.waitForSelector('#toast-host .toast', { state: 'detached', timeout: 15000 });
}

/* Nach dem Anlegen können EINMAL-Dialoge anfallen, die keine Reise erwartet: der
   Wiedereinstiegs-Hinweis (beim ersten Datei-Sichern) und seit U2-ADR-095 das
   Notfall-Blatt-Angebot, seit U2-ADR-430 davor das Angebot des Wiederherstellungs-Codes. Seit S2 (31.10.2026) ist der Code
   Schritt 2 des Anlege-Dialogs (#whc-angebot, „Später einrichten“ als #m-zweit), und danach kommt kein Blatt-Angebot mehr. Sie liegen über der Sitzung und fangen jeden folgenden Klick ab
   (Playwright meldet dann „#modal-inhalt intercepts pointer events" an einer Stelle, die
   damit nichts zu tun hat).

   Bewusst NICHT auf einen bestimmten Dialog verdrahtet: welche anfallen und in welcher
   Reihenfolge, hängt am Speicher-Modus der Umgebung (Datei vs. intern). Der Helfer räumt
   ab, was da ist — „Später" beim Angebot, sonst der Bestätigungs-Knopf — bis der Modal-Host
   frei ist. So bricht die Reise nicht, wenn morgen ein weiterer Einmal-Hinweis dazukommt. */
async function einmalDialogeSchliessen(page, fristMs = 10000) {
  const ende = Date.now() + fristMs;
  let angebotWeg = false;
  let freiSeit = 0;
  while (Date.now() < ende) {
    // NUR an den festen Griffen entscheiden, nie „irgendeinen offenen Dialog wegklicken":
    // ein blinder Klick auf #m-ok traf schon den Anlege-Dialog (Doppel-Absenden) bzw. das
    // Angebot selbst (dann ging das Druck-Blatt auf und blockierte die Reise erst recht).
    if (await page.locator('#safari-datei-nach-anlegen').isVisible().catch(() => false)) {
      await page.click('#m-zweit');                 // WebKit im Tab (Safari-Lücke A, U2-ADR-211): „Später“ beim Datei-Schritt, er reiht sich vor das Code-Angebot
    } else if (await page.locator('#whc-angebot').isVisible().catch(() => false)) {
      // S2: im Anlege-Weg Schritt 2, „Später einrichten“ beendet die Reihe; auf anderen Wegen folgt der benannte Ablehnungs-Schritt.
      angebotWeg = angebotWeg || await page.locator('#whc-angebot[data-zwei-schritte]').count() > 0;
      await page.click('#m-zweit');
    } else if (await page.locator('#whc-tragweite').isVisible().catch(() => false)) {
      await page.click('#m-zweit');                 // die Ablehnung bestätigen; danach kommt das Notfall-Blatt-Angebot
    } else if (await page.locator('#nfb-angebot').isVisible().catch(() => false)) {
      await page.click('#m-zweit');                 // „Später" — der Weg der Bürgerin, die jetzt nicht druckt
      angebotWeg = true;
    } else if (await page.locator('#wiedereinstieg-hinweis').isVisible().catch(() => false)) {
      await page.click('#m-ok');                    // Einmal-Hinweis bestätigen
    } else if (angebotWeg && !(await page.locator('#modal-rueck.an').count())) {
      return;                                       // Angebot war da, ist weg, Host frei
    } else if (!(await page.locator('#modal-rueck.an').count())) {
      // Schritt 2 schon erledigt (Code eingerichtet): es folgt nichts mehr; frei für 1,5 s heißt fertig.
      if (!freiSeit) freiSeit = Date.now(); else if (Date.now() - freiSeit > 1500) return;
    } else {
      freiSeit = 0;
    }
    await page.waitForTimeout(100);
  }
  throw new Error('Einmal-Dialoge nach dem Anlegen nicht abgeräumt (Frist ' + fristMs + ' ms) — '
    + 'blieb ein Dialog offen, für den der Helfer keinen Griff kennt?');
}

// Statuskarten (Task B.1, 26.08.2026, SEKTION_STATUSKARTEN_CLUSTER): überladene Sektionen
// (bisher nur `identitaet`/`person`) rendern ihre Felder jetzt in eingeklappten
// `<details class="feldgruppen-karte">`-Karten statt flach — dieselbe Öffnen-vor-Zugriff-Falle
// wie bei `details.nav-gruppe` (s. `oeffneSektor` unten), nur eine Ebene tiefer. EIGENE Funktion
// (T11-Muster), aufgerufen sowohl von `oeffneSektor` (Sektor-Wechsel über die Sidebar) als auch
// von `depotAnlegen` (der Anlege-Weg landet OHNE Sidebar-Klick direkt auf `identitaet` — ohne
// diesen zweiten Aufruf bliebe genau dieser Landeweg unentdeckt zu).
//
// `.nth(0)` in einer while-Schleife, NICHT `nth(i)` über einen vorab gezählten Bereich: der
// Selektor ist `:not([open])` und schrumpft mit jedem Klick — `nth(i)` mit wachsendem i überspringt
// dann jedes zweite Element (nth(1) der NEUEN, bereits um eins kürzeren Liste ist nicht mehr das,
// was vor dem ersten Klick an Position 1 stand). Bei `person` (fünf Karten) hängt das sichtbar.
// D.2 (Rest-Sichten, 26.08.2026): `.situation-block` (renderSituation, Situationsblatt `erbfall`)
// ist optisch/mechanisch dieselbe Klapp-Karte wie `.feldgruppen-karte`, trägt aber bewusst NICHT
// dieselbe HTML-Klasse (s. Kommentar bei der CSS-Selektorliste in vivodepot.html) — der Selektor
// hier deckt beide ab, damit dieselbe Öffnen-vor-Zugriff-Falle nicht zweimal gelöst werden muss.
// HIDDEN-SCHLAEGT-DISPLAY (01.11.2026): eine Karte ohne sichtbares Feld steht `hidden` im DOM (G-6) und ist seit der globalen
// Regel im Gerüst auch wirklich verborgen; geöffnet werden nur Karten, die man sieht.
// SICHTBAR (11.11.2026, Befund E2E-HELFER-KARTE-UNSICHTBAR): eine Karte ohne eigenes `hidden` kann trotzdem unsichtbar sein,
// etwa unter einem verborgenen Eltern-Element. Der Klick darauf wartete 30 s. `:visible` nimmt nur, was man sieht.
async function feldgruppenKartenOeffnen(page) {
  /* Eintragebereich Liste | Detail (U-4, 16.11.2026): im Detail steht nur die offene Rubrik. Wie das Aufklappen ALLER Karten
     unten ist das Zeigen ALLER Rubriken ein Test-Artefakt, nur hier im Helfer, kein Schalter im Produkt: Proben, deren
     Gegenstand ein Feld ist, erreichen es so in jeder Rubrik. Die Bedienung der Rubriken selbst (Zeile wählen, Detail
     wechselt) prüft tests/e2e/s4c-eintragebereich.spec.js; wer Auf/Zu oder Scrollen prüft, wählt die Rubrik mit
     rubrikOeffnen wie von Hand. Neu gezeichnet zeigt der Bereich wieder nur die gewählte Rubrik. */
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('#content .bereich-detail > .sektion, #content .bereich-detail .feldgruppen-karte')) {
      el.setAttribute('data-rubrik-offen', '');
    }
  });
  const karten = page.locator('#content .feldgruppen-karte:not([open]):not([hidden]) > summary:visible, #content .situation-block:not([open]):not([hidden]) > summary:visible');
  const irgendeineGeschlossen = await karten.count();
  while (await karten.count()) await karten.first().click();
  // Jeder .click() oben scrollt sein Ziel erst in den sichtbaren Bereich (Playwright-
  // Aktionsfähigkeitsprüfung) — bei mehreren Karten bleibt #content danach irgendwo bei der
  // zuletzt geöffneten Karte stehen, nicht oben. Ein echter Klick auf EINE Karte träfe das
  // nicht (kein Grund zu scrollen, wenn eh nur eine offen ist); erst das Aufklappen ALLER
  // Karten hier (ein Test-Artefakt, keine reale Bedienung) verschiebt die Position sichtbar.
  // Reset nur, wenn wirklich etwas geöffnet wurde — sonst kein unnötiger Eingriff in Tests,
  // die bewusst eine bestimmte Scroll-Position prüfen, bevor überhaupt eine Karte zu ist.
  if (irgendeineGeschlossen) await page.evaluate(() => { const c = document.getElementById('content'); if (c) c.scrollTop = 0; });
}

// D.4 (Rest-Sichten, 26.08.2026): fast jeder Einstellungen-Abschnitt liegt jetzt hinter
// <details class="einst-abschnitt"> (kollabiert per Default, Kurzstatus statt vollem Erklärsatz
// in der <summary>) — Barrierefreiheit bleibt als einziges schlichtes <section> ausgenommen.
// Ein Ziel-Element innerhalb eines kollabierten Abschnitts (z. B. `#einst-export-json`,
// `#einst-modul-einlassen`, `#einst-install-block`) ist erst sichtbar, nachdem die zugehörige
// <summary> geklickt wurde — derselbe Öffnen-vor-Zugriff-Griff wie feldgruppenKartenOeffnen()
// oben, nur für die Einstellungen statt für Statuskarten. Nach dem Klick auf `#tb-einstellungen`
// aufrufen, mit dem Selektor des Elements, das gleich gebraucht wird.
async function einstellungenAbschnittOeffnen(page, zielSelektor) {
  const summary = page.locator('#modal-inhalt details.einst-abschnitt:has(' + zielSelektor + '):not([open]) > summary');
  if (await summary.count()) await summary.click();
}

// Einen Bereich (Sektor) über die Sidebar öffnen.
// U2-ADR-171 (25.08.2026): die EINTRAGEN-Liste steckt seither in fünf Themen-Clustern +
// Auffangbecken „Module" unter `<details class="nav-gruppe">` — derselbe Befund wie bei
// `wizardStarten()` (s. u.): der native `<summary>` muss erst geklickt werden, sonst ist
// `[data-sektor]` unsichtbar/nicht interaktionsfähig. EIN Fix hier statt an den ca. 80
// Aufrufstellen dieser Funktion einzeln (T11-Muster).
//
// Fortsetzen-Fokus (26.08.2026): eine weitere Verschachtelungsebene kam hinzu —
// `<details class="bereiche-umschalter">` ("Alle Bereiche zeigen") umschließt jetzt den
// gesamten Zwölf-Bereiche-Baum, Standard-Zustand ZU. Dasselbe Öffnen-vor-Zugriff-Muster: erst
// den Umschalter aufklappen, dann wie gehabt die Cluster-Gruppe.
//
// Zwei Playwright-Fallen dabei entdeckt (mit einem Wegwerf-Debug-Spec nachgemessen, nicht nur
// vermutet):
// 1) Der `has:`-Filter-Locator wird RELATIV zum Kandidaten ausgewertet (wie `:scope` darunter) —
//    ein Selektor MIT Vorfahren-Präfix (`details.bereiche-umschalter [data-sektor="…"]`) sucht
//    dann nach einem VERSCHACHTELTEN `.bereiche-umschalter` INNERHALB der Kandidaten-`nav-gruppe`
//    (den es nicht gibt, `.bereiche-umschalter` ist ja deren Vorfahre) — `gruppe.count()` war 0,
//    obwohl das Markup korrekt war. Der `has:`-Locator bleibt darum UNVERENGT
//    (`[data-sektor="…"]` ohne Präfix) — die Verengung ist hier unnötig: `has:` prüft ohnehin nur
//    Nachfahren DES jeweiligen Kandidaten, der flache „Weitermachen"-Knopf (außerhalb jeder
//    `nav-gruppe`) kann also nie fälschlich matchen.
// 2) Der eigentliche Klick-Locator (`knopf`, unten) MUSS dagegen verengt bleiben: ein bereits
//    besuchter Bereich erscheint nach diesem Umbau ZWEIMAL im Markup (einmal flach unter
//    „Weitermachen", einmal weiterhin an seinem Platz im Zwölf-Bereiche-Baum) — ohne die
//    Verengung auf `details.bereiche-umschalter [data-sektor="…"]` würde `.click()` im Strict
//    Mode an zwei Treffern scheitern, sobald derselbe Bereich ein zweites Mal geöffnet wird.
// Navigation A (05.10.2026): Daten einlesen/herausgeben, Herausgegeben, Meine Dokumente, Prüftermine und Verwaltete Depots
// stehen im EINEN eingeklappten Punkt „Austausch und Überblick“. Der Test geht denselben Weg wie die Nutzerin: erst
// aufklappen, dann klicken — kein Klick auf ein unsichtbares Element.
async function inLeisteKlicken(page, selektor) {
  // Umbau U-3 Schritt 3 (15.11.2026): „Einlesen“ und „Herausgeben“ stehen oben in der Kopfleiste; auf dem Handy (bis 767 px) unter „Mehr“ in der Seitenleiste.
  const kopf = page.locator('.topbar ' + selektor);
  if (await kopf.count() && await kopf.first().isVisible()) { await kopf.first().click(); return; }
  const schmal = { '[data-einlesen-zentral]': '[data-einlesen-schmal]', '[data-weitergeben-zentral]': '[data-weitergeben-schmal]' }[selektor];
  if (schmal) selektor = schmal;
  // Umbau U-3 (15.11.2026): „Mehr“ (früher „Austausch und Überblick“) ist ein eingeklappter Punkt; geöffnet wird er, wenn er das Ziel trägt (D13, 17.11.2026: der Aufklapper „Einstellungen“ entfällt).
  for (const klasse of ['nav-gruppe-austausch']) {
    const punkt = page.locator('#sidebar details.' + klasse, { has: page.locator(selektor) });
    if (await punkt.count() && !(await punkt.evaluate((el) => el.open))) await punkt.locator('summary').click();
  }
  await page.click('#sidebar ' + selektor);
}

/* U-4 (D46/H04): am Handy zeigt ein Eintragebereich erst die Liste der Rubriken; die Felder stehen erst nach dem
   Tipp auf eine Zeile. Wie eine Person tippt die Reise auf die offene (sonst die erste) Zeile. Ab 768 px steht das
   Detail schon da, dann tut die Funktion nichts. */
async function eintragDetailOeffnenMobil(seite) {
  const verborgen = await seite.evaluate(() => {
    const eb = document.querySelector('#content .eintragebereich:not([data-detail-offen])');
    const d = eb && eb.querySelector('.bereich-detail');
    return !!(d && getComputedStyle(d).display === 'none');
  });
  if (!verborgen) return;
  // Der Klick geht an die Zeile selbst (derselbe Handler wie der Tipp); die Leiste am unteren Rand kann sie sonst verdecken.
  await seite.evaluate(() => {
    const z = document.querySelector('#content .bereich-liste-zeile[aria-current="true"]') || document.querySelector('#content .bereich-liste-zeile');
    z.scrollIntoView({ block: 'center' });
    z.click();
  });
  await seite.waitForSelector('#content .eintragebereich[data-detail-offen]', { timeout: 5000 });
}

/* U-4 (D46/H04, HANDY.md Z. 7 „eine Spalte nach der anderen, ‹ Gesundheit führt zurück zur Liste“): die Zeile i der Rubrikenliste
   tippen. Unter 768 px ist die Liste verborgen, solange das Detail offen ist — dann erst „‹ Bereich“, wie von Hand. */
async function rubrikZeileTippen(page, i) {
  const zeile = page.locator('#content .bereich-liste-zeile').nth(i);
  if (!(await zeile.isVisible())) {
    const zurueck = page.locator('#content [data-eintrag-zurueck]').first();
    if (await zurueck.isVisible()) await zurueck.click();
  }
  // AP 3 (Variante 1): ab 768 px steht die Liste in der Seitenleiste unter dem Bereich, die Liste im Inhalt ist verborgen.
  // Ein Bereich mit nur einer Rubrik hat dort keine Unterliste; seine Rubrik steht schon im Detail.
  if (!(await zeile.isVisible())) {
    const seite = page.locator('#sidebar .nav-rubrik');
    if ((await seite.count()) > i) await seite.nth(i).click();
    return;
  }
  await zeile.click();
}

// Die Seitenleiste am Handy öffnen. Seit der Kopfleiste nach dem Desktop-Dummy (17.11.2026, Z. 199–212) steht bis 767 px kein Menü-Knopf
// im Kopf; die Seitenleiste öffnet der Tab „Bereiche“ unten. Wo der Menü-Knopf sichtbar ist, geht es über ihn; ist beides verborgen
// (Schreibtisch), steht die Seitenleiste schon offen.
async function schubfachOeffnen(page) {
  if (await page.locator('#tb-menue').isVisible()) { await page.locator('#tb-menue').click(); return; }
  if (await page.locator('#bt-bereiche').isVisible()) await page.locator('#bt-bereiche').click();
}
async function oeffneSektor(page, sektorId) {
  const umschalter = page.locator('details.bereiche-umschalter');
  if (await umschalter.count()) {
    const umschalterOffen = await umschalter.evaluate((el) => el.open);
    if (!umschalterOffen) await umschalter.locator('summary').first().click();
  }
  const gruppe = page.locator('details.nav-gruppe', { has: page.locator(`[data-sektor="${sektorId}"]`) });
  if (await gruppe.count()) {
    const offen = await gruppe.evaluate((el) => el.open);
    if (!offen) await gruppe.locator('summary').click();
  }
  // Navigation A (05.10.2026): die Hülle „Alle Bereiche zeigen“ gibt es nicht mehr, die Cluster stehen direkt in der
  // Seitenleiste (flach bei wenigen Bereichen, sonst in Clustern). Verengt auf `#sidebar`, damit die Karten der Übersicht
  // (auch `data-sektor`) nie treffen.
  const knopf = page.locator(`#sidebar [data-sektor="${sektorId}"]`);
  await knopf.click();
  await page.waitForSelector('#content .bereich-kopf');
  // U-4 (D46/H04): unter 768 px erst die Liste; der Tipp auf eine Zeile zeigt die Felder (ab 768 px ohne Wirkung).
  await eintragDetailOeffnenMobil(page);
  await feldgruppenKartenOeffnen(page);
}

// Ein Datum aus feldInputHTML steht in drei Feldern (Tag, Monat, Jahr); der Wert, den die App liest, bleibt ein verstecktes
// Feld mit data-edit und ISO-Wert. `selektor` nennt dieses versteckte Feld (wie bisher beim Browser-Datumsfeld). Die Teile
// werden wie von Hand gefüllt; das Verlassen des Jahrs setzt den Wert zusammen und meldet ihn wie das Verlassen des Felds.
async function datumSetzen(page, selektor, iso) {
  // Vom versteckten Feld zur Gruppe: ein `has`-Filter läse den Selektor relativ zur Gruppe, ein '#content …' träfe dort nie.
  const gruppe = page.locator(selektor).first().locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " datum-dreifeld ")][1]');
  const [j = '', m = '', t = ''] = String(iso || '').split('-');
  await gruppe.locator('[data-datum-teil="t"]').fill(t);
  await gruppe.locator('[data-datum-teil="m"]').fill(m);
  await gruppe.locator('[data-datum-teil="j"]').fill(j);
  // Verlassen wie von Hand: das „change“ am Jahr füllt auf, gemeldet wird, sobald der Fokus das Datum verlassen hat.
  await gruppe.locator('[data-datum-teil="j"]').evaluate((el) => { el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 10)));
}

// Im offenen Bereich ein Feld setzen — typ-bewusst (U2-Inline-Edit, kein #b-bearb/#b-fertig):
//   • skalares  [data-edit]        → tippen
//   • Code-Liste [data-edit-code]   → Anzeige-Name tippen (codeWertAus löst den Code auf)
//   • Ref        [data-edit-ref]/[data-edit-override] → Freitext-Override (legitimer Eingabeweg)
// Commit via bearbeitungSpeichern()+renderContent() — sektorweit speichern + Stempel mit aktuellem Akteur.
/* Eintragebereich Liste | Detail (U-4, 16.11.2026): im Detail steht nur die offene Rubrik. Wie von Hand wird die Zeile der
   Rubrik gewählt, in der das Feld steht (Karte über data-rubrik, sonst der Abschnitt über data-rubrik-sektion). Gemessen
   wird an der Liste (aria-current), nicht am Detail: zeigt der Testhelfer gerade alle Rubriken, wählt der Klick trotzdem
   die richtige, und danach steht der Bereich so da wie bei der Person, die ihn bedient. Steht das Feld ausserhalb des
   Eintragebereichs oder ist seine Rubrik schon gewählt, geschieht nichts. */
async function rubrikOeffnen(page, selektor) {
  const zeile = await page.evaluate((sel) => {
    const el = document.querySelector('#content ' + sel);
    if (!el || !el.closest('.bereich-detail')) return null;
    const karte = el.closest('.feldgruppen-karte[data-karte]');
    const sek = el.closest('.sektion[id^="sek-"]');
    const z = karte ? '.bereich-liste-zeile[data-rubrik="' + CSS.escape(karte.getAttribute('data-karte')) + '"]'
      : sek ? '.bereich-liste-zeile[data-rubrik-sektion="' + CSS.escape(sek.id.slice(4)) + '"]' : null;
    const knopf = z && document.querySelector('#content ' + z);
    return knopf && knopf.getAttribute('aria-current') !== 'true' ? z : null;
  }, selektor);
  if (!zeile) return;
  // U-4 (D46/H04): unter 768 px ist die Liste verborgen, solange das Detail offen ist — erst zurück zur Liste, wie von Hand.
  const knopf = page.locator('#content ' + zeile).first();
  if (!(await knopf.isVisible())) {
    const zurueck = page.locator('#content [data-eintrag-zurueck]').first();
    if (await zurueck.isVisible()) await zurueck.click();
  }
  // AP 3 (Variante 1): ab 768 px steht die Liste in der Seitenleiste unter dem Bereich; dort dieselbe Rubrik wählen.
  if (!(await knopf.isVisible())) {
    const schluessel = await knopf.getAttribute('data-rubrik');
    const seite = page.locator('#sidebar [data-nav-rubrik="' + String(schluessel).replace(/"/g, '\\"') + '"]').first();
    if (await seite.isVisible()) { await seite.click(); return; }
  }
  await knopf.click();
}

async function setzeFeld(page, feldId, wert) {
  for (const sel of [`[data-edit-code="${feldId}"]`, `[data-edit-ref="${feldId}"]`, `[data-edit="${feldId}"]`]) {
    if (await page.locator(sel).count()) { await rubrikOeffnen(page, sel); break; }
  }
  if (await page.locator(`[data-edit-code="${feldId}"]`).count()) {
    await page.fill(`[data-edit-code="${feldId}"]`, wert);
  } else if (await page.locator(`[data-edit-ref="${feldId}"]`).count()) {
    await page.fill(`[data-edit-override="${feldId}"]`, wert);
  } else if (await page.locator(`.datum-dreifeld [data-edit="${feldId}"]`).count()) {
    await datumSetzen(page, `[data-edit="${feldId}"]`, wert);
  } else {
    await page.fill(`[data-edit="${feldId}"]`, wert);
  }
  await page.evaluate(() => { window.__vdOeffentlich.bearbeitungSpeichern(); window.__vdOeffentlich.renderContent(); });
  // `renderContent()` baut die Sektion NEU aus dem Katalog auf (anders als die echte, gezielt
  // fokus-schonende Autosave, die bewusst NICHT neu rendert — s. Kommentar an `_autoSaveWennFeld`)
  // — jede zuvor per Klick geöffnete `.feldgruppen-karte` kommt darum wieder EINGEKLAPPT zurück.
  // Ein Aufrufer, der mehrere Felder derselben Karte hintereinander über `setzeFeld` setzt (z. B.
  // strasse → plz_ort → telefon, alle in „Kontakt & Anschrift"), fände das zweite Feld sonst
  // wieder unsichtbar. Erneut öffnen ist günstig: bei nicht-geclusterten Sektionen ist die Liste
  // leer, die while-Schleife in `feldgruppenKartenOeffnen` kostet dann nur eine leere Zählung.
  await feldgruppenKartenOeffnen(page);
}

// Einen Assistenten (Wizard-Start) im offenen Bereich anklicken.
// „Startseite und Oberfläche" (12.08.2026, Zug 5) — der wiederkehrende Befund aus drei
// vorigen Berichten: Assistenten-Einstiege sitzen unter `<details class="wizard-gruppe">`, der
// native `<summary>` muss erst geklickt werden, sonst ist der `[data-wizard-start]`-Knopf
// unsichtbar/nicht interaktionsfähig (Playwright wartet sonst grundlos oder bricht ab). Steht
// die Gruppe schon offen (nur EIN Assistent im Bereich rendert ohne umschliessende `<details>`,
// s. `assistentenHTML` in `renderContent`), ist der Summary-Klick einfach ein No-op-Fall, den
// diese Funktion selbst prüft statt ihn dem Aufrufer zu überlassen.
async function wizardStarten(page, wizardId) {
  const knopf = page.locator(`[data-wizard-start="${wizardId}"]`);
  const gruppe = page.locator('details.wizard-gruppe', { has: knopf });
  if (await gruppe.count()) {
    const offen = await gruppe.evaluate((el) => el.open);
    if (!offen) await gruppe.locator('summary').click();
  }
  await knopf.click();
}

/* U-AS (21.11.2026): der Assistent ist EINE Seite mit allen sichtbaren Fragen (Entwurf A). „Weiter“ gibt es nicht mehr — eine
   Antwort zählt, sobald ihr Feld verlassen wird (change), und „Fertig“ sichert alle Zeilen und schliesst ab. Die beiden Helfer
   ersetzen in den Specs den Klick auf „Weiter“ (assistentWeiter) und den letzten Klick, der abschloss (assistentFertig); was eine
   Spec prüft, ändern sie nicht. */
async function assistentWeiter(page) {
  await page.evaluate(() => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); });
}
async function assistentFertig(page) {
  await page.click('#wiz-fertig');
}

// Modus über den Demo-Umschalter der Topbar wechseln (anker | vollmacht | notfall).
// Der Umschalter (<select id="tb-modus-select"> in .dev-leiste) ist im Normalbetrieb ausgeblendet
// (CSS display:none; nur mit ?dev=1 sichtbar). Für den Test blenden wir die Dev-Leiste ein und
// nutzen dann den ECHTEN onchange-Pfad des Selects (bearbeitungSpeichern → Modus._setzeIntern) —
// kein Bypass, sondern genau der Weg, den ?dev=1 auch einem Menschen gäbe.
async function setzeModus(page, modus) {
  await page.evaluate(() => { const dl = document.querySelector('.dev-leiste'); if (dl) dl.style.display = 'inline-flex'; });
  await page.selectOption('#tb-modus-select', modus);
}

// Lokaler HTTP-Server für Specs, die echtes http:// brauchen (interner Speicher-Modus,
// IndexedDB — file:// zählt dafür als anderer Modus). Schnitt-Nachtrag (19.09.2026): war
// 6× wortgleich dupliziert (u2-adr-212/222/237, 10-speicher-fehlschlag, s11-zielwechsel,
// zug5-persistenz), jede Kopie lieferte `/vivodepot.html` roh von der Platte aus — seit
// BUERGERMODUL_BUENDEL entfernt ist, hat das keine nativen Bereiche mehr, genau derselbe
// Fund wie bei KERN_URL oben. Konsolidiert UND korrigiert: `/vivodepot.html` (und `/`)
// liefert jetzt das gebackene privat-de aus, wie KERN_URL es für file:// bereits tut. Jeder
// andere Pfad (Assets, falls je gebraucht) kommt weiterhin unverändert von der Platte.
function starteLokalenServer() {
  const MIME = { '.html': 'text/html', '.js': 'application/javascript' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const angefragt = req.url === '/' ? '/vivodepot.html' : req.url.split('?')[0];
      const fp = angefragt === '/vivodepot.html'
        ? GEBACKENE_PRODUKT_PFADE['privat-de']
        : path.join(REPO_ROOT, angefragt);
      fs.readFile(fp, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(0, () => resolve(srv));
  });
}

/* ── Browser-seitige JWS-Erzeugung, OHNE Kern-Internas (19.09.2026) ──────────────────────────
   Der Kern-Verschluss (Kommentar an window.__vdOeffentlich in vivodepot.html) legt
   `_jwsImportSignKey`/`_signJWS` BEWUSST NICHT auf die öffentliche Fläche — Krypto-Primitive,
   die ein Prüfer dort finden würde, wären selbst ein Befund. E2E-Specs, die ein SIGNIERTES
   Test-Bündel bauen (Fremdmarke, fremde Vorlage, Piloten-Andockketten), brauchen darum ihre
   EIGENE, vom Kern unabhängige JWS-Erzeugung — dieselbe Schnittstelle, die ein echter externer
   Aussteller nutzen würde (RFC 7515 Compact Serialization, Ed25519/EdDSA), nicht einen Zugriff
   auf das Innenleben. Beide Funktionen laufen ABSICHTLICH im Browser (page.evaluate), nicht in
   Node: der Mehrwert dieser Specs ist echte Browser-WebCrypto statt Nodes Polyfill (s. Kopf-
   Kommentar marke-e2e-abnahme.spec.js) — das bleibt unverändert, nur der Signaturweg führt jetzt
   an den Kern-Internas vorbei statt durch sie hindurch.

   Playwright serialisiert eine übergebene Funktion mit `.toString()` und führt sie im Browser
   aus — beide Funktionen sind darum bewusst in sich geschlossen (keine Closure über
   Node-Variablen), nur Browser-Globale (`crypto`, `btoa`, `TextEncoder`). */
async function browserEd25519SchluesselpaarErzeugen() {
  const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return {
    privJwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
    pubJwk: await crypto.subtle.exportKey('jwk', kp.publicKey),
  };
}
async function browserJwsSignieren({ payload, privJwk }) {
  const b64uBytes = (bytes) => {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = '';
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const b64uString = (s) => b64uBytes(new TextEncoder().encode(s));
  const signKey = await crypto.subtle.importKey('jwk', privJwk, { name: 'Ed25519' }, false, ['sign']);
  const header = { alg: 'EdDSA', typ: 'vc+jwt' };
  const h = b64uString(JSON.stringify(header));
  const p = b64uString(typeof payload === 'string' ? payload : JSON.stringify(payload));
  const signingInput = h + '.' + p;
  const sig = await crypto.subtle.sign({ name: 'Ed25519' }, signKey, new TextEncoder().encode(signingInput));
  return signingInput + '.' + b64uBytes(new Uint8Array(sig));
}

// Vorführung (30.09.2026): jeder Textknoten der Anwendung, den die Erklär-Notiz verdeckt (sichtbar zuoberst ohne sie).
async function unterDerNotiz(seite) {
  return seite.evaluate(() => {
    const n = document.querySelector('.vorfuehrung-notiz');
    if (!n) return ['keine Notiz'];
    const k = n.getBoundingClientRect();
    const funde = [];
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = lauf.nextNode(); t; t = lauf.nextNode()) {
      if (!t.textContent.trim() || n.contains(t) || (t.parentElement && t.parentElement.closest('#vorfuehrung-schleife, #vorfuehrung-streifen'))) continue;
      const el = t.parentElement;
      if (!el || !el.checkVisibility || !el.checkVisibility()) continue;
      const r = document.createRange(); r.selectNodeContents(t);
      for (const q of r.getClientRects()) {
        if (q.width < 1 || q.height < 1) continue;
        if (!(q.right > k.left + 1 && q.left < k.right - 1 && q.bottom > k.top + 1 && q.top < k.bottom - 1)) continue;
        // Nur Text, der ohne die Notiz dort zuoberst läge — was ein Dialog schon verdeckt, verdeckt die Notiz nicht noch einmal.
        const x = (Math.max(q.left, k.left) + Math.min(q.right, k.right)) / 2;
        const y = (Math.max(q.top, k.top) + Math.min(q.bottom, k.bottom)) / 2;
        const oben = document.elementsFromPoint(x, y).find((e) => !n.contains(e) && !e.closest('#vorfuehrung-schleife'));
        if (oben && (oben === el || el.contains(oben) || oben.contains(el))) { funde.push(t.textContent.trim().slice(0, 40)); break; }
      }
    }
    return funde;
  });
}

// Vorführung (01.10.2026): die Notiz selbst ist zu sehen — an ihrer Mitte liegt sie zuoberst, im Bild. Lag sie hinter einem offenen
// Dialog (Station fhir-ips), war ihr Text im DOM und die Verdeckungsprobe leer, gesehen hat sie niemand.
async function notizVerborgen(seite) {
  return seite.evaluate(() => {
    const n = document.querySelector('.vorfuehrung-notiz');
    if (!n) return 'keine Notiz';
    const k = n.getBoundingClientRect();
    if (k.width < 1 || k.height < 1) return 'ohne Fläche';
    // Die Mitte und beide oberen Ecken (etwas nach innen, die Notiz steht schräg): eine halb unter dem Kopf liegende Notiz fällt auf.
    for (const [x, y] of [[k.left + k.width / 2, k.top + k.height / 2], [k.left + 14, k.top + 8], [k.right - 14, k.top + 8]]) {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'außerhalb des Bildes (' + Math.round(x) + ', ' + Math.round(y) + ')';
      const oben = document.elementFromPoint(x, y);
      if (!oben || !n.contains(oben)) return 'bei (' + Math.round(x) + ', ' + Math.round(y) + ') verdeckt von ' + (oben ? oben.tagName + '#' + oben.id + '.' + String(oben.className).slice(0, 40) : 'nichts');
    }
    // Kein Vorfahr seitlich verschoben: ragte die Notiz aus ihrem Container, wurde er seitlich scrollbar, und das Ins-Bild-Holen schob
    // in WebKit den ganzen Dialoginhalt nach links — die Zeilen links abgeschnitten (01.10.2026, sub-depot Schritt 3, iPhone).
    for (let p = n.parentElement; p; p = p.parentElement) {
      if (p.scrollLeft > 0) return 'Vorfahr seitlich verschoben: ' + p.tagName + '.' + String(p.className).slice(0, 40) + ' um ' + p.scrollLeft + ' px';
    }
    return null;
  });
}

// Vorführung (01.10.2026): der Streifen oben ist nie höher als der Platz, den die Seite für ihn freihält. Die Höhe war fest 26 px;
// ein längerer Streifen-Text brach auf dem Handy in drei Zeilen um und lag über der Kopfleiste der App.
async function streifenUeberdeckt(seite) {
  return seite.evaluate(() => {
    const s = document.getElementById('vorfuehrung-streifen');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    if (!(r.height > 0)) return null;
    const frei = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
    return r.bottom > frei + 1 ? 'Streifen ' + Math.round(r.height) + ' px hoch, frei sind ' + Math.round(frei) + ' px' : null;
  });
}

/* Hinzufügen (07.10.2026, Produktentscheidung): bei leerer Liste steht der erste Eintrag als Eingaben im Bereich, der Dialog „Neuer
   Eintrag“ öffnet sich über „Weitere … hinzufügen“ (ab einem Eintrag). „Alle Angaben“ bei mehr als sechs Teilen klappt im Eintrag auf
   (Bedienmuster 12) und öffnet keinen Dialog. Proben, die den Dialog selbst prüfen, öffnen ihn über diesen einen Weg. Für eine leere kurze Liste gibt es keinen
   Dialog-Einstieg mehr: dann legt `vorbelegen` einen Eintrag an (wie ein früher eingetragener), und der Zweitknopf öffnet ihn. */
async function listenDialogOeffnen(page, feldId, { bereich = '', sektor = null, vorbelegen = null } = {}) {
  const vor = bereich ? bereich + ' ' : '';
  let knopf = page.locator(vor + '[data-eintrag-hinzufuegen="' + feldId + '"]');
  let angelegt = false;   // hat der Helfer den Eintrag schon angelegt (dann öffnet er ihn, statt einen zweiten anzulegen)
  if (!(await knopf.count()) && sektor && vorbelegen) {
    angelegt = true;
    await page.evaluate(({ sektor, feldId, vorbelegen }) => {
      window.__vdOeffentlich.listenEintragHinzufuegen(sektor, feldId, vorbelegen);
      window.__vdOeffentlich.oeffneSektor(sektor);
    }, { sektor, feldId, vorbelegen });
    knopf = page.locator(vor + '[data-eintrag-hinzufuegen="' + feldId + '"]');
  }
  if (!(await knopf.count()) && (await page.locator(vor + '[data-weitere-angaben-kopf="weitere-' + feldId + '"]').count())) {
    // Eine lange leere Liste (mehr als sechs Teile) klappt „Alle Angaben“ im Eintrag auf (Bedienmuster 12) und hat keinen Dialog-Einstieg mehr:
    // wie bei der kurzen Liste legt `vorbelegen` (sonst ein leerer Eintrag) einen Eintrag an, und der Zweitknopf öffnet den Dialog.
    const sektorId = sektor || await page.evaluate((fid) => {
      const b = window.__vdOeffentlich.bereicheAlle().find((x) => [].concat(...(x.sektionen || []).map((s) => s.felder || []), x.felder || []).some((f) => f && f.id === fid));
      return b && b.id;
    }, feldId);
    angelegt = true;
    await page.evaluate(({ sektorId, feldId, vorbelegen }) => {
      window.__vdOeffentlich.listenEintragHinzufuegen(sektorId, feldId, vorbelegen || {});
      window.__vdOeffentlich.oeffneSektor(sektorId);
    }, { sektorId, feldId, vorbelegen });
    knopf = page.locator(vor + '[data-eintrag-hinzufuegen="' + feldId + '"]');
    // Ohne `vorbelegen` öffnet der Dialog den eben angelegten leeren Eintrag selbst (Bearbeiten), statt einen zweiten anzulegen:
    // sonst bliebe ein leerer Eintrag „nicht hinterlegt“ vor dem eigentlichen stehen (03.11.2026, Air-Rotliste).
    if (!vorbelegen) knopf = page.locator(vor + '[data-feld-liste="' + feldId + '"] [data-eintrag-bearbeiten]').last();
  }
  if (!(await knopf.count()) && !angelegt) throw new Error('listenDialogOeffnen: kein Einstieg in den Dialog für ' + feldId + ' (leere kurze Liste ohne vorbelegen?)');
  // D39 (Konvention „Hinzufügen“): in einer gefüllten Liste eines Bereichs öffnet „Weitere … hinzufügen“ eine Zeile, keinen Dialog. Der Dialog
  // bleibt über „Bearbeiten“: der Helfer legt den Eintrag an (vorbelegen, sonst leer) und öffnet ihn, wie oben bei der langen leeren Liste.
  if ((await knopf.count()) && await knopf.first().evaluate((el) => el.classList.contains('liste-weitere'))) {
    if (!angelegt) {
    const sektorId = sektor || await page.evaluate((fid) => {
      const b = window.__vdOeffentlich.bereicheAlle().find((x) => [].concat(...(x.sektionen || []).map((s) => s.felder || []), x.felder || []).some((f) => f && f.id === fid));
      return b && b.id;
    }, feldId);
    await page.evaluate(({ sektorId, feldId, vorbelegen }) => {
      window.__vdOeffentlich.listenEintragHinzufuegen(sektorId, feldId, vorbelegen || {});
      window.__vdOeffentlich.oeffneSektor(sektorId);
    }, { sektorId, feldId, vorbelegen });
    }
    knopf = page.locator(vor + '[data-feld-liste="' + feldId + '"] [data-eintrag-bearbeiten]').last();
  }
  // Liste | Detail (U-4): im Detail steht nur die gewählte Rubrik. Wie von Hand erst die Rubrik der Liste wählen, dann der Einstieg.
  await rubrikOeffnen(page, '[data-feld-liste="' + feldId + '"]');
  if (await knopf.count()) { await knopf.first().click(); return; }
  /* E3 (19.12.2026, direkte Felder): ein bestehender Eintrag steht im Bereich als Eingaben, ohne Bearbeiten-Knopf. Der Dialog bleibt der
     Weg des Bereichsgerüsts und des Assistenten und rendert dieselben Unterfelder (listenEintragInputsHTML); Proben, die ihn prüfen,
     öffnen ihn am letzten Eintrag über die Anwendung. Den Weg im Bereich prüft tests/e2e/e3-eintrag-direkte-felder.spec.js. */
  const geoeffnet = await page.evaluate((fid) => {
    const o = window.__vdOeffentlich;
    const b = o.bereicheAlle().find((x) => [].concat(...(x.sektionen || []).map((s) => s.felder || []), x.felder || []).some((f) => f && f.id === fid));
    const feld = b && [].concat(...(b.sektionen || []).map((s) => s.felder || []), b.felder || []).find((f) => f && f.id === fid);
    const liste = b && o.ankerDaten().sektoren[b.id] && o.ankerDaten().sektoren[b.id][fid];
    if (!feld || !Array.isArray(liste) || !liste.length) return false;
    o.flowListenEintragBearbeiten(b.id, feld, liste.length - 1);
    return true;
  }, feldId);
  if (!geoeffnet) throw new Error('listenDialogOeffnen: kein Eintrag zum Öffnen für ' + feldId);
}

/* E3 (19.12.2026): der Dialog an einem bestehenden Listeneintrag, ohne Bearbeiten-Knopf im Bereich — über die Anwendung, wie ihn
   Bereichsgerüst und Assistent öffnen. `index` fehlt: der letzte Eintrag. */
async function eintragDialogOeffnen(page, sektorId, feldId, index) {
  const ok = await page.evaluate(({ sektorId, feldId, index }) => {
    const o = window.__vdOeffentlich;
    const b = o.bereicheAlle().find((x) => x.id === sektorId);
    const feld = b && [].concat(...(b.sektionen || []).map((s) => s.felder || []), b.felder || []).find((f) => f && f.id === feldId);
    const liste = o.ankerDaten().sektoren[sektorId] && o.ankerDaten().sektoren[sektorId][feldId];
    if (!feld || !Array.isArray(liste) || !liste.length) return false;
    o.flowListenEintragBearbeiten(sektorId, feld, Number.isInteger(index) ? index : liste.length - 1);
    return true;
  }, { sektorId, feldId, index });
  if (!ok) throw new Error('eintragDialogOeffnen: kein Eintrag ' + sektorId + '.' + feldId);
  await page.waitForSelector('#m-ok', { timeout: 10000 });
}
/* E3: einen Listeneintrag anlegen, wie ein früher eingetragener, und den Bereich neu zeichnen; und die Einträge einer Liste lesen. */
async function listenEintragAnlegen(page, sektorId, feldId, werte) {
  await page.evaluate(({ sektorId, feldId, werte }) => {
    window.__vdOeffentlich.listenEintragHinzufuegen(sektorId, feldId, werte || {});
    window.__vdOeffentlich.oeffneSektor(sektorId);
  }, { sektorId, feldId, werte });
}
async function listenEintraegeLesen(page, sektorId, feldId) {
  return page.evaluate(({ sektorId, feldId }) => {
    const s = window.__vdOeffentlich.ankerDaten().sektoren[sektorId];
    return JSON.parse(JSON.stringify((s && s[feldId]) || []));
  }, { sektorId, feldId });
}
/* E3: ein bestehender Listeneintrag im Bereich verlassen, ohne Neuzeichnen — wie ein Tab aus dem letzten Feld. */
async function eintragVerlassen(page, feldId, index) {
  await page.evaluate(({ feldId, index }) => {
    const box = document.querySelector('#content [data-feld-liste="' + feldId + '"] [data-liste-index="' + index + '"]');
    const el = box && box.querySelector('input:not([type=hidden]),select,textarea,button');
    if (!el) throw new Error('kein Eingabefeld im Eintrag ' + feldId + '/' + index);
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
  }, { feldId, index });
  await page.waitForTimeout(50);
}

/* Wahl statt Sperre (Schutz-Wagen, E3). Ein Modul aus einer Datei, das weder ab Werk noch signiert ist, wird erst nach der
   Frage `#erweiterung-hinzufuegen-frage` eingelesen; die Frage ersetzt das Einstellungen-Modal, nach „Verwenden“ öffnet
   der Kern die Einstellungen neu. Ein signiertes Bündel oder ein Ab-Werk-Inhalt fragt nicht — darum wartet der Helfer
   nur kurz und meldet, ob gefragt wurde. */
async function erweiterungEinlesenBestaetigen(page, { timeout = 3000 } = {}) {
  const frage = page.locator('#erweiterung-hinzufuegen-frage');
  try { await frage.waitFor({ state: 'visible', timeout }); } catch (_) { return false; }
  await page.locator('#m-ok').click();
  await frage.waitFor({ state: 'detached' });
  return true;
}
/* Beim Öffnen einer Datei mit solchen Modulen erscheint die Wahl (`#erweiterung-wahl-liste`), nichts vorgewählt. Der Helfer
   kreuzt alle an und übernimmt — so, wie die Bürgerin ihre eigene Datei mit ihren Erweiterungen wieder öffnet. */
async function erweiterungenWaehlen(page, { timeout = 15000 } = {}) {
  const liste = page.locator('#erweiterung-wahl-liste');
  await liste.waitFor({ state: 'visible', timeout });
  for (const k of await page.locator('input.erweiterung-wahl').all()) await k.check();
  await page.locator('#m-ok').click();
  await liste.waitFor({ state: 'detached' });
}

/* Im öffentlichen Zuschnitt gibt es nur die baubaren Produkte (tools/lib/vier-produkte.js, PRODUKTE); eine Spec, die über alle vier läuft, läuft dort über die vorhandenen.
   Im Kanon sind es alle vier. */
const baubar = (slug) => require(path.join(REPO_ROOT, 'tools', 'lib', 'vier-produkte.js')).PRODUKTE.some((p) => p.slug === slug);

/* Seit „Link senden“ (L1b, 19.10.2026) fragt die Anwendung nach „Herausgeben“ eines Anlasses und nach einer signierten Antwort
   erst nach dem Weg: „Herunterladen“ (#m-ok) oder „Link senden“ (#m-zweit), im Körper #ausgabe-datei. Ein Weg, der den Download
   prüft, wählt hier „Herunterladen“. → true, wenn die Wahl stand. */
async function ausgabeWegHerunterladen(page, opt = {}) {
  const wahl = page.locator('#ausgabe-datei');
  try { await wahl.waitFor({ state: 'visible', timeout: opt.timeout || 5000 }); } catch (_) { return false; }
  await page.locator('#m-ok').click();
  return true;
}

/* Trägt das Erscheinungsbild Glas? Ein Profil nennt seine Deckkraft in --dialog-deckkraft (1 = keine Durchsicht, kein Glas). Die
   Glas-Proben prüfen die Klasse „eine spezifischere Regel schlägt das Glas“ und gelten nur dort, wo das Profil Glas trägt. */
async function profilTraegtGlas(page) {
  return page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dialog-deckkraft')) < 1);
}

// Seit D3 (30.11.2026) führt der Eintrag [data-mappe] auf die Seite „Dokumente“; die Mappe der Dateien liegt einen Schritt weiter.
async function mappeOeffnen(page) {
  await inLeisteKlicken(page, '[data-mappe]');
  await page.click('[data-dok-liste-mappe]');
}

module.exports = {
  dateiNamenDialogBestaetigen, schubfachOeffnen, mappeOeffnen, eintragDetailOeffnenMobil, rubrikZeileTippen, profilTraegtGlas, baubar, inLeisteKlicken, listenDialogOeffnen, eintragDialogOeffnen, eintragVerlassen, listenEintragAnlegen, listenEintraegeLesen, ausgabeWegHerunterladen,
  unterDerNotiz, notizVerborgen, streifenUeberdeckt,
  KERN_URL, KERN_URL_NACKT, kernUrlNacktMitKatalog, KERN_URL_PRIVAT_DE, KERN_URL_PRIVAT_EN, KERN_URL_PRO_DE, KERN_URL_PRO_EN, KERN_URL_PRIVAT_DE_OHNE_BEREICHE,
  oeffneApp, depotAnlegen, depotAnlegenSchnell, anlegeEndzustand, inDateiSichern, sicherungskopieAnlegen, eigenesPasswortWaehlen, datumSetzen, ANLEGE_WEG, ANLEGE_WEG_KANON, WILLKOMMEN_ALTSTAND, einmalDialogeSchliessen, oeffneSektor, setzeFeld, setzeModus,
  fsaStandardAttrappeEinrichten, wizardStarten, assistentWeiter, assistentFertig, feldgruppenKartenOeffnen, rubrikOeffnen, einstellungenAbschnittOeffnen,
  erweiterungEinlesenBestaetigen, erweiterungenWaehlen,
  starteLokalenServer,
  browserEd25519SchluesselpaarErzeugen, browserJwsSignieren,
};
