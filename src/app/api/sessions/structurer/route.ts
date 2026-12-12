import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildStructureSessionPrompt, loadKnowledge } from "@/lib/coach/prompt";
import { describeTraining } from "@/lib/sport-db";
import { getProvider } from "@/lib/llm";
import { normalizeSessionFields } from "@/lib/sport";

export const maxDuration = 60;

/** Récit dicté ou écrit → brouillon de séance structuré. Rien n'est
 *  enregistré : Arnaud relit, corrige, puis enregistre. */
export async function POST(request: Request) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { text?: string };
  const text = (body.text ?? "").trim().slice(0, 8000);
  if (!text) return NextResponse.json({ error: "Récit vide" }, { status: 400 });
  const supabase = await createClient();
  try {
    const [pages, training] = await Promise.all([
      loadKnowledge(supabase),
      describeTraining(supabase, { days: 14 }),
    ]);
    const r = await getProvider().structureSession({
      systemPrompt: buildStructureSessionPrompt(pages, training),
      text,
    });
    return NextResponse.json({ draft: normalizeSessionFields(r.fields), doutes: r.doutes, model: r.model });
  } catch (err) {
    return NextResponse.json(
      { error: `Le coach n'a pas pu structurer : ${err instanceof Error ? err.message : "erreur inconnue"}` },
      { status: 502 }
    );
  }
}
