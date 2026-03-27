import type { GeneratedFile, PluginManifest } from "./types"

export function generateManifest(version: string): GeneratedFile {
  const manifest: PluginManifest = {
    name: "oh-my-opencode",
    version,
    description:
      "Multi-agent orchestration for Claude Code. Provides Sisyphus, Prometheus, Atlas, Oracle, Librarian, Explore, Metis, Momus, Hephaestus agents plus custom tools (ast-grep, hashline-edit, grep, glob), builtin commands (ralph-loop, ulw-loop, refactor, init-deep), skills (git-master, frontend-ui-ux), and integrated web search/context MCPs.",
    author: {
      name: "OhMyOpenCode contributors",
      url: "https://github.com/code-yeongyu/oh-my-openagent",
    },
    homepage: "https://github.com/code-yeongyu/oh-my-openagent",
    repository: "https://github.com/code-yeongyu/oh-my-openagent",
    keywords: [
      "claude-code",
      "agents",
      "orchestration",
      "ast-grep",
      "mcp",
      "tools",
    ],
  }

  return {
    relativePath: ".claude-plugin/plugin.json",
    content: JSON.stringify(manifest, null, 2),
  }
}
