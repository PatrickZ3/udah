"use client";

import { ChartColumn, Clock, LogOut, Pill, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Cek } from "@/components/Cek";
import { SidebarLogo } from "@/components/sidebar-logo";
import { stopThisBrowser } from "@/lib/push-client";
import { cn } from "@/lib/utils";

// Three layouts from one list:
// - phone (base): fixed bottom bar, icon over a short label
// - tablet (md, 768–1023px): icon rail; labels are visually hidden but still read aloud
// - desktop (lg, ≥1024px): full sidebar with labels
type NavItem = { href: string; label: string; short: string; Icon: typeof Clock; soon?: boolean };

const ITEMS: NavItem[] = [
  { href: "/", label: "Today", short: "Today", Icon: Clock },
  { href: "/medications", label: "Medications", short: "Meds", Icon: Pill },
  // Shown from tablet up so the layout is final, but not a link until V1.5 builds it.
  { href: "/insights", label: "Insights", short: "Insights", Icon: ChartColumn, soon: true },
  { href: "/settings", label: "Settings", short: "Settings", Icon: Settings },
];

const item =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-control px-3 text-sm text-ink-muted hover:text-ink " +
  "md:size-12 md:min-h-12 md:flex-none md:gap-0 md:px-0 " +
  "lg:h-12 lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-lg lg:text-ink " +
  "focus-visible:outline-3 focus-visible:outline-ring";
const active = "font-bold !text-primary md:bg-primary-soft";
// Phone shows the short word; tablet hides the full label visually (screen readers keep it); desktop shows it.
const fullLabel = "hidden md:inline md:sr-only lg:not-sr-only";

/** Highlights the current page. Must sit inside <Suspense> (the path is request data). */
export function AppNav({ userName }: { userName?: string }) {
  return <AppNavView pathname={usePathname()} userName={userName} />;
}

/** pathname null = no highlight (Suspense fallback). */
export function AppNavView({ pathname, userName }: { pathname: string | null; userName?: string }) {
  const initials = (userName?.match(/\p{L}+/gu) ?? [])
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface md:sticky md:top-0 md:order-first md:h-dvh md:w-20 md:shrink-0 md:border-t-0 md:border-r lg:w-60 xl:w-64"
    >
      <div className="flex h-[76px] md:h-full md:flex-col md:items-center md:gap-2 md:px-4 md:py-6 lg:items-stretch">
        {/* Tablet rail: the Cek tile. Desktop: the whole Cek beside the wordmark. */}
        <p className="hidden pb-6 md:flex lg:hidden">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary">
            <Cek mood="hello" size={44} />
          </span>
          <span className="sr-only">Udah?</span>
        </p>
        <p className="hidden px-2 pb-8 lg:block">
          <SidebarLogo />
        </p>
        {ITEMS.map(({ href, label, short, Icon, soon }) => {
          if (soon) {
            return (
              // Not focusable and not a link: nothing to open yet. Hover shows why.
              <span key={href} title={`${label}: coming soon`} className={cn(item, "hidden cursor-default md:flex lg:text-ink-muted")}>
                <Icon className="size-6 opacity-60" aria-hidden="true" />
                <span className="sr-only lg:not-sr-only">{label}</span>
                <span className="sr-only">, coming soon</span>
                <span aria-hidden="true" className="hidden rounded-[4px] bg-primary-tint px-2 py-0.5 text-sm font-bold text-primary lg:ml-auto lg:inline">
                  Soon
                </span>
              </span>
            );
          }
          // History is part of Today (reached from its calendar button), so Today stays highlighted there.
          const isActive = href === "/" ? pathname === "/" || !!pathname?.startsWith("/history") : !!pathname?.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={isActive ? "page" : undefined} className={cn(item, isActive && active)}>
              <Icon className="size-6" aria-hidden="true" />
              <span className="md:hidden">{short}</span>
              <span className={fullLabel}>{label}</span>
            </Link>
          );
        })}
        {/* Desktop footer: who's signed in. */}
        <div className="mt-auto hidden flex-col gap-3 border-t border-border pt-5 lg:flex">
          {userName && (
            <p className="flex items-center gap-3 px-2">
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-tint font-bold text-primary">
                {initials}
              </span>
              <span className="min-w-0 truncate font-bold">{userName}</span>
            </p>
          )}
        </div>
        <form action={async () => signOut(await stopThisBrowser())} className="flex flex-1 md:mt-auto md:flex-none lg:mt-0 lg:w-full">
          <button type="submit" className={cn(item, "w-full")}>
            <LogOut className="size-6" aria-hidden="true" />
            <span className="md:sr-only lg:not-sr-only">Sign out</span>
          </button>
        </form>
      </div>
    </nav>
  );
}
