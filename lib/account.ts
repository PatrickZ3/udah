import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/schema";

/**
 * Hard-deletes a user and everything they own (decision #17). Every table hangs off
 * user.id with ON DELETE CASCADE, so this one statement is atomic. Shared by
 * "Delete my account" and the demo cleanup (step 13); callers must pass a userId
 * from the session or the cleanup query, never one from the client.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  await db.delete(user).where(eq(user.id, userId));
}
