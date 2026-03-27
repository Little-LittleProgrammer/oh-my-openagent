/**
 * Grep Tool for MCP
 *
 * Fast content search tool using ripgrep.
 */

import { z } from "zod"
import type { ToolDefinition, ToolContext } from "../tools.js"
import { resolve } from "node:path"

// Argument schema
const grepArgsSchema = z.object({
  pattern: z.string().describe("The regex pattern to search for in file contents"),
  include: z.string().optional().describe("File pattern to include (e.g. \"*.js\", \"*.{ts,tsx}\")"),
  path: z.string().optional().describe("Directory to search in. Defaults to cwd."),
  output_mode: z
    .enum(["content", "files_with_matches", "count"])
    .optional()
    .describe("Output mode: \"content\" shows lines, \"files_with_matches\" shows paths (default), \"count\" shows counts"),
  head_limit: z.number().optional().describe("Limit output to first N entries. 0 means no limit."),
})

type GrepArgs = z.infer<typeof grepArgsSchema>

// Pre-computed JSON Schema for MCP
const grepInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    pattern: {
      type: "string",
      description: "The regex pattern to search for in file contents",
    },
    include: {
      type: "string",
      description: "File pattern to include (e.g. \"*.js\", \"*.{ts,tsx}\")",
    },
    path: {
      type: "string",
      description: "Directory to search in. Defaults to cwd.",
    },
    output_mode: {
      type: "string",
      enum: ["content", "files_with_matches", "count"],
      description: "Output mode: \"content\" shows lines, \"files_with_matches\" shows paths (default), \"count\" shows counts",
    },
    head_limit: {
      type: "number",
      description: "Limit output to first N entries. 0 means no limit.",
    },
  },
  required: ["pattern"],
}

/**
 * Grep tool definition
 */
export const grepTool: ToolDefinition<GrepArgs> = {
  name: "grep",
  description:
    "Fast content search tool with safety limits (60s timeout, 256KB output). " +
    "Searches file contents using regular expressions. " +
    "Supports full regex syntax (e.g. \"log.*Error\", \"function\\s+\\w+\"). " +
    "Filter files with include parameter (e.g. \"*.js\", \"*.{ts,tsx}\"). " +
    "Output modes: \"content\" (lines), \"files_with_matches\" (paths), \"count\" (per-file counts).",

  argsSchema: grepArgsSchema,
  inputSchema: grepInputSchema,

  execute: async (args: GrepArgs, context: ToolContext): Promise<string> => {
    const { runRg, runRgCount } = await import("../../tools/grep/cli.js")
    const { formatGrepResult, formatCountResult } = await import("../../tools/grep/result-formatter.js")

    const globs = args.include ? [args.include] : undefined
    const searchPath = args.path ? resolve(context.cwd, args.path) : context.cwd
    const paths = [searchPath]
    const outputMode = args.output_mode ?? "files_with_matches"
    const headLimit = args.head_limit ?? 0

    try {
      if (outputMode === "count") {
        const results = await runRgCount({
          pattern: args.pattern,
          paths,
          globs,
        })
        const limited = headLimit > 0 ? results.slice(0, headLimit) : results
        return formatCountResult(limited)
      }

      const result = await runRg({
        pattern: args.pattern,
        paths,
        globs,
        context: 0,
        outputMode,
        headLimit,
      })

      return formatGrepResult(result)
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}