import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // ponytail: barrel `@heroui/react` pulls the whole library into every route's
  // dev compile; rewrite to deep imports so only the components we use are built.
  experimental: {
    optimizePackageImports: ['@heroui/react'],
  },
};

export default nextConfig;
