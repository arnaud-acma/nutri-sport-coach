/** Entraînement : types et fonctions pures (testées dans scripts/test-sport.mts).
 *  Aucune donnée personnelle ici : le programme réel vit dans la base
 *  (table training_plans), importé par Réglages (décision 2). */

import { dayKey, shiftDay } from "./journee.ts";

export const SESSION_KINDS = [
  { key: "J", label: "J : jambes lourdes", short: "J", plan: true },
  { key: "P", label: "P : puissance et ski", short: "P", plan: true },
  { key: "M", label: "M : montée et descente", short: "M", plan: true },
  { key: "H", label: "H : haut du corps et tronc", short: "H", plan: true },
  { key: "C", label: "C : côtes", short: "C", plan: true },
  { key: "salle", label: "Salle (full body)", short: "Salle", plan: false },
  { key: "surf", label: "Surf", short: "Surf", plan: false },
  { key: "velo", label: "Vélo", short: "Vélo", plan: false },
  { key: "trail", label: "Trail", short: "Trail", plan: false },
  { key: "rando", label: "Randonnée", short: "Rando", plan: false },
  { key: "ski", label: "Ski", short: "Ski", plan: false },
  { key: "padel", label: "Padel", short: "Padel", plan: false },
  { key: "tennis", label: "Tennis", short: "Tennis", plan: false },
  { key: "natation", label: "Natation", short: "Nage", plan: false },
  { key: "autre", label: "Autre", short: "Autre", plan: false },
] as const;

export type SessionKind = (typeof SESSION_KINDS)[number]["key"];
export const KIND_KEYS: readonly string[] = SESSION_KINDS.map((k) => k.key);

export function isKind(v: unknown): v is SessionKind {
  return typeof v === "string" && KIND_KEYS.includes(v);
}

export function kindLabel(k: string): string {
  return SESSION_KINDS.find((x) => x.key === k)?.label ?? k;
}

export interface Exercise {
  nom: string;
  detail: string;
}

export interface TrainingSession {
  id: string;
  performed_at: string;
  kind: SessionKind;
  title: string | null;
  duration_min: number | null;
  forme_avant: number | null;
  forme_apres: number | null;
  repere: string | null;
  exercises: Exercise[];
  douleurs: string | null;
  note: string | null;
  raw_text: string | null;
  source: string;
}

export interface PlanWeek {
  code: string;
  debut: string; // AAAA-MM-JJ, inclus
  fin: string; // AAAA-MM-JJ, inclus
  phase: string;
  consignes: Record<string, string>;
  note?: string;
}

export interface KeySession {
  code: string;
  nom: string;
  duree?: string;
}

