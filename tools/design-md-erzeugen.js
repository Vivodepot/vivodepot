#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   design-md-erzeugen.js — das Gestaltungsdokument DESIGN.md, erzeugt aus der Gestaltungsdefinition
   ────────────────────────────────────────────────────────────────────────────
   Quelle der Werte ist allein die Definition (U2-ADR-525): `tools/erscheinung/definition.json` (Grundwerte, Bedeutung,
   Vorlagen), `tools/groessenleiter.json` (Stufen und das Größenprofil, das design-md.json nennt) und der gebackene Block
   VD-FORMATE `tools/erscheinung/vd-formate.css` (Farbwerte hell und Nacht, wie Lese-App und Studio sie beziehen). Fehlt dort ein
   Wert, steht er im Dokument als „—“ und als Lücke im Bericht; den Wert ergänzt der Kern, nicht dieses Werkzeug.
   Daneben die Token-Datei `docs/design-tokens.tokens.json` im Format der W3C Design Tokens Community Group (Design Tokens Format
   Module 2025.10). Das Dokument trägt:
     · einen Kopf (YAML-Vorspann): colors, typography, rounded, spacing, sizes, elevation, components — nur erzeugt;
     · einen geschriebenen Rumpf je Sprache (`design-md/rumpf.<sprache>.md`) mit Platzhaltern, die der Erzeuger füllt:
         {{tabelle:<name>}}   eine Wertetabelle (farben, bedeutung, stufen, abstaende, radien, masse, schatten, bausteine)
         {{wert:<pfad>}}      ein Wert aus den Grundwerten, z. B. {{wert:umbrueche.schmal_bis_px}}
   Wer einen Wert ändert, ändert die Definition; danach schreibt dieses Werkzeug das Dokument neu. Eine neue Sprach- oder
   Markenfassung des Dokuments entsteht durch einen neuen Rumpf und einen Eintrag in design-md.json, ohne Eingriff hier.

   AUFRUFE
     node tools/design-md-erzeugen.js               Selbstprobe gegen die Fixtures in tools/design-md-fixtures (grün und rot)
     node tools/design-md-erzeugen.js --pruefen     Exit 1, wenn ein Zieldokument vom Erzeugten abweicht, eine Farbe oder ein
                                                    Bedeutungs-Token keinen Satz hat oder ein Pflichtabschnitt fehlt oder nur
                                                    einen Link trägt. Sonst „0 Abweichungen“.
     node tools/design-md-erzeugen.js --check       wie --pruefen; so ruft der Frische-Prüfer jeden Erzeuger der Landung auf
     node tools/design-md-erzeugen.js --schreiben   schreibt die Zieldokumente
     Option: --wurzel <pfad>  liest Quellen und Ziele unter diesem Verzeichnis (Vorgabe: das Repo)
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const INHALT = 'tools/erscheinung/design-md/design-md.json';
const DEFINITION = 'tools/erscheinung/definition.json';
const LEITER = 'tools/groessenleiter.json';
const FORMATE = 'tools/erscheinung/vd-formate.css';   // gebackener Block VD-FORMATE: die Farbwerte, wie Lese-App und Studio sie beziehen
const TOKENS_ZIEL = 'docs/design-tokens.tokens.json';  // W3C DTCG, Design Tokens Format Module 2025.10
const FIXTURES = path.join(__dirname, 'design-md-fixtures');

function lesen(wurzel, rel) { return fs.readFileSync(path.join(wurzel, rel), 'utf8'); }
function lesenJson(wurzel, rel) { return JSON.parse(lesen(wurzel, rel)); }

/* ── Farbwerte aus der Stil-Datei: die Blöcke :root, html.dark-mode, html.high-contrast ── */
function bloecke(css) {
  const ohneKommentar = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const aus = { hell: {}, nacht: {}, kontrast: {} };
  const kopf = { '.vd-formate': 'hell', 'html.dark-mode .vd-formate, .vd-formate.vd-dunkel': 'nacht', 'html.high-contrast .vd-formate': 'kontrast' };
  const re = /(^|\n)([^\n{}]+?)\s*\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(ohneKommentar))) {
    const modus = kopf[m[2].trim()];
    if (!modus) continue;
    for (const d of m[3].split(';')) {
      const t = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(d);
      if (t) aus[modus][t[1]] = t[2].replace(/\s+/g, ' ');
    }
  }
  return aus;
}

