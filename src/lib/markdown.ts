/** Rendu Markdown minimal et sûr (gras, listes, paragraphes, tableaux).
 *  Volontairement sans dépendance : le contenu vient du coach ou d'Arnaud. */
function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function inline(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    // Italique seulement pour _texte_ isolé : évite de casser les
    // identifiants techniques (invalid_request_error, snake_case...).
    .replace(/(^|[\s(])_([^_\s][^_]*?)_(?=$|[\s.,;:!?)])/g, "$1<em>$2</em>");
}

const isRow = (t: string) => t.startsWith("|") && t.endsWith("|") && t.length > 1;
const isSeparator = (t: string) => /^\|(\s*:?-{2,}:?\s*\|)+$/.test(t);
const cells = (t: string) =>
  t
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim());

/** Rendu : titres, paragraphes, listes à puces et numérotées, tableaux
 *  à barres verticales (programme d'entraînement). */
export function mdToHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (isRow(t)) {
      closeList();
      const rows: string[][] = [];
      let header: string[] | null = null;
      while (i < lines.length && isRow(lines[i].trim())) {
        const row = lines[i].trim();
        if (isSeparator(row)) {
          if (rows.length === 1 && !header) header = rows.pop()!;
        } else rows.push(cells(row));
        i++;
      }
      i--;
      out.push('<div class="table-wrap"><table>');
      if (header) out.push(`<thead><tr>${header.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`);
      out.push(`<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody>`);
      out.push("</table></div>");
      continue;
    }
    const bullet = t.startsWith("- ") || t.startsWith("* ");
    const num = /^\d+[.)]\s+/.exec(t);
    if (bullet || num) {
      const kind = bullet ? "ul" : "ol";
      if (list !== kind) {
        closeList();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline(bullet ? t.slice(2) : t.slice(num![0].length))}</li>`);
      continue;
    }
    closeList();
    if (!t) continue;
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = Math.min(h[1].length + 1, 5);
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
    } else {
      out.push(`<p>${inline(t)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}
