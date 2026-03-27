import * as p from "@clack/prompts"
import color from "picocolors"
import { generateClaudeCodePlugin } from "../../features/claude-code-adapter/generator"
import { installPlugin, getDefaultInstallPath } from "../../features/claude-code-adapter/plugin-installer"
import type { AdapterOptions } from "../../features/claude-code-adapter/types"
import type { AdapterCliOptions } from "./types"

export async function adapter(options: AdapterCliOptions): Promise<number> {
  p.intro(color.bgMagenta(color.white(" oh-my-opencode → Claude Code Adapter ")))

  const adapterOptions: AdapterOptions = {
    scope: options.scope,
    dryRun: options.dryRun,
    includeTools: options.tools,
    includeHooks: options.hooks,
    includeMcp: options.mcp,
    includeAgents: options.agents,
    includeCommands: options.commands,
    includeSkills: options.skills,
    directory: options.directory,
  }

  const spinner = p.spinner()
  spinner.start("Generating Claude Code plugin components...")

  let generateResult: Awaited<ReturnType<typeof generateClaudeCodePlugin>>
  try {
    generateResult = await generateClaudeCodePlugin(adapterOptions)
  } catch (err) {
    spinner.stop("Generation failed")
    p.log.error(err instanceof Error ? err.message : String(err))
    return 1
  }

  const { plugin, warnings } = generateResult

  spinner.stop(`Generated ${plugin.files.length} file(s) ${color.green("[OK]")}`)

  for (const warning of warnings) {
    p.log.warn(warning)
  }

  if (options.dryRun) {
    p.log.info(color.yellow("[Dry run] No files written"))
    p.note(
      plugin.files.map((f) => `  ${f.relativePath}`).join("\n"),
      `Would install to: ${plugin.installPath}`
    )
    p.outro(color.yellow("Dry run complete. Use without --dry-run to install."))
    return 0
  }

  spinner.start(`Installing to ${plugin.installPath}...`)

  let installResult: ReturnType<typeof installPlugin>
  try {
    installResult = installPlugin(plugin, options.scope, false)
  } catch (err) {
    spinner.stop("Installation failed")
    p.log.error(err instanceof Error ? err.message : String(err))
    return 1
  }

  spinner.stop(
    `Installed ${installResult.filesWritten} file(s) ${color.green("[OK]")} ${installResult.isUpdate ? color.dim("(updated)") : color.dim("(new)")}` 
  )

  const summary = [
    `Plugin key:   ${color.cyan(installResult.pluginKey)}`,
    `Install path: ${color.cyan(installResult.installPath)}`,
    `Scope:        ${color.cyan(options.scope)}`,
    `Version:      ${color.cyan(plugin.version)}`,
    "",
    `Components installed:`,
    options.agents   ? `  ${color.green("✓")} Agents (Sisyphus, Prometheus, Atlas, Oracle, Librarian, Explore, Metis, Momus, Hephaestus, Sisyphus-Junior, Multimodal-Looker)` : `  ${color.dim("- Agents (skipped)")}`,
    options.commands ? `  ${color.green("✓")} Commands (ralph-loop, ulw-loop, init-deep, refactor, start-work, stop-continuation, cancel-ralph, handoff)` : `  ${color.dim("- Commands (skipped)")}`,
    options.skills   ? `  ${color.green("✓")} Skills (git-master, frontend-ui-ux, dev-browser, playwright)` : `  ${color.dim("- Skills (skipped)")}`,
    options.hooks    ? `  ${color.green("✓")} Hooks (18 hooks mapped to Claude Code events)` : `  ${color.dim("- Hooks (skipped)")}`,
    options.mcp      ? `  ${color.green("✓")} MCP servers (websearch, context7, grep_app${options.tools ? ", oh-my-opencode-tools" : ""})` : `  ${color.dim("- MCP (skipped)")}`,
    options.tools    ? `  ${color.green("✓")} Tool MCP server (ast-grep, grep, glob, hashline-edit)` : `  ${color.dim("- Tool MCP server (skipped)")}`,
  ].join("\n")

  p.note(summary, "Installation Summary")

  if (options.tools) {
    p.note(
      [
        "The tool MCP server requires the bundled mcp-server.cjs to be built.",
        `Run: ${color.cyan("bun run build:mcp-server")}`,
        "",
        "Or install ast-grep for ast_grep_search/ast_grep_replace tools:",
        `  ${color.cyan("bun add -D @ast-grep/cli")}`,
        `  ${color.cyan("brew install ast-grep")}`,
      ].join("\n"),
      "Tool MCP Server"
    )
  }

  p.log.success(color.bold(installResult.isUpdate ? "Plugin updated!" : "Plugin installed!"))
  p.log.message(`Restart Claude Code to load the plugin.`)
  p.outro(color.green("Done!"))

  return 0
}
