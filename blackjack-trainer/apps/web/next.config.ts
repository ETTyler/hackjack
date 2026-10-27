import type { NextConfig } from 'next';

const config: NextConfig = {
  // The engine ships as TypeScript source; let Next compile it.
  transpilePackages: ['@bj/engine'],
};

export default config;
