"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import MicButton, { appendDictation } from "@/components/MicButton";
import { kindLabel, normalizeSessionFields } from "@/lib/sport";

interface FicheProposal {
  type?: "fiche";
  slug: string;
  ancien_texte: string;
  nouveau_texte: string;
  raison: string;
}

interface SeanceProposal {
  type: "seance";
  performed_at: string;
  seance: Record<string, unknown>;
  raison: string;
}

type Proposal = FicheProposal | SeanceProposal;

interface Message {
  id: string;
  role: "user" | "assistant";
  content_md: string;
  proposal: Proposal | null;
  proposal_status: "proposee" | "acceptee" | "refusee" | null;
  model_used: string | null;
  created_at: string;
}

const FICHES: Record<string, string> = {
  profil: "Profil",
  objectifs: "Objectifs et priorités",
  positions: "Mes positions",
  regime: "Régime et habitudes",
  sante: "Santé",
  cuisine: "Cuisine et matériel",
  entrainement: "Entraînement",
};

type Thread = "nutrition" | "sport";

async function fetchThread(
  mealId: string | null,
  thread: Thread
): Promise<{ messages: Message[]; error?: string }> {
  const qs = mealId ? `?meal_id=${mealId}` : `?thread=${thread}`;
  const res = await fetch(`/api/coach${qs}`);
  const data = await res.json();
  if (!res.ok) return { messages: [], error: data.error ?? `Erreur ${res.status}` };
  return { messages: data.messages };
}

/** Fil de discussion avec le coach. mealId null = discussion libre ;
 *  thread « sport » = coach de l'onglet Sport. */
