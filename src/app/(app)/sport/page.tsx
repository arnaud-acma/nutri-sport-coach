import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayBounds, dayKey, frDayLabel, shiftDay } from "@/lib/journee";
import { kindLabel, weekFor, weekRange, weekStatus } from "@/lib/sport";
import { fmtParis, loadActivePlan, loadSessionsBetween } from "@/lib/sport-db";

export const dynamic = "force-dynamic";

const JOURS = 30;
const short = (k: string) => frDayLabel(k).replace(/^\w+ /, "");

/** Onglet Sport : semaine du programme, séances clés faites, journal. */
export default async function Sport() {
  await requireUser();
  const supabase = await createClient();
  const today = dayKey(new Date());
  const [plan, sessions] = await Promise.all([
    loadActivePlan(supabase),
    loadSessionsBetween(supabase, dayBounds(shiftDay(today, -(JOURS - 1))).start, dayBounds(today).end),
  ]);
  const week = plan ? weekFor(plan, today) : null;
  const range = weekRange(plan, today);
  const status = plan ? weekStatus(plan.key_sessions, sessions, range) : [];
  const weekSessions = sessions.filter((s) => {
    const k = dayKey(new Date(s.performed_at));
    return k >= range.debut && k <= range.fin;
  });
  const recent = [...sessions].reverse();

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl">Sport</h1>

      <section className="surface p-4 flex flex-col gap-3">
        {plan ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                {week ? `${week.code} · ${week.phase}` : "Hors programme"}
              </h2>
              <span className="text-xs text-muted tabular-nums">
                {short(range.debut)} au {short(range.fin)}
              </span>
            </div>
            <p className="text-xs text-muted">{plan.title}</p>
            {status.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {status.map((s) => (
                  <span
                    key={s.code}
                    className={`rounded-full px-2.5 py-1 text-xs border ${
                      s.faites ? "bg-accent-soft border-accent" : "border-border text-muted"
                    }`}
                    title={s.nom}
                  >
                    {s.faites ? "✓ " : ""}
                    {s.code} {s.nom}
                    {s.faites > 1 ? ` ×${s.faites}` : ""}
                  </span>
                ))}
              </div>
            )}
            {week && Object.keys(week.consignes).length > 0 && (
              <ul className="text-sm flex flex-col gap-1">
                {Object.entries(week.consignes).map(([k, v]) => (
                  <li key={k}>
                    <span className="font-semibold">{k}</span> : {v}
                  </li>
                ))}
              </ul>
            )}
            {week?.note && <p className="text-xs text-muted">{week.note}</p>}
            <Link href="/sport/programme" className="text-sm text-accent underline self-start">
              Voir le programme complet
            </Link>
          </>
        ) : (
          <p className="text-sm text-muted">
            Aucun programme importé. Réglages &gt; Importer des données, avec le fichier fourni
            par Claude.
          </p>
        )}
        <p className="text-xs text-muted">
          Cette semaine : {weekSessions.length} séance{weekSessions.length > 1 ? "s" : ""} au
          journal.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-2">
        <Link href="/sport/nouvelle" className="rounded-xl bg-accent text-on-accent text-center py-3 text-sm font-semibold">
          + Séance
        </Link>
        <Link href="/sport/coach" className="inline-flex items-center justify-center gap-2 rounded-xl border border-accent text-accent py-3 text-sm font-semibold">
          <MessageCircle size={16} aria-hidden />
          Coach sport
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Journal ({JOURS} derniers jours)</h2>
        {!recent.length && <p className="text-sm text-muted">Aucune séance enregistrée.</p>}
        {recent.map((s) => (
          <Link
            key={s.id}
            href={`/sport/${s.id}`}
            className="rounded-lg border border-border bg-card px-4 py-3 text-sm flex flex-col gap-0.5"
          >
            <span className="flex justify-between gap-2">
              <span className="font-semibold">{kindLabel(s.kind)}</span>
              <span className="text-muted tabular-nums text-xs">{fmtParis(s.performed_at)}</span>
            </span>
            {s.title && <span>{s.title}</span>}
            <span className="text-xs text-muted">
              {[
                s.duration_min ? `${s.duration_min} min` : "",
                s.forme_apres != null ? `forme ${s.forme_apres}/10` : "",
                s.repere ? `★ ${s.repere}` : "",
                s.exercises.length ? `${s.exercises.length} exercice${s.exercises.length > 1 ? "s" : ""}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {s.douleurs && <span className="text-xs text-danger">⚠️ {s.douleurs}</span>}
          </Link>
        ))}
      </section>
    </div>
  );
}