function aufloesen(b, name, modus, tiefe = 0) {
  if (tiefe > 12) throw new Error('Verweiskette zu lang: ' + name);
  if (modus !== 'hell' && !Object.keys(b[modus]).length) return undefined;   // der Modus fehlt im Block ganz: kein geerbter Hellwert
  const roh = (modus !== 'hell' && b[modus][name] !== undefined) ? b[modus][name] : b.hell[name];
  if (roh === undefined) return undefined;
  const v = /^var\(\s*(--[\w-]+)\s*\)$/.exec(roh);
  return v ? aufloesen(b, v[1], modus, tiefe + 1) : roh;
}

/* ── Modell: alles, was das Dokument an Werten trägt ── */
function modell(wurzel) {
  const inhalt = lesenJson(wurzel, INHALT);
  const def = lesenJson(wurzel, DEFINITION);
  const leiter = lesenJson(wurzel, LEITER);
  const b = bloecke(lesen(wurzel, FORMATE));
  const g = def.grundwerte;
  const fehler = [];

  /* Lücken: ein Farbname der Definition, den der gebackene Block in einem Modus nicht trägt. Das Dokument zeigt keine Lücke;
     --pruefen wird rot, und geschlossen wird sie an der Quelle (tools/gestaltung-definition.js --backen), nicht im Dokument. */
  const luecken = [];
  const farben = g.farben.namen.map((name) => {
    const werte = { hell: aufloesen(b, name, 'hell'), nacht: aufloesen(b, name, 'nacht'), kontrast: aufloesen(b, name, 'kontrast') };
    for (const [modus, v] of Object.entries(werte)) if (v === undefined) luecken.push(modus + ': ' + name);
    return { name, werte };
  });
  const bedeutung = def.bedeutung.token.map((t) => ({ token: t.token, bedeutung: t.bedeutung, verweis: t.verweis }));
  const profil = (leiter.profile && leiter.profile[inhalt.groessenprofil]) || null;
  const stufen = leiter.stufen.map((s) => {
    const p = profil && profil.stufen[s.stufe];
    return { stufe: s.stufe, token: s.token, breit: p ? p[0] : s.px_1024, schmal: p ? p[1] : s.px_390, gewicht: s.gewicht };
  });
  const elemente = def.vorlagen.arten.map((a) => ({ art: a.art, klasse: a.klasse, regeln: a.regeln }))
    .concat(def.vorlagen.elemente.map((e) => {
      const vd = (e.selektor.match(/\.vd-[\w-]+(?:\[[^\]]+\])?(?::[\w-]+(?:\([^)]*\))?)?/) || [null])[0];
      return { art: e.art, klasse: vd, basis: e.basis || null, regeln: e.regeln };
    }));
  const schrift = aufloesen(b, '--font-inter', 'hell');
  if (schrift === undefined) fehler.push('keine Schriftfamilie (--font-inter) im Block VD-FORMATE');
  return { inhalt, def, g, leiter, farben, bedeutung, stufen, elemente, schrift, fehler, luecken };
}

