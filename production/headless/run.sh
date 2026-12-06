#!/usr/bin/env bash
# Runs each prompt in production/headless/prompts as one non-interactive claude -p session in its own git worktree.
# Usage: production/headless/run.sh [budget_usd_per_task=20] [model=sonnet] [prompt files...]
# Results: branch headless/<name> per task (one commit each, not pushed) + production/headless/reports/*.md + logs/.
set -u
cd "$(git rev-parse --show-toplevel)"; ROOT=$PWD
BUDGET=${1:-20}; MODEL=${2:-sonnet}; shift 2 2>/dev/null || true
FILES=("$@"); [ ${#FILES[@]} -eq 0 ] && FILES=(production/headless/prompts/*.md)
mkdir -p production/headless/logs
# Billing: ~/.claude/settings.json routes every claude call through the local multi-account router
# (ANTHROPIC_BASE_URL). With ANTHROPIC_API_KEY exported, skip user settings and the router so the run
# bills that key (Console credit) instead. Without it, the run goes through the router as usual.
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  RUN=(env -u ANTHROPIC_BASE_URL -u ANTHROPIC_AUTH_TOKEN claude --setting-sources project,local)
  echo "billing: ANTHROPIC_API_KEY (Console credit), router bypassed"
else
  RUN=(claude); echo "billing: default config (router in ~/.claude/settings.json if set)"
fi
for f in "${FILES[@]}"; do
  name=$(basename "$f" .md); wt=".claude/worktrees/headless-$name"
  [ -d "$wt" ] || git worktree add -q -b "headless/$name" "$wt" main || { echo "skip $name: worktree"; continue; }
  (cd "$wt" && pnpm install --frozen-lockfile >/dev/null 2>&1)
  echo "== $name (budget \$$BUDGET, $MODEL) $(date +%H:%M)"
  (cd "$wt" && "${RUN[@]}" -p "$(cat "$ROOT/production/headless/common.md" "$ROOT/$f")" \
     --model "$MODEL" --max-budget-usd "$BUDGET" --output-format json \
     --permission-mode acceptEdits \
     --allowedTools "Read" "Edit" "Write" "Glob" "Grep" "Bash(pnpm:*)" "Bash(npx:*)" "Bash(node:*)" "Bash(git add:*)" "Bash(git commit:*)" "Bash(git status:*)" "Bash(git diff:*)" "Bash(git log:*)" "Bash(grep:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(sed:*)" "Bash(timeout:*)" "Bash(kill:*)" "Bash(python3:*)" "Bash(toktx:*)" "Bash(basisu:*)" "Bash(lsof:*)" "Bash(mkdir:*)" "Bash(cp:*)" \
     > "$ROOT/production/headless/logs/$name.json" 2>&1)
  python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print('  cost \$%.2f, turns %s, %s'%(d.get('total_cost_usd',0),d.get('num_turns'),d.get('subtype')))" "production/headless/logs/$name.json" 2>/dev/null || echo "  (no json result, see log)"
  (cd "$wt" && git log --oneline -1 main..HEAD)
done
