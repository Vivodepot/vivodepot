'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   feldkatalog-voll.js — der volle Feldkatalog aus dem öffentlichen Teil und dem Modul der Vorlagenfelder
   ────────────────────────────────────────────────────────────────────────────
   Open Core (18.12.2026): bereiche/feldkatalog.json trägt nur die Kernfelder und die Felder der Vorlagen ohne Pro-Rezept.
   Die Felder der Pro-Vorlagen stehen in einem Modul (modulTyp studioFeldkatalog, Pfad MODUL_REL unten), das drinnen bleibt;
   die Auslieferung setzt es ins Studio (tools/lib/studio-fertigen.js).
   Welche Vorlage ein öffentliches Feld trägt, steht ebenfalls nur dort (`herkunft`); öffentlich nennt kein Eintrag sein `template`.
   Werkzeuge und Proben, die alle Kennungen brauchen (Feldregister, Zuordnungen, Bezüge), lesen über diese Datei, nie über
   den Pfad. Öffentlich fehlt das Modul: dann ist der volle Katalog der öffentliche.

   Dasselbe für die Bezüge: bereiche/bezuege.json trägt die Zeilen zu öffentlichen Feldern, ein Modul (modulTyp bezuegeVorlagenfelder,
   Pfad BEZUEGE_MODUL_REL unten) die Zeilen zu den Feldern im Modul der Vorlagenfelder. Wer die Tabelle schreibt, schreibt über
   bezuegeSchreiben(); die Zeilen fallen nach ihrer Kennung an die richtige Stelle.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..', '..');
const KATALOG_REL = path.join('bereiche', 'feldkatalog.json');
const BEZUEGE_REL = path.join('bereiche', 'bezuege.json');
const MODUL_REL = path.join('tools', 'studio-feldkatalog-modul.json');   // zuschnitt-privat: öffentlich fehlt das Modul, dann gilt der öffentliche Teil allein
const BEZUEGE_MODUL_REL = path.join('tools', 'bezuege-pro-modul.json');   // zuschnitt-privat: öffentlich fehlt das Modul, dann gilt der öffentliche Teil allein

