import type { GeneratedFile } from "./types"

interface CommandDef {
  description?: string
  template: string
  argumentHint?: string
  agent?: string
}

function buildCommandMd(name: string, def: CommandDef): string {
  const lines = ["---"]
  if (def.description) lines.push(`description: "${def.description.replace(/"/g, '\\"')}"`)
  if (def.argumentHint) lines.push(`argument-hint: "${def.argumentHint}"`)
  if (def.agent) lines.push(`agent: ${def.agent}`)
  lines.push("---")
  lines.push("")
  lines.push(def.template)
  return lines.join("\n")
}

export async function exportCommands(): Promise<GeneratedFile[]> {
  const { loadBuiltinCommands } = await import("../builtin-commands/commands")
  const commands = loadBuiltinCommands()

  const files: GeneratedFile[] = []

  for (const [name, cmd] of Object.entries(commands)) {
    const def: CommandDef = {
      description: (cmd as { description?: string }).description,
      template: (cmd as { template?: string }).template ?? "",
      argumentHint: (cmd as { argumentHint?: string }).argumentHint,
      agent: (cmd as { agent?: string }).agent,
    }
    files.push({
      relativePath: `commands/${name}.md`,
      content: buildCommandMd(name, def),
    })
  }

  return files
}
