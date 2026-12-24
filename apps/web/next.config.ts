import path from 'node:path';
import type { NextConfig } from 'next';

const zone = process.env.NEXT_PUBLIC_APP_ZONE;
if (zone && zone !== 'local' && zone !== 'prod') {
  throw new Error('NEXT_PUBLIC_APP_ZONE must be local or prod');
}
const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async rewrites() {
    const api = process.env.API_INTERNAL_URL || `http://localhost:${process.env.API_PORT || '3001'}`;
    return [
      { source: '/api/health', destination: `${api}/health` },
      { source: '/api/auth/:path*', destination: `${api}/auth/:path*` },
      { source: '/api/finance/:path*', destination: `${api}/finance/:path*` },
    ];
  },
  async redirects() {
    return [
      { source: '/recurring', destination: '/transactions/recurring', permanent: false },
      { source: '/debts', destination: '/transactions/debts', permanent: false },
      { source: '/debts/:path*', destination: '/transactions/debts/:path*', permanent: false },
    ];
  },
  // ponytail: barrel `@heroui/react` pulls the whole library into every route's
  // dev compile; rewrite to deep imports so only the components we use are built.
  experimental: {
    optimizePackageImports: ['@heroui/react'],
  },
};

export default nextConfig;
