"use client";

import { Clock, LogOut, Pill, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Cek } from "@/components/Cek";

// Only screens that exist; Insights and Report join when they're built.
const LINKS = [
  { href: "/", label: "Today", short: "Today", Icon: Clock },
  { href: "/medications", label: "Medications", short: "Meds", Icon: Pill },
  { href: "/settings", label: "Settings", short: "Settings", Icon: Settings },
] as const;

const item =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-control px-3 text-sm text-ink-muted hover:text-ink md:min-h-12 md:flex-none md:flex-row md:justify-start md:gap-3 md:px-4 md:text-lg md:text-ink focus-visible:outline-3 focus-visible:outline-ring";
const active = "font-bold !text-primary md:bg-primary-soft";

/** Highlights the current page. Must sit inside <Suspense> (the path is request data). */
export function AppNav() {
  return <AppNavView pathname={usePathname()} />;
}

/** Bottom bar on phones, sidebar on desktop. pathname null = no highlight (Suspense fallback). */
export function AppNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface md:sticky md:top-0 md:order-first md:h-dvh md:w-64 md:shrink-0 md:border-t-0 md:border-r"
    >
      <div className="flex h-[76px] md:h-full md:flex-col md:gap-2 md:px-4 md:py-6">
        <p className="hidden items-center gap-3 px-2 pb-6 text-[28px] font-bold md:flex">
          <span className="flex size-14 items-center justify-center rounded-[15px] bg-primary">
            <Cek mood="hello" size={48} />
          </span>
          Udah?
        </p>
        {LINKS.map(({ href, label, short, Icon }) => {
          const isActive = href === "/" ? pathname === "/" : !!pathname?.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={isActive ? "page" : undefined} className={`${item} ${isActive ? active : ""}`}>
              <Icon className="size-6" aria-hidden="true" />
              <span className="md:hidden">{short}</span>
              <span className="hidden md:inline">{label}</span>
            </Link>
          );
        })}
        <form action={signOut} className="flex flex-1 md:mt-auto md:flex-none">
          <button type="submit" className={`${item} w-full`}>
            <LogOut className="size-6" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </div>
    </nav>
  );
}
