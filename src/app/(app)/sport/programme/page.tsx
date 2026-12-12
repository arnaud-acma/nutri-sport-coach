import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/journee";
import { loadActivePlan } from "@/lib/sport-db";
import Markdown from "@/components/Markdown";

export const dynamic = "force-dynamic";

export default async function Programme() {
  await requireUser();
  const plan = await loadActivePlan(await createClient());
  const today = dayKey(new Date());
  return (
    <div className="flex flex-col gap-4">
      <Link href="/sport" className="text-sm text-accent">← Sport</Link>
      {!plan ? (
        <p className="text-sm text-muted">Aucun programme importé.</p>
      ) : (
        <>
          <h1 className="text-xl font-bold">{plan.title}</h1>
          {plan.weeks.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-semibold">Semaines</h2>
              {plan.weeks.map((w) => {
                const current = w.debut <= today && today <= w.fin;
                return (
                  <div
                    key={w.code}
                    className={`rounded-lg border px-4 py-3 text-sm flex flex-col gap-1 ${
                      current ? "border-accent bg-accent-soft" : "border-border bg-card"
                    }`}
                  >
                    <p className="font-semibold">
                      {w.code} · {w.phase}
                      {current ? " · en cours" : ""}
                    </p>
                    <p className="text-xs text-muted tabular-nums">
                      {w.debut} au {w.fin}
                    </p>
                    {Object.entries(w.consignes).map(([k, v]) => (
                      <p key={k}>
                        <span className="font-semibold">{k}</span> : {v}
                      </p>
                    ))}
                    {w.note && <p className="text-xs text-muted">{w.note}</p>}
                  </div>
                );
              })}
            </section>
          )}
          {plan.content_md.trim() && (
            <section className="rounded-xl border border-border bg-card p-4">
              <Markdown md={plan.content_md} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