/* ── YAML-Kopf ── */
const q = (s) => JSON.stringify(String(s));
function kopf(m, sprache) {
  const z = ['---', 'name: ' + q(m.inhalt.name), 'language: ' + q(sprache),
    'generated_by: "tools/design-md-erzeugen.js"',
    'sources: [' + [DEFINITION, LEITER, FORMATE].map(q).join(', ') + ']', 'tokens: ' + q(TOKENS_ZIEL), 'colors:'];
  for (const f of m.farben) {
    const w = (v) => (v === undefined ? 'null' : q(v));
    z.push('  ' + f.name.slice(2) + ': { light: ' + w(f.werte.hell) + ', dark: ' + w(f.werte.nacht) + ', contrast: ' + w(f.werte.kontrast) + ' }');
  }
  z.push('roles:');
  for (const t of m.bedeutung) z.push('  ' + t.token.replace(/^--bedeutung-/, '') + ': ' + q('var(' + t.verweis + ')'));
  z.push('typography:', '  family: ' + q(m.schrift));
  z.push('  weights: { ' + m.g.gewichte.map((w) => w.token.replace(/^--fw-/, '') + ': ' + w.wert).join(', ') + ' }');
  z.push('  line_heights: { ' + m.g.zeilenhoehen.map((w) => w.token.replace(/^--zh-/, '') + ': ' + w.wert).join(', ') + ' }');
  z.push('  scale:');
  for (const s of m.stufen) z.push('    ' + s.stufe + ': { token: ' + q(s.token) + ', desktop: "' + s.breit + 'px", mobile: "' + s.schmal + 'px", weight: ' + s.gewicht + ' }');
  z.push('rounded: { ' + m.g.radien.map((r) => r.token.replace(/^--radius-/, '') + ': ' + q(r.wert)).join(', ') + ' }');
  z.push('spacing: { ' + m.g.abstaende.stufen.concat(m.g.abstaende.zwischen).sort((a, c) => a.px - c.px)
    .map((s) => s.token.replace(/^--abstand-/, '') + ': "' + s.px + 'px"').join(', ') + ' }');
  z.push('sizes:', '  target: ' + q(m.g.treffer.wert));
  for (const t of m.g.treffer.breit) z.push('  ' + t.token.slice(2) + ': ' + q(t.wert));
  for (const s of m.g.masse) z.push('  ' + s.token.replace(/^--mass-/, '') + ': ' + q(s.wert));
  z.push('  breakpoints: { narrow_max: "' + m.g.umbrueche.schmal_bis_px + 'px", wide_min: "' + m.g.umbrueche.breit_ab_px
    + 'px", three_columns_min: "' + m.g.umbrueche.dreispaltig_ab_px + 'px" }');
  z.push('  grid_columns: { wide: ' + m.g.raster.breit + ', narrow: ' + m.g.raster.schmal + ' }');
  z.push('elevation: { ' + m.g.schatten.map((s) => s.token.replace(/^--schatten-/, '') + ': ' + q(s.wert)).join(', ') + ' }');
  z.push('motion: { ' + m.g.uebergaenge.map((s) => s.token.replace(/^--dauer-/, '') + ': ' + q(s.wert)).join(', ') + ' }');
  z.push('components:');
  for (const e of m.elemente) {
    z.push('  ' + e.art + ':');
    if (e.klasse) z.push('    class: ' + q(e.klasse));
    if (e.basis) z.push('    extends: ' + q(e.basis));
    for (const [k, v] of Object.entries(e.regeln)) z.push('    ' + k + ': ' + q(v));
  }
  z.push('---');
  return z.join('\n');
}

/* ── Tabellen im Rumpf ── */
function zeilen(kopfzeile, reihen) {
  const esc = (s) => String(s === undefined || s === null ? '—' : s).replace(/\|/g, '\\|');
  return ['| ' + kopfzeile.map(esc).join(' | ') + ' |', '|' + kopfzeile.map(() => '---').join('|') + '|']
    .concat(reihen.map((r) => '| ' + r.map(esc).join(' | ') + ' |')).join('\n');
}

function tabelle(m, name, sprache) {
  const sp = m.inhalt.sprachen[sprache].spalten;
  const satz = (eintrag) => (eintrag && eintrag[sprache]) || '';
  switch (name) {
    case 'farben': return zeilen(sp.farben, m.farben.map((f) => ['`' + f.name + '`', f.werte.hell, f.werte.nacht, f.werte.kontrast, satz(m.inhalt.farben[f.name])]));
    case 'bedeutung': return zeilen(sp.bedeutung, m.bedeutung.map((t) => ['`' + t.token + '`', '`' + t.verweis + '`', satz(m.inhalt.farben[t.token])]));
    case 'stufen': return zeilen(sp.stufen, m.stufen.map((s) => [s.stufe, '`' + s.token + '`', s.breit + ' px', s.schmal + ' px', s.gewicht, satz(m.inhalt.stufen[s.stufe])]));
    case 'abstaende': return zeilen(sp.abstaende, m.g.abstaende.stufen.concat(m.g.abstaende.zwischen).sort((a, c) => a.px - c.px).map((s) => ['`' + s.token + '`', s.px + ' px']));
    case 'radien': return zeilen(sp.radien, m.g.radien.map((r) => ['`' + r.token + '`', r.wert]));
    case 'masse': return zeilen(sp.masse, m.g.masse.map((s) => ['`' + s.token + '`', s.wert]));
    case 'schatten': return zeilen(sp.schatten, m.g.schatten.map((s) => ['`' + s.token + '`', '`' + s.wert + '`']));
    case 'bausteine': return zeilen(sp.bausteine, m.elemente.map((e) => [e.art, e.klasse ? '`' + e.klasse + '`' : '—',
      Object.entries(e.regeln).map(([k, v]) => k + ': ' + v).join('; ')]));
    default: throw new Error('unbekannte Tabelle: ' + name);
  }
}

