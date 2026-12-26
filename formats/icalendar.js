/* iCalendar (RFC 5545): writes all-day VEVENTs and reads them back.
   One pure function. It receives the frozen `kernel` object and returns tables of functions; it never sees the depot.
   Rules for these files: tools/lib/format-code.js. Checksum: formats/formats.json.

   Standard: RFC 5545 (iCalendar) */
function format_icalendar(kernel) {
  'use strict';
  const MAX_EVENTS = 1000;

  /* 'YYYY-MM-DD' to 'YYYYMMDD' (section 3.3.4); an empty string for anything else. */
  function dateValue(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[1] + m[2] + m[3] : '';
  }
  /* The creation time in UTC for DTSTAMP (section 3.3.5). */
  function timestamp() {
    return kernel.now().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }
  /* TEXT escaping (section 3.3.11) and its reverse. */
  function escapeText(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }
  function unescapeText(s) {
    return String(s).replace(/\\([nN,;\\])/g, (match, c) => ((c === 'n' || c === 'N') ? '\n' : c));
  }

  /* The one place that builds a calendar. `events`: [{ uid, day: 'YYYYMMDD', summary, description? }].
     PRODID names the product, the word for the calendar in the language of the product, and that language (section 3.7.3, ISO 9070), never a country. The UID carries the
     domain of the product (section 3.8.4.7). */
  function calendar(events) {
    const product = kernel.product(), named = [product.name, kernel.productText('icalendar', 'calendar')].filter(Boolean).map(escapeText).join('//');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0',
      'PRODID:-//' + named + '//' + String(product.language).toUpperCase(), 'CALSCALE:GREGORIAN'];
    const stamp = timestamp();
    for (const event of events) {
      lines.push('BEGIN:VEVENT', 'UID:' + escapeText(event.uid) + '@' + escapeText(product.domain), 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + event.day, 'SUMMARY:' + escapeText(event.summary));
      if (event.description) lines.push('DESCRIPTION:' + escapeText(event.description));
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  /* Export of the due dates of the depot. `dates` comes from the kernel: [{ id, date, title, displayDate }]. */
  function writeDueDates(dates) {
    return calendar(dates.map((d) => ({ uid: 'vivodepot-doc-' + d.id, day: dateValue(d.date), summary: d.title })));
  }
  function dueDatesForPdf(dates) {
    return dates.length ? [{ rows: dates.map((d) => ({ label: d.displayDate, value: d.title })) }] : [];
  }

  /* The writer `ical@1` for format modules: a single field or a list row with a date becomes one event. A value without a
     full date is reported in `context.unmapped`; no date is ever made up. */
  function write(value, context) {
    const values = (value && typeof value === 'object') ? value : {};
    const names = context.names || {};
    const format = String(context.format || 'format');
    const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? dateValue(v) : '');
    const events = [];
    for (const target of Object.keys(values)) {
      const name = String(kernel.ownValue(names, target) || target);
      if (Array.isArray(values[target])) {
        values[target].forEach((row, i) => {
          const start = day(row && row.dtstart);
          if (!start) { context.unmapped(target, 'ical-ohne-datum'); return; }
          const summary = (row.summary != null && String(row.summary).trim()) ? String(row.summary) : name;
          events.push({ uid: format + '-' + target + '-' + (i + 1), day: start, summary, description: row.description });
        });
      } else {
        const start = day(values[target]);
        if (!start) { context.unmapped(target, 'ical-ohne-datum'); continue; }
        events.push({ uid: format + '-' + target, day: start, summary: name });
      }
    }
    return calendar(events);
  }

  /* DTSTART as 'YYYY-MM-DD', or an empty string for a date that does not exist. A time of day is dropped. */
  function readStart(value) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T\d{6}Z?)?$/.exec(value.trim());
    if (!m) return '';
    const year = +m[1], month = +m[2], day = +m[3];
    if (year < 1 || month < 1 || month > 12 || day < 1) return '';
    if (day > new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate()) return '';
    return m[1] + '-' + m[2] + '-' + m[3];
  }

  /* The reader `ical@1`: the VEVENTs of a file as { termin: [{ dtstart, summary?, description?, uid? }] }, or null. Only fixed
     keys; the first property of a kind counts; components inside an event (VALARM) are skipped. */
  function read(text) {
    const unfolded = String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');
    const events = [];
    let current = null, depth = 0, startSeen = false;
    for (const line of unfolded.split('\n')) {
      if (events.length >= MAX_EVENTS) break;
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const name = line.slice(0, colon).split(';')[0].trim().toUpperCase();
      const value = line.slice(colon + 1);
      if (name === 'BEGIN') {
        if (current) depth++;
        else if (value.trim().toUpperCase() === 'VEVENT') { current = {}; depth = 0; startSeen = false; }
        continue;
      }
      if (name === 'END') {
        if (!current) continue;
        if (depth > 0) { depth--; continue; }
        if (value.trim().toUpperCase() === 'VEVENT') {
          if (current.dtstart) {
            const event = { dtstart: current.dtstart };
            for (const key of ['summary', 'description', 'uid']) if (current[key] !== undefined) event[key] = current[key];
            events.push(event);
          }
          current = null;
        }
        continue;
      }
      if (!current || depth > 0) continue;
      if (name === 'DTSTART') {
        if (startSeen) continue;
        startSeen = true;
        current.dtstart = readStart(value);
      } else if (name === 'SUMMARY' || name === 'DESCRIPTION' || name === 'UID') {
        const key = name.toLowerCase();
        if (current[key] === undefined) current[key] = unescapeText(value);
      }
    }
    return events.length ? { termin: events } : null;
  }

  return Object.freeze({
    mechanics: Object.freeze({
      'ics-vorsorge.toastLeerFn@1': Object.freeze({ input: 'dueDates', isEmpty: (dates) => dates.length === 0 }),
      'ics-vorsorge.baue@1': Object.freeze({ input: 'dueDates', write: writeDueDates }),
      'ics-vorsorge.pdf@1': Object.freeze({ input: 'dueDates', pdf: dueDatesForPdf }),
    }),
    readers: Object.freeze({
      'ical@1': Object.freeze({ read }),
    }),
    writers: Object.freeze({
      /* Each single field names `teil: 'datum'`; a list row names at least `dtstart`, a date field of that list. */
      'ical@1': Object.freeze({
        mime: 'text/calendar', extension: 'ics', write,
        channel: Object.freeze({
          prefix: 'ical', nameReason: 'zielname', part: 'datum', partReason: 'ohne-datum',
          row: Object.freeze(['dtstart', 'summary', 'description']),
          rowNeeds: Object.freeze({ key: 'dtstart', type: 'datum', reason: 'ohne-datum' }),
        }),
      }),
    }),
  });
}
