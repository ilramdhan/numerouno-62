#!/bin/sh
# usage: deploy/deploy.sh <local|staging|prod> <up|down|logs|update|rollback> [tag]
#   up        start the stack from the images already built
#   down      stop the stack (volumes kept, so certs and game data survive)
#   logs      follow logs
#   update    build images tagged with the current git short SHA, then recreate the stack
#   rollback  recreate the stack from an earlier tag (its images must still exist locally)
# Env file: deploy/env/<env>.env (copy from deploy/env/<env>.env.example; gitignored).
set -eu
env=${1:?env: local|staging|prod}; cmd=${2:?command}
root=$(cd "$(dirname "$0")/.." && pwd)
envfile="$root/deploy/env/$env.env"
case $env in
  local)         files="-f docker-compose.yml --profile local" ;; # local also runs Mailpit
  staging|prod)  files="-f docker-compose.yml -f compose.$env.yml" ;;
  *) echo "unknown env: $env" >&2; exit 2 ;;
esac
[ -f "$envfile" ] || { echo "missing $envfile (copy the .env.example next to it)" >&2; exit 2; }
dc() { docker compose --project-directory "$root" $files --env-file "$envfile" "$@"; }
case $cmd in
  up)       dc up -d ;;
  down)     dc down ;;
  logs)     dc logs -f --tail=200 ;;
  update)   export IMAGE_TAG=$(git -C "$root" rev-parse --short HEAD); dc build; dc up -d; echo "deployed $IMAGE_TAG" ;;
  rollback) export IMAGE_TAG=${3:?rollback needs a tag}; dc up -d --no-build; echo "rolled back to $IMAGE_TAG" ;;
  *) echo "unknown command: $cmd" >&2; exit 2 ;;
esac
