import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseEatenAt } from "@/lib/journee";
import { normalizeSessionFields } from "@/lib/sport";

/** Journal des séances (décision 24) : enregistre une séance. */
export async function POST(request: Request) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const at = parseEatenAt(body.performed_at);
  if (!at) return NextResponse.json({ error: "Date invalide (60 jours en arrière au plus)" }, { status: 400 });
  const fields = normalizeSessionFields(body);
  const raw = typeof body.raw_text === "string" ? body.raw_text.trim().slice(0, 8000) || null : null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .insert({ user_id: user.id, performed_at: at.toISOString(), ...fields, raw_text: raw, source: "manuel" })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
