import { join } from "node:path"
import type { AdapterOptions, GeneratedFile, GeneratedPlugin } from "./types"
import { exportAgents } from "./agent-exporter"
import { exportCommands } from "./command-exporter"
import { exportSkills } from "./skill-exporter"
import { exportHooks } from "./hook-exporter"
import { exportMcp } from "./mcp-exporter"
import { generateManifest } from "./manifest-generator"
import { getDefaultInstallPath } from "./plugin-installer"

const PLUGIN_NAME = "oh-my-opencode"
const PLUGIN_MARKETPLACE = "oh-my-opencode"

async function getPackageVersion(): Promise<string> {
  try {
    const { default: pkg } = await import("../../../package.json", { with: { type: "json" } })
    return (pkg as { version: string }).version
  } catch {
    return "0.0.0"
  }
}

export interface GenerateResult {
  plugin: GeneratedPlugin
  warnings: string[]
}

export async function generateClaudeCodePlugin(options: AdapterOptions): Promise<GenerateResult> {
  const version = await getPackageVersion()
  const installPath = join(
    options.directory ?? getDefaultInstallPath(version)
  )

  const pluginKey = `${PLUGIN_NAME}@${PLUGIN_MARKETPLACE}`

  const files: GeneratedFile[] = []
  const warnings: string[] = []

  files.push(generateManifest(version))

  if (options.includeAgents) {
    try {
      const agentFiles = await exportAgents()
      files.push(...agentFiles)
      if (agentFiles.length === 0) {
        warnings.push("No agent files generated - some agent builders may have failed")
      }
    } catch (err) {
      warnings.push(`Agent export failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (options.includeCommands) {
    try {
      const commandFiles = await exportCommands()
      files.push(...commandFiles)
    } catch (err) {
      warnings.push(`Command export failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (options.includeSkills) {
    try {
      const skillFiles = await exportSkills()
      files.push(...skillFiles)
    } catch (err) {
      warnings.push(`Skill export failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (options.includeHooks) {
    const hookFiles = exportHooks(installPath)
    files.push(...hookFiles)
  }

  if (options.includeMcp) {
    const mcpFile = exportMcp({
      pluginRoot: installPath,
      includeToolServer: options.includeTools,
      websearchProvider: "exa",
    })
    files.push(mcpFile)
  }

  const plugin: GeneratedPlugin = {
    installPath,
    files,
    pluginKey,
    version,
  }

  return { plugin, warnings }
}
