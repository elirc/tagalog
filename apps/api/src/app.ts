import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { createDb, type Db } from "@aral/db";
import { sql } from "drizzle-orm";
import { env } from "./env";
import { authRoutes } from "./routes/auth";
import { contentRoutes } from "./routes/content";
import { meRoutes } from "./routes/me";
import { syncRoutes } from "./routes/sync";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
  }
}

export function buildApp(opts: { databaseUrl?: string } = {}) {
  const app = Fastify({ logger: { level: env.logLevel }, trustProxy: env.trustProxy });
  // reflect any origin only in dev; deployments set CORS_ORIGIN
  app.register(cors, { origin: env.corsOrigins ?? env.isDevelopment });
  // global ceiling; auth routes carry tighter per-route limits (argon2 is
  // deliberately expensive — unthrottled it's a credential-stuffing and
  // CPU-exhaustion vector)
  app.register(rateLimit, { max: 300, timeWindow: "1 minute" });
  app.decorate("db", createDb(opts.databaseUrl ?? env.databaseUrl));

  app.get("/health", async () => ({ ok: true }));
  // readiness: the DB is reachable (deploy platforms poll this before routing)
  app.get("/ready", async (_req, reply) => {
    try {
      await app.db.execute(sql`select 1`);
      return { ok: true };
    } catch {
      return reply.code(503).send({ ok: false, error: "database unreachable" });
    }
  });
  // routes live in a child context that loads *after* the plugins above —
  // registered directly on the root they'd be added before @fastify/rate-limit
  // loads, and its route hooks (incl. per-route auth limits) would never attach
  app.register(async (instance) => {
    authRoutes(instance);
    contentRoutes(instance);
    syncRoutes(instance);
    meRoutes(instance);
  });
  return app;
}
