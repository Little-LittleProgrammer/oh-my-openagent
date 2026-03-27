import { readFileSync, writeFileSync, existsSync, renameSync, unlinkSync } from "node:fs"
import { createHash } from "node:crypto"

const HASH_LENGTH = 6

function computeLineHash(line: string, lineIndex: number): string {
  const content = `${lineIndex}:${line}`
  return createHash("sha256").update(content).digest("hex").slice(0, HASH_LENGTH)
}

function annotateFile(content: string): string {
  const lines = content.split("\n")
  const annotated = lines.map((line, i) => {
    const hash = computeLineHash(line, i)
    return `${String(i + 1).padStart(6, " ")}|${hash}|${line}`
  })
  return annotated.join("\n")
}

function parseLineRef(ref: string): { lineNum: number; hash: string } | null {
  const m = ref.match(/^(\d+)#([0-9a-f]{6})$/)
  if (!m) return null
  return { lineNum: parseInt(m[1], 10), hash: m[2] }
}

function validateRef(lines: string[], ref: string): { lineIndex: number } | { error: string } {
  const parsed = parseLineRef(ref)
  if (!parsed) return { error: `Invalid LINE#ID format: "${ref}". Expected format: "42#abc123"` }

  const lineIndex = parsed.lineNum - 1
  if (lineIndex < 0 || lineIndex >= lines.length) {
    return { error: `Line ${parsed.lineNum} out of range (file has ${lines.length} lines)` }
  }

  const expectedHash = computeLineHash(lines[lineIndex], lineIndex)
  if (expectedHash !== parsed.hash) {
    return {
      error: `Hash mismatch at line ${parsed.lineNum}: expected #${expectedHash} but got #${parsed.hash}. File may have changed since LINE#ID was captured.`,
    }
  }

  return { lineIndex }
}

export interface HashlineEdit {
  op: "replace" | "append" | "prepend"
  pos?: string
  end?: string
  lines: string | string[] | null
}

export interface HashlineReadResult {
  content: string
  lineCount: number
  error?: string
}

export interface HashlineEditResult {
  success: boolean
  path: string
  linesAdded: number
  linesRemoved: number
  error?: string
}

export function hashlineRead(filePath: string): HashlineReadResult {
  if (!existsSync(filePath)) {
    return { content: "", lineCount: 0, error: `File not found: ${filePath}` }
  }

  try {
    const content = readFileSync(filePath, "utf-8")
    const annotated = annotateFile(content)
    const lines = content.split("\n")
    return { content: annotated, lineCount: lines.length }
  } catch (e) {
    return { content: "", lineCount: 0, error: `Failed to read file: ${e instanceof Error ? e.message : String(e)}` }
  }
}

export function hashlineEdit(args: {
  filePath: string
  edits: HashlineEdit[]
  delete?: boolean
  rename?: string
}): HashlineEditResult {
  const { filePath, edits } = args

  if (args.delete) {
    if (!existsSync(filePath)) {
      return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: "File not found" }
    }
    try {
      unlinkSync(filePath)
      return { success: true, path: filePath, linesAdded: 0, linesRemoved: 0 }
    } catch (e) {
      return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: String(e) }
    }
  }

  let content: string
  if (!existsSync(filePath)) {
    const canCreate = edits.every((e) => (e.op === "append" || e.op === "prepend") && !e.pos)
    if (!canCreate) {
      return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: `File not found: ${filePath}` }
    }
    content = ""
  } else {
    try {
      content = readFileSync(filePath, "utf-8")
    } catch (e) {
      return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: `Read failed: ${String(e)}` }
    }
  }

  const originalLineCount = content ? content.split("\n").length : 0
  let lines = content ? content.split("\n") : []

  const normalizedEdits: Array<HashlineEdit & { startIndex?: number; endIndex?: number }> = []

  for (const edit of edits) {
    if (edit.pos) {
      const posResult = validateRef(lines, edit.pos)
      if ("error" in posResult) {
        return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: posResult.error }
      }
      const enriched = { ...edit, startIndex: posResult.lineIndex } as HashlineEdit & { startIndex: number; endIndex?: number }
      if (edit.end) {
        const endResult = validateRef(lines, edit.end)
        if ("error" in endResult) {
          return { success: false, path: filePath, linesAdded: 0, linesRemoved: 0, error: endResult.error }
        }
        enriched.endIndex = endResult.lineIndex
      }
      normalizedEdits.push(enriched)
    } else {
      normalizedEdits.push(edit)
    }
  }

  normalizedEdits.sort((a, b) => {
    const ai = (a as { startIndex?: number }).startIndex ?? -1
    const bi = (b as { startIndex?: number }).startIndex ?? -1
    return bi - ai
  })

  for (const edit of normalizedEdits) {
    const e = edit as HashlineEdit & { startIndex?: number; endIndex?: number }
    const newLines = normalizeLines(edit.lines)

    if (edit.op === "append" && e.startIndex === undefined) {
      lines.push(...newLines)
    } else if (edit.op === "prepend" && e.startIndex === undefined) {
      lines.unshift(...newLines)
    } else if (edit.op === "replace" && e.startIndex !== undefined) {
      const endIdx = e.endIndex ?? e.startIndex
      lines.splice(e.startIndex, endIdx - e.startIndex + 1, ...newLines)
    } else if (edit.op === "append" && e.startIndex !== undefined) {
      lines.splice(e.startIndex + 1, 0, ...newLines)
    } else if (edit.op === "prepend" && e.startIndex !== undefined) {
      lines.splice(e.startIndex, 0, ...newLines)
    }
  }

  const newContent = lines.join("\n")
  const newLineCount = lines.length
  const effectivePath = args.rename ?? filePath

  try {
    writeFileSync(effectivePath, newContent, "utf-8")
    if (args.rename && args.rename !== filePath && existsSync(filePath)) {
      unlinkSync(filePath)
    }
  } catch (e) {
    return { success: false, path: effectivePath, linesAdded: 0, linesRemoved: 0, error: `Write failed: ${String(e)}` }
  }

  const linesAdded = Math.max(0, newLineCount - originalLineCount)
  const linesRemoved = Math.max(0, originalLineCount - newLineCount)

  return { success: true, path: effectivePath, linesAdded, linesRemoved }
}

function normalizeLines(input: string | string[] | null): string[] {
  if (input === null) return []
  if (Array.isArray(input)) return input
  return input.split("\n")
}
