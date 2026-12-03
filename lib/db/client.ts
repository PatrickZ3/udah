import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { serverEnv } from "@/lib/env";
import * as schema from "./schema";

// Neon's HTTP driver: each query is one stateless HTTPS request, so there's no
// connection pool to exhaust on serverless. It has no interactive transactions;
// use db.batch([...]) when several writes must succeed or fail together.
export const db = drizzle({ client: neon(serverEnv().DATABASE_URL), schema });
