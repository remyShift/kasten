import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The npm package ships this build: a server and the files it reads, run by `bin/kasten.mjs` (see `scripts/package-build.mjs`).
  output: 'standalone',
  serverExternalPackages: ['chokidar', 'trash'],
  // Tailwind CSS v4 through its Turbopack loader (see docs/design-system.md).
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'] },
    },
  },
  // No page may be framed: a framing site could make the user click their way through the vault.
  // Not a global `img-src`: notes may show remote images, as in Obsidian.
  // Vault files and plugin files are left out: their routes set their own, stricter policy, which this
  // one would replace; a plugin's files are framed by its tab (ADR 0031).
  async headers() {
    return [
      {
        source: '/((?!api/vault-file|plugin-bundles/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
      // A plugin's frame has an opaque origin, and Chromium and Firefox fetch a font with CORS: the
      // typefaces `init` hands it load only if their files allow any origin (ADR 0031).
      {
        source: '/_next/static/media/:file*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ];
  },
};

export default nextConfig;
