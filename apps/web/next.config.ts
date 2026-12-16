import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@parti/shared'],
  outputFileTracingRoot: path.join(import.meta.dirname, '../../'),
  images: {
    formats: ['image/avif', 'image/webp'],
  },
};

export default nextConfig;
