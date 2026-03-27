/**
 * LSP Tools for MCP
 *
 * Language Server Protocol tools for code navigation and analysis.
 */

import { z } from "zod"
import type { ToolDefinition, ToolContext } from "../tools.js"

// Import LSP internals
import { DEFAULT_MAX_REFERENCES } from "../../tools/lsp/constants.js"
import { formatLocation } from "../../tools/lsp/lsp-formatters.js"
import { withLspClient } from "../../tools/lsp/lsp-client-wrapper.js"
import type { Location, LocationLink } from "../../tools/lsp/types.js"

// ============================================
// lsp_goto_definition
// ============================================

const gotoDefinitionArgsSchema = z.object({
  filePath: z.string().describe("Absolute path to the file"),
  line: z.number().min(1).describe("Line number (1-based)"),
  character: z.number().min(0).describe("Character offset (0-based)"),
})

const gotoDefinitionInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    filePath: { type: "string", description: "Absolute path to the file" },
    line: { type: "number", description: "Line number (1-based)" },
    character: { type: "number", description: "Character offset (0-based)" },
  },
  required: ["filePath", "line", "character"],
}

export const lspGotoDefinitionTool: ToolDefinition<z.infer<typeof gotoDefinitionArgsSchema>> = {
  name: "lsp_goto_definition",
  description: "Jump to symbol definition. Find WHERE something is defined.",
  argsSchema: gotoDefinitionArgsSchema,
  inputSchema: gotoDefinitionInputSchema,

  execute: async (args, _context): Promise<string> => {
    try {
      const result = await withLspClient(args.filePath, async (client) => {
        return (await client.definition(args.filePath, args.line, args.character)) as
          | Location
          | Location[]
          | LocationLink[]
          | null
      })

      if (!result) {
        return "No definition found"
      }

      const locations = Array.isArray(result) ? result : [result]
      if (locations.length === 0) {
        return "No definition found"
      }

      return locations.map(formatLocation).join("\n")
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}

// ============================================
// lsp_find_references
// ============================================

const findReferencesArgsSchema = z.object({
  filePath: z.string().describe("Absolute path to the file"),
  line: z.number().min(1).describe("Line number (1-based)"),
  character: z.number().min(0).describe("Character offset (0-based)"),
  includeDeclaration: z.boolean().optional().describe("Include the declaration itself"),
})

const findReferencesInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    filePath: { type: "string", description: "Absolute path to the file" },
    line: { type: "number", description: "Line number (1-based)" },
    character: { type: "number", description: "Character offset (0-based)" },
    includeDeclaration: { type: "boolean", description: "Include the declaration itself" },
  },
  required: ["filePath", "line", "character"],
}

export const lspFindReferencesTool: ToolDefinition<z.infer<typeof findReferencesArgsSchema>> = {
  name: "lsp_find_references",
  description: "Find ALL usages/references of a symbol across the entire workspace.",
  argsSchema: findReferencesArgsSchema,
  inputSchema: findReferencesInputSchema,

  execute: async (args, _context): Promise<string> => {
    try {
      const result = await withLspClient(args.filePath, async (client) => {
        return (await client.references(args.filePath, args.line, args.character, args.includeDeclaration ?? true)) as
          | Location[]
          | null
      })

      if (!result || result.length === 0) {
        return "No references found"
      }

      const total = result.length
      const truncated = total > DEFAULT_MAX_REFERENCES
      const limited = truncated ? result.slice(0, DEFAULT_MAX_REFERENCES) : result
      const lines = limited.map(formatLocation)
      if (truncated) {
        lines.unshift(`Found ${total} references (showing first ${DEFAULT_MAX_REFERENCES}):`)
      }
      return lines.join("\n")
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}

// ============================================
// lsp_diagnostics
// ============================================

const diagnosticsArgsSchema = z.object({
  filePath: z.string().describe("Absolute path to the file"),
})

const diagnosticsInputSchema: {
  type: string
  properties: Record<string, unknown>
  required: string[]
} = {
  type: "object",
  properties: {
    filePath: { type: "string", description: "Absolute path to the file" },
  },
  required: ["filePath"],
}

export const lspDiagnosticsTool: ToolDefinition<z.infer<typeof diagnosticsArgsSchema>> = {
  name: "lsp_diagnostics",
  description: "Get diagnostics (errors, warnings) for a file from the language server.",
  argsSchema: diagnosticsArgsSchema,
  inputSchema: diagnosticsInputSchema,

  execute: async (args, _context): Promise<string> => {
    try {
      const { withLspClient } = await import("../../tools/lsp/lsp-client-wrapper.js")

      const result = await withLspClient(args.filePath, async (client) => {
        return await client.diagnostics(args.filePath)
      })

      // Handle both { items: Diagnostic[] } and Diagnostic[] formats
      let diagnostics: { message: string; severity?: number; range: { start: { line: number; character: number } } }[] = []
      if (result && "items" in result) {
        diagnostics = result.items
      } else if (Array.isArray(result)) {
        diagnostics = result
      }

      if (diagnostics.length === 0) {
        return "No diagnostics found"
      }

      const lines = diagnostics.map((d) => {
        const severity = d.severity === 1 ? "Error" : d.severity === 2 ? "Warning" : d.severity === 3 ? "Info" : "Hint"
        return `[${severity}] Line ${d.range.start.line + 1}:${d.range.start.character} - ${d.message}`
      })

      return lines.join("\n")
    } catch (e) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`
    }
  },
}