export default function CoachThread({
  mealId,
  placeholder,
  thread = "nutrition",
}: {
  mealId: string | null;
  placeholder: string;
  thread?: Thread;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await fetchThread(mealId, thread);
    if (r.error) setError(r.error);
    else setMessages(r.messages);
    setLoaded(true);
  }, [mealId, thread]);

  useEffect(() => {
    let alive = true;
    fetchThread(mealId, thread).then((r) => {
      if (!alive) return;
      if (r.error) setError(r.error);
      else setMessages(r.messages);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [mealId, thread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    setError("");
    setMessages((m) => [
      ...m,
      {
        id: `tmp-${Date.now()}`,
        role: "user",
        content_md: msg,
        proposal: null,
        proposal_status: null,
        model_used: null,
        created_at: new Date().toISOString(),
      },
    ]);
    setText("");
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ meal_id: mealId, message: msg, thread }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      await load();
      setSending(false);
    }
  }

  async function decide(id: string, action: "accepter" | "refuser") {
    setError("");
    const res = await fetch("/api/coach/proposition", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message_id: id, action }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? `Erreur ${res.status}`);
    await load();
  }

  return (
    <div className="flex flex-col gap-3">
      {loaded && messages.length === 0 && (
        <p className="text-sm text-muted">Aucun échange pour l&apos;instant.</p>
      )}

      {messages.map((m) =>
        m.role === "user" ? (
          <div
            key={m.id}
            className="self-end max-w-[85%] rounded-2xl rounded-br-sm bg-accent text-on-accent px-4 py-2 text-sm whitespace-pre-wrap"
          >
            {m.content_md}
          </div>
        ) : (
          <div
            key={m.id}
            className="self-start max-w-[92%] rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3 text-sm flex flex-col gap-2"
          >
            <Markdown md={m.content_md} />
            {m.proposal && m.proposal.type === "seance" && (
              <SeanceCard
                p={m.proposal}
                status={m.proposal_status}
                onDecide={(a) => decide(m.id, a)}
              />
            )}
            {m.proposal && m.proposal.type !== "seance" && (
              <ProposalCard
                p={m.proposal}
                status={m.proposal_status}
                onDecide={(a) => decide(m.id, a)}
              />
            )}
            {m.model_used && (
              <p className="text-[11px] text-muted">Modèle : {m.model_used}</p>
            )}
          </div>
        )
      )}

      {sending && (
        <p className="self-start text-sm text-muted">Le coach réfléchit…</p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      <div ref={endRef} />

      <form onSubmit={send} className="flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="rounded-lg border border-border bg-card px-4 py-3 text-base"
        />
        <MicButton onText={(t) => setText((prev) => appendDictation(prev, t))} />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded-lg bg-accent text-on-accent py-3 font-semibold disabled:opacity-60"
        >
          {sending ? "Envoi…" : "Envoyer"}
        </button>
      </form>
    </div>
  );
}

function DecideButtons({
  status,
  onDecide,
  done,
}: {
  status: Message["proposal_status"];
  onDecide: (a: "accepter" | "refuser") => void | Promise<void>;
  done: string;
}) {
  const [busy, setBusy] = useState(false);
  if (status !== "proposee") {
    return <p className="font-semibold">{status === "acceptee" ? `✅ ${done}` : "❌ Refusée"}</p>;
  }
  const click = (a: "accepter" | "refuser") => async () => {
    setBusy(true);
    await onDecide(a);
    setBusy(false);
  };
  return (
    <div className="flex gap-2">
      <button
        disabled={busy}
        onClick={click("accepter")}
        className="flex-1 rounded-lg bg-accent text-on-accent py-2 font-semibold disabled:opacity-60"
      >
        Accepter
      </button>
      <button
        disabled={busy}
        onClick={click("refuser")}
        className="flex-1 rounded-lg border border-border bg-card py-2 disabled:opacity-60"
      >
        Refuser
      </button>
    </div>
  );
}

function SeanceCard({
  p,
  status,
  onDecide,
}: {
  p: SeanceProposal;
  status: Message["proposal_status"];
  onDecide: (a: "accepter" | "refuser") => void;
}) {
  const f = normalizeSessionFields(p.seance);
  const when = new Date(p.performed_at).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className="rounded-xl border border-accent bg-accent-soft p-3 flex flex-col gap-2">
      <p className="font-semibold">Enregistrer cette séance au journal ?</p>
      {p.raison && <p className="text-muted">{p.raison}</p>}
      <p>
        <span className="font-semibold">{kindLabel(f.kind)}</span>
        {f.title ? ` · ${f.title}` : ""} · {when}
        {f.duration_min ? ` · ${f.duration_min} min` : ""}
      </p>
      {f.exercises.length > 0 && (
        <ul className="list-disc pl-5">
          {f.exercises.map((e, i) => (
            <li key={i}>
              {e.nom}
              {e.detail ? ` : ${e.detail}` : ""}
            </li>
          ))}
        </ul>
      )}
      {f.repere && <p>Repère ★ : {f.repere}</p>}
      {(f.forme_avant != null || f.forme_apres != null) && (
        <p>
          Forme : {f.forme_avant ?? "?"} avant, {f.forme_apres ?? "?"} après
        </p>
      )}
      {f.douleurs && <p className="text-danger">Douleurs : {f.douleurs}</p>}
      {f.note && <p className="text-muted">{f.note}</p>}
      <DecideButtons status={status} onDecide={onDecide} done="Enregistrée au journal" />
    </div>
  );
}

function ProposalCard({
  p,
  status,
  onDecide,
}: {
  p: FicheProposal;
  status: Message["proposal_status"];
  onDecide: (a: "accepter" | "refuser") => void;
}) {
  return (
    <div className="rounded-xl border border-accent bg-accent-soft p-3 flex flex-col gap-2">
      <p className="font-semibold">
        Proposition pour la fiche « {FICHES[p.slug] ?? p.slug} »
      </p>
      {p.raison && <p className="text-muted">{p.raison}</p>}
      {p.ancien_texte.trim() ? (
        <>
          <p>
            <span className="font-semibold">Remplacer :</span>{" "}
            <span className="line-through">{p.ancien_texte}</span>
          </p>
          <p>
            <span className="font-semibold">Par :</span> {p.nouveau_texte}
          </p>
        </>
      ) : (
        <p>
          <span className="font-semibold">Ajouter :</span> {p.nouveau_texte}
        </p>
      )}
      <DecideButtons status={status} onDecide={onDecide} done="Acceptée, fiche mise à jour" />
    </div>
  );
}
