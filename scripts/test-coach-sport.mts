// Adaptateur Anthropic, partie sport : forme des requêtes et lecture des
// réponses (outils), avec un faux fetch. Aucun appel réseau.
// Lancer : node scripts/test-coach-sport.mts
import assert from "node:assert/strict";
import { AnthropicProvider } from "../src/lib/llm/anthropic.ts";

let lastBody: Record<string, unknown> = {};
function fakeFetch(content: unknown[]) {
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    lastBody = JSON.parse(init.body);
    return new Response(JSON.stringify({ model: "m-test", stop_reason: "tool_use", content }), { status: 200 });
  }) as typeof fetch;
}
const p = new AnthropicProvider("cle", "m");
const names = () => (lastBody.tools as { name: string }[]).map((t) => t.name);

fakeFetch([
  { type: "text", text: "Bien joué." },
  {
    type: "tool_use",
    name: "proposer_enregistrement_seance",
    input: {
      performed_at: "2026-12-12T18:30:00+01:00",
      kind: "J",
      exercises: [{ nom: "Pistol", detail: "3 × 6" }],
      raison: "J de ce soir",
    },
  },
]);
let r = await p.chat({ systemPrompt: "s", turns: [{ role: "user", content: "fait" }], thread: "sport" });
assert.deepEqual(names(), ["proposer_modif_fiche", "proposer_enregistrement_seance"]);
assert.equal(r.text, "Bien joué.");
assert.equal(r.proposal?.type, "seance");
assert.equal(r.proposal && "performed_at" in r.proposal ? r.proposal.performed_at : "", "2026-12-12T17:30:00.000Z");
console.log("ok - coach sport : proposition de séance lue");

fakeFetch([{ type: "tool_use", name: "proposer_modif_fiche", input: { slug: "entrainement", ancien_texte: "", nouveau_texte: "- barre de traction achetée", raison: "matériel" } }]);
r = await p.chat({ systemPrompt: "s", turns: [{ role: "user", content: "x" }], thread: "sport" });
assert.equal(r.proposal?.type, "fiche");
assert.equal(r.text, "Je te propose de mettre à jour une fiche :");
console.log("ok - fiche entrainement acceptée comme cible");

fakeFetch([{ type: "text", text: "Réponse" }, { type: "tool_use", name: "proposer_enregistrement_seance", input: { performed_at: "pas une date", kind: "J", exercises: [], raison: "" } }]);
r = await p.chat({ systemPrompt: "s", turns: [{ role: "user", content: "x" }], thread: "sport" });
assert.equal(r.proposal, null);
console.log("ok - date invalide : pas de proposition");

fakeFetch([{ type: "text", text: "ok" }]);
await p.chat({ systemPrompt: "s", turns: [{ role: "user", content: "x" }] });
assert.deepEqual(names(), ["proposer_modif_fiche"]);
console.log("ok - fil nutrition : pas d'outil séance");

fakeFetch([{ type: "tool_use", name: "structurer_seance", input: { kind: "P", exercises: [{ nom: "Sauts", detail: "4 × 5" }], doutes: "durée non donnée" } }]);
const s = await p.structureSession({ systemPrompt: "s", text: "P ce matin" });
assert.equal(s.fields.kind, "P");
assert.equal(s.doutes, "durée non donnée");
assert.equal("doutes" in s.fields, false);
assert.ok(String((lastBody.messages as { content: string }[])[0].content).includes("P ce matin"));
console.log("ok - structuration d'un récit");

fakeFetch([{ type: "text", text: "je ne sais pas" }]);
const s2 = await p.structureSession({ systemPrompt: "s", text: "récit" });
assert.equal(s2.fields.kind, "autre");
assert.equal(s2.fields.note, "récit");
console.log("ok - repli si le modèle n'appelle pas l'outil");
