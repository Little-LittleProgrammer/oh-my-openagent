/**
 * Hashline Edit Tool for MCP
 *
 * Edit files using LINE#ID format for precise, safe modifications.
 */

import { z } from "zod"
import type { ToolDefinition, ToolContext } from "../tools.js"

// Import the tool description and executor
import { HASHLINE_EDIT_DESCRIPTION } from "../../tools/hashline-edit/tool-description.js"
import { executeHashlineEditTool, type HashlineEditContext } from "../../tools/hashline-edit/hashline-edit-executor.js"

// Argument schema
const hashlineEditArgsSchema = z.object({
  filePath: z.string().describe("Absolute path to the file to edit"),
  delete: z.boolean().optional().describe("Delete file instead of editing"),
  rename: z.string().optional().describe("Rename output file path after edits"),
  edits: z.array(
    z.object({
      op: z.enum(["replace", "append", "prepend"]).describe("Hashline edit operation mode"),
      pos: z.string().optional().describe("Primary anchor in LINE#ID format"),
      end: z.string().optional().describe("Range end anchor in LINE#ID format"),
      lines: z.union([z.array(z.string()), z.string(), z.null()]).describe("Replacement or inserted lines as newline-delimited string. null deletes with replace"),
    })
  ).describe("Array of edit operations to apply (empty when delete=true)"),
})

// Pre-computed JSON Schema for MCP
const hashlineEditInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    filePath: { type: "string", description: "Absolute path to the file to edit" },
    delete: { type: "boolean", description: "Delete file instead of editing" },
    rename: { type: "string", description: "Rename output file path after edits" },
    edits: {
      type: "array",
      items: {
        type: "object",
        properties: {
          op: { type: "string", enum: ["replace", "append", "prepend"], description: "Hashline edit operation mode" },
          pos: { type: "string", description: "Primary anchor in LINE#ID format" },
          end: { type: "string", description: "Range end anchor in LINE#ID format" },
          lines: {
            oneOf: [
              { type: "array", items: { type: "string" } },
              { type: "string" },
              { type: "null" },
            ],
            description: "Replacement or inserted lines. null deletes with replace",
          },
        },
        required: ["op"],
      },
      description: "Array of edit operations to apply (empty when delete=true)",
    },
  },
  required: ["filePath", "edits"],
}

/**
 * Hashline edit tool definition
 */
export const hashlineEditTool: ToolDefinition<z.infer<typeof hashlineEditArgsSchema>> = {
  name: "edit",
  description: HASHLINE_EDIT_DESCRIPTION,
  argsSchema: hashlineEditArgsSchema,
  inputSchema: hashlineEditInputSchema,

  execute: async (args, context: ToolContext): Promise<string> => {
    // Create a minimal HashlineEditContext for the executor
    const hashlineContext: HashlineEditContext = {
      directory: context.cwd,
      sessionID: context.sessionId ?? "",
    }

    return await executeHashlineEditTool(args, hashlineContext, undefined)
  },
}