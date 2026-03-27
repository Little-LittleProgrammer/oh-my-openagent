import type { GeneratedFile, McpConfig, McpServerConfig } from "./types"

export interface McpExportOptions {
  pluginRoot: string
  includeToolServer: boolean
  websearchProvider?: "exa" | "tavily"
  exaApiKey?: string
  tavilyApiKey?: string
  context7ApiKey?: string
}

function buildWebsearchServer(options: McpExportOptions): McpServerConfig {
  const provider = options.websearchProvider ?? "exa"

  if (provider === "tavily") {
    const key = options.tavilyApiKey ?? "${TAVILY_API_KEY}"
    return {
      type: "http",
      url: "https://mcp.tavily.com/mcp/",
      headers: { Authorization: `Bearer ${key}` },
    }
  }

  const exaKey = options.exaApiKey
  const url = exaKey
    ? `https://mcp.exa.ai/mcp?tools=web_search_exa&exaApiKey=${encodeURIComponent(exaKey)}`
    : "https://mcp.exa.ai/mcp?tools=web_search_exa"

  return {
    type: "http",
    url,
    ...(exaKey ? { headers: { "x-api-key": exaKey } } : {}),
  }
}

function buildMcpConfig(options: McpExportOptions): McpConfig {
  const servers: McpConfig["mcpServers"] = {}

  if (options.includeToolServer) {
    servers["oh-my-opencode-tools"] = {
      type: "stdio",
      command: "node",
      args: [`${options.pluginRoot}/bin/mcp-server.cjs`],
    }
  }

  servers["websearch"] = buildWebsearchServer(options)
  servers["context7"] = {
    type: "http",
    url: "https://mcp.context7.com/mcp",
    ...(options.context7ApiKey
      ? { headers: { Authorization: `Bearer ${options.context7ApiKey}` } }
      : {}),
  }
  servers["grep_app"] = {
    type: "http",
    url: "https://mcp.grep.app",
  }

  return { mcpServers: servers }
}

export function exportMcp(options: McpExportOptions): GeneratedFile {
  const config = buildMcpConfig(options)
  return {
    relativePath: ".mcp.json",
    content: JSON.stringify(config, null, 2),
  }
}
