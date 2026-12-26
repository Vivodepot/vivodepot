/* reader-legacy.js: how the reader understands files of earlier versions (U2-ADR-146, addendum 2026-12-23).

   Eigenes Format: depot of earlier schema versions

   The app upgrades a depot when it opens it. The reader gets the file as it is, often years old, and must show the same details. These steps mirror the
   upgrade steps of the app before the identifiers were renamed, so they work on the identifiers those files carry. They change only the decrypted copy
   in memory, never the file, and they are repeatable: a file that is already in the new form stays as it is. A step never invents an entry: without
   an earlier value there is no new row.

   The build puts this file into the reader (tools/lib/source-files.js). It gets everything as an argument and reaches no name of the reader.
   Every name of an area, a list or a field comes from a module; this file knows only the steps. Where the app has the same stage, the names come from
   the same module, altbestand-stufen; lese-altbestand holds only what the app does not have (fixed row ids, which parts are references, the view of rows).
   `tables`: { entries: the result of namesFrom, documentTypes84, documentTypes86: earlier to present document types }.

   namesFrom(app, reader, documentTypes86)  the names of the steps from the two modules; null when a table is missing

   complete(entries)               true when the module names everything the steps need; otherwise the reader leaves the file as it is
   beforeRename(depot, tables)     the steps on the earlier identifiers
   documentTypes(depot, tables)    the earlier document types, after the renaming

   `tables.aside` gets every entry that a step finds no place for: an entry that differs from the one already there, or one in a form the step does not
   know. The app puts these into the note of the person. The reader writes nothing; it says that something is there (`note` names the place). */
