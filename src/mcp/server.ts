/**
 * MCP Server for Claude Code
 *
 * This is the entry point for the oh-my-openagent MCP server.
 * It provides tools for code search, LSP integration, AST operations, and agent orchestration.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js"

import { getAllToolDefinitions, executeTool } from "./tools.js"
import { getResources, readResource } from "./resources.js"

const SERVER_NAME = "oh-my-openagent"
const SERVER_VERSION = "3.14.0"

// Create MCP server
const server = new Server(
  {
    name: SERVER_NAME,
    version: SERVER_VERSION,
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
)

// Register tools list handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  const tools = getAllToolDefinitions()
  return { tools }
})

// Register tool execution handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params

  try {
    const result = await executeTool(name, args ?? {})
    return {
      content: [
        {
          type: "text",
          text: result,
        },
      ],
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    return {
      content: [
        {
          type: "text",
          text: `Error: ${errorMessage}`,
        },
      ],
      isError: true,
    }
  }
})

// Register resources list handler
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  const resources = getResources()
  return { resources }
})

// Register resource read handler
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params
  const content = await readResource(uri)
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: content,
      },
    ],
  }
})

// Start the server
async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`${SERVER_NAME} MCP server started (v${SERVER_VERSION})`)
}

/**
 * Start the MCP server - used by CLI command
 */
export async function startMcpServer(): Promise<void> {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  // Don't log to stderr when used as a command (would interfere with stdio)
}

main().catch((error) => {
  console.error("Server error:", error)
  process.exit(1)
})