import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { astGrepSearch, astGrepReplace, formatSearchResult, CLI_LANGUAGES } from "./ast-grep-handler"
import { grep, glob, formatGrepResult } from "./grep-glob-handler"
import { hashlineRead, hashlineEdit } from "./hashline-handler"

const LANG_ENUM = CLI_LANGUAGES as readonly [string, ...string[]]

export function createServer(): McpServer {
  const server = new McpServer({
    name: "oh-my-opencode-tools",
    version: "1.0.0",
  })

  server.tool(
    "ast_grep_search",
    "Search code patterns across filesystem using AST-aware matching. Supports 21 languages. " +
      "Use meta-variables: $VAR (single node), $$$ (multiple nodes). " +
      "Patterns must be complete AST nodes. Examples: 'console.log($MSG)', 'def $FUNC($$$):'",
    {
      pattern: z.string().describe("AST pattern with meta-variables ($VAR, $$$)"),
      lang: z.enum(LANG_ENUM).describe("Target language"),
      paths: z.array(z.string()).optional().describe("Paths to search (default: ['.'])"),
      globs: z.array(z.string()).optional().describe("Include/exclude globs (prefix ! to exclude)"),
      context: z.number().int().min(0).max(5).optional().describe("Lines of context around matches"),
    },
    async (args) => {
      const result = astGrepSearch({
        pattern: args.pattern,
        lang: args.lang as (typeof CLI_LANGUAGES)[number],
        paths: args.paths,
        globs: args.globs,
        context: args.context,
      })
      return { content: [{ type: "text", text: formatSearchResult(result) }] }
    }
  )

  server.tool(
    "ast_grep_replace",
    "Replace code patterns across filesystem using AST-aware matching. " +
      "Use meta-variables in both pattern and rewrite. " +
      "Example: pattern='console.log($MSG)' rewrite='logger.info($MSG)'",
    {
      pattern: z.string().describe("AST pattern to match"),
      lang: z.enum(LANG_ENUM).describe("Target language"),
      rewrite: z.string().describe("Replacement pattern using meta-variables from pattern"),
      paths: z.array(z.string()).optional().describe("Paths to search (default: ['.'])"),
      globs: z.array(z.string()).optional().describe("Include/exclude globs"),
    },
    async (args) => {
      const result = astGrepReplace({
        pattern: args.pattern,
        lang: args.lang as (typeof CLI_LANGUAGES)[number],
        rewrite: args.rewrite,
        paths: args.paths,
        globs: args.globs,
      })
      if (!result.success) {
        return { content: [{ type: "text", text: `Error: ${result.error}` }] }
      }
      return {
        content: [{
          type: "text",
          text: `Replacement complete. Modified ${result.filesChanged} file(s).`,
        }],
      }
    }
  )

  server.tool(
    "grep",
    "Fast content search using ripgrep (or grep fallback). Supports regex patterns. " +
      "Output modes: 'content' (matching lines), 'files_with_matches' (file paths only, default), 'count' (match counts).",
    {
      pattern: z.string().describe("Regex pattern to search for"),
      path: z.string().optional().describe("Directory to search in (default: cwd)"),
      include: z.string().optional().describe("File glob filter (e.g. '*.ts', '*.{js,jsx}')"),
      output_mode: z.enum(["content", "files_with_matches", "count"]).optional().describe("Output mode"),
      case_sensitive: z.boolean().optional().describe("Case sensitive search (default: false)"),
      context: z.number().int().min(0).max(10).optional().describe("Lines of context"),
      head_limit: z.number().int().min(1).max(10000).optional().describe("Max results"),
    },
    async (args) => {
      const result = grep({
        pattern: args.pattern,
        path: args.path,
        include: args.include,
        outputMode: args.output_mode,
        caseSensitive: args.case_sensitive,
        context: args.context,
        headLimit: args.head_limit,
      })
      return { content: [{ type: "text", text: formatGrepResult(result, args.output_mode ?? "files_with_matches") }] }
    }
  )

  server.tool(
    "glob",
    "Find files by name pattern using glob syntax. Returns file paths sorted by modification time.",
    {
      pattern: z.string().describe("Glob pattern (e.g. '**/*.ts', 'src/**/*.test.ts')"),
      path: z.string().optional().describe("Directory to search in (default: cwd)"),
    },
    async (args) => {
      const result = glob({ pattern: args.pattern, path: args.path })
      if (result.error) {
        return { content: [{ type: "text", text: `Error: ${result.error}` }] }
      }
      if (result.files.length === 0) {
        return { content: [{ type: "text", text: "No files found" }] }
      }
      const output = [
        `Found ${result.files.length} file(s)${result.truncated ? " (truncated)" : ""}:`,
        ...result.files.map((f) => `  ${f}`),
      ].join("\n")
      return { content: [{ type: "text", text: output }] }
    }
  )

  server.tool(
    "hashline_read",
    "Read a file with LINE#ID hash annotations for use with hashline_edit. " +
      "Each line is prefixed with its line number and a 6-char hash. " +
      "Use these LINE#ID references in hashline_edit operations.",
    {
      file_path: z.string().describe("Absolute path to the file to read"),
    },
    async (args) => {
      const result = hashlineRead(args.file_path)
      if (result.error) {
        return { content: [{ type: "text", text: `Error: ${result.error}` }] }
      }
      return { content: [{ type: "text", text: result.content }] }
    }
  )

  server.tool(
    "hashline_edit",
    "Hash-anchored file editing. Use LINE#ID references from hashline_read output. " +
      "Operations: 'replace' (replace line(s)), 'append' (insert after), 'prepend' (insert before). " +
      "The LINE#ID hash ensures edits target the correct lines even if the file changes.",
    {
      file_path: z.string().describe("Absolute path to the file to edit"),
      edits: z.array(z.object({
        op: z.enum(["replace", "append", "prepend"]).describe("Operation type"),
        pos: z.string().optional().describe("Primary anchor in LINE#ID format (e.g. '42#abc123')"),
        end: z.string().optional().describe("Range end anchor for multi-line replace"),
        lines: z.union([
          z.array(z.string()),
          z.string(),
          z.null(),
        ]).describe("Replacement/inserted lines. null deletes the line (replace op only)"),
      })).describe("Edit operations to apply"),
      delete: z.boolean().optional().describe("Delete the file instead of editing"),
      rename: z.string().optional().describe("Rename the output file to this path"),
    },
    async (args) => {
      const result = hashlineEdit({
        filePath: args.file_path,
        edits: args.edits,
        delete: args.delete,
        rename: args.rename,
      })
      if (!result.success) {
        return { content: [{ type: "text", text: `Error: ${result.error}` }] }
      }
      return {
        content: [{
          type: "text",
          text: `Edit applied to ${result.path}. +${result.linesAdded}/-${result.linesRemoved} lines.`,
        }],
      }
    }
  )

  return server
}

export async function startServer(): Promise<void> {
  const server = createServer()
  const transport = new StdioServerTransport()
  await server.connect(transport)
}
