/**
 * Glob Tool for MCP
 *
 * Fast file pattern matching tool using ripgrep.
 */

import { z } from "zod"
import type { ToolDefinition, ToolContext } from "../tools.js"
import { resolve } from "node:path"

// Argument schema
const globArgsSchema = z.object({
  pattern: z.string().describe("The glob pattern to match files against (e.g. \"**/*.js\", \"src/**/*.ts\")"),
  path: z.string().optional().describe("The directory to search in. Defaults to cwd."),
})

type GlobArgs = z.infer<typeof globArgsSchema>

// Pre-computed JSON Schema for MCP
const globInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    pattern: {
      type: "string",
      description: "The glob pattern to match files against (e.g. \"**/*.js\", \"src/**/*.ts\")",
    },
    path: {
      type: "string",
      description: "The directory to search in. Defaults to cwd.",
    },
  },
  required: ["pattern"],
}

/**
 * Glob tool definition
 */
export const globTool: ToolDefinition<GlobArgs> = {
  name: "glob",
  description:
    "Fast file pattern matching tool with safety limits (60s timeout, 100 file limit). " +
    "Supports glob patterns like \"**/*.js\" or \"src/**/*.ts\". " +
    "Returns matching file paths sorted by modification time. " +
    "Use this tool when you need to find files by name patterns.",

  argsSchema: globArgsSchema,
  inputSchema: globInputSchema,

  execute: async (args: GlobArgs, context: ToolContext): Promise<string> => {
    const { runRgFiles } = await import("../../tools/glob/cli.js")
    const { formatGlobResult } = await import("../../tools/glob/result-formatter.js")
    const { resolveGrepCliWithAutoInstall } = await import("../../tools/glob/constants.js")

    try {
      const cli = await resolveGrepCliWithAutoInstall()
      const searchPath = args.path ? resolve(context.cwd, args.path) : context.cwd

      const result = await runRgFiles(
        {
          pattern: args.pattern,
          paths: [searchPath],
        },
        cli
      )

      return formatGlobResult(result)
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}