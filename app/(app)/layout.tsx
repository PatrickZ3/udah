import { Suspense } from "react";
import { AppNav, AppNavView } from "@/components/app-nav";
import { Disclaimer } from "@/components/disclaimer";
import { FeedbackProvider } from "@/components/feedback";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // Toast + "just taken" state live here so they survive navigation between app pages.
    <FeedbackProvider>
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Screen padding from tokens.md: 24 top, 20 sides, 96 bottom to clear the phone nav. */}
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-[18px] px-5 pt-6 pb-24 md:px-12 md:pt-10 md:pb-10">
          {children}
          <Disclaimer />
        </main>
        <Suspense fallback={<AppNavView pathname={null} />}>
          <AppNav />
        </Suspense>
      </div>
    </FeedbackProvider>
  );
}
