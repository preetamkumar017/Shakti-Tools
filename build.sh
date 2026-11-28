#!/usr/bin/env bash
# Builds Shakti Tools for production into dist/ (same steps the
# "Update Hostinger Deployment Branch" workflow runs on GitHub).
#
# Usage:
#   ./build.sh            # install, test, build
#   ./build.sh --skip-tests
#
# Deployment is automatic: push/merge to main and GitHub Actions commits the
# fresh build to the `hostinger-deploy` branch, which the server pulls.
# dist/ itself is gitignored, so there is nothing to commit after this script.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "Installing dependencies..."
npm ci

if [[ "${1:-}" != "--skip-tests" ]]; then
  echo "Linting..."
  npm run lint
  echo "Running unit tests..."
  npm test
fi

echo "Building production bundle..."
npm run build

test -f dist/index.html
test -f dist/.htaccess

test -f dist/robots.txt
test -f dist/favicon.svg

echo "Build complete: dist/ (preview with: npm run preview; end-to-end: npm run test:e2e)"
