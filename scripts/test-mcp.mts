// Test du serveur MCP (src/lib/mcp/protocol.ts) avec le client OFFICIEL du
// SDK MCP, sur un vrai serveur HTTP local et des outils factices.
// Lancer : node scripts/test-mcp.mts
import assert from "node:assert/strict";
import http from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { handleBody, safeEqual, ToolInputError, type McpTool } from "../src/lib/mcp/protocol.ts";

const calls: Record<string, unknown>[] = [];
const tools: McpTool[] = [
  {
    name: "lire",
    description: "lecture",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    run: async () => "contenu lu",
  },
  {
    name: "ecrire",
    description: "écriture",
    inputSchema: { type: "object", properties: { x: { type: "integer" } }, required: ["x"] },
    run: async (a) => {
      calls.push(a);
      if (a.x === 0) throw new ToolInputError("x doit être non nul");
      if (a.x === -1) throw new Error("panne");
      return `écrit ${a.x}`;
    },
  },
];

const server = http.createServer(async (req, res) => {
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  let raw = "";
  for await (const c of req) raw += c;
  const out = await handleBody(JSON.parse(raw), tools, { name: "test", version: "1", instructions: "consignes" });
  if (out === null) {
    res.writeHead(202).end();
    return;
  }
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
});
await new Promise<void>((r) => server.listen(0, r));
const port = (server.address() as { port: number }).port;

const client = new Client({ name: "test-client", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
console.log("ok - initialize (version négociée :", client.getServerVersion()?.name, ")");
assert.equal(client.getInstructions(), "consignes");

const list = await client.listTools();
assert.deepEqual(list.tools.map((t) => t.name), ["lire", "ecrire"]);
assert.equal(list.tools[0].annotations?.readOnlyHint, true);
console.log("ok - tools/list");

const r1 = await client.callTool({ name: "lire", arguments: {} });
assert.equal((r1.content as { text: string }[])[0].text, "contenu lu");
assert.equal(r1.isError, false);
const r2 = await client.callTool({ name: "ecrire", arguments: { x: 3 } });
assert.equal((r2.content as { text: string }[])[0].text, "écrit 3");
assert.deepEqual(calls[0], { x: 3 });
console.log("ok - tools/call");

const r3 = await client.callTool({ name: "ecrire", arguments: { x: 0 } });
assert.equal(r3.isError, true);
assert.equal((r3.content as { text: string }[])[0].text, "x doit être non nul");
const r4 = await client.callTool({ name: "ecrire", arguments: { x: -1 } });
assert.equal(r4.isError, true);
assert.match((r4.content as { text: string }[])[0].text, /Erreur technique : panne/);
console.log("ok - erreurs d'outil renvoyées au modèle (isError)");

await assert.rejects(client.callTool({ name: "inconnu", arguments: {} }));
console.log("ok - outil inconnu refusé");

await client.ping();
console.log("ok - ping");
await client.close();
server.close();

// Lot et notifications
const batch = await handleBody(
  [
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 7, method: "ping" },
  ],
  tools,
  { name: "t", version: "1" }
);
assert.deepEqual(batch, [{ jsonrpc: "2.0", id: 7, result: {} }]);
assert.equal(await handleBody({ jsonrpc: "2.0", method: "notifications/initialized" }, tools, { name: "t", version: "1" }), null);
const bad = await handleBody({ foo: 1 }, tools, { name: "t", version: "1" });
assert.equal((bad as { error: { code: number } }).error.code, -32600);
console.log("ok - lots, notifications, requête invalide");

assert.equal(safeEqual("abc", "abc"), true);
assert.equal(safeEqual("abc", "abd"), false);
assert.equal(safeEqual("", ""), false);
assert.equal(safeEqual("ab", "abc"), false);
console.log("ok - comparaison du secret");
console.log("Tous les tests MCP passent.");
