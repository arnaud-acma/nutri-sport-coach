/** Journal du jour (décision 31) : traitement pris ou non, stress
 *  professionnel ressenti (0 à 10). Une ligne par journée de l'appli.
 *
 *  Spécialités de méthylphénidate commercialisées en France d'après
 *  l'ANSM (état des approvisionnements, 2026) : Ritaline et Ritaline LP,
 *  Concerta LP, Quasym LP, Medikinet. « Autre » couvre un changement. */

export const MEDICATIONS = ["Medikinet", "Ritaline", "Ritaline LP", "Concerta LP", "Quasym LP", "Autre"] as const;
export type Medication = (typeof MEDICATIONS)[number];

export function isMedication(v: unknown): v is Medication {
  return typeof v === "string" && (MEDICATIONS as readonly string[]).includes(v);
}

export interface DailyLog {
  day: string;
  medication: string | null;
  medication_taken: boolean | null;
  stress: number | null;
  note: string | null;
}

/** Valide une mise à jour partielle (seuls les champs présents changent). */
export function normalizeDailyPatch(raw: Record<string, unknown>):
  | { ok: true; value: Partial<Omit<DailyLog, "day">> }
  | { ok: false; error: string } {
  const out: Partial<Omit<DailyLog, "day">> = {};
  if ("medication" in raw) {
    if (raw.medication !== null && !isMedication(raw.medication)) return { ok: false, error: "Traitement inconnu" };
    out.medication = raw.medication as string | null;
  }
  if ("medication_taken" in raw) {
    if (raw.medication_taken !== null && typeof raw.medication_taken !== "boolean") {
      return { ok: false, error: "Pris : oui ou non" };
    }
    out.medication_taken = raw.medication_taken as boolean | null;
  }
  if ("stress" in raw) {
    const s = raw.stress;
    if (s !== null && (!Number.isInteger(s) || (s as number) < 0 || (s as number) > 10)) {
      return { ok: false, error: "Stress : un entier de 0 à 10" };
    }
    out.stress = s as number | null;
  }
  if ("note" in raw) {
    out.note = typeof raw.note === "string" && raw.note.trim() ? raw.note.trim().slice(0, 500) : null;
  }
  if (!Object.keys(out).length) return { ok: false, error: "Rien à enregistrer" };
  return { ok: true, value: out };
}

/** Ligne lisible (journée, contexte du coach, export). */
export function dailyLine(l: Pick<DailyLog, "medication" | "medication_taken" | "stress" | "note">): string {
  const p: string[] = [];
  if (l.medication_taken === true) p.push(`${l.medication ?? "traitement"} pris`);
  else if (l.medication_taken === false) p.push(`${l.medication ?? "traitement"} NON pris`);
  else p.push("traitement non renseigné");
  p.push(l.stress == null ? "stress pro non renseigné" : `stress pro ${l.stress}/10`);
  if (l.note) p.push(l.note);
  return p.join(", ");
}
