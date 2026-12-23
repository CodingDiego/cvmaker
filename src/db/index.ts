import "server-only";
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { env } from "@/lib/env";
import * as schema from "./schema";

// Neon speaks SQL over HTTP; the local Postgres container (compose.yaml) gets the
// same endpoint from a proxy container, so dev and production share one driver.
const localProxy = env.localNeonProxy();
if (localProxy) neonConfig.fetchEndpoint = localProxy;

// Neon HTTP driver — ideal for serverless / edge-friendly request lifecycles.
const sql = neon(env.databaseUrl());

export const db = drizzle(sql, { schema });
export { schema };
