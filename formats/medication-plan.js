/* The German medication plan (Bundeseinheitlicher Medikationsplan 2.8, annex 3 to the agreement under section 31a SGB V). The code on the
   printed plan is XML without a prolog. The reader takes only what the specification allows: elements and attributes, no text between
   elements, no DOCTYPE, the five standard entities and character references. Anything else is refused with a reason, never guessed.
   Which elements and attributes a plan has and where they go is said by the format module (`settings`); the words for its codes come from the
   language module (`settings.words`). What the import does not take stands in `notImported`.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: Bundeseinheitlicher Medikationsplan 2.8 */
function format_medication_plan(kernel) {
  'use strict';
  const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });
  const fail = (reason) => { throw new Error('scan:' + reason); };
  const line = (s) => String(s || '').replace(/~/g, ' ').replace(/\s+/g, ' ').trim();

  function attributeValue(raw) {
    return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, n) => {
      if (n[0] === '#') {
        const point = n[1] === 'x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10);
        if (!(point > 0 && point <= 0x10FFFF)) fail('entity');
        return String.fromCodePoint(point);
      }
      const known = kernel.ownValue(ENTITIES, n);
      if (known === undefined) fail('entity');
      return known;
    });
  }
  /* The XML as a tree of { name, attributes, children }. */
  function tree(xml) {
    const pattern = /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z][A-Za-z0-9]*\s*=\s*"[^"<]*")*)\s*(\/?)>|<\?[^>]*\?>|<!--[\s\S]*?-->|<!|<|[^<]+/g;
    const attributePattern = /([A-Za-z][A-Za-z0-9]*)\s*=\s*"([^"<]*)"/g;
    const root = { name: '', attributes: {}, children: [] };
    const stack = [root];
    let m;
    while ((m = pattern.exec(xml)) !== null) {
      const whole = m[0];
      if (whole === '<!') fail('doctype');
      if (whole === '<') fail('incomplete');
      if (whole.startsWith('<?') || whole.startsWith('<!')) continue;   /* after the test above every other <!… is a comment */
      if (!m[2]) {
        if (whole.trim()) fail('text');
        continue;
      }
      if (m[1]) {
        const open = stack.pop();
        if (!open || open.name !== m[2] || stack.length === 0) fail('incomplete');
        continue;
      }
      const attributes = {};
      let a;
      attributePattern.lastIndex = 0;
      while ((a = attributePattern.exec(m[3] || '')) !== null) attributes[a[1]] = attributeValue(a[2]);
      const node = { name: m[2], attributes, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!m[4]) stack.push(node);
    }
    if (stack.length !== 1) fail('incomplete');
    return root.children;
  }

  /* The dose as the plan gives it: a text, else the times of day; `d` is the description in the module. */
  function dose(at, d) {
    if (typeof at[d.text] === 'string' && at[d.text].trim()) return at[d.text].trim();
    if (!d.zeiten) return '';
    const given = (k) => typeof at[k] === 'string' && at[k] !== '';
    return d.zeiten.some(given) ? d.zeiten.map((k) => (given(k) ? at[k] : '0')).join('-') : '';
  }
  /* A table of the plan from the language module ("code=word|code=word"): the word for a code, else ''. */
  function wordOf(table, code) {
    const pair = String(table || '').split('|').find((one) => one.startsWith(code + '='));
    return pair ? pair.slice(String(code).length + 1).trim() : '';
  }
  /* A code without a word: the sentence of the language module, then the code as it stands. */
  function unknownCode(sentence, shown, code) { return [String(sentence || '').replace('{code}', () => shown), code].filter(Boolean); }
  /* The ways to write a unit, a day and a heading; the first one counts, the others are how an earlier import may have written it.
     "10-0-10-0 du=6" can be seen as incomplete, "10-0-10-0" can not. */
  function unitsOf(at, d, words) {
    if (line(at[d.einheitText])) return [line(at[d.einheitText])];
    if (!d.einheit || at[d.einheit] === undefined) return [''];
    const code = line(at[d.einheit]);
    return [wordOf(words.unit, code)].filter(Boolean).concat(unknownCode(words.unitUnknown, code, d.einheit + '=' + code));
  }
  /* The day of a weekly dose, 1 = Monday to 7 = Sunday, in the language of the surface; 1 January 2024 was a Monday. Any other value stays in front
     of the dose, so that it never reads as a daily one. */
  function daysOf(at, d, words) {
    const raw = d.wochentag ? at[d.wochentag] : undefined;
    if (raw === undefined) return [''];
    if (/^[1-7]$/.test(raw)) return [new Date(Date.UTC(2024, 0, Number(raw))).toLocaleDateString(kernel.languages()[0], { weekday: 'long', timeZone: 'UTC' })];
    const code = d.wochentag + '=' + line(raw);
    return unknownCode(words.unknown, code, code);
  }
  function headingsOf(section, settings) {
    const A = settings.abschnitt, at = section.attributes, title = line(at[A.titel]);
    if (title) return [title];
    if (!A.code || !at[A.code]) return [];
    const code = A.code + '=' + line(at[A.code]);
    return [wordOf(settings.words.section, at[A.code])].filter(Boolean).concat(unknownCode(settings.words.unknown, code, code));
  }
  /* The dose as the plan prints it: heading, day, times or text, unit, form in words. It is stored, so its signs are the same in every language. */
  function doseSentence(at, d, heading, unit, day) {
    const amount = kernel.listedAsData([[day, line(dose(at, d)), unit].filter(Boolean).join(' '), line(at[d.formText])].filter(Boolean));
    return heading && amount ? kernel.labelledAsData(heading, amount) : heading || amount;
  }
  /* How an earlier import wrote the same dose: only the times, then with the day, and every way to write unit and heading. Without times the dose
     stayed empty; that is an earlier way too. */
  function earlierDoses(at, d, headings, words, now) {
    const plain = line(dose(at, d)), all = [plain];
    for (const day of daysOf(at, d, words)) {
      if (plain && day) all.push(day + ' ' + plain);
      for (const heading of headings.length ? headings : ['']) for (const unit of unitsOf(at, d, words)) all.push(doseSentence(at, d, heading, unit, day));
    }
    return all.filter((one, i) => (one || one === plain) && one !== now && all.indexOf(one) === i);
  }
  /* The strength next to a trade name that does not say it; without a trade name it stands in the name. */
  function strengthBeside(name, substances) {
    const flat = (s) => s.toLowerCase().replace(/\s+/g, ''), strengths = substances.map((s) => s.strength);
    if (!name || !strengths.length || strengths.some((s) => !s) || strengths.every((s) => flat(name).includes(flat(s)))) return '';
    return strengths.join(' / ');
  }
  /* The first of several attributes that has a value: a code first, then its free text. */
  function firstValue(at, names) { for (const n of names || []) { const v = line(at[n]); if (v) return v; } return ''; }

  /* One entry: `text` as the person reads it, `fields` and `parts` under the names that the module gives (every entry has all fields, also the
     empty ones), `earlier` the text and the fields as an earlier import wrote them. */
  function entryOf(node, kind, settings, headings) {
    const at = node.attributes, nr = kind.nummer, w = kind.wirkstoff, d = kind.dosis;
    const fields = {};
    for (const one of Object.values(settings.eintraege)) {
      for (const key of Object.keys(one.felder).concat([one.nummer, one.dosis].filter(Boolean).map((x) => x.feld), (one.wirkstoff && one.wirkstoff.neben) || [])) fields[key] = '';
    }
    for (const key of Object.keys(kind.felder)) fields[key] = firstValue(at, kind.felder[key]);
    if (nr) { const raw = at[nr.attribut] || ''; fields[nr.feld] = new RegExp(nr.muster).test(raw) ? raw.padStart(nr.stellen, '0') : ''; }
    if (d) fields[d.feld] = doseSentence(at, d, headings[0] || '', unitsOf(at, d, settings.words)[0], daysOf(at, d, settings.words)[0]);
    const substances = w ? node.children.filter((k) => k.name === w.element).map((k) => ({ name: line(k.attributes[w.name]), strength: line(k.attributes[w.staerke]) })) : [];
    if (w && w.neben) fields[w.neben] = strengthBeside(fields.name, substances);
    fields.name = fields.name || substances.map((s) => [s.name, s.strength].filter(Boolean).join(' ')).filter(Boolean).join(settings.partSeparator)
      || (nr && fields[nr.feld] ? settings.nummerName + ' ' + fields[nr.feld] : '');
    const textOf = (f) => [f.name].concat(settings.text.map((key) => f[key])).filter(Boolean).join(settings.textSeparator);
    const earlier = (d ? earlierDoses(at, d, headings, settings.words, fields[d.feld]) : []).map((one) => { const f = { ...fields, [d.feld]: one }; return { text: textOf(f), fields: f }; });
    return { text: textOf(fields), fields, earlier, parts: w ? { [w.liste]: substances.map((s) => ({ [w.namePart]: s.name, [w.strengthPart]: s.strength })) } : {} };
  }

  /* What the plan says and the import does not take, in the order of the plan: details about the person, lines of free text, everything unknown. */
  function notTaken(plan, settings) {
    const said = [], S = settings.abschnitt, writing = settings.freitext || {}, O = settings.angabenPerson || {}, kindOf = (node) => kernel.ownValue(settings.eintraege, node.name);
    const say = (whose, what) => { if (what) said.push(whose ? kernel.labelled(whose, what) : what); };
    const attribute = (at, n) => n + '=' + line(at[n]);
    /* The name of a medicine, to say whose detail it is. */
    const ownerOf = (node, kind) => {
      if (!kind || !kind.wirkstoff) return '';
      const w = kind.wirkstoff, nr = kind.nummer, raw = nr ? node.attributes[nr.attribut] || '' : '';
      return firstValue(node.attributes, kind.felder.name) || node.children.filter((k) => k.name === w.element).map((k) => line(k.attributes[w.name])).filter(Boolean).join(' + ')
        || (nr && new RegExp(nr.muster).test(raw) ? settings.nummerName + ' ' + raw.padStart(nr.stellen, '0') : '');
    };
    const walk = (node, whose) => {
      const at = node.attributes, kind = kindOf(node), owner = ownerOf(node, kind), section = node.name === S.element;
      const mine = section ? headingsOf(node, settings)[0] || '' : owner || whose;
      if (node.name === O.element) {
        for (const one of O.angaben) {
          const value = line(at[one.attribut]);
          if (one.trenner) for (const part of String(at[one.attribut] || '').split(one.trenner)) say('', line(part));
          else if (one.ja) { if (at[one.attribut]) say('', (value === '1' && settings.words[one.ja]) || attribute(at, one.attribut)); }
          else if (value) say('', one.einheit ? value + ' ' + one.einheit : value);
        }
      }
      if (section && S.code && at[S.code] && line(at[S.titel])) say('', attribute(at, S.code));
      if (section && !node.children.length) say('', mine);
      if (node.name === writing.element) say(whose, line(at[writing.text]));
      if (kind && kind.dosis && kind.wirkstoff) {
        const d = kind.dosis, nr = kind.nummer, f = kind.felder;
        /* A medicine without any readable detail becomes no entry; its codes stand here. */
        if (!owner && !dose(at, d) && !settings.text.some((key) => firstValue(at, f[key]))) {
          for (const n of [].concat(f.doseForm || [], f.unit || [])) if (n !== d.einheit && line(at[n])) say(whose, attribute(at, n));
        }
        /* Annex 3 does not allow two details for the same; if they come, the free text counts and the other stands here. */
        if (line(at[d.einheitText]) && at[d.einheit]) say(mine, attribute(at, d.einheit));
        if (line(at[d.text])) for (const n of d.zeiten) if (at[n]) say(mine, attribute(at, n));
        if (nr && at[nr.attribut] && !new RegExp(nr.muster).test(at[nr.attribut])) say(mine, attribute(at, nr.attribut));
      }
      const known = kernel.ownValue(settings.bekannt || {}, node.name) || {};
      for (const n of Object.keys(at)) if (!(known.attribute || []).includes(n)) say(mine, attribute(at, n));
      for (const child of node.children) {
        if (!(known.elemente || []).includes(child.name)) say(mine, child.name);
        walk(child, mine);
      }
    };
    walk(plan, '');
    return said.filter((one, i) => said.indexOf(one) === i);
  }

  function read(text, given) {
    const settings = { ...given, words: given.words || {} };
    const top = tree(text);
    const plan = top.length === 1 && top[0].name === settings.plan.element ? top[0] : null;
    if (!plan) fail('other-content');
    const at = plan.attributes, P = settings.patient, child = (name) => plan.children.find((k) => k.name === name);
    if (!at[settings.plan.version]) fail('version');
    const entries = [];
    for (const section of plan.children.filter((k) => k.name === settings.abschnitt.element)) {
      const headings = headingsOf(section, settings);
      for (const node of section.children) { const kind = kernel.ownValue(settings.eintraege, node.name); if (kind) entries.push(entryOf(node, kind, settings, headings)); }
    }
    if (!entries.length) fail('no-entries');
    const person = child(P.element), issuer = child(settings.aussteller.element);
    const page = parseInt(at[settings.plan.seite], 10), pages = parseInt(at[settings.plan.seiten], 10);
    return {
      version: at[settings.plan.version], id: at[settings.plan.instanz] || '', page: page > 0 ? page : 1, pages: pages > 0 ? pages : 1,
      person: person ? { name: [person.attributes[P.vorname], person.attributes[P.nachname]].filter(Boolean).join(' ') } : null,
      issuer: issuer ? line(issuer.attributes[settings.aussteller.name]) : '',
      entries, notImported: notTaken(plan, settings),
    };
  }
  /* The pages of one plan as one plan; only complete and with the same identifier. */
  function join(plans) {
    const first = plans[0];
    if (plans.some((one) => one.id !== first.id || one.pages !== first.pages)) return { failed: 'other-document' };
    const byPage = new Map(plans.map((one) => [one.page, one]));
    const numbers = [];
    for (let i = 1; i <= first.pages && i <= 1000; i++) numbers.push(i);
    const missing = numbers.filter((i) => !byPage.has(i));
    if (missing.length) return { failed: 'pages-missing', missing };
    const pages = numbers.map((i) => byPage.get(i));
    const open = [].concat(...pages.map((one) => one.notImported || []));
    return { plan: { ...first, page: 1, entries: [].concat(...pages.map((one) => one.entries)), notImported: open.filter((one, i) => open.indexOf(one) === i) } };
  }
  return Object.freeze({ scans: Object.freeze({ 'medication-plan@1': Object.freeze({ read, join }) }) });
}
