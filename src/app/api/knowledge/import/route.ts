import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { normalizeSessionFields, parsePlanImport } from "@/lib/sport";

interface ImportPage {
  slug: string;
  title?: string;
  content_md: string;
}

/** Import en masse (connaissance-initiale.json, donnees-sport.json) :
 *  - pages : fiches ; chaque fiche écrasée est d'abord archivée ;
 *  - plan : programme d'entraînement ; il devient le programme actif
 *    (un programme de même titre et même date de début est remplacé) ;
 *  - sessions : séances passées ; une séance déjà présente (même type,
 *    même minute) n'est pas dupliquée.
 *  Chaque partie est facultative. */
export async function POST(request: Request) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  }
  const body = (await request.json()) as {
    pages?: ImportPage[];
    plan?: unknown;
    sessions?: unknown[];
  };
  const pages = Array.isArray(body.pages) ? body.pages : [];
  const sessions = Array.isArray(body.sessions) ? body.sessions : [];
  if (!pages.length && !body.plan && !sessions.length) {
    return NextResponse.json(
      { error: "Format attendu : { pages?: [...], plan?: {...}, sessions?: [...] }" },
      { status: 400 }
    );
  }
  const plan = body.plan ? parsePlanImport(body.plan) : null;
  if (plan && !plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });

  const supabase = await createClient();
  let imported = 0;

  for (const p of pages) {
    if (!p.slug || typeof p.content_md !== "string") continue;
    const { data: existing } = await supabase
      .from("knowledge_pages")
      .select("id,content_md")
      .eq("slug", p.slug)
      .maybeSingle();

    if (existing) {
      if (existing.content_md.trim()) {
        await supabase.from("knowledge_revisions").insert({
          page_id: existing.id,
          content_md: existing.content_md,
          note: "Avant import",
        });
      }
      const { error } = await supabase
        .from("knowledge_pages")
        .update({
          content_md: p.content_md,
          ...(p.title ? { title: p.title } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (!error) imported++;
    } else {
      const { error } = await supabase.from("knowledge_pages").insert({
        slug: p.slug,
        title: p.title ?? p.slug,
        content_md: p.content_md,
      });
      if (!error) imported++;
    }
  }

  let planImported = false;
  if (plan?.ok) {
    const { data: same } = await supabase
      .from("training_plans")
      .select("id")
      .eq("title", plan.plan.title)
      .eq("start_date", plan.plan.start_date)
      .maybeSingle();
    await supabase.from("training_plans").update({ active: false }).eq("active", true);
    const row = { ...plan.plan, active: true, updated_at: new Date().toISOString() };
    const { error } = same
      ? await supabase.from("training_plans").update(row).eq("id", same.id)
      : await supabase.from("training_plans").insert({ ...row, user_id: user.id });
    if (error) return NextResponse.json({ error: `Programme : ${error.message}` }, { status: 500 });
    planImported = true;
  }

  let sessionsImported = 0;
  let sessionsSkipped = 0;
  for (const raw of sessions) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const at = new Date(String(r.performed_at ?? ""));
    if (Number.isNaN(at.getTime())) {
      sessionsSkipped++;
      continue;
    }
    const fields = normalizeSessionFields(r);
    const minute = new Date(Math.floor(at.getTime() / 60000) * 60000);
    const { data: dup } = await supabase
      .from("training_sessions")
      .select("id")
      .eq("kind", fields.kind)
      .gte("performed_at", minute.toISOString())
      .lt("performed_at", new Date(minute.getTime() + 60000).toISOString())
      .limit(1);
    if (dup?.length) {
      sessionsSkipped++;
      continue;
    }
    const { error } = await supabase.from("training_sessions").insert({
      user_id: user.id,
      performed_at: at.toISOString(),
      ...fields,
      raw_text: typeof r.raw_text === "string" ? r.raw_text : null,
      source: "import",
    });
    if (error) sessionsSkipped++;
    else sessionsImported++;
  }

  return NextResponse.json({ imported, planImported, sessionsImported, sessionsSkipped });
}
