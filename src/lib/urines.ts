/** Calendrier mictionnel (décision 25) : heure, couleur, durée.
 *
 *  Couleur : échelle en 8 teintes d'Armstrong et al., « Urinary indices of
 *  hydration status », Int J Sport Nutr 1994;4(3):265-279 (PubMed 7987361).
 *  Les teintes affichées ici sont une approximation à l'écran : la
 *  nuance réelle dépend de l'éclairage et de l'écran, et l'échelle n'a de
 *  valeur que comme repère. Vitamines, médicaments et certains aliments
 *  peuvent changer la couleur (mention reprise des fiches qui diffusent
 *  l'échelle). Repères usuels des fiches dérivées : 1 à 3 = hydraté ;
 *  7 et 8 = déshydraté. Ce ne sont pas des seuils médicaux. */

export const URINE_COLORS = [
  { n: 1, hex: "#fbfbe6" },
  { n: 2, hex: "#f9f6c6" },
  { n: 3, hex: "#f6ee9e" },
  { n: 4, hex: "#efe073" },
  { n: 5, hex: "#e6cb4a" },
  { n: 6, hex: "#d6b131" },
  { n: 7, hex: "#bf9426" },
  { n: 8, hex: "#9c7a1e" },
] as const;

export const ANOMALIES = [
  { key: "rouge", label: "Rouge ou rosée" },
  { key: "marron", label: "Marron foncé" },
  { key: "trouble", label: "Trouble" },
  { key: "mousseuse", label: "Très mousseuse" },
] as const;

export type Anomalie = (typeof ANOMALIES)[number]["key"];

export function isAnomalie(v: unknown): v is Anomalie {
  return typeof v === "string" && ANOMALIES.some((a) => a.key === v);
}

export function anomalieLabel(k: string | null): string {
  return ANOMALIES.find((a) => a.key === k)?.label ?? "";
}

export interface Urination {
  id: string;
  occurred_at: string;
  couleur: number | null;
  anomalie: string | null;
  duree_s: number | null;
  note: string | null;
}

/** « 25 s », « 1 min 05 s ». */
export function dureeLabel(s: number | null): string {
  if (s == null) return "";
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m} min ${String(r).padStart(2, "0")} s`;
}

/** Ligne lisible (journée, contexte du coach, export). */
export function urineLine(u: Pick<Urination, "couleur" | "anomalie" | "duree_s" | "note">): string {
  const p: string[] = [];
  if (u.couleur != null) p.push(`couleur ${u.couleur}/8`);
  if (u.anomalie) p.push(`signalé : ${anomalieLabel(u.anomalie).toLowerCase()}`);
  if (u.duree_s != null) p.push(`durée ${dureeLabel(u.duree_s)}`);
  if (u.note) p.push(u.note);
  return p.join(", ") || "noté sans détail";
}

/** Normalise une saisie (formulaire, MCP). Erreur lisible si invalide. */
export function normalizeUrine(raw: Record<string, unknown>):
  | { ok: true; value: { couleur: number | null; anomalie: Anomalie | null; duree_s: number | null; note: string | null } }
  | { ok: false; error: string } {
  let couleur: number | null = null;
  if (raw.couleur !== undefined && raw.couleur !== null && raw.couleur !== "") {
    const c = Number(raw.couleur);
    if (!Number.isInteger(c) || c < 1 || c > 8) return { ok: false, error: "Couleur invalide (1 à 8)" };
    couleur = c;
  }
  let anomalie: Anomalie | null = null;
  if (raw.anomalie !== undefined && raw.anomalie !== null && raw.anomalie !== "") {
    if (!isAnomalie(raw.anomalie)) return { ok: false, error: "Signalement invalide" };
    anomalie = raw.anomalie;
  }
  let duree_s: number | null = null;
  if (raw.duree_s !== undefined && raw.duree_s !== null && raw.duree_s !== "") {
    const d = Math.round(Number(raw.duree_s));
    if (!Number.isFinite(d) || d < 0 || d > 600) return { ok: false, error: "Durée invalide (0 à 600 s)" };
    duree_s = d;
  }
  const note = typeof raw.note === "string" && raw.note.trim() ? raw.note.trim().slice(0, 500) : null;
  if (couleur == null && anomalie == null && duree_s == null && !note) {
    return { ok: false, error: "Indique au moins la couleur, la durée ou une remarque" };
  }
  return { ok: true, value: { couleur, anomalie, duree_s, note } };
}

/** Bilan d'une liste de mictions (journée, 24 h) : nombre, nocturnes
 *  (entre 0 h et 6 h, heure de Paris), couleur moyenne, durée moyenne. */
export function urineStats(list: Pick<Urination, "occurred_at" | "couleur" | "duree_s">[]) {
  const hour = (d: string) =>
    Number(
      new Date(d).toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" })
    );
  const colors = list.map((u) => u.couleur).filter((c): c is number => c != null);
  const durs = list.map((u) => u.duree_s).filter((c): c is number => c != null);
  const avg = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
  return {
    nombre: list.length,
    nocturnes: list.filter((u) => hour(u.occurred_at) < 6).length,
    couleurMoyenne: avg(colors),
    dureeMoyenne: durs.length ? Math.round(durs.reduce((x, y) => x + y, 0) / durs.length) : null,
  };
}