function wert(m, pfad) {
  let v = m.g;
  for (const t of pfad.split('.')) { v = (v && Object.prototype.hasOwnProperty.call(v, t)) ? v[t] : undefined; }
  if (v === undefined || typeof v === 'object') throw new Error('unbekannter Wert: ' + pfad);
  return String(v);
}

function dokument(m, sprache, wurzel) {
  const s = m.inhalt.sprachen[sprache];
  const rumpf = lesen(wurzel, s.rumpf).replace(/\{\{(tabelle|wert):([\w.-]+)\}\}/g, (_, art, name) => (art === 'tabelle' ? tabelle(m, name, sprache) : wert(m, name)));
  const rest = /\{\{[^}]*\}\}/.exec(rumpf);
  if (rest) throw new Error('unbekannter Platzhalter in ' + s.rumpf + ': ' + rest[0]);
  return kopf(m, sprache) + '\n\n<!-- ' + s.hinweis + ' -->\n\n' + rumpf.trim() + '\n';
}

/* ── Token-Datei im Format der W3C Design Tokens Community Group (Design Tokens Format Module 2025.10,
      https://www.designtokens.org/TR/2025.10/format/): Gruppen als Objekte, je Token $value und $type; Farben als Objekt
      in sRGB mit hex; Maße als { value, unit }. Nacht und hoher Kontrast stehen unter $extensions, das Format kennt keine Modi. ── */
