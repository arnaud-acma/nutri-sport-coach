"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { dayKey, fromParisInputValue, toParisInputValue } from "@/lib/journee";
import { ANOMALIES, URINE_COLORS, dureeLabel, type Anomalie } from "@/lib/urines";

/** Calendrier mictionnel : chronomètre (démarrer au début, arrêter à la
 *  fin), couleur sur l'échelle d'Armstrong (1994), heure modifiable. */
export default function UrineForm({ initialTime }: { initialTime: string }) {
  const router = useRouter();
  const [time, setTime] = useState(() => toParisInputValue(new Date(initialTime)));
  const [timeTouched, setTimeTouched] = useState(false);
  const [couleur, setCouleur] = useState<number | null>(null);
  const [anomalie, setAnomalie] = useState<Anomalie | null>(null);
  const [duree, setDuree] = useState("");
  const [note, setNote] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (tick.current) clearInterval(tick.current);
  }, []);

  function startTimer() {
    const now = Date.now();
    setStartedAt(now);
    setElapsed(0);
    // L'heure de la miction = le début du chrono, sauf si elle a été changée.
    if (!timeTouched) setTime(toParisInputValue(new Date(now)));
    tick.current = setInterval(() => setElapsed(Math.floor((Date.now() - now) / 1000)), 250);
  }

  function stopTimer() {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    if (startedAt != null) setDuree(String(Math.min(600, Math.round((Date.now() - startedAt) / 1000))));
    setStartedAt(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (startedAt != null) stopTimer();
    const at = fromParisInputValue(time);
    if (!at) return setError("Heure invalide");
    setBusy(true);
    setError("");
    const res = await fetch("/api/urines", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        occurred_at: at.toISOString(),
        couleur,
        anomalie,
        duree_s: duree.trim() === "" ? null : Number(duree),
        note,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? `Erreur ${res.status}`);
    const key = dayKey(at);
    router.push(key === dayKey(new Date()) ? "/" : `/jour/${key}`);
    router.refresh();
  }

  const running = startedAt != null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Miction</h1>

      <section className="rounded-xl border border-border bg-card p-4 flex flex-col items-center gap-3">
        <p className="text-4xl font-semibold tabular-nums">
          {running ? dureeLabel(elapsed) : duree ? dureeLabel(Number(duree)) : "0 s"}
        </p>
        <button
          type="button"
          onClick={running ? stopTimer : startTimer}
          className={`w-full rounded-lg py-4 text-lg font-semibold ${
            running ? "bg-danger text-white" : "bg-accent text-white"
          }`}
        >
          {running ? "⏹ Arrêter" : duree ? "↺ Recommencer le chrono" : "▶ Démarrer le chrono"}
        </button>
        <label className="flex items-center gap-2 text-sm self-stretch">
          <span className="font-semibold whitespace-nowrap">Durée (s)</span>
          <input
            inputMode="numeric"
            value={duree}
            onChange={(e) => setDuree(e.target.value)}
            disabled={running}
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-base"
            placeholder="ou à la main"
          />
        </label>
      </section>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold mb-1">Couleur (échelle de 1 à 8)</legend>
        <div className="grid grid-cols-8 gap-1">
          {URINE_COLORS.map((c) => (
            <button
              key={c.n}
              type="button"
              onClick={() => {
                setCouleur(couleur === c.n ? null : c.n);
                setAnomalie(null);
              }}
              aria-pressed={couleur === c.n}
              aria-label={`Couleur ${c.n}`}
              className={`h-12 rounded-md border-2 text-xs font-semibold text-[#3b3423] ${
                couleur === c.n ? "border-foreground" : "border-border"
              }`}
              style={{ background: c.hex }}
            >
              {c.n}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">
          1 = très clair, 8 = foncé. Teintes approximatives à l&apos;écran (échelle d&apos;Armstrong
          et al., 1994). Certains aliments, vitamines et médicaments changent la couleur.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ANOMALIES.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => {
                setAnomalie(anomalie === a.key ? null : a.key);
              }}
              className={`rounded-full px-3 py-1.5 text-xs border ${
                anomalie === a.key ? "bg-danger text-white border-danger" : "border-border bg-card"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
        {(anomalie === "rouge" || anomalie === "marron") && (
          <p className="text-xs text-danger">
            Une urine rouge, rosée ou marron foncé sans explication évidente (betterave,
            médicament) se signale à ton médecin.
          </p>
        )}
      </fieldset>

      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Remarque (facultatif) : brûlure, urgence, réveil la nuit…"
        className="rounded-lg border border-border bg-card px-4 py-3 text-base"
      />

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Heure</span>
        <input
          type="datetime-local"
          value={time}
          onChange={(e) => {
            setTime(e.target.value);
            setTimeTouched(true);
          }}
          className="rounded-lg border border-border bg-card px-4 py-2.5 text-base"
        />
      </label>

      <button type="submit" disabled={busy || running} className="rounded-lg bg-accent text-white py-3 font-semibold disabled:opacity-60">
        {busy ? "Enregistrement…" : "Enregistrer"}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}
