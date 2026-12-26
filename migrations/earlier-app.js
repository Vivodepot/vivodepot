/* earlier-app.js: reads the file of the app before this one, "b16" (U2-ADR-146, addendum 2026-12-24).

   What it reads: the backup of the earlier app as JSON, one flat object of answers, or a file with several profiles. An encrypted file of that app is not
   read here (B16-ADR-068v2: no way for its old encryption); the person exports the open backup there first.
   Where an old answer goes stands in three modules, b16-felder, b16-schritte and b16-instrumente. This file holds the steps, and the one key that is never
   taken over whatever a module says: the password for relatives. A file counts as one of the earlier app only when it carries a key from the tables: what is
   not recognised is refused, never taken "because nothing speaks against it".
   Nothing is dropped without a word: an answer without a target, or with one that is taken, stands in the collecting note, and the note is marked as
   sensitive when one of them is or could be. The core keeps applying the plan, the preview and the question whether a target exists or is sensitive.

   Test: two probes, one for the recognition and one for the completeness of the import.
   Eigenes Format: file of the earlier app, "b16"

   connect(host) gives:
     read(text, bundle, foreign)               the file as { data, aktivId, aktivName, weitereProfile }, or null. `bundle` is the mark of a file with
                                               several profiles, `foreign` the keys that show the file of another format; both come from the format module
     plan(parsed)                              { felder, listen } for the import
     instrumentRows(data, used, rest, field, depot)   the rows from the old yes-no questions; the upgrade 51 to 52 of a depot uses the same rule and
                                               passes that depot
     value, listEntry, hasMark, recognisedKeys, ignoredKeys   the parts, for the checks */