const EXT = 'org.vivodepot';
function farbeDtcg(wert) {
  if (wert === undefined) return null;
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(wert);
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    const k = [0, 2, 4].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 10000) / 10000);
    return { colorSpace: 'srgb', components: k, hex: '#' + h.toLowerCase() };
  }
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(wert);
  if (m) {
    const k = [m[1], m[2], m[3]].map((x) => Math.round((Number(x) / 255) * 10000) / 10000);
    const hex = '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('');
    return m[4] === undefined ? { colorSpace: 'srgb', components: k, hex } : { colorSpace: 'srgb', components: k, alpha: Number(m[4]), hex };
  }
  return null;
}
function mass(wert) {
  const m = /^(-?[\d.]+)(px|rem)$/.exec(String(wert));
  return m ? { value: Number(m[1]), unit: m[2] } : null;
}
function schattenDtcg(wert) {
  const teile = wert.split(/,(?![^(]*\))/).map((t) => t.trim());
  const aus = [];
  for (const t of teile) {
    const m = /^(inset\s+)?(-?[\d.]+(?:px)?)\s+(-?[\d.]+(?:px)?)\s+(?:(-?[\d.]+(?:px)?)\s+)?(?:(-?[\d.]+(?:px)?)\s+)?(.+)$/.exec(t);
    if (!m) return null;
    const px = (x) => ({ value: Number(String(x || '0').replace('px', '')), unit: 'px' });
    const v = /^var\(\s*--([\w-]+)\s*\)$/.exec(m[6]);
    const farbe = v ? '{color.' + v[1] + '}' : farbeDtcg(m[6]);
    if (!farbe) return null;
    const s = { color: farbe, offsetX: px(m[2]), offsetY: px(m[3]), blur: px(m[4]), spread: px(m[5]) };
    if (m[1]) s.inset = true;
    aus.push(s);
  }
  return aus.length === 1 ? aus[0] : aus;
}
function tokens(m) {
  const satz = (x) => (m.inhalt.farben[x] && m.inhalt.farben[x].en) || undefined;
  const t = { $description: m.inhalt.name + ' design tokens, generated by tools/design-md-erzeugen.js from ' + [DEFINITION, LEITER, FORMATE].join(', ') + '. Do not edit by hand.' };
  t.color = {};
  for (const f of m.farben) {
    const v = farbeDtcg(f.werte.hell);
    if (!v) continue;
    const e = { $type: 'color', $value: v };
    if (satz(f.name)) e.$description = satz(f.name);
    const modi = {};
    for (const [modus, name] of [['nacht', 'dark'], ['kontrast', 'highContrast']]) { const x = farbeDtcg(f.werte[modus]); if (x) modi[name] = x; }
    if (Object.keys(modi).length) e.$extensions = { [EXT]: { modes: modi } };
    t.color[f.name.slice(2)] = e;
  }
  t.role = {};
  for (const r of m.bedeutung) {
    if (!t.color[r.verweis.slice(2)]) continue;
    t.role[r.token.replace(/^--bedeutung-/, '')] = { $type: 'color', $value: '{color.' + r.verweis.slice(2) + '}', $description: satz(r.token) };
  }
  t.spacing = { $type: 'dimension' };
  for (const s of m.g.abstaende.stufen.concat(m.g.abstaende.zwischen).sort((a, c) => a.px - c.px)) t.spacing[s.token.replace(/^--abstand-/, '')] = { $value: { value: s.px, unit: 'px' } };
  t.radius = { $type: 'dimension' };
  for (const r of m.g.radien) { const x = mass(r.wert); if (x) t.radius[r.token.replace(/^--radius-/, '')] = { $value: x }; }
  t.size = { $type: 'dimension' };
  for (const x of [{ token: '--treffer', wert: m.g.treffer.wert }].concat(m.g.treffer.breit, m.g.masse)) { const v = mass(x.wert); if (v) t.size[x.token.replace(/^--(mass-)?/, '')] = { $value: v }; }
  t.breakpoint = { $type: 'dimension', narrowMax: { $value: { value: m.g.umbrueche.schmal_bis_px, unit: 'px' } },
    wideMin: { $value: { value: m.g.umbrueche.breit_ab_px, unit: 'px' } }, threeColumnsMin: { $value: { value: m.g.umbrueche.dreispaltig_ab_px, unit: 'px' } } };
  t.font = {
    family: { $type: 'fontFamily', $value: m.schrift.split(',').map((x) => x.trim().replace(/^"|"$/g, '')) },
    weight: Object.assign({ $type: 'fontWeight' }, Object.fromEntries(m.g.gewichte.map((w) => [w.token.replace(/^--fw-/, ''), { $value: Number(w.wert) }]))),
    lineHeight: Object.assign({ $type: 'number' }, Object.fromEntries(m.g.zeilenhoehen.map((w) => [w.token.replace(/^--zh-/, ''), { $value: Number(w.wert) }]))),
    size: Object.assign({ $type: 'dimension' }, Object.fromEntries(m.stufen.map((s) => [s.stufe, { $value: { value: s.breit, unit: 'px' },
      $description: (m.inhalt.stufen[s.stufe] || {}).en, $extensions: { [EXT]: { mobile: { value: s.schmal, unit: 'px' }, weight: s.gewicht, token: s.token } } }]))),
  };
  t.duration = Object.assign({ $type: 'duration' }, Object.fromEntries(m.g.uebergaenge.map((u) => [u.token.replace(/^--dauer-/, ''), { $value: { value: Number(u.wert.replace('s', '')), unit: 's' } }])));
  t.shadow = { $type: 'shadow' };
  for (const s of m.g.schatten) { const v = schattenDtcg(s.wert); if (v) t.shadow[s.token.replace(/^--schatten-/, '')] = { $value: v }; }
  return JSON.stringify(t, null, 2) + '\n';
}

