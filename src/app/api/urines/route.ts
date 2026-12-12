import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseEatenAt } from "@/lib/journee";
import { normalizeUrine } from "@/lib/urines";

const UUID = /^[0-9a-f-]{36}$/i;

/** Calendrier mictionnel (décision 25) : heure, couleur, durée. */
export async function POST(request: Request) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const at = parseEatenAt(body.occurred_at);
  if (!at) return NextResponse.json({ error: "Heure invalide" }, { status: 400 });
  const v = normalizeUrine(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase
    .from("urinations")
    .insert({ user_id: user.id, occurred_at: at.toISOString(), ...v.value });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase.from("urinations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
