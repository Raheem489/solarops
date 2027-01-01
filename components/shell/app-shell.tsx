"use client";

import { useEffect, useState } from "react";
import {
  Calculator,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Settings,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { UpdatePrompt } from "@/components/shell/update-prompt";
import { useProfile } from "@/hooks/use-records";
import { useSyncStatus } from "@/hooks/use-sync-status";
import { db } from "@/lib/db/schema";
import { startAutoSync } from "@/lib/sync/controller";
import { doesSolar } from "@/lib/trades";
import { cn } from "@/lib/utils";

const TABS: {
  href: string;
  label: string;
  icon: typeof Calculator;
  solarOnly?: true;
}[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/load-calc", label: "Load Calc", icon: Calculator, solarOnly: true },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/handovers", label: "Handovers", icon: ClipboardCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const storageBlocked = useStorageBlocked();
  const profile = useProfile();
  // Keeps its place while the profile loads, so the bar does not jump for solar installers.
  const tabs = TABS.filter((tab) => !tab.solarOnly || profile === undefined || doesSolar(profile));
  useEffect(() => startAutoSync(), []);

  return (
    <>
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          <span className="font-bold whitespace-nowrap">SolarOps NG</span>
          <ConnectionBadge />
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-background pb-[env(safe-area-inset-bottom)] md:sticky md:top-14 md:bottom-auto md:border-t-0 md:border-b"
      >
        <div className="mx-auto grid max-w-3xl auto-cols-fr grid-flow-col">
          {tabs.map(({ href, label, icon: Icon, solarOnly }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset md:h-12 md:flex-row md:gap-2 md:text-sm",
                  active ? "text-primary" : "text-muted-foreground",
                  solarOnly && !profile && "invisible",
                )}
              >
                <Icon aria-hidden className="size-6 md:size-5" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main className="mx-auto max-w-3xl px-4 pt-6 pb-40 md:pb-16">
        {storageBlocked ? (
          <p role="alert" className="font-semibold text-destructive">
            This browser is blocking offline storage, so nothing can be saved. Leave private
            browsing or free up space, then reload.
          </p>
        ) : (
          children
        )}
      </main>
      <UpdatePrompt />
    </>
  );
}

/** "Synced" appears only when every record on this device is in the cloud. */
function ConnectionBadge() {
  const { online, label, problem } = useSyncStatus();
  const Icon = online ? Wifi : WifiOff;
  return (
    <Link
      href="/account"
      role="status"
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring sm:text-sm",
        !online && "border-foreground bg-foreground text-background",
        online && problem && "border-destructive text-destructive",
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </Link>
  );
}

function useStorageBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    db.open().then(
      // Asks the browser not to evict saved audits and quotes when the phone runs low on space.
      () => void navigator.storage?.persist?.(),
      () => setBlocked(true),
    );
  }, []);
  return blocked;
}
