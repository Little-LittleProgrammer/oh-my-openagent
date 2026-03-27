import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"

const CLI_LANGUAGES = [
  "c", "cpp", "cs", "css", "dart", "go", "html", "java", "javascript", "json",
  "kotlin", "lua", "php", "python", "ruby", "rust", "scala", "swift", "tsx",
  "typescript", "yaml",
] as const

export type CliLanguage = (typeof CLI_LANGUAGES)[number]

function findSgBinary(): string | null {
  const candidates = [
    process.env.AST_GREP_PATH,
    join(process.cwd(), "node_modules", ".bin", "sg"),
    join(process.cwd(), "node_modules", "@ast-grep", "cli", "bin", "sg"),
    "sg",
  ].filter(Boolean) as string[]

  for (const candidate of candidates) {
    try {
      const result = spawnSync(candidate, ["--version"], { encoding: "utf-8", timeout: 3000 })
      if (result.status === 0) return candidate
    } catch {
      continue
    }
  }
  return null
}

interface SearchMatch {
  file: string
  line: number
  column: number
  text: string
  matchedText: string
}

interface SearchResult {
  matches: SearchMatch[]
  error?: string
  truncated?: boolean
}

export function astGrepSearch(args: {
  pattern: string
  lang: CliLanguage
  paths?: string[]
  globs?: string[]
  context?: number
}): SearchResult {
  const sg = findSgBinary()
  if (!sg) {
    return {
      matches: [],
      error: "ast-grep (sg) binary not found. Install: bun add -D @ast-grep/cli  OR  brew install ast-grep",
    }
  }

  const cliArgs = ["run", "-p", args.pattern, "--lang", args.lang, "--json=compact"]

  if (args.context && args.context > 0) {
    cliArgs.push("-C", String(args.context))
  }

  if (args.globs) {
    for (const g of args.globs) cliArgs.push("--globs", g)
  }

  const paths = args.paths?.length ? args.paths : ["."]
  cliArgs.push(...paths)

  const result = spawnSync(sg, cliArgs, {
    encoding: "utf-8",
    timeout: 30000,
    maxBuffer: 1024 * 1024 * 10,
  })

  if (result.error) {
    return { matches: [], error: `Failed to run ast-grep: ${result.error.message}` }
  }

  const stdout = result.stdout?.trim() ?? ""
  if (!stdout) return { matches: [], truncated: false }

  try {
    const raw = JSON.parse(stdout) as Array<{
      file: string
      range: { start: { line: number; column: number } }
      lines: string
      text: string
    }>
    const matches: SearchMatch[] = raw.map((m) => ({
      file: m.file,
      line: m.range.start.line + 1,
      column: m.range.start.column + 1,
      text: m.lines?.trim() ?? "",
      matchedText: m.text,
    }))
    return { matches }
  } catch {
    return { matches: [], error: `Failed to parse ast-grep output: ${stdout.slice(0, 200)}` }
  }
}

export function astGrepReplace(args: {
  pattern: string
  lang: CliLanguage
  rewrite: string
  paths?: string[]
  globs?: string[]
}): { success: boolean; filesChanged: number; error?: string } {
  const sg = findSgBinary()
  if (!sg) {
    return { success: false, filesChanged: 0, error: "ast-grep binary not found" }
  }

  const cliArgs = [
    "run",
    "-p", args.pattern,
    "--lang", args.lang,
    "-r", args.rewrite,
    "--update-all",
    "--json=compact",
  ]

  if (args.globs) {
    for (const g of args.globs) cliArgs.push("--globs", g)
  }

  const paths = args.paths?.length ? args.paths : ["."]
  cliArgs.push(...paths)

  const result = spawnSync(sg, cliArgs, {
    encoding: "utf-8",
    timeout: 60000,
    maxBuffer: 1024 * 1024 * 10,
  })

  if (result.error) {
    return { success: false, filesChanged: 0, error: `Failed to run ast-grep: ${result.error.message}` }
  }

  if (result.status !== 0 && result.stderr?.trim()) {
    return { success: false, filesChanged: 0, error: result.stderr.trim() }
  }

  try {
    const raw = result.stdout?.trim() ? (JSON.parse(result.stdout) as unknown[]) : []
    const filesSet = new Set<string>()
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item === "object" && "file" in item) {
          filesSet.add((item as { file: string }).file)
        }
      }
    }
    return { success: true, filesChanged: filesSet.size }
  } catch {
    return { success: true, filesChanged: 0 }
  }
}

export function formatSearchResult(result: SearchResult): string {
  if (result.error) return `Error: ${result.error}`
  if (result.matches.length === 0) return "No matches found"

  const lines: string[] = [`Found ${result.matches.length} match(es):\n`]
  for (const m of result.matches) {
    lines.push(`${m.file}:${m.line}:${m.column}`)
    lines.push(`  ${m.text}`)
    lines.push("")
  }
  if (result.truncated) lines.push("[Results may be truncated]")
  return lines.join("\n")
}

export { CLI_LANGUAGES }
