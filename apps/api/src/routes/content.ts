import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { FastifyInstance } from "fastify";
import { env } from "../env";

/**
 * A chunk path under dist/web: `index.json`, `vocab.json`, `recorded.json`,
 * `units/<id>.json`, `sections/<id>.json`, `lessonmap/<shard>.json`. Unit,
 * section and shard names are already restricted to [a-zA-Z0-9._-] by the
 * compiler, so anything outside this shape is a probe rather than a chunk.
 */
const CHUNK_PATH = /^(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)?[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.json$/;

/**
 * Content is served straight from the compiled bundle files (packages/content/dist).
 * Bundles are immutable and versioned (CNT-03), so there's no content in the DB —
 * one less thing to keep in sync.
 */
export function contentRoutes(app: FastifyInstance) {
  app.get<{ Params: { courseId: string } }>("/content/courses/:courseId/manifest", async (req, reply) => {
    if (req.params.courseId !== "en-tl") return reply.code(404).send({ error: "unknown course" });
    const path = join(env.contentDir, "manifest.json");
    if (!existsSync(path)) return reply.code(503).send({ error: "content not built" });
    return reply.type("application/json").send(readFileSync(path, "utf8"));
  });

  app.get<{ Params: { name: string } }>("/content/bundles/:name", async (req, reply) => {
    // strict allowlist pattern — no path traversal
    if (!/^course_[a-z]+_[a-z]+(_v\d+)?\.json$/.test(req.params.name))
      return reply.code(400).send({ error: "bad bundle name" });
    const path = join(env.contentDir, req.params.name);
    if (!existsSync(path)) return reply.code(404).send({ error: "no such bundle" });
    reply.header("cache-control", "public, max-age=31536000, immutable");
    return reply.type("application/json").send(createReadStream(path));
  });

  /**
   * The tiered chunks the clients actually read (PERF-01). The monolithic
   * bundle above is 60 MB, so the mobile app fetches this tree the same way
   * the web app reads its copy under public/content.
   *
   * Nothing here is compressed: the app registers no compression plugin, and
   * adding one for these would also touch every other route. The chunks are
   * small and cached on device, so it is not worth the blast radius.
   */
  app.get<{ Params: { "*": string } }>("/content/web/*", async (req, reply) => {
    const rel = req.params["*"] ?? "";
    if (!CHUNK_PATH.test(rel)) return reply.code(400).send({ error: "bad chunk path" });

    // belt and braces after the pattern check — a chunk must never resolve
    // outside dist/web, whatever the pattern lets through
    const root = resolve(env.contentDir, "web");
    const path = resolve(root, rel);
    if (!path.startsWith(root + sep)) return reply.code(400).send({ error: "bad chunk path" });
    if (!existsSync(path) || !statSync(path).isFile())
      return reply.code(404).send({ error: "no such chunk" });

    // index.json *is* the version pointer, so it has to be revalidated often;
    // every other chunk is fetched with ?v=<version> and is immutable for
    // that version, so it can be cached forever.
    reply.header(
      "cache-control",
      rel === "index.json" ? "public, max-age=60" : "public, max-age=31536000, immutable",
    );
    return reply.type("application/json").send(createReadStream(path));
  });

  app.get<{ Params: { file: string } }>("/content/audio/:file", async (req, reply) => {
    if (!/^[a-z0-9_]+\.(mp3|wav|m4a|ogg)$/.test(req.params.file))
      return reply.code(400).send({ error: "bad audio name" });
    const path = join(env.audioDir, req.params.file);
    if (!existsSync(path)) return reply.code(404).send({ error: "no such clip" });
    reply.header("cache-control", "public, max-age=31536000, immutable");
    const type = req.params.file.endsWith(".wav") ? "audio/wav" : "audio/mpeg";
    return reply.type(type).send(createReadStream(path));
  });
}
