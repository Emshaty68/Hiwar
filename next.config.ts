import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async redirects() {
    // The demo has no locale negotiation yet: `/` goes to Arabic, the kit's primary language.
    return [{ source: '/', destination: '/ar', permanent: false }];
  },
};

export default nextConfig;
