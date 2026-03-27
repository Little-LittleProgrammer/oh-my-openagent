export type PluginScope = "user" | "project"

export interface AdapterOptions {
  scope: PluginScope
  dryRun: boolean
  includeTools: boolean
  includeHooks: boolean
  includeMcp: boolean
  includeAgents: boolean
  includeCommands: boolean
  includeSkills: boolean
  directory?: string
}

export interface GeneratedFile {
  relativePath: string
  content: string
}

export interface GeneratedPlugin {
  installPath: string
  files: GeneratedFile[]
  pluginKey: string
  version: string
}

export interface AgentExportConfig {
  name: string
  description: string
  prompt: string
  model?: string
}

export interface CommandExportConfig {
  name: string
  description: string
  template: string
  argumentHint?: string
  agent?: string
}

export interface SkillExportConfig {
  name: string
  description: string
  template: string
}

export interface HookEntry {
  type: "command" | "prompt" | "http" | "agent"
  command?: string
  prompt?: string
  url?: string
}

export interface HookMatcher {
  matcher?: string
  hooks: HookEntry[]
}

export type HookEventName =
  | "SessionStart"
  | "UserPromptSubmit"
  | "PreToolUse"
  | "PermissionRequest"
  | "PostToolUse"
  | "PostToolUseFailure"
  | "Notification"
  | "SubagentStart"
  | "SubagentStop"
  | "TaskCreated"
  | "TaskCompleted"
  | "Stop"
  | "StopFailure"
  | "TeammateIdle"
  | "InstructionsLoaded"
  | "ConfigChange"
  | "CwdChanged"
  | "FileChanged"
  | "WorktreeCreate"
  | "WorktreeRemove"
  | "PreCompact"
  | "PostCompact"
  | "Elicitation"
  | "ElicitationResult"
  | "SessionEnd"

export type HooksConfig = Partial<Record<HookEventName, HookMatcher[]>>

export interface McpStdioServer {
  type: "stdio"
  command: string
  args: string[]
  env?: Record<string, string>
}

export interface McpHttpServer {
  type: "http"
  url: string
  headers?: Record<string, string>
}

export type McpServerConfig = McpStdioServer | McpHttpServer

export interface McpConfig {
  mcpServers: Record<string, McpServerConfig>
}

export interface PluginManifest {
  name: string
  version: string
  description: string
  author?: { name: string; url?: string }
  homepage?: string
  repository?: string
  keywords?: string[]
}
