import { requireUser } from "@/lib/auth";
import CoachThread from "@/components/CoachThread";

export const dynamic = "force-dynamic";

export default async function CoachSport() {
  await requireUser();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Coach sport</h1>
      <p className="text-sm text-muted">
        Le coach lit tes fiches (dont Entraînement), le programme complet, ton journal des 21
        derniers jours, tes pesées et ton énergie de la semaine. Raconte une séance faite : il te
        propose de l&apos;enregistrer, tu valides d&apos;un clic.
      </p>
      <CoachThread
        mealId={null}
        thread="sport"
        placeholder="Ex. : qu'est-ce que je fais ce soir ? J'ai 45 min, les enfants sont là."
      />
    </div>
  );
}
