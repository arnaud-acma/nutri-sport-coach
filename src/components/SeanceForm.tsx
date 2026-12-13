"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import MicButton, { appendDictation } from "@/components/MicButton";
import { SESSION_KINDS, type Exercise, type SessionKind } from "@/lib/sport";
import { fromParisInputValue, toParisInputValue } from "@/lib/journee";

export interface SeanceInitial {
  id?: string;
  performed_at: string;
  kind: SessionKind | null;
  title: string;
  duration_min: number | null;
  forme_avant: number | null;
  forme_apres: number | null;
  repere: string;
  exercises: Exercise[];
  douleurs: string;
  note: string;
  raw_text: string;
}

const numOrEmpty = (n: number | null) => (n == null ? "" : String(n));
const parseNum = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

/** Saisie d'une séance : récit libre (dicté ou écrit) que le coach
 *  structure, puis relecture champ par champ avant d'enregistrer. */
export default function SeanceForm({ initial }: { initial: SeanceInitial }) {
  const router = useRouter();
  const editing = Boolean(initial.id);
  const [time, setTime] = useState(() => toParisInputValue(new Date(initial.performed_at)));
  const [kind, setKind] = useState<SessionKind | null>(initial.kind);
  const [raw, setRaw] = useState(initial.raw_text);
  const [title, setTitle] = useState(initial.title);
  const [duration, setDuration] = useState(numOrEmpty(initial.duration_min));
  const [formeAvant, setFormeAvant] = useState(numOrEmpty(initial.forme_avant));
  const [formeApres, setFormeApres] = useState(numOrEmpty(initial.forme_apres));
  const [repere, setRepere] = useState(initial.repere);
  const [exercises, setExercises] = useState<Exercise[]>(initial.exercises);
  const [douleurs, setDouleurs] = useState(initial.douleurs);
  const [note, setNote] = useState(initial.note);
  const [busy, setBusy] = useState<"" | "structure" | "save" | "delete">("");
  const [error, setError] = useState("");
  const [doutes, setDoutes] = useState("");

  async function structure() {
    if (!raw.trim()) return;
    setBusy("structure");
    setError("");
    setDoutes("");
    try {
      const res = await fetch("/api/sessions/structurer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: raw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
      const d = data.draft;
      // Le brouillon remplit les champs ; ce que le coach n'a pas trouvé
      // ne remplace pas une valeur déjà saisie.
      setKind(d.kind);
      if (d.title) setTitle(d.title);
      if (d.duration_min != null) setDuration(String(d.duration_min));
      if (d.forme_avant != null) setFormeAvant(String(d.forme_avant));
      if (d.forme_apres != null) setFormeApres(String(d.forme_apres));
      if (d.repere) setRepere(d.repere);
      if (d.exercises?.length) setExercises(d.exercises);
      if (d.douleurs) setDouleurs(d.douleurs);
      if (d.note) setNote(d.note);
      setDoutes(data.doutes ? `${data.doutes}` : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setBusy("");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const at = fromParisInputValue(time);
    if (!at) return setError("Date invalide");
    if (!kind) return setError("Choisis le type de séance");
    for (const [label, v] of [
      ["Forme avant", formeAvant],
      ["Forme après", formeApres],
    ] as const) {
      const n = parseNum(v);
      if (n != null && (!Number.isInteger(n) || n < 0 || n > 10)) return setError(`${label} : un nombre de 0 à 10`);
    }
    setBusy("save");
    setError("");
    const payload = {
      performed_at: at.toISOString(),
      kind,
      title,
      duration_min: parseNum(duration),
      forme_avant: parseNum(formeAvant),
      forme_apres: parseNum(formeApres),
      repere,
      exercises: exercises.filter((x) => x.nom.trim() || x.detail.trim()),
      douleurs,
      note,
      raw_text: raw,
    };
    const res = await fetch(editing ? `/api/sessions/${initial.id}` : "/api/sessions", {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setError(data.error ?? `Erreur ${res.status}`);
    router.push("/sport");
    router.refresh();
  }

  async function remove() {
    if (!initial.id || !confirm("Supprimer cette séance du journal ?")) return;
    setBusy("delete");
    const res = await fetch(`/api/sessions/${initial.id}`, { method: "DELETE" });
    setBusy("");
    if (!res.ok) return setError("Suppression impossible");
    router.push("/sport");
    router.refresh();
  }

  const setEx = (i: number, patch: Partial<Exercise>) =>
    setExercises((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const input = "rounded-lg border border-border bg-card px-3 py-2.5 text-base";

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <h1 className="text-2xl">{editing ? "Séance" : "Nouvelle séance"}</h1>

      <section className="flex flex-col gap-2">
        <label className="text-sm font-semibold" htmlFor="recit">
          Raconte ta séance
        </label>
        <textarea
          id="recit"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={5}
          placeholder="Ex. : J à la maison, 50 min. Pistol sur le tabouret 3 × 6 par jambe avec le gilet et le 6 kg, RIR 2. Bulgare 3 × 9… Forme 7 avant, 8 après. Petite gêne au genou gauche sur la dernière série."
          className={input}
        />
        <MicButton onText={(t) => setRaw((prev) => appendDictation(prev, t))} />
        <button
          type="button"
          onClick={structure}
          disabled={!raw.trim() || busy !== ""}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-accent text-accent py-2.5 font-semibold disabled:opacity-50"
        >
          <Sparkles size={16} aria-hidden />
          {busy === "structure" ? "Le coach structure…" : "Remplir les champs à partir du récit"}
        </button>
        {doutes && <p className="text-xs rounded-lg bg-accent-soft px-3 py-2">À vérifier : {doutes}</p>}
      </section>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold mb-1">Type</legend>
        <div className="flex flex-wrap gap-1.5">
          {SESSION_KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => setKind(k.key)}
              title={k.label}
              className={`rounded-full px-3 py-1.5 text-sm border ${
                kind === k.key ? "bg-accent text-on-accent border-accent" : "border-border bg-card"
              } ${k.plan ? "font-semibold" : ""}`}
            >
              {k.short}
            </button>
          ))}
        </div>
        {kind && <p className="text-xs text-muted">{SESSION_KINDS.find((k) => k.key === kind)?.label}</p>}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Date et heure</span>
        <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Titre (facultatif)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={input} placeholder="J version maison" />
      </label>

      <div className="grid grid-cols-3 gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Durée (min)</span>
          <input inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} className={input} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Forme avant</span>
          <input inputMode="numeric" value={formeAvant} onChange={(e) => setFormeAvant(e.target.value)} className={input} placeholder="/10" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Forme après</span>
          <input inputMode="numeric" value={formeApres} onChange={(e) => setFormeApres(e.target.value)} className={input} placeholder="/10" />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Repère ★</span>
        <input value={repere} onChange={(e) => setRepere(e.target.value)} className={input} placeholder="Ex. pistol lesté 3 × 6 par jambe, RIR 2" />
      </label>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Exercices</h2>
        {exercises.map((x, i) => (
          <div key={i} className="rounded-lg border border-border bg-card p-2 flex flex-col gap-1.5">
            <div className="flex gap-2">
              <input
                value={x.nom}
                onChange={(e) => setEx(i, { nom: e.target.value })}
                placeholder="Exercice"
                className="flex-1 rounded-md border border-border bg-background px-2 py-2 text-base"
              />
              <button
                type="button"
                onClick={() => setExercises((l) => l.filter((_, j) => j !== i))}
                className="text-danger px-2"
                aria-label="Retirer l'exercice"
              >
                ✕
              </button>
            </div>
            <input
              value={x.detail}
              onChange={(e) => setEx(i, { detail: e.target.value })}
              placeholder="Séries, répétitions, charge, RIR"
              className="rounded-md border border-border bg-background px-2 py-2 text-base"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setExercises((l) => [...l, { nom: "", detail: "" }])}
          className="self-start rounded-lg border border-border px-3 py-2 text-sm"
        >
          + Exercice
        </button>
      </section>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Douleurs ou gênes</span>
        <input value={douleurs} onChange={(e) => setDouleurs(e.target.value)} className={input} placeholder="Où, quand, ce que tu as fait" />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Remarques</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={input} />
      </label>

      <button type="submit" disabled={busy !== ""} className="rounded-lg bg-accent text-on-accent py-3 font-semibold disabled:opacity-60">
        {busy === "save" ? "Enregistrement…" : editing ? "Enregistrer les modifications" : "Enregistrer la séance"}
      </button>
      {editing && (
        <button type="button" onClick={remove} disabled={busy !== ""} className="text-sm text-danger underline self-center">
          Supprimer la séance
        </button>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}
