import { startServer } from "./server"

startServer().catch((err) => {
  process.stderr.write(`oh-my-opencode-tools MCP server error: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
