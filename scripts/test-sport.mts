// Tests des fonctions pures du sport et du calendrier mictionnel.
// Lancer : node scripts/test-sport.mts
import assert from "node:assert/strict";
import {
  cleanExercises,
  normalizeSessionFields,
  parsePlanImport,
  sessionLine,
  weekFor,
  weekRange,
  weekStatus,
} from "../src/lib/sport.ts";
import { dureeLabel, normalizeUrine, urineLine, urineStats } from "../src/lib/urines.ts";
import { parseEatenAt } from "../src/lib/journee.ts";
import { appendDictation } from "../src/components/dictation.ts";
import { dailyLine, normalizeDailyPatch } from "../src/lib/journal.ts";

let n = 0;
const test = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log(`ok - ${name}`);
};

const plan = {
  weeks: [
    { code: "S1", debut: "2026-11-22", fin: "2026-11-29", phase: "Construire", consignes: { J: "4 × 6" } },
    { code: "S2", debut: "2026-11-30", fin: "2026-12-06", phase: "Construire", consignes: {} },
  ],
};

test("semaine du programme", () => {
  assert.equal(weekFor(plan, "2026-11-22")?.code, "S1");
  assert.equal(weekFor(plan, "2026-11-29")?.code, "S1");
  assert.equal(weekFor(plan, "2026-11-30")?.code, "S2");
  assert.equal(weekFor(plan, "2026-12-07"), null);
});

test("semaine hors programme = lundi au dimanche", () => {
  assert.deepEqual(weekRange(plan, "2026-12-12"), { debut: "2026-12-07", fin: "2026-12-13" }); // samedi
  assert.deepEqual(weekRange(null, "2026-12-07"), { debut: "2026-12-07", fin: "2026-12-13" }); // lundi
  assert.deepEqual(weekRange(null, "2026-12-13"), { debut: "2026-12-07", fin: "2026-12-13" }); // dimanche
  assert.deepEqual(weekRange(plan, "2026-11-25"), { debut: "2026-11-22", fin: "2026-11-29" });
});

test("séances clés faites dans la semaine (jour de 4 h à 4 h)", () => {
  const ks = [
    { code: "J", nom: "Jambes" },
    { code: "P", nom: "Puissance" },
  ];
  const sessions = [
    { kind: "J" as const, performed_at: "2026-11-22T20:00:00Z" },
    { kind: "J" as const, performed_at: "2026-11-24T10:00:00Z" },
    // 30 novembre à 2 h du matin, heure de Paris : compte pour le 29 (S1)
    { kind: "P" as const, performed_at: "2026-11-30T01:00:00Z" },
    { kind: "P" as const, performed_at: "2026-12-01T10:00:00Z" },
  ];
  assert.deepEqual(weekStatus(ks, sessions, { debut: "2026-11-22", fin: "2026-11-29" }), [
    { code: "J", nom: "Jambes", faites: 2 },
    { code: "P", nom: "Puissance", faites: 1 },
  ]);
});

test("normalisation d'une séance (formulaire, coach, MCP)", () => {
  const f = normalizeSessionFields({
    type: "J",
    titre: "  J maison ",
    duree_min: "50",
    forme_avant: 7,
    forme_apres: 11,
    exercices: [{ nom: "Pistol", detail: "3 × 6" }, "Nordic curl", { nom: "", detail: "" }, 42],
    douleurs: " ",
  });
  assert.equal(f.kind, "J");
  assert.equal(f.title, "J maison");
  assert.equal(f.duration_min, 50);
  assert.equal(f.forme_avant, 7);
  assert.equal(f.forme_apres, null); // hors 0 à 10
  assert.deepEqual(f.exercises, [
    { nom: "Pistol", detail: "3 × 6" },
    { nom: "Nordic curl", detail: "" },
  ]);
  assert.equal(f.douleurs, null);
  assert.equal(normalizeSessionFields({ kind: "crossfit" }).kind, "autre");
  assert.equal(cleanExercises("x").length, 0);
});

test("ligne lisible d'une séance", () => {
  const l = sessionLine({
    kind: "P",
    title: null,
    duration_min: 45,
    forme_avant: 7,
    forme_apres: null,
    repere: "bloc 4 × 75 s",
    douleurs: null,
    note: null,
    exercises: [{ nom: "Sauts", detail: "4 × 5" }],
  });
  assert.equal(l, "P : puissance et ski · 45 min · forme 7 avant, ? après (sur 10) · repère ★ : bloc 4 × 75 s · exercices : Sauts (4 × 5)");
});

