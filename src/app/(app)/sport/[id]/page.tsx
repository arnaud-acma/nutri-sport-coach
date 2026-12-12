import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadSession } from "@/lib/sport-db";
import SeanceForm from "@/components/SeanceForm";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

const SOURCES: Record<string, string> = {
  manuel: "saisie dans l'appli",
  coach: "proposée par le coach sport, validée",
  import: "importée",
  claude: "enregistrée depuis Claude",
};

export default async function Seance({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const s = await loadSession(await createClient(), id);
  if (!s) notFound();
  return (
    <div className="flex flex-col gap-3">
      <Link href="/sport" className="text-sm text-accent">← Sport</Link>
      <p className="text-xs text-muted">Origine : {SOURCES[s.source] ?? s.source}</p>
      <SeanceForm
        initial={{
          id: s.id,
          performed_at: s.performed_at,
          kind: s.kind,
          title: s.title ?? "",
          duration_min: s.duration_min,
          forme_avant: s.forme_avant,
          forme_apres: s.forme_apres,
          repere: s.repere ?? "",
          exercises: s.exercises,
          douleurs: s.douleurs ?? "",
          note: s.note ?? "",
          raw_text: s.raw_text ?? "",
        }}
      />
    </div>
  );
}
