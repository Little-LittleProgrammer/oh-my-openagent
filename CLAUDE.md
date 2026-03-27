# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Test Commands

```bash
# Build
bun run build              # Full build (src + CLI + schema)
bun run build:all          # Build + platform binaries

# Test
bun test                   # Run all tests
bun test <file>            # Run specific test file
bun run test:model-capabilities  # Model capability tests only

# Type Check
bun run typecheck          # TypeScript validation
```

## Architecture Overview

This is an OpenCode plugin that provides a multi-model AI agent harness with discipline agents, tools, and hooks.

### Entry Point & Initialization

`src/index.ts` exports the plugin with 5-step initialization:
1. `loadPluginConfig()` - Load and merge user/project configs
2. `createManagers()` - Create TmuxSessionManager, BackgroundManager, SkillMcpManager
3. `createTools()` - Register 26 tools with skill context
4. `createHooks()` - Create 48 hooks across 3 tiers
5. `createPluginInterface()` - Build plugin interface with handlers

### Core Directories

| Directory | Purpose |
|-----------|---------|
| `src/agents/` | Discipline agents (Sisyphus, Hephaestus, Prometheus, Atlas, etc.) |
| `src/hooks/` | Hook implementations for session events, tool guards, transforms |
| `src/tools/` | Custom tools: LSP, AST-Grep, Hashline, delegate-task, background-task |
| `src/shared/` | Model resolution, capabilities, config utilities |
| `src/config/` | Zod v4 schema definitions for plugin configuration |
| `src/cli/` | CLI installer and `doctor` diagnostic command |

### Key Agents

- **Sisyphus**: Main orchestrator agent (Claude/Kimi/GLM models)
- **Hephaestus**: Autonomous deep worker (GPT models only)
- **Prometheus**: Strategic planner with interview mode
- **Atlas**: Visual engineering agent
- **Sisyphus Junior**: Lightweight parallel execution agent

### Hook System

Hooks are organized in 3 tiers:
- **Core Hooks** (39): Session hooks, tool guards, transforms
- **Continuation Hooks** (7): Todo enforcer, Atlas, stop guard
- **Skill Hooks** (2): Category reminders, auto slash commands

Key hooks: `ralph-loop`, `intent-gate`, `hashline-read-enhancer`, `comment-checker`, `preemptive-compaction`

### Tools

- `hashline-edit`: Hash-anchored editing with `LINE#ID` validation
- `delegate-task`: Parallel agent delegation with category routing
- `background-task`: Background agent execution
- `lsp_*`: LSP integration (rename, goto, references, diagnostics)
- `ast-grep/*`: AST-aware code search and rewriting
- `call-omo-agent`: Direct agent invocation

### Configuration

Config loading cascade:
1. User: `~/.config/opencode/oh-my-opencode.jsonc`
2. Project: `.opencode/oh-my-opencode.jsonc`
3. Deep merge with Zod v4 validation

Schema defined in `src/config/schema.ts` with types: `OhMyOpenCodeConfig`, `AgentOverrideConfig`, `ExperimentalConfig`.

### Plugin System

Compatible with Claude Code hooks, commands, skills, MCPs, and plugins. Skills can embed their own MCP servers for scoped tool access.

## Development Notes

- **Runtime**: Bun (ESM, TypeScript)
- **Testing**: Bun's built-in test runner (`bun test`)
- **Validation**: Zod v4 for config schema
- **Build**: Bun build + `tsc --emitDeclarationOnly` for types
- **External**: `@ast-grep/napi` must be externalized in build