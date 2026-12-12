import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { initialEntryTime } from "@/lib/journee";
import { isKind } from "@/lib/sport";
import SeanceForm from "@/components/SeanceForm";

export const dynamic = "force-dynamic";

export default async function NouvelleSeance({
  searchParams,
}: {
  searchParams: Promise<{ jour?: string; type?: string }>;
}) {
  await requireUser();
  const { jour, type } = await searchParams;
  return (
    <div className="flex flex-col gap-3">
      <Link href="/sport" className="text-sm text-accent">← Sport</Link>
      <SeanceForm
        initial={{
          performed_at: initialEntryTime(jour, 18, 0),
          kind: isKind(type) ? type : null,
          title: "",
          duration_min: null,
          forme_avant: null,
          forme_apres: null,
          repere: "",
          exercises: [],
          douleurs: "",
          note: "",
          raw_text: "",
        }}
      />
    </div>
  );
}
