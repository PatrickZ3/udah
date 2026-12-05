import Link from "next/link";
import { Disclaimer } from "@/components/disclaimer";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start gap-4 px-5 py-10">
      <h1>Page not found</h1>
      <p>This page doesn&apos;t exist, or it isn&apos;t yours to see.</p>
      <Link href="/" className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
        Back to Today
      </Link>
      <Disclaimer />
    </main>
  );
}
