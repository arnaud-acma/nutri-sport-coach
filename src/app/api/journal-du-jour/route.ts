import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey, isDayKey } from "@/lib/journee";
import { normalizeDailyPatch } from "@/lib/journal";

/** Journal du jour (décision 31) : mise à jour partielle d'une journée. */
export async function PUT(request: Request) {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const day = typeof body.day === "string" ? body.day : "";
  if (!isDayKey(day) || day > dayKey(new Date())) {
    return NextResponse.json({ error: "Journée invalide" }, { status: 400 });
  }
  const { day: _d, ...rest } = body;
  void _d;
  const v = normalizeDailyPatch(rest);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase
    .from("daily_logs")
    .upsert(
      { user_id: user.id, day, ...v.value, updated_at: new Date().toISOString() },
      { onConflict: "user_id,day" }
    );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
