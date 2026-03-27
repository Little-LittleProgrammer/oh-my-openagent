import type { GeneratedFile } from "./types"

function buildSkillMd(skill: { name: string; description: string; template: string }): string {
  const frontmatter = [
    "---",
    `name: ${skill.name}`,
    `description: "${skill.description.replace(/"/g, '\\"')}"`,
    "---",
  ].join("\n")

  return `${frontmatter}\n\n${skill.template}\n`
}

export async function exportSkills(): Promise<GeneratedFile[]> {
  const { gitMasterSkill, frontendUiUxSkill, devBrowserSkill, playwrightSkill } =
    await import("../builtin-skills/skills/index")

  const skills = [gitMasterSkill, frontendUiUxSkill, devBrowserSkill, playwrightSkill]

  return skills.map((skill) => ({
    relativePath: `skills/${skill.name}/SKILL.md`,
    content: buildSkillMd(skill),
  }))
}
