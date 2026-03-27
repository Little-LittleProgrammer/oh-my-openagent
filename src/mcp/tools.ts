/**
 * MCP Tool Registry
 *
 * Registers all tools and provides execution logic.
 */

import type { Tool } from "@modelcontextprotocol/sdk/types.js"
import { z } from "zod"

// Import tool implementations
import { grepTool } from "./tools/grep.js"
import { globTool } from "./tools/glob.js"
import { lspGotoDefinitionTool, lspFindReferencesTool, lspDiagnosticsTool } from "./tools/lsp.js"
import { astGrepSearchTool, astGrepReplaceTool } from "./tools/ast-grep.js"
import { hashlineEditTool } from "./tools/hashline-edit.js"
// ... more tools will be added

/**
 * Tool definition interface
 */
export interface ToolDefinition<TArgs = Record<string, unknown>> {
  name: string
  description: string
  argsSchema: z.ZodSchema<TArgs>
  /** Optional pre-computed JSON schema */
  inputSchema?: {
    type?: string
    properties?: Record<string, unknown>
    required?: string[]
  }
  execute: (args: TArgs, context: ToolContext) => Promise<string>
}

/**
 * Tool execution context
 */
export interface ToolContext {
  cwd: string
  sessionId?: string
}

/**
 * Convert Zod schema to JSON Schema (simplified)
 * For complex schemas, provide inputSchema directly in the tool definition
 */
function zodToJsonSchemaSimple(schema: z.ZodSchema): {
  type?: string
  properties?: Record<string, unknown>
  required?: string[]
} {
  // Try to extract basic type info from the schema
  // This is a simplified conversion - for complex cases, provide inputSchema directly
  const def = (schema as { _zod?: { def?: unknown } })._zod?.def

  if (def && typeof def === "object" && "shape" in def) {
    const shape = (def as { shape: Record<string, unknown> }).shape
    const properties: Record<string, unknown> = {}
    const required: string[] = []

    for (const [key, value] of Object.entries(shape)) {
      if (value && typeof value === "object") {
        const valueDef = (value as { _zod?: { def?: unknown } })._zod?.def
        properties[key] = { type: "string" } // Simplified
        // Check if optional
        if (!(valueDef && typeof valueDef === "object" && "optional" in valueDef)) {
          required.push(key)
        }
      }
    }

    return {
      type: "object",
      properties,
      required: required.length > 0 ? required : undefined,
    }
  }

  return { type: "object" }
}

/**
 * Convert ToolDefinition to MCP Tool format
 */
function toMcpTool(tool: ToolDefinition): Tool {
  const inputSchema = tool.inputSchema ?? zodToJsonSchemaSimple(tool.argsSchema)
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: "object",
      properties: inputSchema.properties as Record<string, { type: string; description?: string; enum?: string[] }> | undefined,
      required: inputSchema.required,
    } as Tool["inputSchema"],
  }
}

/**
 * All registered tools
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tools: ToolDefinition<any>[] = [
  grepTool,
  globTool,
  lspGotoDefinitionTool,
  lspFindReferencesTool,
  lspDiagnosticsTool,
  astGrepSearchTool,
  astGrepReplaceTool,
  hashlineEditTool,
  // ... more tools
]

/**
 * Get all tool definitions in MCP format
 */
export function getAllToolDefinitions(): Tool[] {
  return tools.map(toMcpTool)
}

/**
 * Execute a tool by name
 */
export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  const tool = tools.find((t) => t.name === name)

  if (!tool) {
    throw new Error(`Unknown tool: ${name}`)
  }

  // Validate arguments
  const parsedArgs = tool.argsSchema.safeParse(args)

  if (!parsedArgs.success) {
    const issues = parsedArgs.error.issues
    const messages = issues.map((issue) => {
      const path = issue.path.join(".")
      return `${path}: ${issue.message}`
    })
    throw new Error(`Invalid arguments: ${messages.join(", ")}`)
  }

  // Create execution context
  const context: ToolContext = {
    cwd: process.cwd(),
    sessionId: process.env.MCP_SESSION_ID,
  }

  // Execute tool
  return await tool.execute(parsedArgs.data, context)
}