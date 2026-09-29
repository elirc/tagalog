/** @type {import('next').NextConfig} */

// Content chunks carry ?v=<course version> in their URL, so a given URL never
// changes meaning: cache them for a year. The index is the exception — it *is*
// the version pointer, so a client that cached it would never learn a content
// release happened. Each path is listed explicitly rather than as one wildcard
// plus an override, so nothing depends on Next's rule-precedence order.
const IMMUTABLE = { key: "Cache-Control", value: "public, max-age=31536000, immutable" };
const REVALIDATE = { key: "Cache-Control", value: "public, max-age=0, must-revalidate" };

// Baseline hardening for every response. No CSP yet: the inline theme script
// in layout.tsx and Next's own inline runtime would need nonces first.
const SECURITY = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig = {
  // @aral/content is no longer imported — its compiled chunks are copied into
  // public/content and fetched at runtime (PERF-01), so nothing to transpile.
  transpilePackages: ["@aral/core", "@aral/ui"],
  poweredByHeader: false,
  reactStrictMode: true,

  async headers() {
    return [
      { source: "/:path*", headers: SECURITY },
      { source: "/content/index.json", headers: [REVALIDATE] },
      { source: "/content/units/:path*", headers: [IMMUTABLE] },
      { source: "/content/sections/:path*", headers: [IMMUTABLE] },
      { source: "/content/lessonmap/:path*", headers: [IMMUTABLE] },
      { source: "/content/vocab.json", headers: [IMMUTABLE] },
      { source: "/content/recorded.json", headers: [IMMUTABLE] },
    ];
  },
};

export default nextConfig;