function source_earlier_app() {
  'use strict';

  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);
  const has = (object, key) => Object.keys(object).includes(key);
  const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  /* The password for relatives is a secret: neither taken over nor put into the note, and no module decides about it. The place where it is kept is an
     ordinary answer (U2-ADR-062). */
  const SECRET = 'angehoerigen_passwort';
  /* The answers without it, taken out before any step reads them: a module that names the key gets nothing. */
  const withoutSecret = (answers) => Object.fromEntries(Object.entries(answers).filter(([key]) => key !== SECRET));

  /* Two answers are the same when they differ only in spaces, separators or capitals. */
  const plain = (x) => String(x === undefined || x === null ? '' : x).toLowerCase().replace(/[\s.,;:\/·_-]+/g, '');
  const same = (one, other) => plain(one) === plain(other);

  function connect(host) {
    const { fieldTable, stepTable, instrumentTable, targetExists } = host;
    /* What the note step names under `ohne` is not taken over either: pictures and files as raw base64, which would flood the note, and marks of the app.
       Without that list the tables are not complete and no file is read. */
    const noteStep = stepTable.find((s) => s && s.art === 'notiz');
    const ignoredKeys = Object.freeze([...(noteStep && Array.isArray(noteStep.ohne) ? noteStep.ohne : []), SECRET]);
    const tablesPresent = () => fieldTable.length > 0 && instrumentTable.length > 0 && ignoredKeys.length > 1;

    /* The keys of the old file that a step reads. */
    const stepSources = (s) => (s.von ? [s.von] : (s.zeilen || []).flat().map((cell) => cell.von).filter(Boolean));

    /* What a file is recognised by, taken from the tables that are read, so that no second list can drift. (4): `alleinErkannt: false` means that the step
       reads the answer, but it alone does not show a file of the earlier app. */
    const recognisedKeys = Object.freeze(new Set([
      ...fieldTable.map((m) => m.alt),
      ...instrumentTable.reduce((all, def) => all.concat(def.gate, Object.keys(def.felder)), []),
      ...ignoredKeys,
      ...stepTable.filter((s) => s.alleinErkannt !== false).flatMap(stepSources),
    ]));
    const hasMark = (object) => Object.keys(object).some((key) => recognisedKeys.has(key));

    /* An answer as text: a list or an object stays readable without loss. */
    function compact(object) { try { return host.Json.stringify(object); } catch (e) { return String(object); } }
    function value(raw) {
      if (raw === undefined || raw === null) return '';
      if (Array.isArray(raw)) return host.listedGroupsAsData(raw.map((x) => (x && typeof x === 'object' ? compact(x) : String(x))).filter((x) => x !== ''));
      if (typeof raw === 'object') return compact(raw);
      return String(raw).trim();
    }

    /* What nobody took from an entry, one line per answer. It goes into the protected note, never into the remark of the row or the person: that one goes
       out without a release and stands in the view for relatives (2026-12-22). */
    function leftOver(entry, taken) {
      const rest = [];
      for (const key of Object.keys(entry)) {
        if (taken.has(key)) continue;
        const text = value(entry[key]);
        if (text !== '') rest.push(host.labelledAsData(key, text));
      }
      return rest;
    }

    /* An entry of an old list: { eintrag, rest }. `subfields` are the keys of the OLD file; `options.ziele` names the present key where it differs,
       `options.refSubs` those that become a reference with a free name, `options.parts` the parts of a name (old key to part) when there is no whole one. */
    function listEntry(entry, subfields, options) {
      if (!entry || typeof entry !== 'object') return { eintrag: null, rest: [] };
      const o = options || {};
      const references = new Set(o.refSubs || []);
      const present = (key) => (o.ziele && o.ziele[key]) || key;
      const out = {};
      for (const key of subfields) {
        if (!has(entry, key)) continue;
        const text = value(entry[key]);
        if (text === '') continue;
        out[present(key)] = references.has(key) ? { override: text } : text;
      }
      const parts = Object.entries(o.parts || {});
      const composed = () => host.composeName(Object.fromEntries(parts.map(([old, part]) => [part, entry[old]])));
      if (parts.length && subfields.indexOf('name') >= 0 && !out.name) {
        const name = composed() || value(entry.name);
        if (name) out.name = name;
      }
      const taken = new Set(subfields);
      /* The parts are taken only when they stand in the name; a different one stays readable as a rest (2026-12-22). */
      if (parts.length && same(out.name, composed() || out.name)) for (const [old] of parts) taken.add(old);
      return { eintrag: Object.keys(out).length ? out : null, rest: leftOver(entry, taken) };
    }

    /* A child of the earlier app: { person, row, rest } (U2-ADR-022). The step names which answer goes to the person and which to the row. */
    function childEntry(entry, step) {
      const taken = new Set();
      const parts = Object.entries(step.namensteile || {});
      const name = host.composeName(Object.fromEntries(parts.map(([old, present]) => [present, entry[old]]))) || value(entry.name);
      const person = {}, row = {};
      if (name) person.name = name;
      for (const [old] of parts) taken.add(old);
      if (same(value(entry.name) || name, name)) taken.add('name');
      for (const [target, map] of [[person, step.person], [row, step.zeile]]) {
        for (const [old, present] of Object.entries(map || {})) { taken.add(old); const text = value(entry[old]); if (text !== '') target[present] = text; }
      }
      return { person: Object.keys(person).length ? person : null, row, rest: leftOver(entry, taken) };
    }

    function read(text, bundle, foreign) {
      if (!tablesPresent() || !Array.isArray(foreign) || !foreign.length) return null;
      let file;
      try { file = host.Json.parse(text); } catch (e) { return null; }
      if (!isObject(file)) return null;
      /* A whole depot, its open export and the files of other formats belong to other ways in. */
      if (file.sektoren || foreign.some((key) => own(file, key))) return null;
      if (file._typ === 'vivodepot-klartext-export' || (file.depot && file.depot.sektoren)) return null;
      /* Several profiles: the active one is read, the others are named, because each needs its own depot. */
      if (typeof file._typ === 'string' && bundle && file._typ.includes(bundle) && file.profile && typeof file.profile === 'object') {
        const manifest = file.manifest || {};
        const profiles = Array.isArray(manifest.profiles) ? manifest.profiles : [];
        let active = manifest.active !== undefined && manifest.active !== null ? manifest.active : (profiles[0] ? profiles[0].id : 0);
        let main = own(file.profile, String(active));
        if (!main) {
          const keys = Object.keys(file.profile);
          if (!keys.length) return null;
          active = keys[0]; main = file.profile[active];
        }
        if (!main || typeof main !== 'object') return null;
        const nameOf = (key) => (profiles.find((x) => String(x.id) === String(key)) || {}).name || '';
        return { data: main, aktivId: active, aktivName: nameOf(active),
          weitereProfile: Object.keys(file.profile).filter((key) => key !== String(active)).map((key) => ({ id: key, name: nameOf(key) })) };
      }
      if (!hasMark(file)) return null;
      return { data: file, aktivId: 0, aktivName: '', weitereProfile: [] };
    }

    /* The rows from the old yes-no questions (U2-ADR-096). "ja" gives a row; "nein" and "plant" give none, because a row would claim an instrument that does
       not exist; a detail without the question gives a row all the same, because it is an answer of the person. Any other text is an answer in own words
       and goes into `rest`. `_ausGate` marks the row for the import: one question can mean only one instrument. Without `field`, the key under which a row
       carries its kind, no row can be made and every answer stays with the caller. `persons` in the table names the parts of a row that are persons, so a
       name has the form of a person in a product without the area too. With `depot` the answers come from that depot itself: a reference then points into
       its own register and stays a reference. */
    const isString = (x) => typeof x === 'string', filledText = (x) => isString(x) && x !== '';
    function references(entries) {
      return entries.map((x) => (isString(x) ? { ref: '', override: x } : x))
        .filter((x) => filledText(x.ref) || (isString(x.override) && x.override.trim() !== ''))
        .map((x) => (filledText(x.ref) ? { ref: x.ref, override: x.override || '' } : { override: x.override }));
    }
    function instrumentRows(allAnswers, used, rest, field, depot) {
      const rows = [], answers = withoutSecret(allAnswers || {});
      if (!field) return rows;
      for (const def of instrumentTable) {
        const raw = has(answers, def.gate) ? value(answers[def.gate]) : '';
        if (has(answers, def.gate)) used.add(def.gate);
        const row = { [field]: def.typ, _ausGate: true };
        let detail = false;
        for (const [old, present] of Object.entries(def.felder)) {
          if (!has(answers, old)) continue;
          used.add(old);
          const person = own(def.persons || {}, present), persons = depot && person ? [].concat(answers[old]) : [];
          if (persons.length && persons.every((x) => isString(x) || host.isReference(x))) {
            const filled = references(persons);
            if (!filled.length) continue;
            row[present] = person === 'refMehrfach' ? filled : filled.length === 1 ? filled[0] : { override: host.depotText(depot, filled) };
            detail = true;
            continue;
          }
          const text = depot ? host.depotText(depot, answers[old]) : value(answers[old]);
          if (text === '') continue;
          row[present] = host.valueFromText(person ? { typ: person } : host.instrumentSubfield(present), text);
          detail = true;
        }
        const gate = raw.toLowerCase();
        if (gate && !['ja', 'nein', 'plant'].includes(gate) && Array.isArray(rest)) rest.push(host.labelledAsData(def.gate, raw));
        if (gate !== 'ja' && !detail) continue;
        rows.push(row);
      }
      return rows;
    }

    function plan(parsed) {
      if (!tablesPresent()) throw new Error('altbestand-fehlt');
      const felder = [], listen = [];
      if (!parsed || !parsed.data || typeof parsed.data !== 'object') return { felder, listen };
      const answers = withoutSecret(parsed.data);
      const line = (key, text) => host.labelledAsData(key, text);
      const note = noteStep;
      const takenTargets = new Set(), used = new Set(), unplaced = [];
      let noteSensitive = false;
      /* An answer whose field is missing or cannot hold it stands in the note, which is sensitive when the field is or is unknown here (2026-12-22). */
      const toNote = (sektorId, feldId, text) => { unplaced.push(text); if (host.targetSensitive(sektorId, feldId)) noteSensitive = true; };
      /* What nobody can place can be anything, a diagnosis or a tax number: it counts as sensitive. */
      const unknown = (text) => { unplaced.push(text); noteSensitive = true; };
      const toList = (sektorId, feldId, eintraege, all) => {
        if (targetExists(sektorId, feldId)) { if (eintraege.length) listen.push({ sektorId, feldId, eintraege }); }
        else for (const text of all) toNote(sektorId, feldId, text);
      };
      const answersOf = (keys) => keys.map((key) => [key, has(answers, key) ? value(answers[key]) : '']).filter(([, text]) => text !== '').map(([key, text]) => line(key, text));
      used.add(note.von);

      /* Single fields: the first answer for a target wins, every other one stands in the note. */
      for (const m of fieldTable) {
        if (!has(answers, m.alt)) continue;
        used.add(m.alt);
        const text = value(answers[m.alt]);
        if (text === '') continue;
        const target = [m.sektorId, m.feldId].join('/');
        if (takenTargets.has(target) || !targetExists(m.sektorId, m.feldId)) { toNote(m.sektorId, m.feldId, line(m.alt, text)); continue; }
        felder.push({ sektorId: m.sektorId, feldId: m.feldId, wert: host.valueFromText(host.fieldDefinition(m.sektorId, m.feldId), text) });
        takenTargets.add(target);
      }

      const reportRest = (s, who, rest) => {
        if (rest && rest.length) unknown([s.bezeichnung, who ? [' ', host.inQuotes(who)].join('') : '', ' — ', host.listedGroupsAsData(rest)].join(''));
      };
      /* The entries of an old list. What is no entry with answers, or has no target, stands in the note (finding IMPORT-ALTBESTAND-VERLUST). */
      const oldEntries = (s) => {
        const present = targetExists(s.sektorId, s.feldId), source = has(answers, s.von) ? answers[s.von] : [], out = [];
        for (const entry of (Array.isArray(source) ? source : [source])) {
          if (present && isObject(entry)) { out.push(entry); continue; }
          const text = isObject(entry) ? host.listedGroupsAsData(leftOver(entry, new Set())) : value(entry);
          if (text !== '') unknown([s.bezeichnung, text].join(' — '));
        }
        return out;
      };
      /* The free name in the reference of a row: it says in the note whom the rest belongs to. */
      const referenceName = (entry, references) => {
        const found = (references || []).map((key) => entry[key]).find((x) => x && x.override);
        return found ? found.override : '';
      };

      const steps = {
        instrumente: (s) => {
          const old = instrumentTable.flatMap((def) => [def.gate].concat(Object.keys(def.felder)));
          const field = host.instrumentTypeField();
          if (!field || !targetExists(s.sektorId, s.feldId)) {
            for (const key of old) if (has(answers, key)) used.add(key);
            for (const text of answersOf(old)) unknown(text);
            return;
          }
          const rest = [], rows = instrumentRows(answers, used, rest, field);
          toList(s.sektorId, s.feldId, rows, []);
          for (const text of rest) toNote(s.sektorId, s.feldId, text);
        },
        zeilen: (s) => {
          used.add(s.von);
          const rows = [];
          for (const entry of oldEntries(s)) {
            const { eintrag, rest } = listEntry(entry, s.unterfelder, { parts: s.namensteile, refSubs: s.verweise, ziele: s.ziele });
            if (eintrag) rows.push(eintrag);
            reportRest(s, eintrag && (eintrag.name || referenceName(eintrag, s.verweise)), rest);
          }
          toList(s.sektorId, s.feldId, rows, []);
        },
        /* Children become persons of the register: `_person` is what the import hands to the register (U2-ADR-022, U2-ADR-023: one list of children). */
        kinder: (s) => {
          used.add(s.von);
          const rows = [];
          for (const entry of oldEntries(s)) {
            const { person, row, rest } = childEntry(entry, s);
            if (person || Object.keys(row).length) rows.push(Object.assign({}, row, { _person: person || {} }));
            reportRest(s, person && person.name, rest);
          }
          toList(s.sektorId, s.feldId, rows, []);
        },
        /* Scattered answers become rows (U2-ADR-072, 073, 074, 104, 161): per row the cells `von` to `nach`, `vor` as text before, `verweis` for a reference
           with a free name, `fest` for a fixed cell. A different second answer for a cell gets its own row, the same one stays one. */
        sammeln: (s) => {
          const rows = [];
          for (const cells of s.zeilen) {
            const fixed = Object.fromEntries(cells.filter((cell) => cell.von === undefined).map((cell) => [cell.nach, cell.fest]));
            const row = Object.assign({}, fixed), more = [];
            let filled = false;
            for (const cell of cells) {
              if (cell.von === undefined || !has(answers, cell.von)) continue;
              used.add(cell.von);
              const text = value(answers[cell.von]);
              if (text === '') continue;
              const content = cell.verweis ? { ref: '', override: text } : [cell.vor || '', text].join('');
              if (!row[cell.nach]) { row[cell.nach] = content; filled = true; continue; }
              if (![row].concat(more).some((x) => same(x[cell.nach], content))) more.push(Object.assign({}, fixed, { [cell.nach]: content }));
            }
            if (filled) rows.push(row, ...more);
          }
          const [area, list] = host.movedIdentifier([s.sektorId, s.feldId].join('.')).split('.');
          toList(area, list, rows, answersOf(s.zeilen.flat().map((cell) => cell.von).filter(Boolean)));
        },
        /* One contact with telephone and e-mail: two fields, split by the rule of the core that the upgrade of a depot uses too (U2-ADR-104). */
        'telefon-email': (s) => {
          if (!has(answers, s.von)) return;
          used.add(s.von);
          const contact = host.splitContact(value(answers[s.von]));
          for (const [part, target] of Object.entries(s.teile)) {
            const text = own(contact, part);
            if (!text) continue;
            if (targetExists(s.sektorId, target.feldId)) felder.push({ sektorId: s.sektorId, feldId: target.feldId, wert: text });
            else toNote(s.sektorId, target.feldId, line(target.alt, text));
          }
        },
      };
      /* A kind of step that this file does not know takes nothing: its answers stand in the note. */
      for (const s of stepTable) { const step = own(steps, s.art); if (step) step(s); }

      for (const key of Object.keys(answers)) {
        if (used.has(key) || ignoredKeys.includes(key) || /^tpl_/.test(key) || /^__/.test(key)) continue;
        const text = value(answers[key]);
        if (text !== '') unknown(line(key, text));
      }

      /* The own note of the person, then what found no place, then the profiles that need their own depot. */
      const profiles = parsed.weitereProfile && parsed.weitereProfile.length
        ? [host.moreProfilesText()].concat(parsed.weitereProfile.map((x) => ['• ', x.name || [host.profileText(), x.id].join(' ')].join(''))).join('\n') : '';
      const collected = unplaced.length ? [host.unplacedText()].concat(unplaced).join('\n') : '';
      const whole = [value(answers[note.von]), collected, profiles].filter(Boolean).join('\n\n');
      if (whole) felder.push(Object.assign(noteSensitive ? { traegtSensibles: true } : {}, { sektorId: note.sektorId, feldId: note.feldId,
        wert: host.valueFromText(host.fieldDefinition(note.sektorId, note.feldId), whole) }));
      return { felder, listen };
    }

    return Object.freeze({ read, plan, instrumentRows, value, listEntry, hasMark, recognisedKeys, ignoredKeys });
  }

  return Object.freeze({ connect });
}
