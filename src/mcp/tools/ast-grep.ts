/**
 * AST-Grep Tools for MCP
 *
 * AST-aware code search and replacement tools.
 */

import { z } from "zod"
import type { ToolDefinition, ToolContext } from "../tools.js"

// Import AST-Grep internals
import { CLI_LANGUAGES } from "../../tools/ast-grep/language-support.js"
import type { CliLanguage } from "../../tools/ast-grep/types.js"

// ============================================
// ast_grep_search
// ============================================

const astGrepSearchArgsSchema = z.object({
  pattern: z.string().describe("AST pattern with meta-variables ($VAR, $$$). Must be complete AST node."),
  lang: z.enum(CLI_LANGUAGES).describe("Target language"),
  paths: z.array(z.string()).optional().describe("Paths to search (default: ['.'])"),
  globs: z.array(z.string()).optional().describe("Include/exclude globs (prefix ! to exclude)"),
  context: z.number().optional().describe("Context lines around match"),
})

const astGrepSearchInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    pattern: { type: "string", description: "AST pattern with meta-variables ($VAR, $$$). Must be complete AST node." },
    lang: { type: "string", enum: [...CLI_LANGUAGES], description: "Target language" },
    paths: { type: "array", items: { type: "string" }, description: "Paths to search (default: ['.'])" },
    globs: { type: "array", items: { type: "string" }, description: "Include/exclude globs (prefix ! to exclude)" },
    context: { type: "number", description: "Context lines around match" },
  },
  required: ["pattern", "lang"],
}

export const astGrepSearchTool: ToolDefinition<z.infer<typeof astGrepSearchArgsSchema>> = {
  name: "ast_grep_search",
  description:
    "Search code patterns across filesystem using AST-aware matching. Supports 25 languages. " +
    "Use meta-variables: $VAR (single node), $$$ (multiple nodes). " +
    "IMPORTANT: Patterns must be complete AST nodes (valid code). " +
    "For functions, include params and body: 'export async function $NAME($$$) { $$$ }' not 'export async function $NAME'. " +
    "Examples: 'console.log($MSG)', 'def $FUNC($$$):', 'async function $NAME($$$)'",
  argsSchema: astGrepSearchArgsSchema,
  inputSchema: astGrepSearchInputSchema,

  execute: async (args, context: ToolContext): Promise<string> => {
    const { runSg } = await import("../../tools/ast-grep/cli.js")
    const { formatSearchResult } = await import("../../tools/ast-grep/result-formatter.js")

    try {
      const result = await runSg({
        pattern: args.pattern,
        lang: args.lang as CliLanguage,
        paths: args.paths ?? [context.cwd],
        globs: args.globs,
        context: args.context,
      })

      let output = formatSearchResult(result)

      // Add hint for empty results
      if (result.matches.length === 0 && !result.error) {
        const hint = getEmptyResultHint(args.pattern, args.lang as CliLanguage)
        if (hint) {
          output += `\n\n${hint}`
        }
      }

      return output
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}

// ============================================
// ast_grep_replace
// ============================================

const astGrepReplaceArgsSchema = z.object({
  pattern: z.string().describe("AST pattern to match"),
  rewrite: z.string().describe("Replacement pattern (can use $VAR from pattern)"),
  lang: z.enum(CLI_LANGUAGES).describe("Target language"),
  paths: z.array(z.string()).optional().describe("Paths to search"),
  globs: z.array(z.string()).optional().describe("Include/exclude globs"),
  dryRun: z.boolean().optional().describe("Preview changes without applying (default: true)"),
})

const astGrepReplaceInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    pattern: { type: "string", description: "AST pattern to match" },
    rewrite: { type: "string", description: "Replacement pattern (can use $VAR from pattern)" },
    lang: { type: "string", enum: [...CLI_LANGUAGES], description: "Target language" },
    paths: { type: "array", items: { type: "string" }, description: "Paths to search" },
    globs: { type: "array", items: { type: "string" }, description: "Include/exclude globs" },
    dryRun: { type: "boolean", description: "Preview changes without applying (default: true)" },
  },
  required: ["pattern", "rewrite", "lang"],
}

export const astGrepReplaceTool: ToolDefinition<z.infer<typeof astGrepReplaceArgsSchema>> = {
  name: "ast_grep_replace",
  description:
    "Replace code patterns across filesystem with AST-aware rewriting. " +
    "Dry-run by default. Use meta-variables in rewrite to preserve matched content. " +
    "Example: pattern='console.log($MSG)' rewrite='logger.info($MSG)'",
  argsSchema: astGrepReplaceArgsSchema,
  inputSchema: astGrepReplaceInputSchema,

  execute: async (args, context: ToolContext): Promise<string> => {
    const { runSg } = await import("../../tools/ast-grep/cli.js")
    const { formatReplaceResult } = await import("../../tools/ast-grep/result-formatter.js")

    try {
      const result = await runSg({
        pattern: args.pattern,
        rewrite: args.rewrite,
        lang: args.lang as CliLanguage,
        paths: args.paths ?? [context.cwd],
        globs: args.globs,
        updateAll: args.dryRun === false,
      })
      return formatReplaceResult(result, args.dryRun !== false)
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}

// ============================================
// Helper functions
// ============================================

function getEmptyResultHint(pattern: string, lang: CliLanguage): string | null {
  const src = pattern.trim()

  if (lang === "python") {
    if (src.startsWith("class ") && src.endsWith(":")) {
      const withoutColon = src.slice(0, -1)
      return `Hint: Remove trailing colon. Try: "${withoutColon}"`
    }
    if ((src.startsWith("def ") || src.startsWith("async def ")) && src.endsWith(":")) {
      const withoutColon = src.slice(0, -1)
      return `Hint: Remove trailing colon. Try: "${withoutColon}"`
    }
  }

  if (["javascript", "typescript", "tsx"].includes(lang)) {
    if (/^(export\s+)?(async\s+)?function\s+\$[A-Z_]+\s*$/i.test(src)) {
      return `Hint: Function patterns need params and body. Try "function $NAME($$$) { $$$ }"`
    }
  }

  return null
}