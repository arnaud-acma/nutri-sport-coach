/** Serveur MCP minimal (Model Context Protocol), transport HTTP
 *  « Streamable HTTP » en mode réponse JSON simple, sans flux : chaque POST
 *  reçoit sa réponse JSON-RPC. Fonctions pures, testées avec le client
 *  officiel du SDK (scripts/test-mcp.mts). Décision 29. */

export interface McpTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** readOnlyHint : lecture seule ; destructiveHint false : n'efface rien. */
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
  run(args: Record<string, unknown>): Promise<string>;
}

export interface ServerInfo {
  name: string;
  version: string;
  instructions?: string;
}

type Id = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: Id;
  method: string;
  params?: Record<string, unknown>;
}

export type JsonRpcResponse =
  | { jsonrpc: "2.0"; id: Id; result: unknown }
  | { jsonrpc: "2.0"; id: Id; error: { code: number; message: string } };

/** Versions du protocole reconnues (la plus récente en premier). */
export const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

/** Erreur « utilisateur » d'un outil : renvoyée au modèle comme résultat
 *  en erreur (isError), pas comme erreur de protocole. */
export class ToolInputError extends Error {}

const err = (id: Id, code: number, message: string): JsonRpcResponse => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

function isRequest(m: unknown): m is JsonRpcRequest {
  return !!m && typeof m === "object" && (m as { jsonrpc?: unknown }).jsonrpc === "2.0" && typeof (m as { method?: unknown }).method === "string";
}

/** Traite un message JSON-RPC. Renvoie null pour une notification ou une
 *  réponse du client (rien à répondre). */
export async function handleMessage(
  msg: unknown,
  tools: McpTool[],
  info: ServerInfo
): Promise<JsonRpcResponse | null> {
  if (!isRequest(msg)) {
    // Réponse du client à une requête du serveur (jamais émise ici) : ignorée.
    if (msg && typeof msg === "object" && "id" in msg && ("result" in msg || "error" in msg)) return null;
    return err(null, -32600, "Requête JSON-RPC invalide");
  }
  const isNotification = msg.id === undefined;
  if (isNotification) return null;
  const id = msg.id ?? null;
  const params = msg.params ?? {};

  switch (msg.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: info.name, version: info.version },
          ...(info.instructions ? { instructions: info.instructions } : {}),
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: tools.map((t) => ({
            name: t.name,
            ...(t.title ? { title: t.title } : {}),
            description: t.description,
            inputSchema: t.inputSchema,
            ...(t.annotations ? { annotations: t.annotations } : {}),
          })),
        },
      };
    case "tools/call": {
      const name = typeof params.name === "string" ? params.name : "";
      const tool = tools.find((t) => t.name === name);
      if (!tool) return err(id, -32602, `Outil inconnu : ${name}`);
      const args =
        params.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
      try {
        const text = await tool.run(args);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: false } };
      } catch (e) {
        const message =
          e instanceof ToolInputError
            ? e.message
            : `Erreur technique : ${e instanceof Error ? e.message : "inconnue"}`;
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: message }], isError: true } };
      }
    }
    case "resources/list":
      return { jsonrpc: "2.0", id, result: { resources: [] } };
    case "prompts/list":
      return { jsonrpc: "2.0", id, result: { prompts: [] } };
    default:
      return err(id, -32601, `Méthode non prise en charge : ${msg.method}`);
  }
}

/** Corps d'un POST : un message ou un lot. Renvoie le corps de réponse,
 *  ou null s'il n'y a que des notifications (HTTP 202 sans corps). */
export async function handleBody(
  body: unknown,
  tools: McpTool[],
  info: ServerInfo
): Promise<JsonRpcResponse | JsonRpcResponse[] | null> {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleMessage(m, tools, info)))).filter(
      (r): r is JsonRpcResponse => r !== null
    );
    return out.length ? out : null;
  }
  return handleMessage(body, tools, info);
}

/** Comparaison à durée constante (secret de l'URL). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || !a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
