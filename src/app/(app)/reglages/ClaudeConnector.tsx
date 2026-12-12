import { cleanEnv } from "@/lib/env";
import { headers } from "next/headers";

/** Réglages : état du connecteur Claude (MCP). L'adresse complète n'est
 *  affichée que si le secret est configuré ; elle donne accès aux données. */
export default async function ClaudeConnector() {
  const secret = cleanEnv(process.env.MCP_SECRET);
  const ok = Boolean(secret && secret.length >= 32);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const url = ok ? `${proto}://${host}/api/mcp/${secret}` : "";
  return (
    <section className="rounded-xl border border-border bg-card p-4 text-sm flex flex-col gap-2">
      <h2 className="font-semibold">Connecteur Claude</h2>
      {ok ? (
        <>
          <p className="text-xs text-muted">
            Adresse à ajouter dans Claude comme connecteur personnalisé (voir
            docs/GUIDE-INSTALLATION.md). Elle donne accès en lecture et en écriture à tes
            données : ne la partage pas. Pour la révoquer, change MCP_SECRET dans Vercel.
          </p>
          <details>
            <summary className="cursor-pointer text-accent">Afficher l&apos;adresse</summary>
            <p className="mt-2 break-all font-mono text-xs select-all">{url}</p>
          </details>
        </>
      ) : (
        <p className="text-xs text-muted">
          Désactivé. Pour l&apos;activer : ajoute la variable MCP_SECRET (32 caractères au moins)
          dans Vercel, puis Redeploy.
        </p>
      )}
    </section>
  );
}
