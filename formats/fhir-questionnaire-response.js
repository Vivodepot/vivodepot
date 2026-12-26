/* Answers to the questions of the depot as QuestionnaireResponse (HL7 FHIR R4 4.0.1, https://hl7.org/fhir/R4/questionnaireresponse.html). The file is only
   read: { answers: [{ id, text, answer }], date }. Which question of the depot an answer belongs to, the kernel decides. How the identifier of a
   question begins stands in the format module (row `question-sheet`, own.questionPrefix), the same as in the sheet that goes out.
   Probe: tests/einlesen-questionnaire-antwort.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: HL7 FHIR R4 (4.0.1), QuestionnaireResponse */
function format_fhir_questionnaire_response(kernel) {
  'use strict';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const list = (value) => (Array.isArray(value) ? value : []);
  const isObject = (value) => !!value && typeof value === 'object';

  /* All levels count, the questions stand in a group. Only a valueString counts (R4: the answer to an item of type text). Older sheets (until
     2026-11-30) carry the running number instead of the id; such an answer brings the text of its question instead (`id` is null). */
  function read(content) {
    const file = kernel.parseJson(content), answers = [];
    const prefix = ((kernel.settings('question-sheet') || {}).own || {}).questionPrefix;
    const walk = (items) => {
      for (const item of list(items)) {
        if (!isObject(item)) continue;
        const link = typeof item.linkId === 'string' ? item.linkId : '';
        const key = link.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase() ? link.slice(prefix.length) : '';
        const given = list(item.answer).find((a) => a && typeof a.valueString === 'string' && a.valueString.trim());
        if (given && UUID.test(key)) answers.push({ id: key.toLowerCase(), text: '', answer: given.valueString.trim() });
        else if (given && /^\d+$/.test(key) && link.startsWith(prefix)) answers.push({ id: null, text: typeof item.text === 'string' ? item.text.trim() : '', answer: given.valueString.trim() });
        walk(item.item);
        list(item.answer).forEach((a) => a && walk(a.item));
      }
    };
    if (isObject(file) && file.resourceType === 'QuestionnaireResponse' && prefix) walk(file.item);
    return { answers, date: isObject(file) && typeof file.authored === 'string' ? file.authored.slice(0, 10) : '' };
  }

  return Object.freeze({
    mechanics: Object.freeze({ 'fhir-questionnaire-response.erkennen@1': Object.freeze({ detect: (content) => read(content).answers.length > 0 }) }),
    internal: Object.freeze({ 'question-answers.read': Object.freeze({ original: read }) }),
  });
}
