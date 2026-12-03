# Technical Preferences

<!-- project.yaml at the repo root is the machine-readable source of truth for
     engine, specialists, naming, performance, platform, and testing.framework.
     This file is the human-readable LEGACY FALLBACK: agents and skills resolve
     each key from project.yaml first and fall back here only when the
     project.yaml key is absent. /setup-engine dual-writes both.
     Forbidden patterns and allowed libraries are NOT migrated — they live only
     in this file. Populated by /setup-engine; updated as decisions are made. -->

## Engine & Language

- **Engine**: Web (Vite 8.3.4, three.js 0.186.1)
- **Language**: TypeScript
- **Rendering**: three.js (WebGL); UI = HTML/CSS overlay
- **Physics**: none

## Input & Platform

<!-- Written by /setup-engine. Read by /ux-design, /ux-review, /test-setup, /team-ui, and /dev-story -->
<!-- to scope interaction specs, test helpers, and implementation to the correct input methods. -->

- **Target Platforms**: Web (desktop + mobile browsers)
- **Input Methods**: Mouse, Touch, Keyboard
- **Primary Input**: Mouse/Touch (tap/click a card)
- **Gamepad Support**: None
- **Touch Support**: Full
- **Platform Notes**: mid-range Android must stay playable; DPR cap 1.5

## Naming Conventions

- **Classes**: PascalCase (`GameHook`)
- **Variables**: camelCase (`newState()`)
- **Signals/Events**: `on<Event>` handlers
- **Files**: kebab-case (`rules.ts`)
- **Scenes/Prefabs**: n/a
- **Constants**: SCREAMING_SNAKE (`STEP`)

## Performance Budgets

- **Target Framerate**: 60 fps
- **Frame Budget**: 16.6 ms; bot move ≤50 ms on 2 vCPU
- **Draw Calls**: see design/assets/table-arenas.md
- **Memory Ceiling**: client bundle ≤300 KB gz

## Testing

- **Framework**: Vitest (unit, + fast-check), Playwright (integration)
- **Minimum Coverage**: rules package: every GDD acceptance criterion has a test
- **Required Tests**: Balance formulas, gameplay systems, networking (if applicable)

## Forbidden Patterns

<!-- Add patterns that should never appear in this project's codebase -->
- [None configured yet — add as architectural decisions are made]

## Allowed Libraries / Addons

<!-- Add approved third-party dependencies here -->
- [None configured yet — add as dependencies are approved]

## Architecture Decisions Log

<!-- Quick reference linking to full ADRs in docs/architecture/ -->
- [No ADRs yet — use /architecture-decision to create one]

## Engine Specialists

<!-- Written by /setup-engine when engine is configured. -->
<!-- Read by /code-review, /architecture-decision, /architecture-review, and team skills -->
<!-- to know which specialist to spawn for engine-specific validation. -->

- **Primary**: lead-programmer (Web has no engine specialist)
- **Language/Code Specialist**: lead-programmer
- **Shader Specialist**: lead-programmer
- **UI Specialist**: lead-programmer
- **Additional Specialists**: none
- **Routing Notes**: API checks against docs/engine-reference/web/

### File Extension Routing

<!-- Skills use this table to select the right specialist per file type. -->
<!-- If a row says [TO BE CONFIGURED], fall back to Primary for that file type. -->

| File Extension / Type | Specialist to Spawn |
|-----------------------|---------------------|
| Game code (primary language) | [TO BE CONFIGURED] |
| Shader / material files | [TO BE CONFIGURED] |
| UI / screen files | [TO BE CONFIGURED] |
| Scene / prefab / level files | [TO BE CONFIGURED] |
| Native extension / plugin files | [TO BE CONFIGURED] |
| General architecture review | Primary |
