"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Suppression d'une entrée simple (selles, miction) via son API. */
export default function DeleteEntryButton({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!confirm("Supprimer cette entrée ?")) return;
    setBusy(true);
    const res = await fetch(url, { method: "DELETE" });
    setBusy(false);
    if (res.ok) router.refresh();
    else alert("Suppression impossible");
  }
  return (
    <button onClick={remove} disabled={busy} className="text-xs text-danger underline disabled:opacity-50">
      Supprimer
    </button>
  );
}
