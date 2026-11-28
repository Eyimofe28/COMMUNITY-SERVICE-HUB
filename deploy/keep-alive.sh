#!/usr/bin/env bash
# Daily database keep-alive (X5), run by cron on the school server.
#
#   bash deploy/keep-alive.sh        (run by hand to test it)
#
# Supabase's free plan pauses the live database after about a week without
# activity, which takes the site offline. This records a heartbeat in the
# database once a day so that never happens.
#
# deploy/deploy.sh installs the cron entry automatically (once a day at 6:15 AM
# server time). To see it:      crontab -l
# Results are appended to keepalive.log in the project root (last 500 lines kept):
#   tail keepalive.log
# The last successful ping is also visible in Supabase: Table Editor -> keep_alive.
#
# If the office upgrades the Supabase project to Pro, pausing no longer happens
# and this job can be left running or removed with "crontab -e".

set -uo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

# cron starts with almost no environment, so load the nvm Node explicitly
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

LOG="$REPO_DIR/keepalive.log"
node community-service-backend/scripts/db-ping.js >> "$LOG" 2>&1
STATUS=$?

# Keep the log small
tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"

exit $STATUS
