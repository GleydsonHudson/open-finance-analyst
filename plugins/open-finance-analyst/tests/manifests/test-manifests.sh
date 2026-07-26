#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../../../.." && pwd)"
test "$(jq -r '.name' "$root/.agents/plugins/marketplace.json")" = "open-finance-analyst"
test "$(jq -r '.plugins[0].name' "$root/.agents/plugins/marketplace.json")" = "open-finance-analyst"
test "$(jq -r '.name' "$root/plugins/open-finance-analyst/.codex-plugin/plugin.json")" = "open-finance-analyst"
test "$(jq -r '.license' "$root/plugins/open-finance-analyst/.codex-plugin/plugin.json")" = "Apache-2.0"
test ! -e "$root/docs/superpowers"
