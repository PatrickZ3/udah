import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";

// The one place pages, Server Actions and Route Handlers learn who the user is.
// Never accept a userId from the client; always derive it from here.

export async function getSession() {
  // Stop prerendering here: otherwise Next starts the session query while building a
  // prefetch shell, then aborts it (logged as a Better Auth error), and session data
  // would end up in that shell.
  await connection();
  return auth.api.getSession({ headers: await headers() });
}

/** For pages and actions that need a signed-in user; redirects otherwise. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

export class NotFoundError extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundError";
  }
}

/**
 * Throws unless the row belongs to the signed-in user. Reports "not found"
 * rather than "forbidden" so probing IDs reveals nothing about other users.
 */
export function assertOwner(resource: { userId: string } | null | undefined, userId: string) {
  if (!resource || resource.userId !== userId) throw new NotFoundError();
}

/** For pages: show the 404 page for NotFoundError; let real failures reach error.tsx. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
}
