/** Ajoute un morceau dicté à un texte existant, avec un espace. */
export function appendDictation(prev: string, chunk: string): string {
  if (!chunk) return prev;
  if (!prev.trim()) return chunk;
  return /[\s\n]$/.test(prev) ? prev + chunk : `${prev} ${chunk}`;
}
