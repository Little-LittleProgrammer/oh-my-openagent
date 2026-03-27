/**
 * MCP Resources
 *
 * Provides resources for session state, configuration, etc.
 */

import type { Resource } from "@modelcontextprotocol/sdk/types.js"

/**
 * Available resources
 */
const RESOURCES: Resource[] = [
  {
    uri: "omo://config",
    name: "Oh-My-OpenAgent Configuration",
    description: "Current plugin configuration",
    mimeType: "application/json",
  },
  {
    uri: "omo://version",
    name: "Version Information",
    description: "Server version and capabilities",
    mimeType: "application/json",
  },
]

/**
 * Get all available resources
 */
export function getResources(): Resource[] {
  return RESOURCES
}

/**
 * Read a resource by URI
 */
export async function readResource(uri: string): Promise<string> {
  switch (uri) {
    case "omo://config": {
      // TODO: Load actual config
      const config = {
        version: "3.14.0",
        agents: ["sisyphus", "hephaestus", "prometheus", "oracle", "librarian"],
        disabledTools: [],
      }
      return JSON.stringify(config, null, 2)
    }

    case "omo://version": {
      const version = {
        name: "oh-my-openagent",
        version: "3.14.0",
        capabilities: ["tools", "resources"],
      }
      return JSON.stringify(version, null, 2)
    }

    default:
      throw new Error(`Unknown resource: ${uri}`)
  }
}