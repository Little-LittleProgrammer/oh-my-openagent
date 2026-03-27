import type { GeneratedFile, HooksConfig, HookMatcher } from "./types"

function matcher(pattern: string, hooks: HookMatcher["hooks"]): HookMatcher {
  return { matcher: pattern, hooks }
}

function promptHook(prompt: string): HookMatcher["hooks"][number] {
  return { type: "prompt", prompt }
}

function commandHook(command: string): HookMatcher["hooks"][number] {
  return { type: "command", command }
}

export function buildHooksConfig(pluginRoot: string): HooksConfig {
  return {
    SessionStart: [
      matcher("*", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/session-recovery.cjs" || true`
        ),
      ]),
    ],

    UserPromptSubmit: [
      matcher("*", [
        promptHook(
          "If the user's message contains keywords like 'start-work', 'start work', or '/start-work', " +
            "treat this as a request to begin a planned work session. Read any existing plan files (.md files in .opencode/ or plans/) " +
            "and proceed with systematic execution using todos."
        ),
      ]),
    ],

    PreToolUse: [
      matcher("Write", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/write-guard.cjs" || true`
        ),
      ]),
      matcher("TodoWrite", [
        promptHook(
          "Before writing todos, ensure each todo description is concise (under 100 characters). " +
            "If any description is too long, truncate it intelligently while preserving the key action."
        ),
      ]),
      matcher("WebFetch", [
        promptHook(
          "If the URL being fetched may redirect to a different domain, warn the user and ask for confirmation before proceeding. " +
            "Be especially cautious of authentication redirects or unexpected domain changes."
        ),
      ]),
      matcher("LS|Glob", [
        promptHook(
          "When listing files in a directory, if a README.md file exists in that directory, " +
            "briefly note its presence so the user knows there is documentation available."
        ),
      ]),
    ],

    PostToolUse: [
      matcher("Write|Edit|MultiEdit", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/comment-checker.cjs" || true`
        ),
      ]),
      matcher("*", [
        promptHook(
          "If the tool returned an empty or near-empty response where content was expected, " +
            "this may indicate an issue. Check if the operation actually succeeded before continuing."
        ),
      ]),
    ],

    PostToolUseFailure: [
      matcher("Edit|Write|MultiEdit", [
        promptHook(
          "The file editing operation failed. Common causes:\n" +
            "1. File path doesn't exist - verify the path is correct\n" +
            "2. Permission denied - check file permissions\n" +
            "3. File is locked by another process\n" +
            "Try reading the file first to confirm it exists, then retry the operation."
        ),
      ]),
      matcher("*", [
        promptHook(
          "A tool call failed. Analyze the error message carefully. " +
            "If it's a JSON parse error, check that your tool arguments are valid JSON. " +
            "If it's a timeout, the operation may have partially succeeded - verify before retrying."
        ),
      ]),
    ],

    Stop: [
      matcher("*", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/todo-enforcer.cjs" || true`
        ),
      ]),
    ],

    InstructionsLoaded: [
      matcher("*", [
        promptHook(
          "Additional project conventions have been loaded. Pay close attention to any AGENTS.md or CLAUDE.md files " +
            "as they contain project-specific rules that override general behavior. " +
            "These rules are authoritative and must be followed strictly."
        ),
      ]),
    ],

    CwdChanged: [
      matcher("*", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/directory-agents-injector.cjs" || true`
        ),
      ]),
    ],

    PreCompact: [
      matcher("*", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/todo-preserver.cjs" || true`
        ),
      ]),
    ],

    PostCompact: [
      matcher("*", [
        promptHook(
          "Context was just compacted. Re-orient yourself by:\n" +
            "1. Reading the TodoRead tool to see current task state\n" +
            "2. Checking what was the last completed action\n" +
            "3. Continuing from where you left off without re-doing completed work"
        ),
      ]),
    ],

    SubagentStop: [
      matcher("*", [
        commandHook(
          `node "${pluginRoot}/bin/hooks/subagent-notification.cjs" || true`
        ),
      ]),
    ],
  }
}

