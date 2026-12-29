
/* Der Block-Anker: `feldId`, wo vorhanden, sonst die Position. */
function _textsatzBlockAnker(block, index) {
  return (block && typeof block.feldId === 'string' && block.feldId) ? block.feldId : String(index);
}
