import type { NextConfig } from "next";

// Content-Security-Policy is set per route in middleware.ts. Main pages do
// not allow eval; only the isolated /runner-frame.html sandbox does.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: [
    "@electric-sql/pglite",
    "playwright-core",
    "@sparticuz/chromium",
    "quickjs-emscripten",
    "quickjs-emscripten-core",
  ],
  outputFileTracingIncludes: {
    "/api/curriculum/*": [
      "./node_modules/@electric-sql/pglite/dist/**/*",
      "./node_modules/@sparticuz/chromium/package.json",
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@sparticuz/chromium/build/**/*",
      "./node_modules/playwright-core/**/*",
      "./node_modules/quickjs-emscripten/**/*",
      "./node_modules/quickjs-emscripten-core/**/*",
      "./node_modules/@jitl/**/*",
      "./node_modules/modern-tar/**/*",
      "./node_modules/typescript/lib/**/*",
    ],
    "/api/health/grading": [
      "./node_modules/@electric-sql/pglite/dist/**/*",
      "./node_modules/@sparticuz/chromium/package.json",
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@sparticuz/chromium/build/**/*",
      "./node_modules/playwright-core/**/*",
      "./node_modules/quickjs-emscripten/**/*",
      "./node_modules/quickjs-emscripten-core/**/*",
      "./node_modules/@jitl/**/*",
      "./node_modules/modern-tar/**/*",
      "./node_modules/typescript/lib/**/*",
    ],
    "/api/curriculum/check": [
      "./node_modules/@electric-sql/pglite/dist/**/*",
      "./node_modules/@sparticuz/chromium/package.json",
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@sparticuz/chromium/build/**/*",
      "./node_modules/playwright-core/**/*",
      "./node_modules/quickjs-emscripten/**/*",
      "./node_modules/quickjs-emscripten-core/**/*",
      "./node_modules/@jitl/**/*",
      "./node_modules/modern-tar/**/*",
      "./node_modules/typescript/lib/**/*",
    ],
    "/api/curriculum/run": [
      "./node_modules/@electric-sql/pglite/dist/**/*",
      "./node_modules/@sparticuz/chromium/package.json",
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@sparticuz/chromium/build/**/*",
      "./node_modules/playwright-core/**/*",
      "./node_modules/quickjs-emscripten/**/*",
      "./node_modules/quickjs-emscripten-core/**/*",
      "./node_modules/@jitl/**/*",
      "./node_modules/modern-tar/**/*",
      "./node_modules/typescript/lib/**/*",
    ],
  },
  images: {
    // Smaller files for the same picture on every route that shows art.
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Deep imports stop the icon barrel from pulling every icon into the client bundle.
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Art, fonts and icons keep the same bytes on every visit. A long cache
      // stops the browser from re-validating them on each page load.
      {
        source: "/assets/(.*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        source: "/fonts/(.*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        source: "/icons/(.*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        source: "/hero-nexus.jpg",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      // API replies must never be cached or framed.
      {
        source: "/api/(.*)",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
