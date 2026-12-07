/** @type {import('next').NextConfig} */

if (process.env.DEVELOPMENT === 'true') {
  const fs = require('fs')
  fs.readFileSync('.env.development', 'utf8')
    .split('\n')
    .forEach((line) => {
      const match = line.match(/^([^#=\s][^=]*)=(.*)$/)
      if (match) process.env[match[1]] = match[2]
    })
}

const nextConfig = {
  // Next 16 writes an AGENTS.md of its own into the repo: `next dev` adds agent rules unless
  // agentRules is false, and both `next dev` and `next build` add upgrade reminders unless
  // experimental.agentUpgrade is false (it defaults to 'security'). CLAUDE.md is this repo's
  // agent guidance, and nothing should be generated beside it.
  agentRules: false,
  experimental: { agentUpgrade: false },
  ...(process.env.NODE_ENV !== 'development' && { output: 'export' }),
  pageExtensions: ['ts', 'tsx'],
  trailingSlash: true,
}

module.exports = nextConfig
