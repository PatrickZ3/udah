import { Suspense } from "react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/access";

// Placeholder Today page for step 2: proves the session round-trip.
// The real Today view arrives in step 6.
export default function TodayPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10">
      <h1 className="text-2xl font-semibold">Today</h1>
      {/* With Cache Components, anything that reads the session must sit
          behind Suspense; the heading above prerenders into the static shell. */}
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <SignedInAs />
      </Suspense>
    </main>
  );
}

async function SignedInAs() {
  const user = await requireUser();
  return (
    <div className="flex flex-col items-start gap-4">
      <p>
        Signed in as <strong>{user.name}</strong> ({user.timezone})
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </div>
  );
}
