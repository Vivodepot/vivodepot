function _feldAutosaveSignalisieren(zielEl) {
  const wurzel = (zielEl && zielEl.closest && zielEl.closest('#content')) || document;
  const finde = (fid) => (wurzel && wurzel.querySelector) ? wurzel.querySelector('[data-edit="' + String(fid).replace(/["\\]/g, '') + '"]') : null;
  const zeilen = _autosaveZeilen(zielEl, _zuletztGefalteteFelder, finde);
  _zuletztGefalteteFelder = [];
  if (!zeilen.length) _autosaveAnsageOhneName = true;
  for (const z of zeilen) {
    const _name = _feldSprechbarerName(z);
    if (_name) { if (_autosaveAnsageFelder.indexOf(_name) === -1) _autosaveAnsageFelder.push(_name); }
    else { _autosaveAnsageOhneName = true; }
  }
  const zeile = zeilen[0] || null;
  const label = zeile && zeile.querySelector('.feld-label');
  if (label) {
    // Am Ende STRUKTURELL entfernt (nicht nur unsichtbar geschaltet) — sonst bliebe ein
    // unsichtbares „✓" dauerhaft im Label-Textinhalt stehen und würde jede spätere Wortlaut-
    // Erfassung derselben Zeile verfälschen (`erfasseZustandBrowser`/`.feld-label` liest
    // textContent, nicht Opacity — Befund beim Bau der Reisen-Probe, 03.08.2026). Ein Retrigger
    // während des Ausblendens entfernt die alte Instanz sofort und beginnt frisch, statt die
    // laufende Transition zu kreuzen.
    const alt = label.querySelector('.feld-autosave-ok');
    if (alt) { clearTimeout(alt._entfernTimer); alt.remove(); }
    const hk = document.createElement('span');
    hk.className = 'feld-autosave-ok';
    hk.setAttribute('aria-hidden', 'true');   // rein visuell — die Ansage läuft separat über #autosave-live
    hk.textContent = uiGlyph('check');
    label.appendChild(hk);
    void hk.offsetWidth;   // Reflow erzwingen, sonst verschmelzen Erzeugen+Klasse zu „schon an", keine Transition
    hk.classList.add('an');
    hk._entfernTimer = _ohneProzessHalt(setTimeout(() => {
      hk.classList.remove('an');
      setTimeout(() => hk.remove(), 450);   // CSS-Fade (.4s) abwarten, dann erst aus dem DOM nehmen
    }, 1800));
    // Das Häkchen steht für „gespeichert“: scheitert das stille Sichern, geht es wieder.
    _internAutoSpeichernAbschluss().then(() => { if (_letzterSpeicherFehlgeschlagen) hk.remove(); });
  }
  // Entprellt (600 ms, CCs Wahl laut Auftrag): bei schnellem Tab-Durchtippen durch mehrere Felder
  // EINE Ansage nach einer kurzen Pause im Eingabefluss, nicht eine pro Feld.
  clearTimeout(_autosaveAnsageTimer);
  _autosaveAnsageTimer = setTimeout(async () => {
    const generation = _dialogGeneration;
    await _internAutoSpeichernAbschluss();
    if (generation !== _dialogGeneration) return;   // inzwischen gesperrt: keine Feldnamen mehr ansagen
    const live = document.getElementById('autosave-live');
    // Sammlung sofort leeren (auch bei fehlendem `live`) — sonst würde die nächste Ansage
    // fälschlich Namen aus diesem, bereits verworfenen Stapel mittragen.
    const namen = _autosaveAnsageFelder;
    const ohneName = _autosaveAnsageOhneName;
    _autosaveAnsageFelder = [];
    _autosaveAnsageOhneName = false;
    if (!live) return;
    let text;
    if (_letzterSpeicherFehlgeschlagen) {
      text = STRINGS.saveStatusFehlgeschlagenKurz;
    } else if (namen.length === 1 && !ohneName) {
      text = STRINGS.feldAutosaveAnsageFeld.replace('{feld}', namen[0]);
    } else if (namen.length > 0) {
      // Mind. zwei sprechbare Namen ODER ein Name + mind. ein unbenanntes Feld im selben Stapel —
      // die Summe zählt alle gespeicherten Felder, die Liste nennt nur die sprechbaren.
      const gesamt = namen.length + (ohneName ? 1 : 0);
      text = STRINGS.feldAutosaveAnsageMehrere
        .replace('{n}', String(gesamt)).replace('{liste}', listed(namen));
    } else {
      // Kein einziges Feld im Stapel hatte einen sprechbaren Namen — kein erfundener Name,
      // Rückfall auf die alte, generische Ansage (eigener Befund, s. Bericht an SP).
      text = STRINGS.feldAutosaveAnsage;
    }
    live.textContent = '';   // erzwingt eine DOM-Mutation, auch wenn der Text identisch zur letzten Ansage ist
    live.textContent = text;
  }, 600);
}
