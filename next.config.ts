import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3', 'chokidar', 'trash'],
  // Tailwind CSS v4 through its Turbopack loader (see docs/design-system.md).
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'] },
    },
  },
  // No page may be framed: a framing site could make the user click their way through the vault.
  // Not a global `img-src`: notes may show remote images, as in Obsidian.
  // Vault files are left out: their route sets its own, stricter policy, which this one would replace.
  async headers() {
    return [
      {
        source: '/((?!api/vault-file).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
