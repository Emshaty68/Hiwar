import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async redirects() {
    // No locale negotiation yet: `/` goes to the Arabic home page, the kit's primary language.
    return [
      { source: '/', destination: '/ar', permanent: false },
      // The docs are English only for now (D19); the Arabic addresses lead to them.
      { source: '/ar/docs', destination: '/en/docs', permanent: false },
      { source: '/ar/docs/:path*', destination: '/en/docs/:path*', permanent: false },
      // Storybook is built into public/storybook for the deploy (pnpm build:deploy). Next drops the
      // trailing slash, and /storybook has no page of its own, so send it to the file.
      { source: '/storybook', destination: '/storybook/index.html', permanent: false },
    ];
  },
};

export default nextConfig;
