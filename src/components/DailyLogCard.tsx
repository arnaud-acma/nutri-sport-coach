"use client";
import { useState } from "react";
import { MEDICATIONS, type DailyLog } from "@/lib/journal";

/** Journal du jour : traitement pris ou non, stress pro (0 à 10).
 *  Chaque changement s'enregistre aussitôt. */
export default function DailyLogCard({
  day,
  initial,
  defaultMedication,
}: {
  day: string;
  initial: DailyLog | null;
  defaultMedication: string | null;
}) {
  const [medication, setMedication] = useState(initial?.medication ?? defaultMedication ?? "Medikinet");
  const [taken, setTaken] = useState<boolean | null>(initial?.medication_taken ?? null);
  const [stress, setStress] = useState<number | null>(initial?.stress ?? null);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");

  async function save(patch: Record<string, unknown>) {
    setStatus("saving");
    const res = await fetch("/api/journal-du-jour", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day, ...patch }),
    });
    setStatus(res.ok ? "saved" : "error");
  }

  function commitStress(v: number) {
    setStress(v);
    save({ stress: v });
  }

  const pill = (active: boolean) =>
    `flex-1 rounded-full py-2 text-sm font-medium border transition-colors ${
      active ? "bg-accent text-on-accent border-accent" : "border-border bg-card"
    }`;

  return (
    <section className="surface p-4 flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg">Journal du jour</h2>
        <span className="text-xs text-muted" aria-live="polite">
          {status === "saving" ? "Enregistrement…" : status === "saved" ? "Enregistré" : status === "error" ? "Échec, réessaie" : ""}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="medication" className="text-sm font-medium">Traitement</label>
          <select
            id="medication"
            value={medication}
            onChange={(e) => {
              setMedication(e.target.value);
              if (taken !== null) save({ medication: e.target.value, medication_taken: taken });
            }}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          >
            {MEDICATIONS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2" role="group" aria-label={`${medication} pris aujourd'hui`}>
          <button type="button" aria-pressed={taken === true} className={pill(taken === true)}
            onClick={() => { setTaken(true); save({ medication, medication_taken: true }); }}>
            Pris
          </button>
          <button type="button" aria-pressed={taken === false} className={pill(taken === false)}
            onClick={() => { setTaken(false); save({ medication, medication_taken: false }); }}>
            Pas pris
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="stress" className="text-sm font-medium">Stress pro ressenti</label>
          <span className="text-sm tabular-nums text-muted">{stress == null ? "à noter" : `${stress} / 10`}</span>
        </div>
        <input
          id="stress"
          type="range"
          min={0}
          max={10}
          step={1}
          value={stress ?? 5}
          onChange={(e) => setStress(Number(e.target.value))}
          onPointerUp={(e) => commitStress(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => commitStress(Number((e.target as HTMLInputElement).value))}
          className={`w-full accent-[var(--accent)] ${stress == null ? "opacity-50" : ""}`}
        />
        <div className="flex justify-between text-xs text-muted">
          <span>0 calme</span>
          <span>10 très stressé</span>
        </div>
      </div>
    </section>
  );
}
