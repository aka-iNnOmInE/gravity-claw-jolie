# Jolie Watchdog (Unix Version)
# Usage: Add to crontab: */5 * * * * /path/to/watchdog.sh

HEALTH_URL="http://localhost:3000/health"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "[$(date)] Checking Jolie health..."
if curl -s --head --fail "$HEALTH_URL" > /dev/null; then
    echo "✅ Jolie is fine."
else
    echo "⚠️ Jolie is down! Restarting..."
    pkill -9 node
    cd "$PROJECT_DIR"
    npx -y tsx src/index.ts > /dev/null 2>&1 &
    echo "🚀 Restarted."
fi
