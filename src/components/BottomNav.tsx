"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Dumbbell, House, MessageCircle, Scale, Settings, type LucideIcon } from "lucide-react";

const TABS: readonly { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Accueil", icon: House },
  { href: "/historique", label: "Historique", icon: CalendarDays },
  { href: "/sport", label: "Sport", icon: Dumbbell },
  { href: "/coach", label: "Coach", icon: MessageCircle },
  { href: "/poids", label: "Poids", icon: Scale },
  { href: "/reglages", label: "Réglages", icon: Settings },
];

/** Icône qui pulse tant que l'onglet touché n'est pas affiché. */
function TabIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <Icon
      aria-hidden
      size={22}
      strokeWidth={active ? 2.2 : 1.7}
      className={pending ? "nav-pending" : ""}
    />
  );
}

function isActive(href: string, pathname: string): boolean {
  if (href === "/") {
    return (
      pathname === "/" ||
      pathname.startsWith("/repas/nouveau") ||
      pathname.startsWith("/selles") ||
      pathname.startsWith("/urines")
    );
  }
  if (href === "/historique") {
    return (
      pathname.startsWith("/historique") ||
      pathname.startsWith("/jour") ||
      (pathname.startsWith("/repas") && !pathname.startsWith("/repas/nouveau"))
    );
  }
  // Les fiches s'ouvrent depuis Réglages (V2 : l'onglet Fiches cède sa place à Sport).
  if (href === "/reglages") return pathname.startsWith("/reglages") || pathname.startsWith("/connaissance");
  return pathname.startsWith(href);
}

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 border-t border-border bg-card pb-safe z-10">
      <div className="mx-auto max-w-md grid grid-cols-6">
        {TABS.map((tab) => {
          const active = isActive(tab.href, pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 pt-2.5 pb-1.5 text-[10.5px] tracking-tight transition-colors ${
                active ? "text-accent font-semibold" : "text-muted"
              }`}
            >
              <TabIcon icon={tab.icon} active={active} />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
