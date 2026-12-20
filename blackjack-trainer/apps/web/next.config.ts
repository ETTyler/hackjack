import type { NextConfig } from 'next';

const config: NextConfig = {
  // The engine and simulator ship as TypeScript source; let Next compile it.
  transpilePackages: ['@bj/engine', '@bj/sim'],
};

export default config;
