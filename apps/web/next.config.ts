import type { NextConfig } from 'next';

const zone = process.env.NEXT_PUBLIC_APP_ZONE;
if (zone && zone !== 'local' && zone !== 'prod') {
  throw new Error('NEXT_PUBLIC_APP_ZONE must be local or prod');
}
const mockup = process.env.NEXT_PUBLIC_MOCKUP;
if (mockup && mockup !== '0' && mockup !== '1') {
  throw new Error('NEXT_PUBLIC_MOCKUP must be 0 or 1');
}
if (mockup === '1' && (zone !== 'local' || process.env.NODE_ENV !== 'development')) {
  throw new Error('Mockup mode requires NEXT_PUBLIC_APP_ZONE=local and development mode');
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
