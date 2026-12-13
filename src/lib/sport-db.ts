import type { SupabaseClient } from "@supabase/supabase-js";
import { dayBounds, dayKey, shiftDay } from "@/lib/journee";
import {
  kindLabel,
  sessionLine,
  weekFor,
  weekRange,
  weekStatus,
  cleanExercises,
  type TrainingPlan,
  type TrainingSession,
} from "@/lib/sport";
import { urineLine, type Urination } from "@/lib/urines";

export const SESSION_COLUMNS =
  "id,performed_at,kind,title,duration_min,forme_avant,forme_apres,repere,exercises,douleurs,note,raw_text,source";

/** Programme actif le plus récent ; null si aucun ou table absente. */
export async function loadActivePlan(supabase: SupabaseClient): Promise<TrainingPlan | null> {
  const { data, error } = await supabase
    .from("training_plans")
    .select("id,title,start_date,end_date,content_md,weeks,key_sessions")
    .eq("active", true)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return {
    ...data,
    weeks: Array.isArray(data.weeks) ? data.weeks : [],
    key_sessions: Array.isArray(data.key_sessions) ? data.key_sessions : [],
  } as TrainingPlan;
}

function toSession(r: Record<string, unknown>): TrainingSession {
  return { ...(r as unknown as TrainingSession), exercises: cleanExercises(r.exercises) };
}

/** Séances entre deux instants ; [] si la table n'existe pas encore. */
export async function loadSessionsBetween(
  supabase: SupabaseClient,
  start: Date,
  end: Date
): Promise<TrainingSession[]> {
  const { data, error } = await supabase
    .from("training_sessions")
    .select(SESSION_COLUMNS)
    .gte("performed_at", start.toISOString())
    .lt("performed_at", end.toISOString())
    .order("performed_at");
  if (error) return [];
  return (data ?? []).map((r) => toSession(r as Record<string, unknown>));
}

export async function loadSession(supabase: SupabaseClient, id: string): Promise<TrainingSession | null> {
  const { data } = await supabase.from("training_sessions").select(SESSION_COLUMNS).eq("id", id).maybeSingle();
  return data ? toSession(data as Record<string, unknown>) : null;
}

export async function loadUrinesBetween(
  supabase: SupabaseClient,
  start: Date,
  end: Date
): Promise<Urination[]> {
  const { data, error } = await supabase
    .from("urinations")
    .select("id,occurred_at,couleur,anomalie,duree_s,note")
    .gte("occurred_at", start.toISOString())
    .lt("occurred_at", end.toISOString())
    .order("occurred_at");
  if (error) return [];
  return (data ?? []) as Urination[];
}

export const fmtParis = (d: string) =>
  new Date(d).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Texte du programme et du journal pour les consignes du coach sport :
 *  semaine en cours et consignes, séances clés faites, journal sur
 *  `days` jours. Le texte complet du programme est joint (il est la
 *  référence du coach), tronqué au-delà de 30 000 caractères. */
export async function describeTraining(
  supabase: SupabaseClient,
  opts: { days?: number; withPlanText?: boolean } = {}
): Promise<string> {
  const days = opts.days ?? 21;
  const today = dayKey(new Date());
  const [plan, sessions] = await Promise.all([
    loadActivePlan(supabase),
    loadSessionsBetween(supabase, dayBounds(shiftDay(today, -(days - 1))).start, dayBounds(today).end),
  ]);
  const out: string[] = [];
  if (plan) {
    const w = weekFor(plan, today);
    out.push(
      `### Programme actif : ${plan.title} (du ${plan.start_date} au ${plan.end_date})`,
      w
        ? `Semaine en cours : ${w.code}, du ${w.debut} au ${w.fin}, phase « ${w.phase} ».`
        : today < plan.start_date
          ? "Le programme n'a pas encore commencé."
          : today > plan.end_date
            ? "Le programme est terminé."
            : "Aucune semaine du programme ne couvre aujourd'hui."
    );
    if (w) {
      for (const [k, v] of Object.entries(w.consignes)) out.push(`- Consigne ${k} cette semaine : ${v}`);
      if (w.note) out.push(`- À noter cette semaine : ${w.note}`);
      const st = weekStatus(plan.key_sessions, sessions, weekRange(plan, today));
      if (st.length) {
        out.push(
          "Séances clés faites cette semaine : " +
            st.map((s) => `${s.code} ${s.faites ? `faite${s.faites > 1 ? ` ${s.faites} fois` : ""}` : "pas encore faite"}`).join(", ") +
            "."
        );
      }
      const nextW = plan.weeks.find((x) => x.debut > w.fin);
      if (nextW) {
        out.push(`Semaine suivante : ${nextW.code} (${nextW.debut} au ${nextW.fin}), phase « ${nextW.phase} ».`);
      }
    }
    if (opts.withPlanText && plan.content_md.trim()) {
      const txt = plan.content_md.trim();
      out.push("", "### Texte complet du programme", txt.length > 30000 ? `${txt.slice(0, 30000)}\n(… tronqué)` : txt);
    }
  } else {
    out.push("### Programme actif", "(aucun programme importé dans l'appli)");
  }
  out.push("", `### Journal des séances (${days} derniers jours, du plus ancien au plus récent)`);
  if (sessions.length) {
    for (const s of sessions) out.push(`- ${fmtParis(s.performed_at)} : ${sessionLine(s)}`);
  } else {
    out.push("(aucune séance enregistrée)");
  }
  return out.join("\n");
}

/** Résumé court des séances, pour le coach nutrition (dépense). */
export function sessionsShort(sessions: TrainingSession[]): string {
  if (!sessions.length) return "(aucune séance enregistrée)";
  return sessions
    .map((s) => `- ${fmtParis(s.performed_at)} : ${kindLabel(s.kind)}${s.duration_min ? `, ${s.duration_min} min` : ""}${s.title ? `, ${s.title}` : ""}`)
    .join("\n");
}

export function urinesShort(list: Urination[]): string {
  if (!list.length) return "(rien de noté)";
  return list.map((u) => `- ${fmtParis(u.occurred_at)} : ${urineLine(u)}`).join("\n");
}

/** Journal du jour (décision 31) : une journée, ou null. [] si la table
 *  n'existe pas encore (migration 0006 non exécutée). */
export async function loadDailyLogs(
  supabase: SupabaseClient,
  from: string,
  to: string
): Promise<import("@/lib/journal").DailyLog[]> {
  const { data, error } = await supabase
    .from("daily_logs")
    .select("day,medication,medication_taken,stress,note")
    .gte("day", from)
    .lte("day", to)
    .order("day");
  if (error) return [];
  return data ?? [];
}

/** Dernier traitement renseigné : présélection du menu. */
export async function lastMedication(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase
    .from("daily_logs")
    .select("medication")
    .not("medication", "is", null)
    .order("day", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.medication ?? null;
}
