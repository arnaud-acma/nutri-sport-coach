import type { SupabaseClient } from "@supabase/supabase-js";
import { ToolInputError, type McpTool } from "@/lib/mcp/protocol";
import { buildCoachContext } from "@/lib/coach/context";
import { loadKnowledge } from "@/lib/coach/prompt";
import { analyzeIntake } from "@/lib/coach/analyze";
import { describeDay, loadDay } from "@/lib/journee-db";
import { describeTraining, fmtParis } from "@/lib/sport-db";
import { SLOTS, dayKey, isDayKey, parseEatenAt } from "@/lib/journee";
import { KIND_KEYS, kindLabel, normalizeSessionFields, sessionLine } from "@/lib/sport";
import { ANOMALIES, normalizeUrine, urineLine, urineStats } from "@/lib/urines";
import { MEDICATIONS, dailyLine, normalizeDailyPatch } from "@/lib/journal";

/** Outils exposés à Claude par le connecteur (décision 29).
 *  `supabase` est le client service (pas de session de navigateur) : les
 *  écritures portent toujours l'identifiant d'Arnaud (`userId`). Les
 *  lectures réutilisent les mêmes fonctions que l'appli et le coach. */
export function buildTools(supabase: SupabaseClient, userId: string): McpTool[] {
  const when = (v: unknown, label = "date_heure", maxDaysBack = 60) => {
    const d = parseEatenAt(v, Date.now(), maxDaysBack);
    if (!d) throw new ToolInputError(`${label} invalide : ISO 8601 attendu (ex. 2026-12-12T18:30:00+01:00), pas dans le futur, ${maxDaysBack} jours en arrière au plus.`);
    return d;
  };
  const READ = { readOnlyHint: true, destructiveHint: false };
  const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };

  return [
    {
      name: "resume_recent",
      title: "Résumé récent",
      description:
        "Ce que l'appli de suivi d'Arnaud sait de ses derniers jours : journées nutritionnelles des 7 " +
        "derniers jours (estimations, score, cibles), séances, calendrier mictionnel, selles, " +
        "pesées, puis programme d'entraînement et journal des séances sur 21 jours. À appeler " +
        "avant de conseiller Arnaud sur sa nutrition ou son entraînement.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: READ,
      async run() {
        const [ctx, training] = await Promise.all([
          buildCoachContext(supabase, null),
          describeTraining(supabase, { days: 21 }),
        ]);
        return `${ctx}\n\n## Entraînement\n${training}`;
      },
    },
    {
      name: "lire_journee",
      title: "Lire une journée",
      description:
        "Détail d'une journée (de 4 h à 4 h, heure de Paris) : prises alimentaires estimées, " +
        "totaux et reste à atteindre, séances, mictions, selles.",
      inputSchema: {
        type: "object",
        properties: { date: { type: "string", description: "AAAA-MM-JJ ; absent = aujourd'hui." } },
        additionalProperties: false,
      },
      annotations: READ,
      async run(args) {
        const key = typeof args.date === "string" && args.date ? args.date : dayKey(new Date());
        if (!isDayKey(key)) throw new ToolInputError("date invalide : AAAA-MM-JJ attendu.");
        const day = await loadDay(supabase, key);
        const lines = [describeDay(day)];
        lines.push("", "Séances :");
        lines.push(day.sessions.length ? day.sessions.map((s) => `- ${fmtParis(s.performed_at)} : ${sessionLine(s)}`).join("\n") : "(aucune)");
        lines.push("", "Mictions :");
        if (day.urines.length) {
          const st = urineStats(day.urines);
          lines.push(day.urines.map((u) => `- ${fmtParis(u.occurred_at)} : ${urineLine(u)}`).join("\n"));
          lines.push(`Total ${st.nombre}, dont ${st.nocturnes} entre 0 h et 6 h${st.couleurMoyenne != null ? `, couleur moyenne ${st.couleurMoyenne}/8` : ""}.`);
        } else lines.push("(rien de noté)");
        return lines.join("\n");
      },
    },
    {
      name: "lire_programme",
      title: "Lire le programme d'entraînement",
      description:
        "Programme d'entraînement actif (texte complet, semaine en cours, consignes, séances clés " +
        "faites) et journal des séances des 21 derniers jours.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: READ,
      async run() {
        return describeTraining(supabase, { days: 21, withPlanText: true });
      },
    },
    {
      name: "lire_fiches",
      title: "Lire les fiches de connaissance",
      description:
        "Fiches de connaissance d'Arnaud (profil, objectifs, positions, régime, santé, cuisine, " +
        "entraînement) : la source de référence sur lui dans l'appli.",
      inputSchema: {
        type: "object",
        properties: { slug: { type: "string", description: "Une seule fiche (ex. entrainement) ; absent = toutes." } },
        additionalProperties: false,
      },
      annotations: READ,
      async run(args) {
        const pages = await loadKnowledge(supabase);
        const sel = typeof args.slug === "string" && args.slug ? pages.filter((p) => p.slug === args.slug) : pages;
        if (!sel.length) throw new ToolInputError(`Fiche inconnue. Fiches : ${pages.map((p) => p.slug).join(", ")}.`);
        return sel.map((p) => `## ${p.title} (${p.slug})\n${p.content_md.trim() || "(vide)"}`).join("\n\n");
      },
    },
    {
      name: "enregistrer_seance",
      title: "Enregistrer une séance",
      description:
        "Ajoute au journal une séance qu'Arnaud a FAITE. N'invente aucun chiffre : ce qu'il n'a pas " +
        "dit reste vide. Demande-lui confirmation du contenu avant d'appeler l'outil.",
      inputSchema: {
        type: "object",
        properties: {
          date_heure: { type: "string", description: "ISO 8601 avec décalage (heure de Paris)." },
          type: {
            type: "string",
            enum: KIND_KEYS,
            description: "J jambes lourdes, P puissance et ski, M montée, H haut du corps, C côtes, ou activité libre.",
          },
          titre: { type: "string" },
          duree_min: { type: "integer" },
          forme_avant: { type: "integer", minimum: 0, maximum: 10 },
          forme_apres: { type: "integer", minimum: 0, maximum: 10 },
          repere: { type: "string", description: "Résultat de l'exercice repère ★." },
          exercices: {
            type: "array",
            items: {
              type: "object",
              properties: { nom: { type: "string" }, detail: { type: "string" } },
              required: ["nom"],
            },
          },
          douleurs: { type: "string" },
          note: { type: "string" },
        },
        required: ["date_heure", "type"],
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const at = when(args.date_heure);
        const fields = normalizeSessionFields(args);
        const { error } = await supabase.from("training_sessions").insert({
          user_id: userId,
          performed_at: at.toISOString(),
          ...fields,
          source: "claude",
        });
        if (error) throw new Error(error.message);
        return `Séance enregistrée : ${fmtParis(at.toISOString())}, ${sessionLine({ ...fields })}.`;
      },
    },
    {
      name: "enregistrer_pesee",
      title: "Enregistrer une pesée",
      description: "Enregistre le poids d'un jour (une pesée par jour : la nouvelle remplace l'ancienne).",
      inputSchema: {
        type: "object",
        properties: {
          date: { type: "string", description: "AAAA-MM-JJ" },
          poids_kg: { type: "number", minimum: 30, maximum: 200 },
          note: { type: "string", description: "Ex. à jeun, après les toilettes." },
        },
        required: ["date", "poids_kg"],
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const date = String(args.date ?? "");
        const kg = Number(args.poids_kg);
        if (!isDayKey(date)) throw new ToolInputError("date invalide : AAAA-MM-JJ attendu.");
        if (date > dayKey(new Date(Date.now() + 86400000))) throw new ToolInputError("date dans le futur.");
        if (!Number.isFinite(kg) || kg < 30 || kg > 200) throw new ToolInputError("poids_kg invalide (30 à 200).");
        const note = typeof args.note === "string" ? args.note.slice(0, 300) || null : null;
        const { error } = await supabase
          .from("weights")
          .upsert({ user_id: userId, measured_at: date, weight_kg: kg, note }, { onConflict: "user_id,measured_at" });
        if (error) throw new Error(error.message);
        return `Pesée enregistrée : ${date}, ${kg.toFixed(1)} kg${note ? ` (${note})` : ""}.`;
      },
    },
    {
      name: "enregistrer_miction",
      title: "Enregistrer une miction",
      description:
        "Calendrier mictionnel : heure, couleur sur l'échelle d'Armstrong (1 très clair à 8 foncé), " +
        "durée en secondes, éventuel signalement (rouge, marron, trouble, mousseuse).",
      inputSchema: {
        type: "object",
        properties: {
          date_heure: { type: "string", description: "ISO 8601 ; absent = maintenant." },
          couleur: { type: "integer", minimum: 1, maximum: 8 },
          duree_s: { type: "integer", minimum: 0, maximum: 600 },
          anomalie: { type: "string", enum: ANOMALIES.map((a) => a.key) },
          note: { type: "string" },
        },
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const at = when(args.date_heure);
        const v = normalizeUrine(args);
        if (!v.ok) throw new ToolInputError(v.error);
        const { error } = await supabase
          .from("urinations")
          .insert({ user_id: userId, occurred_at: at.toISOString(), ...v.value });
        if (error) throw new Error(error.message);
        return `Miction enregistrée : ${fmtParis(at.toISOString())}, ${urineLine(v.value)}.`;
      },
    },
    {
      name: "enregistrer_journal_du_jour",
      title: "Journal du jour : traitement et stress",
      description:
        "Note pour une journée si Arnaud a pris son traitement (méthylphénidate) et son stress " +
        "professionnel ressenti de 0 à 10. Seuls les champs donnés changent.",
      inputSchema: {
        type: "object",
        properties: {
          date: { type: "string", description: "AAAA-MM-JJ ; absent = aujourd'hui." },
          traitement: { type: "string", enum: [...MEDICATIONS] },
          traitement_pris: { type: "boolean" },
          stress: { type: "integer", minimum: 0, maximum: 10 },
          note: { type: "string" },
        },
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const day = typeof args.date === "string" && args.date ? args.date : dayKey(new Date());
        if (!isDayKey(day) || day > dayKey(new Date())) throw new ToolInputError("date invalide.");
        const patch: Record<string, unknown> = {};
        if ("traitement" in args) patch.medication = args.traitement;
        if ("traitement_pris" in args) patch.medication_taken = args.traitement_pris;
        if ("stress" in args) patch.stress = args.stress;
        if ("note" in args) patch.note = args.note;
        const v = normalizeDailyPatch(patch);
        if (!v.ok) throw new ToolInputError(v.error);
        const { data, error } = await supabase
          .from("daily_logs")
          .upsert({ user_id: userId, day, ...v.value, updated_at: new Date().toISOString() }, { onConflict: "user_id,day" })
          .select("medication,medication_taken,stress,note")
          .single();
        if (error) throw new Error(error.message);
        return `Journal du ${day} : ${dailyLine(data)}.`;
      },
    },
    {
      name: "enregistrer_selles",
      title: "Enregistrer des selles",
      description: "Journal des selles : type sur l'échelle de Bristol (1 à 7), flottent ou non, remarque.",
      inputSchema: {
        type: "object",
        properties: {
          date_heure: { type: "string", description: "ISO 8601 ; absent = maintenant." },
          bristol: { type: "integer", minimum: 1, maximum: 7 },
          flottent: { type: "boolean" },
          note: { type: "string" },
        },
        required: ["bristol"],
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const at = when(args.date_heure);
        const b = Number(args.bristol);
        if (!Number.isInteger(b) || b < 1 || b > 7) throw new ToolInputError("bristol invalide (1 à 7).");
        const { error } = await supabase.from("stools").insert({
          user_id: userId,
          occurred_at: at.toISOString(),
          bristol: b,
          flottent: typeof args.flottent === "boolean" ? args.flottent : null,
          note: typeof args.note === "string" ? args.note.slice(0, 500) || null : null,
        });
        if (error) throw new Error(error.message);
        return `Selles enregistrées : ${fmtParis(at.toISOString())}, Bristol ${b}.`;
      },
    },
    {
      name: "enregistrer_repas",
      title: "Enregistrer un repas ou une collation",
      description:
        "Enregistre une prise décrite en texte (sans photo). Le coach de l'appli l'estime en " +
        "fourchette (calories, protéines, glucides, lipides, fibres) comme dans l'appli ; " +
        "l'estimation est renvoyée.",
      inputSchema: {
        type: "object",
        properties: {
          date_heure: { type: "string", description: "ISO 8601 ; absent = maintenant." },
          creneau: { type: "string", enum: [...SLOTS] },
          description: { type: "string", description: "Ce qui a été mangé, avec les quantités connues." },
        },
        required: ["creneau", "description"],
        additionalProperties: false,
      },
      annotations: WRITE,
      async run(args) {
        const at = when(args.date_heure);
        const slot = String(args.creneau ?? "");
        if (!(SLOTS as readonly string[]).includes(slot)) throw new ToolInputError(`creneau invalide : ${SLOTS.join(", ")}.`);
        const note = String(args.description ?? "").trim().slice(0, 2000);
        if (!note) throw new ToolInputError("description vide.");
        const { feedback, columns } = await analyzeIntake({ supabase, mealType: slot, note, eatenAt: at });
        const { error } = await supabase
          .from("meals")
          .insert({ user_id: userId, eaten_at: at.toISOString(), meal_type: slot, note, ...columns });
        if (error) throw new Error(error.message);
        const r = (a: number | null, b: number | null, u: string) => (a == null || b == null ? "non estimé" : a === b ? `${a} ${u}` : `${a} à ${b} ${u}`);
        return [
          `Prise enregistrée : ${slot}, ${fmtParis(at.toISOString())}.`,
          `Estimation : ${r(feedback.kcal_min, feedback.kcal_max, "kcal")}, protéines ${r(feedback.prot_min, feedback.prot_max, "g")}.`,
          feedback.resume ? `Résumé du coach : ${feedback.resume}` : "",
          feedback.ajouts.length ? `Ajouts suggérés : ${feedback.ajouts.join(" ; ")}` : "",
          feedback.hypotheses ? `Hypothèses : ${feedback.hypotheses}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      },
    },
  ];
}

export const SERVER_INFO = {
  name: "suivi-arnaud",
  version: "2.0.0",
  instructions:
    "Appli de suivi nutrition et sport d'Arnaud (données réelles, personnelles). Lis avant " +
    "d'écrire (resume_recent, lire_journee, lire_programme). N'enregistre que ce qu'Arnaud a " +
    "dit ou confirmé, sans inventer de chiffre. Les estimations nutritionnelles sont des " +
    "fourchettes, pas des mesures. Types de séance : " +
    KIND_KEYS.map((k) => `${k} (${kindLabel(k)})`).join(", ") +
    ".",
};
