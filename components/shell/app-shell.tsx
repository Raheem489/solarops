"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ClipboardCheck,
  Cloud,
  CloudAlert,
  CloudCheck,
  FileText,
  House,
  Plus,
  Settings,
  Smartphone,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { UpdatePrompt } from "@/components/shell/update-prompt";
import { useSyncStatus, type SyncStatus } from "@/hooks/use-sync-status";
import { db } from "@/lib/db/schema";
import { startAutoSync } from "@/lib/sync/controller";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: House },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/quotes/edit", label: "New quote", icon: Plus },
  { href: "/handovers", label: "Jobs", icon: ClipboardCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Pages that fill the screen on phones: a way back replaces the tabs. */
const PARENTS: Record<string, { href: string; label: string }> = {
  "/load-calc": { href: "/", label: "Home" },
  "/load-calc/edit": { href: "/load-calc", label: "Load audits" },
  "/customers": { href: "/", label: "Home" },
  "/customers/edit": { href: "/customers", label: "Customers" },
  "/prices": { href: "/", label: "Home" },
  "/quotes/edit": { href: "/quotes", label: "Quotes" },
  "/handovers/edit": { href: "/handovers", label: "Jobs" },
  "/settings/documents": { href: "/settings", label: "Settings" },
  "/account": { href: "/settings", label: "Settings" },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const storageBlocked = useStorageBlocked();
  const home = pathname === "/";
  const parent = PARENTS[pathname];
  useEffect(() => startAutoSync(), []);

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-20",
          home ? "bg-hero text-hero-foreground" : "border-b bg-card",
        )}
      >
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          {parent ? (
            <Link
              href={parent.href}
              className="-ml-2 flex min-h-11 items-center gap-2 rounded-md px-2 font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <ArrowLeft aria-hidden className="size-5" />
              <span className="sr-only">Back to </span>
              {parent.label}
            </Link>
          ) : (
            <span className="font-bold whitespace-nowrap">OgaQuote</span>
          )}
          <ConnectionBadge onHero={home} />
        </div>
      </header>
      <nav
        aria-label="Main"
        className={cn(
          "fixed inset-x-0 bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)] md:sticky md:top-14 md:bottom-auto md:block md:border-t-0 md:border-b",
          parent && "hidden",
        )}
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map(({ href, label, icon: Icon }) => {
            const create = href === "/quotes/edit";
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset md:h-12 md:flex-row md:gap-2 md:text-sm",
                  active || create ? "text-primary" : "text-muted-foreground",
                )}
              >
                {create ? (
                  <span className="-mt-7 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card md:mt-0 md:size-7 md:ring-0">
                    <Icon aria-hidden className="size-6 md:size-5" />
                  </span>
                ) : (
                  <Icon aria-hidden className="size-6 md:size-5" />
                )}
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main className={cn("mx-auto max-w-3xl px-4 pb-32 md:pb-28", !home && "pt-6")}>
        {storageBlocked ? (
          <p role="alert" className="pt-6 font-semibold text-destructive">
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

const BADGES: Record<SyncStatus["state"], { label: string; icon: typeof Cloud }> = {
  offline: { label: "Offline, saved on phone", icon: WifiOff },
  local: { label: "Saved on phone", icon: Smartphone },
  problem: { label: "Not backed up", icon: CloudAlert },
  syncing: { label: "Backing up…", icon: Cloud },
  synced: { label: "Backed up", icon: CloudCheck },
};

/** "Backed up" appears only when every record on this device is in the cloud. */
function ConnectionBadge({ onHero }: { onHero: boolean }) {
  const { state } = useSyncStatus();
  const { label, icon: Icon } = BADGES[state];
  return (
    <Link
      href="/account"
      role="status"
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-full px-3 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring sm:text-sm",
        onHero && "focus-visible:ring-white",
        state === "offline" && "bg-foreground text-background",
        state === "problem" && (onHero ? "bg-white text-destructive" : "text-destructive"),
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
