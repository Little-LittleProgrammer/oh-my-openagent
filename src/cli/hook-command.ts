/**
 * Hook command for Claude Code integration
 *
 * This command is invoked by Claude Code hooks (via hooks.json).
 * It reads JSON input from stdin and dispatches to the appropriate handler.
 */

import { executePreToolUseHooks } from "../hooks/claude-code-hooks/pre-tool-use"
import { loadClaudeHooksConfig } from "../hooks/claude-code-hooks/config"
import { loadPluginExtendedConfig } from "../hooks/claude-code-hooks/config-loader"

export interface HookCommandOptions {
  directory?: string
}

export async function executeHookCommand(event: string, options: HookCommandOptions): Promise<number> {
  const cwd = options.directory ?? process.cwd()

  // Load hooks configuration
  const config = await loadClaudeHooksConfig()
  const extendedConfig = await loadPluginExtendedConfig()

  // Read JSON input from stdin
  let input: Record<string, unknown> = {}
  try {
    const stdinContent = await readStdin()
    if (stdinContent) {
      input = JSON.parse(stdinContent)
    }
  } catch (e) {
    console.error(`Error reading stdin: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }

  // Dispatch to appropriate handler based on event type
  try {
    switch (event) {
      case "pre-tool-use": {
        const result = await executePreToolUseHooks(
          {
            sessionId: input.session_id as string ?? "",
            toolName: input.tool_name as string ?? "",
            toolInput: input.tool_input as Record<string, unknown> ?? {},
            cwd,
            transcriptPath: input.transcript_path as string | undefined,
            toolUseId: input.tool_use_id as string | undefined,
            permissionMode: input.permission_mode as "default" | "plan" | "acceptEdits" | "bypassPermissions" | undefined,
          },
          config,
          extendedConfig
        )

        // Output result as JSON for Claude Code
        const output = {
          continue: result.continue ?? true,
          stopReason: result.stopReason,
          suppressOutput: result.suppressOutput,
          systemMessage: result.systemMessage,
          hookSpecificOutput: result.decision !== "allow" ? {
            hookEventName: "PreToolUse" as const,
            permissionDecision: result.decision,
            permissionDecisionReason: result.reason,
            updatedInput: result.modifiedInput,
          } : undefined,
        }
        console.log(JSON.stringify(output))
        return result.decision === "deny" ? 2 : result.decision === "ask" ? 1 : 0
      }

      case "post-tool-use": {
        // TODO: Implement PostToolUse hooks using existing handlers
        const output = { continue: true }
        console.log(JSON.stringify(output))
        return 0
      }

      case "user-prompt-submit": {
        // TODO: Implement UserPromptSubmit hooks using existing handlers
        const output = { continue: true }
        console.log(JSON.stringify(output))
        return 0
      }

      case "stop": {
        // TODO: Implement Stop hooks using existing handlers
        const output = { decision: "continue" }
        console.log(JSON.stringify(output))
        return 0
      }

      case "pre-compact": {
        // TODO: Implement PreCompact hooks using existing handlers
        const output = { continue: true }
        console.log(JSON.stringify(output))
        return 0
      }

      default:
        console.error(`Unknown hook event: ${event}`)
        return 1
    }
  } catch (e) {
    console.error(`Error executing hook: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
}

async function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let data = ""
    process.stdin.setEncoding("utf8")
    process.stdin.on("data", (chunk) => {
      data += chunk
    })
    process.stdin.on("end", () => {
      resolve(data)
    })
    process.stdin.on("error", () => {
      resolve("")
    })
  })
}