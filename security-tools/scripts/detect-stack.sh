#!/usr/bin/env bash
# Auto-detect the backend technology of a project. Framework-agnostic.
# Usage: bash scripts/detect-stack.sh [project-root]
# No `set -e`: non-matching greps are expected and must not abort detection.
set -uo pipefail
ROOT="${1:-.}"
echo "== Backend stack detection: $ROOT =="

detect() { find "$ROOT" -maxdepth 4 -name "$1" -not -path '*/node_modules/*' -not -path '*/.git/*' 2>/dev/null | head -1; }

if [ -n "$(detect package.json)" ]; then
  echo "Language : JavaScript/TypeScript (Node.js)"
  PKG="$(detect package.json)"
  grep -qi '"express"'  "$PKG" && echo "Framework: Express"
  grep -qi '"@nestjs'   "$PKG" && echo "Framework: NestJS"
  grep -qi '"fastify"'  "$PKG" && echo "Framework: Fastify"
  grep -qi '"socket.io"' "$PKG" && echo "Realtime : Socket.IO"
  grep -qi '"@supabase'  "$PKG" && echo "Database : Supabase"
  grep -qi '"prisma"\|"typeorm"\|"sequelize"\|"mongoose"' "$PKG" && echo "ORM      : present"
elif [ -n "$(detect requirements.txt)$(detect pyproject.toml)" ]; then
  echo "Language : Python"
  grep -rqi 'fastapi'  "$ROOT" 2>/dev/null && echo "Framework: FastAPI"
  grep -rqi 'flask'    "$ROOT" 2>/dev/null && echo "Framework: Flask"
  grep -rqi 'django'   "$ROOT" 2>/dev/null && echo "Framework: Django"
elif [ -n "$(detect pom.xml)$(detect build.gradle)" ]; then
  echo "Language : Java"
  grep -rqi 'spring-boot' "$ROOT" 2>/dev/null && echo "Framework: Spring Boot"
elif [ -n "$(detect go.mod)" ]; then
  echo "Language : Go"
elif [ -n "$(detect composer.json)" ]; then
  echo "Language : PHP"; grep -qi 'laravel' "$(detect composer.json)" && echo "Framework: Laravel"
elif [ -n "$(detect Gemfile)" ]; then
  echo "Language : Ruby"; grep -qi 'rails' "$(detect Gemfile)" && echo "Framework: Rails"
elif [ -n "$(detect '*.csproj')" ]; then
  echo "Language : C# (.NET / ASP.NET)"
else
  echo "Framework: UNKNOWN — inspect the repository manually"
fi

exit 0
