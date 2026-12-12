import { NextResponse } from "next/server";
import { cleanEnv } from "@/lib/env";
import { createServiceClient, isConfigured } from "@/lib/supabase/server";
import { handleBody, safeEqual } from "@/lib/mcp/protocol";
import { SERVER_INFO, buildTools } from "@/lib/mcp/tools";

export const maxDuration = 60;

/** Connecteur Claude (MCP, décision 29). L'adresse contient un secret
 *  (variable MCP_SECRET) : quiconque a l'adresse complète lit et écrit
 *  les données. Sans MCP_SECRET, le connecteur est désactivé (404). */

let ownerId: string | null = null;

async function findOwnerId(): Promise<string | null> {
  if (ownerId) return ownerId;
  const email = cleanEnv(process.env.OWNER_EMAIL)?.toLowerCase();
  if (!email) return null;
  const service = createServiceClient();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Lecture du compte : ${error.message}`);
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return (ownerId = u.id);
    if (data.users.length < 100) break;
  }
  return null;
}

function authorized(secret: string): boolean {
  const expected = cleanEnv(process.env.MCP_SECRET);
  // Secret trop court = connecteur désactivé (protection contre une
  // variable mal remplie).
  return Boolean(expected && expected.length >= 32 && safeEqual(secret, expected));
}

export async function POST(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (!authorized(secret) || !isConfigured()) return new NextResponse("Not found", { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalide" } },
      { status: 400 }
    );
  }

  let userId: string | null;
  try {
    userId = await findOwnerId();
  } catch (e) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32603, message: e instanceof Error ? e.message : "Erreur" } },
      { status: 500 }
    );
  }
  if (!userId) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32603, message: "Compte OWNER_EMAIL introuvable" } },
      { status: 500 }
    );
  }

  const out = await handleBody(body, buildTools(createServiceClient(), userId), SERVER_INFO);
  if (out === null) return new NextResponse(null, { status: 202 });
  return NextResponse.json(out);
}

/** Pas de flux serveur vers client : GET non pris en charge (prévu par le
 *  transport Streamable HTTP). */
export async function GET(_request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (!authorized(secret)) return new NextResponse("Not found", { status: 404 });
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (!authorized(secret)) return new NextResponse("Not found", { status: 404 });
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}