/* ── Prüfungen am Inhalt ── */
function inhaltPruefen(m, wurzel) {
  const f = m.fehler.slice();
  for (const [sprache, s] of Object.entries(m.inhalt.sprachen)) {
    for (const x of m.farben.map((a) => a.name).concat(m.bedeutung.map((t) => t.token))) {
      const e = m.inhalt.farben[x];
      if (!e || !String(e[sprache] || '').trim()) f.push('kein Bedeutungssatz (' + sprache + '): ' + x);
    }
    for (const st of m.stufen) if (!m.inhalt.stufen[st.stufe] || !String(m.inhalt.stufen[st.stufe][sprache] || '').trim()) f.push('kein Zweck der Stufe (' + sprache + '): ' + st.stufe);
    const rumpf = lesen(wurzel, s.rumpf);
    const teile = rumpf.split(/\n(?=## )/);
    for (const titel of s.pflichtabschnitte) {
      const teil = teile.find((t) => t.startsWith('## ' + titel + '\n') || t.startsWith('## ' + titel + '\r'));
      if (!teil) { f.push('Pflichtabschnitt fehlt (' + sprache + '): ' + titel); continue; }
      const text = teil.split('\n').slice(1).join(' ')
        .replace(/\{\{[^}]*\}\}/g, ' ').replace(/\[[^\]]*\]\([^)]*\)/g, ' ').replace(/[#|*`>-]/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length < 200) f.push('Pflichtabschnitt ohne eigenen Text (' + sprache + '): ' + titel);
    }
  }
  return f;
}

function vergleich(abw, wurzel, rel, soll) {
  const ziel = path.join(wurzel, rel);
  const ist = fs.existsSync(ziel) ? fs.readFileSync(ziel, 'utf8') : null;
  if (ist === null) { abw.push('Zieldokument fehlt: ' + rel); return; }
  if (ist === soll) return;
  const a = ist.split('\n'); const b = soll.split('\n'); let i = 0;
  while (i < Math.max(a.length, b.length) && a[i] === b[i]) i++;
  abw.push(rel + ' weicht ab ab Zeile ' + (i + 1) + ': ist „' + (a[i] || '').slice(0, 80) + '“, soll „' + (b[i] || '').slice(0, 80) + '“');
}

function pruefen(wurzel) {
  const m = modell(wurzel);
  const abw = inhaltPruefen(m, wurzel);
  for (const l of m.luecken) abw.push('Farbe ohne Wert im Block VD-FORMATE (' + l + ')');
  vergleich(abw, wurzel, TOKENS_ZIEL, tokens(m));
  for (const [sprache, s] of Object.entries(m.inhalt.sprachen)) vergleich(abw, wurzel, s.ziel, dokument(m, sprache, wurzel));
  return abw;
}

function schreiben(wurzel) {
  const m = modell(wurzel);
  for (const [sprache, s] of Object.entries(m.inhalt.sprachen)) {
    const ziel = path.join(wurzel, s.ziel);
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, dokument(m, sprache, wurzel));
    console.log('[design-md] geschrieben: ' + s.ziel);
  }
  const tz = path.join(wurzel, TOKENS_ZIEL);
  fs.mkdirSync(path.dirname(tz), { recursive: true });
  fs.writeFileSync(tz, tokens(m));
  console.log('[design-md] geschrieben: ' + TOKENS_ZIEL);
  if (m.luecken.length) console.error('[design-md] Farben ohne Wert im Block VD-FORMATE: ' + m.luecken.join(', '));
}

function selbstprobe() {
  const gruen = pruefen(path.join(FIXTURES, 'gruen'));
  const rot = {};
  for (const fall of fs.readdirSync(FIXTURES).filter((d) => d.startsWith('rot-'))) {
    let a; try { a = pruefen(path.join(FIXTURES, fall)); } catch (e) { a = ['Ausnahme: ' + e.message]; }
    rot[fall] = a;
  }
  const leer = Object.entries(rot).filter(([, a]) => !a.length).map(([k]) => k);
  if (gruen.length || leer.length || !Object.keys(rot).length) {
    console.error('[design-md] Selbstprobe ROT: grün meldet ' + JSON.stringify(gruen) + '; rot ohne Befund: ' + JSON.stringify(leer));
    return 1;
  }
  console.log('[design-md] Selbstprobe grün: die grüne Fixture hat 0 Abweichungen, jede der ' + Object.keys(rot).length + ' roten wird gefunden.');
  return 0;
}

module.exports = { pruefen, schreiben, modell, bloecke, aufloesen, tokens, farbeDtcg };

if (require.main === module) {
  const args = process.argv.slice(2);
  const wi = args.indexOf('--wurzel');
  const wurzel = wi >= 0 ? path.resolve(args[wi + 1]) : REPO;
  if (args.includes('--schreiben')) { schreiben(wurzel); process.exit(0); }
  if (args.includes('--pruefen') || args.includes('--check')) {
    const abw = pruefen(wurzel);
    if (abw.length) { console.error('[design-md] ' + abw.length + ' Abweichung(en):\n  - ' + abw.join('\n  - ')); process.exit(1); }
    console.log('[design-md] 0 Abweichungen: DESIGN.md und die Token-Datei stimmen mit der Gestaltungsdefinition überein; jede Farbe hat einen Satz.');
    process.exit(0);
  }
  process.exit(selbstprobe());
}
