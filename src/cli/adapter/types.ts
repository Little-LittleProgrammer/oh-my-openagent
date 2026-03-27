import type { PluginScope } from "../../features/claude-code-adapter/types"

export interface AdapterCliOptions {
  scope: PluginScope
  dryRun: boolean
  tools: boolean
  hooks: boolean
  mcp: boolean
  agents: boolean
  commands: boolean
  skills: boolean
  directory?: string
}