function source_reader_legacy() {
  'use strict';

  const isObject = (x) => !!x && typeof x === 'object';
  const own = (table, key) => (isObject(table) && Object.keys(table).includes(key) ? table[key] : undefined);
  const filledText = (x) => typeof x === 'string' && x !== '';
  const blank = (x) => (Array.isArray(x) ? x.every(blank) : isObject(x) ? Object.values(x).every(blank) : x == null || String(x).trim() === '');
  /* An entry as one text. The signs between its parts come from the module (`note`). */
  const plainText = (x, note) => {
    const signs = note || {};
    const joined = (values, sign) => values.map((v) => plainText(v, note)).filter(Boolean).join(sign);
    return Array.isArray(x) ? joined(x, signs.entries) : isObject(x) ? joined(Object.values(x), signs.parts) : String(x == null ? '' : x).trim();
  };
  const same = (a, b) => {
    if (!isObject(a) || !isObject(b)) return !isObject(a) && !isObject(b) && String(a == null ? '' : a).trim() === String(b == null ? '' : b).trim();
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => same(a[key], own(b, key)));
  };
  /* A list, or an empty one. What stands in the place of the list in another form is reported. */
  function listAt(area, listId, aside) {
    if (Array.isArray(area[listId])) return area[listId];
    aside(area[listId]);
    return [];
  }

  /* What each group of entries must name. One missing name and the reader leaves the whole file as it is, never half converted. */
  const NEEDED = Object.freeze({
    provision: ['area', 'list', 'type', 'formerList', 'person', 'heirs', 'typeField', 'registerNumber', 'gate'],
    dependants: ['area', 'list', 'text', 'textAs', 'textRowId'],
    replacedField: ['area', 'from', 'to'],
    movedFields: ['from', 'to'],
    presentRows: ['list', 'type'],
  });
  /* The names of the steps that came later, read directly. */
  function laterNames({ provision, note, choice, oneNumber }) {
    return [provision.certifier, provision.certifierAs, note.area, note.field, note.differing, note.entries, note.parts, note.remarks, choice.from,
      oneNumber.area, oneNumber.field, oneNumber.toArea, oneNumber.toField];
  }
  function complete(entries) {
    return isObject(entries) && Array.isArray(entries.slotListen) && Array.isArray(entries.instrumente) && !!entries.kiZeile && filledText(entries.yes)
      && Object.keys(NEEDED).every((group) => isObject(entries[group]) && own(NEEDED, group).every((name) => filledText(entries[group][name])))
      && [entries.note, entries.choice, entries.oneNumber].every(isObject) && laterNames(entries).every(filledText)
      && Array.isArray(entries.provision.flatRows) && isObject(entries.dependants.renamed) && isObject(entries.choice.to) && Array.isArray(entries.movedFields.fields);
  }

  /* The names of the steps, read from the stages of the app (`app`, module altbestand-stufen) and from what only the reader has (`reader`). */
  function namesFrom(app, reader, documentTypes86) {
    if (!isObject(app) || !isObject(reader) || !isObject(app.stufen)) return null;
    const flat = app.listeAusFeldern;
    const instrument = app.instrument;
    const prefixed = app.kiVerfuegung;
    const moved = app.bereichUmzug;
    const steps = (stage, kind) => (Array.isArray(app.stufen[stage]) ? app.stufen[stage] : []).filter((s) => isObject(s) && s.step === kind);
    const [heirs] = steps('31', 'referenceToList');
    const [children] = steps('42', 'renameRowParts');
    const [replaced] = steps('44', 'moveToEmptyField');
    const [merged] = steps('63', 'mergeSameNumber');
    const choice = app.auswahlZuFeldern;
    const numbered = steps('34', 'referencesToRows').map((s) => ({ sektor: s.area, liste: s.list, zeilen: s.fields.map((former) => ({ [s.as]: former })) }));
    const single = steps('35', 'fieldsToRows').map((s) => ({ sektor: s.area, liste: s.list, zeilen: s.rows }));
    const texts = steps('37', 'textsToRow').map((s) => ({ sektor: s.area, liste: s.list, zeilen: [s.fields] }));
    if (![flat, instrument, prefixed, moved, heirs, children, replaced, merged, choice, reader.refFelder, reader.kiZeile, reader.provision, reader.dependants, reader.note].every(isObject)) return null;
    if (![numbered, single, texts].every((lists) => lists.length) || !isObject(flat.zusatz)) return null;
    const place = (rule) => rule.sektor + '/' + rule.liste;
    return {
      slotListen: [...numbered, ...single, ...texts].sort((a, b) => (place(a) < place(b) ? -1 : 1))
        .map((rule) => (own(reader.refFelder, rule.liste) ? Object.assign(rule, { refFelder: own(reader.refFelder, rule.liste) }) : rule)),
      kiZeile: { von: prefixed.von, praefix: reader.kiZeile.praefix, nach: prefixed.nach, liste: prefixed.liste, typ: prefixed.typ, id: reader.kiZeile.id, remark: prefixed.notizFeld },
      instrumente: reader.instrumente,
      provision: {
        area: instrument.sektorId, list: instrument.liste, typeField: instrument.typFeld, type: own(documentTypes86, instrument.typ),
        formerList: flat.liste, person: flat.refFeld, heirs: heirs.field, registerNumber: reader.provision.registerNumber, gate: reader.provision.gate,
        certifier: reader.provision.certifier, certifierAs: reader.provision.certifierAs,
        flatRows: [{ kinds: flat.artFeld, kindAs: flat.artAls, fields: flat.felder }, { fixed: { [flat.artAls]: flat.zusatz.art }, fields: flat.zusatz.felder }],
      },
      dependants: {
        area: children.area, list: children.list, renamed: Object.fromEntries(children.parts), text: children.text, textAs: children.as,
        textRowId: reader.dependants.textRowId,
      },
      replacedField: { area: replaced.area, from: replaced.from, to: replaced.to },
      movedFields: { from: moved.von, to: moved.nach, fields: moved.felder },
      presentRows: { list: instrument.listeNeu, type: instrument.typFeldNeu },
      choice: { from: choice.feld, to: choice.felder },
      oneNumber: { area: merged.area, field: merged.field, toArea: merged.toArea, toField: merged.toField },
      yes: reader.yes, note: reader.note,
    };
  }

  /* A single person reference becomes a list (U2-ADR-065, steps 29 to 31). */
  function referenceList(value, aside) {
    const one = isObject(value) ? value : { ref: '', override: plainText(value) };
    const filled = isObject(one) && (filledText(one.ref) || (typeof one.override === 'string' && one.override.trim() !== ''));
    if (!filled) aside(value);
    return filled ? [one] : [];
  }
  function referencesToLists(area, entries, aside) {
    const { heirs, person, formerList } = entries.provision;
    if (area[heirs] != null && !Array.isArray(area[heirs])) area[heirs] = referenceList(area[heirs], aside);
    if (!Array.isArray(area[formerList])) return;
    for (const row of area[formerList]) {
      if (row && row[person] != null && !Array.isArray(row[person])) row[person] = referenceList(row[person], aside);
    }
  }

  /* Step 38 to 39 (U2-ADR-089): a list of one kind of document became part of the shared list. */
  function formerListToShared(area, entries, aside) {
    const rule = entries.provision;
    if (blank(area[rule.formerList])) return;
    const former = listAt(area, rule.formerList, aside);
    const list = former.length ? listAt(area, rule.list, aside) : [];
    for (const row of former) {
      if (isObject(row)) list.push(Object.assign({}, row, { [rule.typeField]: rule.type }));
      else aside(row);
    }
    if (list.length) area[rule.list] = list;
    delete area[rule.formerList];
  }

  /* Step 28 to 29 (U2-ADR-064): flat fields become rows. A rule names the earlier field of each part and, in `kinds`, the field with one or more kinds,
     one row each; `fixed` is a part every row of the rule carries. */
  function flatFieldsToRows(area, entries, aside) {
    const rules = entries.provision.flatRows;
    const former = rules.flatMap((rule) => Object.values(rule.fields).concat(rule.kinds ? [rule.kinds] : []));
    if (!former.some((fieldId) => area[fieldId] != null)) return;
    const listId = entries.provision.formerList;
    const list = listAt(area, listId, aside);
    for (const rule of rules) {
      const given = Object.entries(rule.fields).filter(([, fieldId]) => area[fieldId] != null);
      const value = rule.kinds ? area[rule.kinds] : null;
      const kinds = Array.isArray(value) ? value : [plainText(value, entries.note)].filter(Boolean);
      const row = (kind) => {
        const made = Object.assign({}, rule.fixed);
        if (kind) made[rule.kindAs] = kind;
        for (const [part, fieldId] of given) made[part] = area[fieldId];
        return made;
      };
      if (kinds.length) for (const kind of kinds) list.push(row(kind));
      else if (given.length) list.push(row(''));
    }
    if (list.length) area[listId] = list;
    for (const fieldId of former) delete area[fieldId];
  }

  /* Steps 33 to 37: numbered single fields became lists. The module names the fields; a list that exists wins over them. */
  function slotFilled(value) {
    if (typeof value === 'string') return value.trim() !== '';
    return isObject(value) && (filledText(value.ref) || (value.override != null && String(value.override).trim() !== ''));
  }
  function slotsToLists(areas, entries, aside) {
    for (const rule of entries.slotListen) {
      const area = areas[rule.sektor];
      if (!isObject(area)) continue;
      if (Array.isArray(area[rule.liste])) {
        for (const fields of rule.zeilen) for (const former of Object.values(fields)) aside(area[former]);
      } else {
        const rows = [];
        if (rule.zeilen.some((fields) => Object.values(fields).some((former) => !blank(area[former])))) listAt(area, rule.liste, aside);
        for (const fields of rule.zeilen) {
          const row = {};
          for (const [part, former] of Object.entries(fields)) {
            const value = area[former];
            if (!slotFilled(value)) { aside(value); continue; }
            row[part] = (rule.refFelder || []).includes(part) && typeof value === 'string' ? { ref: '', override: value } : value;
          }
          if (Object.keys(row).length) rows.push(Object.assign({ id: 'fold-' + rule.liste + '-' + rows.length }, row));
        }
        if (rows.length) area[rule.liste] = rows;
      }
      for (const fields of rule.zeilen) for (const former of Object.values(fields)) delete area[former];
    }
  }

  /* Step 39 to 40 (U2-ADR-096): fields with one prefix moved into one row of another area. A filled field of that row wins. */
  function prefixedFieldsToRow(areas, entries, tables) {
    const rule = entries.kiZeile;
    const from = areas[rule.von];
    if (!isObject(from)) return;
    const ids = Object.keys(from).filter((fieldId) => fieldId.indexOf(rule.praefix) === 0);
    if (!ids.length) return;
    if (!isObject(areas[rule.nach])) areas[rule.nach] = {};
    const to = areas[rule.nach];
    const list = listAt(to, rule.liste, tables.aside);
    const typeField = entries.provision.typeField;
    let row = list.find((r) => r && r[typeField] === rule.typ);
    if (!row) { row = { id: rule.id, [typeField]: rule.typ }; list.push(row); }
    const differing = [];
    for (const fieldId of ids) {
      const former = from[fieldId], persons = [].concat(former).some(isObject);
      if (row[fieldId] === undefined || (persons && blank(row[fieldId]))) row[fieldId] = former;
      else if (!same(row[fieldId], former)) { if (persons) tables.aside(former); else if (!blank(former)) differing.push(tables.fill(entries.note.differing, { label: tables.label(fieldId), text: plainText(former, entries.note) })); }
      delete from[fieldId];
    }
    /* As in the app: the row stays as it is, and a different earlier text stands in its remark. */
    if (differing.length) row[rule.remark] = [plainText(row[rule.remark], entries.note)].concat(differing).filter(Boolean).join(entries.note.remarks);
    to[rule.liste] = list;
  }

  /* Steps 41 to 42, 43 to 44 and 49 to 50. The row made from free text gets a fixed id: the reader never writes the file. */
  function structureSteps(depot, areas, entries, aside) {
    const rule = entries.dependants;
    const people = areas[rule.area];
    if (isObject(people)) {
      const list = blank(people[rule.list]) && blank(people[rule.text]) ? [] : listAt(people, rule.list, aside);
      for (const row of list) {
        if (!isObject(row)) continue;
        for (const [former, present] of Object.entries(rule.renamed)) {
          if (row[former] !== undefined && row[present] === undefined) { row[present] = row[former]; delete row[former]; }
          else if (row[former] !== undefined && !same(row[former], row[present])) aside(row[former]);
        }
      }
      if (typeof people[rule.text] === 'string') {
        const text = people[rule.text].trim();
        if (text) list.push({ id: rule.textRowId, [rule.textAs]: text });
        delete people[rule.text];
      } else aside(people[rule.text]);
      if (list.length) people[rule.list] = list;
    }
    for (const managed of (Array.isArray(depot.verwalteteDepots) ? depot.verwalteteDepots : [])) {
      if (isObject(managed) && managed.kindRegisterId !== undefined && managed.vertreteneRegisterId === undefined) {
        managed.vertreteneRegisterId = managed.kindRegisterId;
        delete managed.kindRegisterId;
      }
    }
    const { from, to } = entries.replacedField;
    const holder = areas[entries.replacedField.area];
    if (isObject(holder) && holder[from] != null) {
      const present = holder[to];
      if (present == null || present === '' || (typeof present === 'object' && !present.ref && !present.override)) {
        aside(isObject(present) ? plainText(present) : present);
        holder[to] = holder[from];
        delete holder[from];
      } else if (!same(present, holder[from])) aside(holder[from]);
    }
    const moved = entries.movedFields;
    const source = areas[moved.from];
    if (isObject(source)) {
      if (!isObject(areas[moved.to])) areas[moved.to] = {};
      for (const fieldId of moved.fields) {
        if (!Object.keys(source).includes(fieldId)) continue;
        const present = areas[moved.to][fieldId];
        /* As in the app: an entry at the target stays. */
        if (present == null || String(present).trim() === '') areas[moved.to][fieldId] = source[fieldId];
        else if (!same(present, source[fieldId])) aside(source[fieldId]);
        delete source[fieldId];
      }
    }
  }

  /* Only a yes or a detail makes a row, as in the app (step 52). The app puts another answer into the note of the person and marks the note as sensitive.
     The reader withholds a sensitive note as a whole and would withhold the own words of the person with it. So it leaves the note and reports the answer. */
  function gateYes(area, gate, yes, aside) {
    const answer = typeof area[gate] === 'string' ? area[gate].trim() : area[gate];
    if (answer !== yes) aside(answer);
    return answer === yes;
  }
  function gatedFieldsToRows(area, entries, aside, kindOf) {
    const typeField = entries.provision.typeField;
    const listId = entries.provision.list;
    const list = Array.isArray(area[listId]) ? area[listId] : [];
    let changed = false;
    for (const rule of entries.instrumente) {
      const yes = gateYes(area, rule.gate, entries.yes, aside);
      const row = { [typeField]: rule.typ };
      for (const [part, former] of Object.entries(rule.felder)) if (area[former] != null && area[former] !== '') row[part] = area[former];
      if (!yes && Object.keys(row).length === 1) continue;
      /* Here the reader shows a second row. If a row of the same kind says something else, the app has put the difference into the note: it is reported too. */
      const present = list.filter((r) => isObject(r) && kindOf(r[typeField]) === rule.typ);
      const fits = (r, empty) => Object.keys(row).every((part) => part === typeField || (empty && blank(r[part])) || same(r[part], row[part]));
      if (present.length && !present.some((r) => fits(r, present.length === 1))) aside(row);
      list.push(row);
      changed = true;
    }
    if (changed) { listAt(area, listId, aside); area[listId] = list; }
    for (const rule of entries.instrumente) for (const fieldId of [rule.gate].concat(Object.values(rule.felder))) delete area[fieldId];
  }
  /* The register number and the certifying body belong to the rows of one kind: an empty part takes them, a different one stays and is reported. */
  function registerNumberAndGate(area, entries, aside, kindOf) {
    const { typeField, type, registerNumber, gate, certifier, certifierAs } = entries.provision;
    const listId = entries.provision.list;
    const parts = [[registerNumber, registerNumber], [certifier, certifierAs]].filter(([former]) => !blank(area[former]));
    const yes = gateYes(area, gate, entries.yes, aside);
    if (parts.length || yes) {
      const list = listAt(area, listId, aside);
      const rows = list.filter((r) => isObject(r) && kindOf(r[typeField]) === type);
      if (!rows.length) { const row = { [typeField]: type }; list.push(row); rows.push(row); }
      for (const [former, present] of parts) {
        if (rows.length === 1 && blank(rows[0][present])) rows[0][present] = area[former];   /* with several rows nobody knows which one is meant */
        if (!rows.some((row) => same(row[present], area[former]))) aside(area[former]);
        delete area[former];
      }
      area[listId] = list;
    }
    delete area[gate];
  }

  /* Step 52 to 53: a choice of several in the rows of one kind became one field each. An answer already given stays. */
  function choiceToFields(area, entries, aside, kindOf) {
    const { list, typeField, type } = entries.provision;
    for (const row of (Array.isArray(area[list]) ? area[list] : [])) {
      if (!isObject(row) || kindOf(row[typeField]) !== type || row[entries.choice.from] === undefined) continue;
      const chosen = row[entries.choice.from];
      for (const value of [].concat(chosen)) {
        const field = Array.isArray(chosen) && typeof value === 'string' ? own(entries.choice.to, value) : undefined;
        if (field && (blank(row[field]) || row[field] === entries.yes)) row[field] = entries.yes;
        else aside(value);
      }
      delete row[entries.choice.from];
    }
  }

  /* Step 62 to 63: two fields for the same number became one. The target wins, a different number is reported. */
  function numbersToOne(areas, entries, aside) {
    const { area, field, toArea, toField } = entries.oneNumber;
    const from = areas[area];
    if (!isObject(from) || blank(from[field])) return;
    if (!isObject(areas[toArea])) areas[toArea] = {};
    const to = areas[toArea], digits = (x) => plainText(x).replace(/\s+/g, '').toUpperCase();
    if (blank(to[toField])) to[toField] = from[field];
    else if (digits(to[toField]) !== digits(from[field])) aside(from[field]);
    delete from[field];
  }

  function beforeRename(depot, tables) {
    const entries = tables.entries;
    const aside = (value) => { if (tables.aside && !blank(value)) tables.aside(value); };
    const kindOf = (kind) => own(tables.documentTypes86, kind) || kind;   /* a row can still carry the earlier code of its kind */
    const areas = depot && depot.sektoren;
    if (!isObject(areas)) return depot;
    /* Steps on other areas come first: a file without the area of provision still has accounts, doctors and vehicles to show. */
    slotsToLists(areas, entries, aside);
    prefixedFieldsToRow(areas, entries, { aside, label: tables.label || ((part) => part), fill: tables.fill });
    const provision = areas[entries.provision.area];
    if (isObject(provision)) {
      /* The order is fixed: flat fields to rows, then single references to lists, then into the shared list. */
      flatFieldsToRows(provision, entries, aside);
      referencesToLists(provision, entries, aside);
      formerListToShared(provision, entries, aside);
    }
    structureSteps(depot, areas, entries, aside);
    if (isObject(provision)) {
      gatedFieldsToRows(provision, entries, aside, kindOf);
      registerNumberAndGate(provision, entries, aside, kindOf);
      choiceToFields(provision, entries, aside, kindOf);
    }
    numbersToOne(areas, entries, aside);
    return depot;
  }

  /* Steps 84 and 86: the document types got new codes; from step 86 on also the rows of the shared list, under its present name. */
  function documentTypes(depot, tables) {
    if (!isObject(depot) || typeof depot.schemaVersion !== 'number') return depot;
    const documents = Array.isArray(depot.dokumente) ? depot.dokumente : [];
    const { list, type } = tables.entries.presentRows;
    const replace = (row, key, table) => { const present = row && own(table, row[key]); if (present) row[key] = present; };
    if (depot.schemaVersion < 84) for (const row of documents) replace(row, 'typ', tables.documentTypes84);
    if (depot.schemaVersion < 86) {
      for (const row of documents) replace(row, 'typ', tables.documentTypes86);
      for (const area of Object.values(depot.sektoren || {})) {
        if (area && Array.isArray(area[list])) for (const row of area[list]) replace(row, type, tables.documentTypes86);
      }
    }
    return depot;
  }

  return Object.freeze({ namesFrom, complete, beforeRename, documentTypes });
}
