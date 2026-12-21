#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v node >/dev/null || { echo "Install Node.js >=22.12 first."; exit 1; }
command -v yt-dlp >/dev/null || { echo "Install official yt-dlp first."; exit 1; }
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "Install FFmpeg and FFprobe first."; exit 1; }
npm ci --no-audit --no-fund
npm run build
echo "Open http://127.0.0.1:${DEEPMEDIA_PORT:-17381}"
exec npm start
