import type { AgentExportConfig, GeneratedFile } from "./types"

const DEFAULT_CLAUDE_MODEL = "claude-sonnet-4-5"
const DEFAULT_GPT_MODEL = "openai/gpt-4o"

function buildFrontmatter(agent: {
  description: string
  model?: string
  tools?: string
}): string {
  const lines = ["---"]
  if (agent.description) lines.push(`description: "${agent.description.replace(/"/g, '\\"')}"`)
  if (agent.model) lines.push(`model: ${agent.model}`)
  if (agent.tools) lines.push(`tools: ${agent.tools}`)
  lines.push("---")
  return lines.join("\n")
}

function buildAgentMd(agent: AgentExportConfig): string {
  const fm = buildFrontmatter({
    description: agent.description,
    model: agent.model,
  })
  return `${fm}\n\n${agent.prompt}\n`
}

async function buildSisyphusConfig(): Promise<AgentExportConfig> {
  const { buildDefaultSisyphusPrompt } = await import("../../agents/sisyphus/default")
  const prompt = buildDefaultSisyphusPrompt(DEFAULT_CLAUDE_MODEL, [], [], [], [], false)
  return {
    name: "sisyphus",
    description:
      "Powerful AI orchestrator. Plans obsessively with todos, assesses search complexity before exploration, delegates strategically. (Sisyphus - OhMyOpenCode)",
    prompt,
  }
}

async function buildHephaestusConfig(): Promise<AgentExportConfig> {
  const { getHephaestusPrompt } = await import("../../agents/hephaestus/agent")
  const prompt = getHephaestusPrompt(DEFAULT_GPT_MODEL)
  return {
    name: "hephaestus",
    description:
      "Autonomous Deep Worker - goal-oriented execution. Explores thoroughly before acting, completes tasks end-to-end. Inspired by AmpCode deep mode. (Hephaestus - OhMyOpenCode)",
    prompt,
    model: DEFAULT_GPT_MODEL,
  }
}

async function buildAtlasConfig(): Promise<AgentExportConfig> {
  const { ATLAS_SYSTEM_PROMPT } = await import("../../agents/atlas/default")
  return {
    name: "atlas",
    description:
      "Orchestrates work via task() to complete ALL tasks in a todo list until fully done. (Atlas - OhMyOpenCode)",
    prompt: ATLAS_SYSTEM_PROMPT,
  }
}

async function buildPrometheusConfig(): Promise<AgentExportConfig> {
  const { PROMETHEUS_SYSTEM_PROMPT } = await import("../../agents/prometheus/system-prompt")
  return {
    name: "prometheus",
    description:
      "Strategic planner with interview mode. Creates detailed, verifiable work plans with research-driven approach. (Prometheus - OhMyOpenCode)",
    prompt: PROMETHEUS_SYSTEM_PROMPT,
  }
}

async function buildOracleConfig(): Promise<AgentExportConfig> {
  const { createOracleAgent } = await import("../../agents/oracle")
  const config = createOracleAgent(DEFAULT_CLAUDE_MODEL) as { description?: string; prompt?: string }
  return {
    name: "oracle",
    description: config.description ?? "Read-only consultation agent. High-IQ reasoning specialist for hard debugging and architecture decisions. (Oracle - OhMyOpenCode)",
    prompt: (config.prompt as string) ?? "",
  }
}

async function buildLibrarianConfig(): Promise<AgentExportConfig> {
  const { createLibrarianAgent } = await import("../../agents/librarian")
  const config = createLibrarianAgent(DEFAULT_CLAUDE_MODEL) as { description?: string; prompt?: string }
  return {
    name: "librarian",
    description: config.description ?? "Specialized codebase understanding agent for multi-repository analysis and documentation retrieval. (Librarian - OhMyOpenCode)",
    prompt: (config.prompt as string) ?? "",
  }
}

async function buildExploreConfig(): Promise<AgentExportConfig> {
  const { createExploreAgent } = await import("../../agents/explore")
  const config = createExploreAgent(DEFAULT_CLAUDE_MODEL) as { description?: string; prompt?: string }
  return {
    name: "explore",
    description: config.description ?? "Contextual grep for codebases. Answers 'Where is X?', 'Which file has Y?', 'Find code that does Z'. (Explore - OhMyOpenCode)",
    prompt: (config.prompt as string) ?? "",
  }
}

async function buildMetisConfig(): Promise<AgentExportConfig> {
  const { METIS_SYSTEM_PROMPT, createMetisAgent } = await import("../../agents/metis")
  const config = createMetisAgent(DEFAULT_CLAUDE_MODEL) as { description?: string }
  return {
    name: "metis",
    description: config.description ?? "Pre-planning consultant that analyzes requests to identify hidden intentions, ambiguities, and AI failure points. (Metis - OhMyOpenCode)",
    prompt: METIS_SYSTEM_PROMPT,
  }
}

async function buildMomusConfig(): Promise<AgentExportConfig> {
  const { MOMUS_SYSTEM_PROMPT, createMomusAgent } = await import("../../agents/momus")
  const config = createMomusAgent(DEFAULT_CLAUDE_MODEL) as { description?: string }
  return {
    name: "momus",
    description: config.description ?? "Expert reviewer for evaluating work plans against clarity, verifiability, and completeness standards. (Momus - OhMyOpenCode)",
    prompt: MOMUS_SYSTEM_PROMPT,
  }
}

async function buildMultimodalLookerConfig(): Promise<AgentExportConfig> {
  const { createMultimodalLookerAgent } = await import("../../agents/multimodal-looker")
  const config = createMultimodalLookerAgent(DEFAULT_CLAUDE_MODEL) as { description?: string; prompt?: string }
  return {
    name: "multimodal-looker",
    description: config.description ?? "Analyze media files (PDFs, images, diagrams) requiring interpretation beyond raw text. (Multimodal-Looker - OhMyOpenCode)",
    prompt: (config.prompt as string) ?? "",
  }
}

async function buildSisyphusJuniorConfig(): Promise<AgentExportConfig> {
  const { buildSisyphusJuniorPrompt } = await import("../../agents/sisyphus-junior/agent")
  const prompt = buildSisyphusJuniorPrompt(DEFAULT_CLAUDE_MODEL, false)
  return {
    name: "sisyphus-junior",
    description:
      "Focused task executor. Same Sisyphus discipline, no delegation. (Sisyphus-Junior - OhMyOpenCode)",
    prompt,
  }
}

const AGENT_BUILDERS: Array<() => Promise<AgentExportConfig>> = [
  buildSisyphusConfig,
  buildHephaestusConfig,
  buildAtlasConfig,
  buildPrometheusConfig,
  buildOracleConfig,
  buildLibrarianConfig,
  buildExploreConfig,
  buildMetisConfig,
  buildMomusConfig,
  buildMultimodalLookerConfig,
  buildSisyphusJuniorConfig,
]

export async function exportAgents(): Promise<GeneratedFile[]> {
  const files: GeneratedFile[] = []

  for (const builder of AGENT_BUILDERS) {
    try {
      const config = await builder()
      if (!config.prompt) continue

      files.push({
        relativePath: `agents/${config.name}.md`,
        content: buildAgentMd(config),
      })
    } catch {
      // Skip agents that fail to build (may have missing dependencies in standalone context)
    }
  }

  return files
}
