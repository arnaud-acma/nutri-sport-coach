import { requireUser } from "@/lib/auth";
import { initialEntryTime } from "@/lib/journee";
import UrineForm from "./UrineForm";

export const dynamic = "force-dynamic";

export default async function NouvelleMiction({
  searchParams,
}: {
  searchParams: Promise<{ jour?: string }>;
}) {
  await requireUser();
  const { jour } = await searchParams;
  return <UrineForm initialTime={initialEntryTime(jour, 8, 0)} />;
}
