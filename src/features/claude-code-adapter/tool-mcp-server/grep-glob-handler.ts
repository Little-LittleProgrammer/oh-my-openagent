import { spawnSync } from "node:child_process"
import { resolve } from "node:path"

const DEFAULT_TIMEOUT_MS = 30000
const MAX_OUTPUT_BYTES = 256 * 1024
const MAX_MATCHES = 1000

function findRg(): string {
  const result = spawnSync("rg", ["--version"], { encoding: "utf-8", timeout: 3000 })
  if (result.status === 0) return "rg"
  return "grep"
}

const rgPath = (() => {
  try {
    return findRg()
  } catch {
    return "grep"
  }
})()

export interface GrepMatch {
  file: string
  line: number
  text: string
}

export interface GrepResult {
  matches: GrepMatch[]
  truncated: boolean
  error?: string
}

export function grep(args: {
  pattern: string
  path?: string
  include?: string
  outputMode?: "content" | "files_with_matches" | "count"
  caseSensitive?: boolean
  context?: number
  headLimit?: number
}): GrepResult {
  const searchPath = args.path ? resolve(args.path) : process.cwd()
  const outputMode = args.outputMode ?? "files_with_matches"
  const headLimit = args.headLimit ?? MAX_MATCHES
  const isRg = rgPath === "rg"

  const cliArgs: string[] = []

  if (isRg) {
    cliArgs.push("--no-heading", "--line-number", "--color=never")
    if (!args.caseSensitive) cliArgs.push("--ignore-case")
    if (args.context && args.context > 0) cliArgs.push(`-C${Math.min(args.context, 10)}`)
    if (args.include) cliArgs.push(`--glob=${args.include}`)
    if (outputMode === "files_with_matches") cliArgs.push("--files-with-matches")
    else if (outputMode === "count") cliArgs.push("--count")
    cliArgs.push("--", args.pattern, searchPath)
  } else {
    cliArgs.push("-r", "--include-binary-files=without-match")
    if (!args.caseSensitive) cliArgs.push("-i")
    if (args.context && args.context > 0) cliArgs.push(`-C${Math.min(args.context, 10)}`)
    if (args.include) cliArgs.push(`--include=${args.include}`)
    if (outputMode === "files_with_matches") cliArgs.push("-l")
    else if (outputMode === "count") cliArgs.push("-c")
    cliArgs.push("-e", args.pattern, searchPath)
  }

  const result = spawnSync(rgPath, cliArgs, {
    encoding: "utf-8",
    timeout: DEFAULT_TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_BYTES * 2,
  })

  if (result.error) {
    return { matches: [], truncated: false, error: result.error.message }
  }

  const stdout = result.stdout ?? ""
  const truncated = Buffer.byteLength(stdout) >= MAX_OUTPUT_BYTES

  if (outputMode === "files_with_matches") {
    const matches = stdout
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, headLimit)
      .map((file) => ({ file, line: 0, text: "" }))
    return { matches, truncated }
  }

  const matches: GrepMatch[] = []
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue
    const m = line.match(/^(.+?):(\d+):(.*)$/)
    if (m) {
      matches.push({ file: m[1], line: parseInt(m[2], 10), text: m[3] })
    }
    if (matches.length >= headLimit) break
  }

  return { matches, truncated: truncated || matches.length >= headLimit }
}

export function formatGrepResult(result: GrepResult, outputMode: string): string {
  if (result.error) return `Error: ${result.error}`
  if (result.matches.length === 0) return "No matches found"

  const lines: string[] = []
  if (result.truncated) lines.push("[Results truncated]\n")

  if (outputMode === "files_with_matches") {
    lines.push(`Files with matches (${result.matches.length}):`)
    for (const m of result.matches) lines.push(`  ${m.file}`)
  } else {
    lines.push(`Found ${result.matches.length} match(es):`)
    for (const m of result.matches) {
      lines.push(`${m.file}:${m.line}: ${m.text}`)
    }
  }

  return lines.join("\n")
}

export interface GlobResult {
  files: string[]
  truncated: boolean
  error?: string
}

export function glob(args: { pattern: string; path?: string }): GlobResult {
  const searchPath = args.path ? resolve(args.path) : process.cwd()
  const isRg = rgPath === "rg"

  if (isRg) {
    const result = spawnSync(
      "rg",
      ["--files", "--hidden", "--follow", `--glob=${args.pattern}`, searchPath],
      { encoding: "utf-8", timeout: DEFAULT_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES * 2 }
    )

    if (result.error) {
      return { files: [], truncated: false, error: result.error.message }
    }

    const files = (result.stdout ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 500)

    return { files, truncated: files.length >= 500 }
  }

  const result = spawnSync(
    "find",
    [searchPath, "-name", args.pattern, "-not", "-path", "*/.git/*"],
    { encoding: "utf-8", timeout: DEFAULT_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES * 2 }
  )

  if (result.error) {
    return { files: [], truncated: false, error: result.error.message }
  }

  const files = (result.stdout ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 500)

  return { files, truncated: files.length >= 500 }
}
