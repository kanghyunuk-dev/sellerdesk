import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // AGENTS.md는 직접 관리하는 규칙 문서라 next dev에서 수정하지 않도록 한다.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
