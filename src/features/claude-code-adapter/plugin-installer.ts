import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs"
import { join, dirname } from "node:path"
import { homedir } from "node:os"
import type { GeneratedPlugin, PluginScope } from "./types"

function getPluginsBaseDir(): string {
  return process.env.CLAUDE_PLUGINS_HOME ?? join(homedir(), ".claude", "plugins")
}

function getInstalledPluginsPath(): string {
  return join(getPluginsBaseDir(), "installed_plugins.json")
}

type InstalledPluginEntryV3 = {
  name: string
  marketplace: string
  scope: string
  version: string
  installPath: string
  lastUpdated: string
  gitCommitSha?: string
}

type InstalledPluginEntryV2 = {
  scope: string
  installPath: string
  version: string
  installedAt: string
  lastUpdated: string
}

type InstalledPluginsDatabaseV2 = {
  version: 2
  plugins: Record<string, InstalledPluginEntryV2[]>
}

type InstalledPluginsDatabase =
  | InstalledPluginEntryV3[]
  | InstalledPluginsDatabaseV2
  | { version: 1; plugins: Record<string, InstalledPluginEntryV2> }

function loadDatabase(): InstalledPluginsDatabase | null {
  const dbPath = getInstalledPluginsPath()
  if (!existsSync(dbPath)) return null

  try {
    return JSON.parse(readFileSync(dbPath, "utf-8")) as InstalledPluginsDatabase
  } catch {
    return null
  }
}

function updateDatabaseV3(
  db: InstalledPluginEntryV3[],
  entry: InstalledPluginEntryV3,
): InstalledPluginEntryV3[] {
  const key = `${entry.name}@${entry.marketplace}`
  const filtered = db.filter((e) => `${e.name}@${e.marketplace}` !== key)
  return [...filtered, entry]
}

function updateDatabaseV2(
  db: InstalledPluginsDatabaseV2,
  name: string,
  entry: InstalledPluginEntryV2,
): InstalledPluginsDatabaseV2 {
  const existing = db.plugins[name] ?? []
  const filtered = existing.filter((e) => e.scope !== entry.scope)
  return {
    ...db,
    plugins: {
      ...db.plugins,
      [name]: [...filtered, entry],
    },
  }
}

export interface InstallResult {
  installPath: string
  pluginKey: string
  filesWritten: number
  isUpdate: boolean
}

export function installPlugin(plugin: GeneratedPlugin, scope: PluginScope, dryRun: boolean): InstallResult {
  const pluginsBase = getPluginsBaseDir()
  const dbPath = getInstalledPluginsPath()
  const installPath = plugin.installPath
  const now = new Date().toISOString()
  const pluginKey = plugin.pluginKey

  const db = loadDatabase()
  const isUpdate = checkIsUpdate(db, plugin.pluginKey)

  if (!dryRun) {
    for (const file of plugin.files) {
      const absPath = join(installPath, file.relativePath)
      const dir = dirname(absPath)
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      writeFileSync(absPath, file.content, "utf-8")

      if (file.relativePath.startsWith("bin/hooks/") && file.relativePath.endsWith(".cjs")) {
        try {
          chmodSync(absPath, 0o755)
        } catch {
          // chmod may fail on some systems, non-fatal
        }
      }
    }

    writeInstalledPluginsDb(db, dbPath, pluginsBase, pluginKey, installPath, plugin.version, scope, now)
  }

  return {
    installPath,
    pluginKey,
    filesWritten: plugin.files.length,
    isUpdate,
  }
}

function checkIsUpdate(db: InstalledPluginsDatabase | null, pluginKey: string): boolean {
  if (!db) return false

  if (Array.isArray(db)) {
    return db.some((e) => `${e.name}@${e.marketplace}` === pluginKey)
  }

  if ("version" in db && db.version === 2) {
    const name = pluginKey.split("@")[0]
    return !!(db.plugins[name]?.length)
  }

  return false
}

function writeInstalledPluginsDb(
  db: InstalledPluginsDatabase | null,
  dbPath: string,
  pluginsBase: string,
  pluginKey: string,
  installPath: string,
  version: string,
  scope: PluginScope,
  now: string,
): void {
  if (!existsSync(pluginsBase)) {
    mkdirSync(pluginsBase, { recursive: true })
  }

  const [name, marketplace] = pluginKey.split("@") as [string, string]

  if (!db || Array.isArray(db)) {
    const existing = Array.isArray(db) ? db : []
    const updated = updateDatabaseV3(existing, {
      name,
      marketplace,
      scope,
      version,
      installPath,
      lastUpdated: now,
    })
    writeFileSync(dbPath, JSON.stringify(updated, null, 2))
    return
  }

  if ("version" in db && db.version === 2) {
    const v2Entry: InstalledPluginEntryV2 = {
      scope,
      installPath,
      version,
      installedAt: now,
      lastUpdated: now,
    }
    const updated = updateDatabaseV2(db, name, v2Entry)
    writeFileSync(dbPath, JSON.stringify(updated, null, 2))
    return
  }

  const v3Entry: InstalledPluginEntryV3 = {
    name,
    marketplace,
    scope,
    version,
    installPath,
    lastUpdated: now,
  }
  writeFileSync(dbPath, JSON.stringify([v3Entry], null, 2))
}

export function getDefaultInstallPath(version: string): string {
  return join(getPluginsBaseDir(), "cache", "oh-my-opencode", "oh-my-opencode", version)
}