function _json(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

/** Das Modul der Vorlagenfelder unter `wurzel`, oder null, wo es fehlt (öffentlicher Zuschnitt). */
function modulLesen(wurzel = REPO) {
  const p = path.join(wurzel, MODUL_REL);
  if (!fs.existsSync(p)) return null;
  const m = _json(p);
  if (!m || m.modulTyp !== 'studioFeldkatalog' || !Array.isArray(m.felder)) throw new Error(MODUL_REL + ': modulTyp studioFeldkatalog mit felder erwartet');
  return m;
}

/** Setzt die Einträge `modul` (mit Vorgänger-Kennung je Eintrag in `nach`) hinter ihre Vorgänger in `liste`; `kennung(x)` liest die Kennung. */
function nachVorgaengerEinsetzen(liste, modul, nach, kennung) {
  const aus = [];
  const einsetzen = (x) => { aus.push(x); modul.forEach((m, i) => { if (nach[i] === kennung(x)) einsetzen(m); }); };
  for (const x of liste) einsetzen(x);
  if (aus.length !== liste.length + modul.length) throw new Error(MODUL_REL + ': ein Feld nennt einen Vorgänger, den der Katalog nicht hat');
  return aus;
}

/* Die Vorlage eines öffentlichen Feldes steht nur im Modul (`herkunft`, 22.12.2026). Eingesetzt wird sie als `template` hinter `label`, wie die
   Felder im Modul sie tragen; null heißt: aus dem Kern. Ein älterer Stand (Modul ohne `herkunft`) trägt sie noch selbst. */
function _mitHerkunft(felder, herkunft) {
  if (!herkunft) return felder;
  return felder.map((f) => { const { kennung, bereich, label, ...rest } = f; return { kennung, bereich, label, template: herkunft[kennung] || null, ...rest }; });
}

/** Der volle Katalog in der Form von bereiche/feldkatalog.json ({ …kopf, anzahl, felder }), in der Reihenfolge des Kerns. */
function feldkatalogVoll(wurzel = REPO) {
  const oeffentlich = _json(path.join(wurzel, KATALOG_REL));
  const m = modulLesen(wurzel);
  const felder = m ? nachVorgaengerEinsetzen(_mitHerkunft(oeffentlich.felder || [], m.herkunft), m.felder, m.nach || [], (f) => f.kennung) : (oeffentlich.felder || []);
  return Object.assign({}, oeffentlich, { anzahl: felder.length, felder });
}

/** Das Bezüge-Modul unter `wurzel`, oder null wo es fehlt (öffentlicher Zuschnitt). */
function _bezuegeModul(wurzel) {
  const p = path.join(wurzel, BEZUEGE_MODUL_REL);
  if (!fs.existsSync(p)) return null;
  const m = _json(p);
  if (!m || m.modulTyp !== 'bezuegeVorlagenfelder' || !Array.isArray(m.zeilen) || !Array.isArray(m.plaetze) || m.plaetze.length !== m.zeilen.length) {
    throw new Error(BEZUEGE_MODUL_REL + ': modulTyp bezuegeVorlagenfelder mit zeilen und plaetze erwartet');
  }
  return m;
}

/** Die vollen Bezüge in der Form von bereiche/bezuege.json ({ …kopf, zeilen }); die Zeilen des Moduls stehen wieder an ihrem Platz. */
function bezuegeVoll(wurzel = REPO) {
  const oeffentlich = _json(path.join(wurzel, BEZUEGE_REL));
  const zeilen = (oeffentlich.zeilen || []).slice();
  const m = _bezuegeModul(wurzel);
  if (m) m.plaetze.forEach((platz, i) => zeilen.splice(platz, 0, m.zeilen[i]));   // aufsteigend: jeder Platz zählt die davor eingesetzten mit
  return Object.assign({}, oeffentlich, { zeilen });
}

/** Gehört eine Zeile ins Modul? Ja, wenn ihre Kennung (vor einem `/`) ein Feld im Modul der Vorlagenfelder ist. */
function _imModul(kennungen, z) {
  const k = String(z && z.kennung || '');
  return kennungen.has(k) || kennungen.has(k.split('/')[0]);
}

/** Die vollen Bezüge geteilt: { oeffentlich: {…kopf, zeilen}, modul: {modulTyp, zeilen} | null } — ohne Modul der Vorlagenfelder alles öffentlich. */
function bezuegeTeilen(tabelle, wurzel = REPO) {
  const m = modulLesen(wurzel);
  const zeilen = (tabelle && tabelle.zeilen) || [];
  if (!m) return { oeffentlich: Object.assign({}, tabelle, { zeilen }), modul: null };
  const kennungen = new Set(m.felder.map((f) => f.kennung));
  const plaetze = zeilen.map((z, i) => (_imModul(kennungen, z) ? i : -1)).filter((i) => i >= 0);
  return {
    oeffentlich: Object.assign({}, tabelle, { zeilen: zeilen.filter((z) => !_imModul(kennungen, z)) }),
    modul: { modulTyp: 'bezuegeVorlagenfelder', hinweis: 'Bezüge der Felder aus Pro-Vorlagen (tools/lib/feldkatalog-voll.js); `plaetze` je Zeile ihr Platz in der vollen Tabelle. Geschrieben über bezuegeSchreiben().',
      plaetze, zeilen: plaetze.map((i) => zeilen[i]) },
  };
}

/** Schreibt die vollen Bezüge an beide Stellen; gibt die geschriebenen Pfade (relativ zu `wurzel`) zurück. */
function bezuegeSchreiben(tabelle, wurzel = REPO) {
  const t = bezuegeTeilen(tabelle, wurzel);
  fs.writeFileSync(path.join(wurzel, BEZUEGE_REL), JSON.stringify(t.oeffentlich, null, 2) + '\n');
  if (!t.modul) return [BEZUEGE_REL];
  fs.writeFileSync(path.join(wurzel, BEZUEGE_MODUL_REL), JSON.stringify(t.modul, null, 2) + '\n');
  return [BEZUEGE_REL, BEZUEGE_MODUL_REL];
}

module.exports = { feldkatalogVoll, nachVorgaengerEinsetzen, bezuegeVoll, bezuegeTeilen, bezuegeSchreiben, modulLesen, KATALOG_REL, BEZUEGE_REL, MODUL_REL, BEZUEGE_MODUL_REL };
