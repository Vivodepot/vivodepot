'use strict';
/* A text as it stands in the PDF: UTF-16 in hexadecimal notation, as _pdfTextString writes it (name and description of an attachment). */
function pdfText(text) { return '<FEFF' + Buffer.from(String(text), 'utf16le').swap16().toString('hex').toUpperCase() + '>'; }
function pdfTextLesen(hex) { return Buffer.from(String(hex).replace(/^<FEFF|>$/g, ''), 'hex').swap16().toString('utf16le'); }
module.exports = { pdfText, pdfTextLesen };
