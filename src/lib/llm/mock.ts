import type {
  AnalyzeMealInput,
  ChatInput,
  ChatReply,
  CoachMealReply,
  LlmProvider,
  StructureSessionInput,
  StructureSessionReply,
} from "./types";

/** Fournisseur simulé : aucune clé requise. Sert aux tests et au premier
 *  démarrage avant configuration. Chaque réponse est clairement marquée. */
export class MockProvider implements LlmProvider {
  readonly name = "mock";

  async analyzeMeal(input: AnalyzeMealInput): Promise<CoachMealReply> {
    const hasPhoto = Boolean(input.imageBase64);
    return {
      verdict: "simule",
      resume: hasPhoto
        ? "Photo reçue (analyse simulée, aucune clé API configurée)."
        : "Repas noté sans photo (analyse simulée).",
      ajouts: [
        "Configurer ANTHROPIC_API_KEY pour obtenir une vraie analyse",
      ],
      commentaire: [
        "**Réponse simulée.** Le fournisseur LLM est en mode `mock` :",
        "aucun appel réel n'a été fait. Renseigne `ANTHROPIC_API_KEY` et",
        "`LLM_PROVIDER=anthropic` dans les variables d'environnement pour",
        "activer le vrai coach.",
        input.note ? `\n_Ta note a bien été enregistrée : « ${input.note} »_` : "",
      ].join(" "),
      // Valeurs fictives, pour que les jauges bougent en mode simulé.
      kcal_min: 450,
      kcal_max: 650,
      prot_min: 20,
      prot_max: 30,
      gluc_min: 50,
      gluc_max: 70,
      lip_min: 15,
      lip_max: 25,
      fib_min: 4,
      fib_max: 7,
      categories: ["proteines", "feculents"],
      hypotheses: "Estimation simulée (mode mock).",
      model: "mock",
    };
  }

  async chat(input: ChatInput): Promise<ChatReply> {
    const last = input.turns[input.turns.length - 1]?.content ?? "";
    return {
      text:
        "**Réponse simulée** (mode `mock`, aucun appel réel). " +
        `Ta question a bien été enregistrée : « ${last.slice(0, 200)} »`,
      proposal: null,
      model: "mock",
    };
  }

  /** Simulation : une ligne du récit = un exercice ; type deviné sur la
   *  première lettre (J, P, M, H, C) ou un mot-clé d'activité. */
  async structureSession(input: StructureSessionInput): Promise<StructureSessionReply> {
    const lines = input.text.split(/\r?\n|[.;]/).map((l) => l.trim()).filter(Boolean);
    const low = input.text.toLowerCase();
    const first = input.text.trim().charAt(0).toUpperCase();
    const kind = ["J", "P", "M", "H", "C"].includes(first) && /^[JPMHC]\b/.test(input.text.trim())
      ? first
      : (["surf", "trail", "ski", "padel", "tennis"].find((k) => low.includes(k)) ?? "autre");
    return {
      fields: {
        kind,
        title: "Séance (structuration simulée)",
        exercises: lines.slice(0, 12).map((l) => ({ nom: l.slice(0, 60), detail: "" })),
        note: "",
      },
      doutes: "Structuration simulée (mode mock) : vérifie chaque ligne.",
      model: "mock",
    };
  }
}
