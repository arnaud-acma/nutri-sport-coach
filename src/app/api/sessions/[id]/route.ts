import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseEatenAt } from "@/lib/journee";
import { normalizeSessionFields } from "@/lib/sport";

const UUID = /^[0-9a-f-]{36}$/i;

/** Modifie une séance (tous les champs sont renvoyés par le formulaire). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  // Une séance ancienne reste modifiable : on ne borne que le futur.
  const at = parseEatenAt(body.performed_at, Date.now(), 3650);
  if (!at) return NextResponse.json({ error: "Date invalide" }, { status: 400 });
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("training_sessions")
    .update(
      { performed_at: at.toISOString(), ...normalizeSessionFields(body), updated_at: new Date().toISOString() },
      { count: "exact" }
    )
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!count) return NextResponse.json({ error: "Séance introuvable" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase.from("training_sessions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
