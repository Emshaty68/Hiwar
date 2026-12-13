import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async redirects() {
    // The demo has no locale negotiation yet: `/` goes to Arabic, the kit's primary language.
    return [
      { source: '/', destination: '/ar', permanent: false },
      // Storybook is built into public/storybook for the deploy (pnpm build:deploy). Next drops the
      // trailing slash, and /storybook has no page of its own, so send it to the file.
      { source: '/storybook', destination: '/storybook/index.html', permanent: false },
    ];
  },
};

export default nextConfig;
