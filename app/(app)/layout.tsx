import { Suspense } from "react";
import { AppNav, AppNavView } from "@/components/app-nav";
import { DemoBanner } from "@/components/demo-banner";
import { FeedbackProvider } from "@/components/feedback";
import { TimezoneBanner } from "@/components/timezone-banner";
import { getSession } from "@/lib/access";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // Toast + "just taken" state live here so they survive navigation between app pages.
    <FeedbackProvider>
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Screen padding from tokens.md: 24 top, 20 sides, bottom clears the floating phone nav (bar top + 18 px; more on iPhones with a home indicator). */}
        <main className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-[18px] px-5 pt-6 pb-[max(6.5rem,calc(5rem+env(safe-area-inset-bottom)))] md:px-10 md:pt-10 md:pb-10 lg:px-8 xl:px-12">
          <Suspense fallback={null}>
            <TimezoneCheck />
          </Suspense>
          {/* app/(app)/template.tsx wraps each page and holds the disclaimer, so it slides with the page. */}
          {children}
        </main>
        <Suspense fallback={<AppNavView pathname={null} />}>
          <NavWithUser />
        </Suspense>
      </div>
    </FeedbackProvider>
  );
}

/** The sidebar shows who's signed in (desktop); the session is read inside Suspense. */
async function NavWithUser() {
  const session = await getSession();
  return <AppNav userName={session?.user.name} />;
}

/** Session-dependent banners: demo notice, time-zone mismatch. */
async function TimezoneCheck() {
  const session = await getSession();
  if (!session) return null;
  return (
    <>
      {session.user.isAnonymous && <DemoBanner />}
      <TimezoneBanner timezone={session.user.timezone} />
    </>
  );
}