test("import du programme", () => {
  const ok = parsePlanImport({
    title: "Plan",
    start_date: "2026-11-22",
    end_date: "2027-01-08",
    weeks: [
      { code: "S2", debut: "2026-11-30", fin: "2026-12-06", phase: "B", consignes: { J: "x", P: "" } },
      { code: "S1", debut: "2026-11-22", fin: "2026-11-29", phase: "A" },
    ],
    key_sessions: [{ code: "J", nom: "Jambes" }, { code: "Z", nom: "?" }],
  });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.plan.weeks.map((w) => w.code), ["S1", "S2"]);
    assert.deepEqual(ok.plan.weeks[1].consignes, { J: "x" });
    assert.deepEqual(ok.plan.key_sessions, [{ code: "J", nom: "Jambes" }]);
  }
  assert.equal(parsePlanImport({ title: "P", start_date: "2026-12-01", end_date: "2026-11-01" }).ok, false);
  assert.equal(parsePlanImport({ title: "", start_date: "2026-11-01", end_date: "2026-12-01" }).ok, false);
  assert.equal(
    parsePlanImport({ title: "P", start_date: "2026-11-01", end_date: "2026-12-01", weeks: [{ debut: "x", fin: "y" }] }).ok,
    false
  );
});

test("calendrier mictionnel : saisie", () => {
  const ok = normalizeUrine({ couleur: "3", duree_s: 24.6, note: " " });
  assert.deepEqual(ok, { ok: true, value: { couleur: 3, anomalie: null, duree_s: 25, note: null } });
  assert.equal(normalizeUrine({ couleur: 9 }).ok, false);
  assert.equal(normalizeUrine({ couleur: 2.5 }).ok, false);
  assert.equal(normalizeUrine({ duree_s: 601 }).ok, false);
  assert.equal(normalizeUrine({ anomalie: "verte" }).ok, false);
  assert.equal(normalizeUrine({}).ok, false);
  assert.equal(normalizeUrine({ anomalie: "rouge" }).ok, true);
});

test("calendrier mictionnel : affichage et bilan", () => {
  assert.equal(dureeLabel(25), "25 s");
  assert.equal(dureeLabel(65), "1 min 05 s");
  assert.equal(urineLine({ couleur: 4, anomalie: null, duree_s: 30, note: null }), "couleur 4/8, durée 30 s");
  assert.equal(urineLine({ couleur: null, anomalie: "trouble", duree_s: null, note: "brûlure" }), "signalé : trouble, brûlure");
  const st = urineStats([
    { occurred_at: "2026-12-11T23:30:00Z", couleur: 2, duree_s: 20 }, // 0 h 30 à Paris : nocturne
    { occurred_at: "2026-12-12T07:00:00Z", couleur: 5, duree_s: 31 }, // 8 h
    { occurred_at: "2026-12-12T12:00:00Z", couleur: null, duree_s: null },
  ]);
  assert.deepEqual(st, { nombre: 3, nocturnes: 1, couleurMoyenne: 3.5, dureeMoyenne: 26 });
});

test("date de séance : borne en arrière paramétrable", () => {
  const now = Date.parse("2026-12-12T10:00:00Z");
  assert.equal(parseEatenAt("2026-09-01T10:00:00Z", now), null);
  assert.ok(parseEatenAt("2026-09-01T10:00:00Z", now, 3650));
  assert.equal(parseEatenAt("2026-12-12T11:00:00Z", now, 3650), null); // futur
});

test("dictée : ajout au texte", () => {
  assert.equal(appendDictation("", "bonjour"), "bonjour");
  assert.equal(appendDictation("pistol", "3 séries"), "pistol 3 séries");
  assert.equal(appendDictation("ligne\n", "suite"), "ligne\nsuite");
  assert.equal(appendDictation("x", ""), "x");
});

test("journal du jour", () => {
  assert.deepEqual(normalizeDailyPatch({ medication: "Medikinet", medication_taken: true }), {
    ok: true,
    value: { medication: "Medikinet", medication_taken: true },
  });
  assert.deepEqual(normalizeDailyPatch({ stress: 7 }), { ok: true, value: { stress: 7 } });
  assert.equal(normalizeDailyPatch({ stress: 11 }).ok, false);
  assert.equal(normalizeDailyPatch({ stress: 2.5 }).ok, false);
  assert.equal(normalizeDailyPatch({ medication: "Doliprane" }).ok, false);
  assert.equal(normalizeDailyPatch({ medication_taken: "oui" }).ok, false);
  assert.equal(normalizeDailyPatch({}).ok, false);
  assert.equal(dailyLine({ medication: "Medikinet", medication_taken: false, stress: 8, note: null }), "Medikinet NON pris, stress pro 8/10");
  assert.equal(dailyLine({ medication: null, medication_taken: null, stress: null, note: null }), "traitement non renseigné, stress pro non renseigné");
});

console.log(`${n} tests passent.`);