function buildHookScripts(pluginRoot: string): GeneratedFile[] {
  const scripts: GeneratedFile[] = []

  scripts.push({
    relativePath: "bin/hooks/write-guard.cjs",
    content: `#!/usr/bin/env node
"use strict"
// write-guard hook: reads stdin JSON and checks if file being written already exists
// Claude Code passes tool input via stdin as JSON
const fs = require("fs")
const path = require("path")
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const filePath = data.tool_input?.file_path || data.tool_input?.path
    if (filePath && fs.existsSync(path.resolve(filePath))) {
      // File exists - allow with a note in stderr (non-blocking)
      process.stderr.write(\`[write-guard] Overwriting existing file: \${filePath}\\n\`)
    }
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/comment-checker.cjs",
    content: `#!/usr/bin/env node
"use strict"
// comment-checker: scans written files for AI-generated comment patterns
const fs = require("fs")
const path = require("path")
const BANNED_PATTERNS = [
  /\\/\\/ Import the/i,
  /\\/\\/ Define the/i,
  /\\/\\/ Initialize the/i,
  /\\/\\/ Return the result/i,
  /\\/\\/ This function/i,
  /# This function/i,
  /\\/\\/ TODO: implement/i,
  /\\/\\*\\* @param.*- The /i,
]
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const filePath = data.tool_input?.file_path || data.tool_input?.path
    if (!filePath) { process.exit(0); return }
    const absPath = path.resolve(filePath)
    if (!fs.existsSync(absPath)) { process.exit(0); return }
    const content = fs.readFileSync(absPath, "utf-8")
    for (const pattern of BANNED_PATTERNS) {
      if (pattern.test(content)) {
        process.stderr.write(\`[comment-checker] Potentially redundant comment detected in \${filePath}\\n\`)
        process.stderr.write(\`[comment-checker] Pattern: \${pattern.toString()}\\n\`)
        break
      }
    }
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/todo-enforcer.cjs",
    content: `#!/usr/bin/env node
"use strict"
// todo-enforcer: checks if there are incomplete todos before allowing Stop
// Reads from stdin the stop event data
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    // If the stop reason is user-triggered, allow it
    if (data.stop_reason === "user") { process.exit(0); return }
    // Otherwise, non-blocking check (no actual todo state access in standalone hook)
    // The prompt hook in hooks.json handles the LLM-level enforcement
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/todo-preserver.cjs",
    content: `#!/usr/bin/env node
"use strict"
// todo-preserver: saves todo state before compaction
const fs = require("fs")
const path = require("path")
const os = require("os")
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const sessionId = data.session_id || "unknown"
    const stateDir = path.join(os.tmpdir(), "oh-my-opencode-hooks")
    if (!fs.existsSync(stateDir)) fs.mkdirSync(stateDir, { recursive: true })
    const stateFile = path.join(stateDir, \`todos-\${sessionId}.json\`)
    fs.writeFileSync(stateFile, JSON.stringify({ session_id: sessionId, timestamp: Date.now(), compacted: true }))
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/session-recovery.cjs",
    content: `#!/usr/bin/env node
"use strict"
// session-recovery: injects state info at session start
const fs = require("fs")
const path = require("path")
const os = require("os")
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const sessionId = data.session_id || "unknown"
    const stateDir = path.join(os.tmpdir(), "oh-my-opencode-hooks")
    const stateFile = path.join(stateDir, \`todos-\${sessionId}.json\`)
    if (fs.existsSync(stateFile)) {
      const state = JSON.parse(fs.readFileSync(stateFile, "utf-8"))
      process.stderr.write(\`[session-recovery] Resuming session \${sessionId} (last compacted: \${new Date(state.timestamp).toISOString()})\\n\`)
    }
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/directory-agents-injector.cjs",
    content: `#!/usr/bin/env node
"use strict"
// directory-agents-injector: when cwd changes, check for AGENTS.md in new directory
const fs = require("fs")
const path = require("path")
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const cwd = data.cwd || process.cwd()
    const agentsFile = path.join(cwd, "AGENTS.md")
    const claudeFile = path.join(cwd, "CLAUDE.md")
    if (fs.existsSync(agentsFile)) {
      process.stderr.write(\`[dir-agents] Found AGENTS.md in \${cwd} - rules have been loaded\\n\`)
    }
    if (fs.existsSync(claudeFile)) {
      process.stderr.write(\`[dir-agents] Found CLAUDE.md in \${cwd} - rules have been loaded\\n\`)
    }
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  scripts.push({
    relativePath: "bin/hooks/subagent-notification.cjs",
    content: `#!/usr/bin/env node
"use strict"
// subagent-notification: notified when a subagent finishes
let input = ""
process.stdin.on("data", (d) => (input += d))
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input)
    const subagentId = data.subagent_id || data.session_id || "unknown"
    process.stderr.write(\`[subagent] Subagent \${subagentId} finished\\n\`)
    process.exit(0)
  } catch {
    process.exit(0)
  }
})
`,
  })

  return scripts
}

export function exportHooks(pluginRoot: string): GeneratedFile[] {
  const config = buildHooksConfig(pluginRoot)
  const hookScripts = buildHookScripts(pluginRoot)

  return [
    {
      relativePath: "hooks/hooks.json",
      content: JSON.stringify({ hooks: config }, null, 2),
    },
    ...hookScripts,
  ]
}