export interface TrainingPlan {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  content_md: string;
  weeks: PlanWeek[];
  key_sessions: KeySession[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Semaine du programme contenant ce jour ; null hors programme. */
export function weekFor(plan: Pick<TrainingPlan, "weeks">, key: string): PlanWeek | null {
  return plan.weeks.find((w) => w.debut <= key && key <= w.fin) ?? null;
}

/** Jours couverts par une semaine du programme, ou, sans programme,
 *  la semaine du lundi au dimanche contenant ce jour. */
export function weekRange(plan: Pick<TrainingPlan, "weeks"> | null, key: string): { debut: string; fin: string } {
  const w = plan ? weekFor(plan, key) : null;
  if (w) return { debut: w.debut, fin: w.fin };
  const dow = new Date(`${key}T12:00:00Z`).getUTCDay(); // 0 = dimanche
  const debut = shiftDay(key, -((dow + 6) % 7));
  return { debut, fin: shiftDay(debut, 6) };
}

/** Bilan d'une semaine : pour chaque séance clé, les séances faites. */
export function weekStatus(
  keySessions: KeySession[],
  sessions: Pick<TrainingSession, "kind" | "performed_at">[],
  range: { debut: string; fin: string }
): { code: string; nom: string; faites: number }[] {
  const inWeek = sessions.filter((s) => {
    const k = dayKey(new Date(s.performed_at));
    return k >= range.debut && k <= range.fin;
  });
  return keySessions.map((ks) => ({
    code: ks.code,
    nom: ks.nom,
    faites: inWeek.filter((s) => s.kind === ks.code).length,
  }));
}

/** Nettoie une liste d'exercices venue du client, du coach ou d'un import. */
export function cleanExercises(v: unknown): Exercise[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((e) => {
      if (typeof e === "string") return { nom: e.trim(), detail: "" };
      if (!e || typeof e !== "object") return null;
      const r = e as Record<string, unknown>;
      return {
        nom: String(r.nom ?? r.name ?? "").trim().slice(0, 120),
        detail: String(r.detail ?? "").trim().slice(0, 400),
      };
    })
    .filter((e): e is Exercise => !!e && (e.nom.length > 0 || e.detail.length > 0))
    .slice(0, 30);
}

function intOrNull(v: unknown, min: number, max: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= min && r <= max ? r : null;
}

function text(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

/** Brouillon de séance (saisie, structuration par le coach, import, MCP)
 *  ramené aux colonnes de la table. Le type inconnu devient « autre ». */
export function normalizeSessionFields(raw: Record<string, unknown>) {
  return {
    kind: (isKind(raw.kind ?? raw.type) ? (raw.kind ?? raw.type) : "autre") as SessionKind,
    title: text(raw.title ?? raw.titre, 200),
    duration_min: intOrNull(raw.duration_min ?? raw.duree_min, 0, 1440),
    forme_avant: intOrNull(raw.forme_avant, 0, 10),
    forme_apres: intOrNull(raw.forme_apres, 0, 10),
    repere: text(raw.repere, 500),
    exercises: cleanExercises(raw.exercises ?? raw.exercices),
    douleurs: text(raw.douleurs, 500),
    note: text(raw.note, 2000),
  };
}

export type SessionFields = ReturnType<typeof normalizeSessionFields>;

/** Une ligne lisible d'une séance (journal, contexte du coach). */
export function sessionLine(s: Pick<TrainingSession, "kind" | "title" | "duration_min" | "forme_avant" | "forme_apres" | "repere" | "douleurs" | "note" | "exercises">): string {
  const parts = [kindLabel(s.kind)];
  if (s.title) parts.push(s.title);
  if (s.duration_min) parts.push(`${s.duration_min} min`);
  if (s.forme_avant != null || s.forme_apres != null) {
    parts.push(`forme ${s.forme_avant ?? "?"} avant, ${s.forme_apres ?? "?"} après (sur 10)`);
  }
  if (s.repere) parts.push(`repère ★ : ${s.repere}`);
  if (s.exercises?.length) {
    parts.push(
      "exercices : " +
        s.exercises.map((e) => (e.detail ? `${e.nom} (${e.detail})` : e.nom)).join(" ; ")
    );
  }
  if (s.douleurs) parts.push(`douleurs : ${s.douleurs}`);
  if (s.note) parts.push(`note : ${s.note}`);
  return parts.join(" · ");
}

/** Plan importé : vérifie et nettoie. Renvoie une erreur lisible. */
export function parsePlanImport(raw: unknown):
  | { ok: true; plan: Omit<TrainingPlan, "id"> }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Programme absent" };
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const start = String(r.start_date ?? "");
  const end = String(r.end_date ?? "");
  if (!title) return { ok: false, error: "Programme : titre manquant" };
  if (!DAY.test(start) || !DAY.test(end) || end < start) {
    return { ok: false, error: "Programme : dates invalides (AAAA-MM-JJ)" };
  }
  const weeks: PlanWeek[] = [];
  for (const w of Array.isArray(r.weeks) ? r.weeks : []) {
    if (!w || typeof w !== "object") continue;
    const x = w as Record<string, unknown>;
    const debut = String(x.debut ?? "");
    const fin = String(x.fin ?? "");
    if (!DAY.test(debut) || !DAY.test(fin) || fin < debut) {
      return { ok: false, error: `Programme : semaine ${String(x.code ?? "?")} aux dates invalides` };
    }
    const consignes: Record<string, string> = {};
    if (x.consignes && typeof x.consignes === "object") {
      for (const [k, v] of Object.entries(x.consignes as Record<string, unknown>)) {
        if (typeof v === "string" && v.trim()) consignes[k] = v.trim();
      }
    }
    weeks.push({
      code: String(x.code ?? `S${weeks.length + 1}`),
      debut,
      fin,
      phase: String(x.phase ?? ""),
      consignes,
      ...(typeof x.note === "string" && x.note.trim() ? { note: x.note.trim() } : {}),
    });
  }
  weeks.sort((a, b) => a.debut.localeCompare(b.debut));
  const key_sessions: KeySession[] = (Array.isArray(r.key_sessions) ? r.key_sessions : [])
    .filter((k): k is Record<string, unknown> => !!k && typeof k === "object")
    .map((k) => ({
      code: String(k.code ?? ""),
      nom: String(k.nom ?? ""),
      ...(typeof k.duree === "string" ? { duree: k.duree } : {}),
    }))
    .filter((k) => isKind(k.code));
  return {
    ok: true,
    plan: {
      title,
      start_date: start,
      end_date: end,
      content_md: typeof r.content_md === "string" ? r.content_md : "",
      weeks,
      key_sessions,
    },
  };
}
