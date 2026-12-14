"use client";

import { ChartColumn, Clock, FileText, Pill, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cek } from "@/components/Cek";
import { SidebarLogo } from "@/components/sidebar-logo";
import { SignOutButton } from "@/components/sign-out-button";
import { markNavSlide } from "@/lib/nav-slide";
import { cn } from "@/lib/utils";

// Three layouts from one list:
// - phone (base): floating pill just above the iPhone home indicator, icon over a short label (Sign out lives in Settings there, so five fit)
// - tablet (md, 768–1023px): icon rail; labels are visually hidden but still read aloud
// - desktop (lg, ≥1024px): full sidebar with labels
type NavItem = { href: string; label: string; short: string; Icon: typeof Clock };

const ITEMS: NavItem[] = [
  { href: "/", label: "Today", short: "Today", Icon: Clock },
  { href: "/medications", label: "Medications", short: "Meds", Icon: Pill },
  { href: "/insights", label: "Insights", short: "Insights", Icon: ChartColumn },
  { href: "/report", label: "Doctor report", short: "Report", Icon: FileText },
  { href: "/settings", label: "Settings", short: "Settings", Icon: Settings },
];

const item =
  "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 md:rounded-control text-sm text-ink-muted hover:text-ink " +
  "md:size-12 md:min-h-12 md:flex-none md:gap-0 md:px-0 " +
  "lg:h-12 lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-lg lg:text-ink " +
  "focus-visible:outline-3 focus-visible:outline-ring";
// Phone: bold green word + a small tint pill behind the icon only (iconPill); rail and sidebar tint the whole item.
const active = "font-bold !text-primary md:bg-primary-soft";
const iconPill = "flex h-8 w-14 items-center justify-center rounded-full md:contents";
// Phone shows the short word; tablet hides the full label visually (screen readers keep it); desktop shows it.
const fullLabel = "hidden md:inline md:sr-only lg:not-sr-only";

/** Highlights the current page. Must sit inside <Suspense> (the path is request data). */
export function AppNav({ userName }: { userName?: string }) {
  return <AppNavView pathname={usePathname()} userName={userName} />;
}

/** pathname null = no highlight (Suspense fallback). */
export function AppNavView({ pathname, userName }: { pathname: string | null; userName?: string }) {
  // History is part of Today (reached from its calendar button), so Today stays highlighted there.
  const activeIndex = ITEMS.findIndex(({ href }) =>
    href === "/" ? pathname === "/" || !!pathname?.startsWith("/history") : !!pathname?.startsWith(href),
  );
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.75rem))] z-10 rounded-[36px] border border-border bg-surface p-1.5 shadow-[0_8px_24px_rgba(21,34,29,0.14),0_1px_3px_rgba(21,34,29,0.08)] print:hidden md:sticky md:inset-x-auto md:top-0 md:bottom-auto md:order-first md:h-dvh md:w-20 md:shrink-0 md:rounded-none md:border-0 md:border-r md:p-0 md:pl-[env(safe-area-inset-left)] md:shadow-none lg:w-60 xl:w-64"
    >
      <div className="flex h-[60px] gap-0.5 md:h-full md:flex-col md:items-center md:gap-2 md:px-4 md:py-6 lg:items-stretch">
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
        {ITEMS.map(({ href, label, short, Icon }, index) => {
          const isActive = index === activeIndex;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(item, isActive && active)}
              // A plain click only: a new-tab click must not leave a slide for the next page here.
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) markNavSlide(activeIndex, index);
              }}
            >
              <span className={cn(iconPill, isActive && "bg-primary-tint")}>
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <span className="md:hidden">{short}</span>
              <span className={fullLabel}>{label}</span>
            </Link>
          );
        })}
        {/* Desktop footer: who's signed in. */}
        <div className="mt-auto hidden flex-col gap-3 border-t border-border pt-5 lg:flex">
          {userName && (
            <p className="flex items-center gap-3 px-2">
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-tint">
                <Cek mood="hello" crop="head" size={34} />
              </span>
              <span className="min-w-0 truncate font-bold">{userName}</span>
            </p>
          )}
        </div>
        <SignOutButton
          formClassName="hidden md:mt-auto md:flex lg:mt-0 lg:w-full"
          className={cn(item, "w-full whitespace-nowrap")}
          labelClassName="md:sr-only lg:not-sr-only"
        />
      </div>
    </nav>
  );
}
