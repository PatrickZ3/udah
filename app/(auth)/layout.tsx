import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cek } from "@/components/Cek";
import { Disclaimer } from "@/components/disclaimer";
import { getSession } from "@/lib/access";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-6 pt-10 pb-8">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <header className="flex flex-col gap-3">
        <Cek mood="hello" size={140} />
        {/* Brand mark, not the page heading: each page has its own h1. */}
        <p className="text-[64px] leading-none font-bold">Udah?</p>
        <p className="text-ink-muted">oo-dah · Indonesian for &ldquo;done yet?&rdquo;</p>
        <p className="text-xl leading-snug">Taken your meds yet? A gentle daily check-in for people who mean to, but forget.</p>
      </header>
      {children}
      <Disclaimer />
    </main>
  );
}

/** Already signed in (a real, valid session)? Go to Today. */
async function RedirectIfSignedIn() {
  if (await getSession()) redirect("/");
  return null;
}
