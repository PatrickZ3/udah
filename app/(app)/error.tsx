"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <h1>Something went wrong</h1>
      <p>We couldn&apos;t load this page. Your records are safe; please try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
