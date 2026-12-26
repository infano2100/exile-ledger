import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Agent instructions live in CLAUDE.md; stop `next dev` from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
