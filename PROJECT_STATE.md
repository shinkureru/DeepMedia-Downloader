# Project state — v1.0.0
- GitHub issue #1 tracks Phase 0–8. Development branch develop/v1.0.0.
- Implementation complete for initial GUI; full official CLI available separately.
- PASS: npm run check (14 Node tests; TypeScript + Vite production build).
- PASS: real synthetic DASH on Linux, yt-dlp 2026.12.12, FFmpeg 7.1.6, Node v24.24.0. Parsed separate streams, downloaded both, merged MKV, verified H.264/AAC with FFprobe. Also verified real Linux native process-tree pause and subsequent retry using partial DASH files.
- PASS: Chromium browser end-to-end synthetic DASH workflow: URL validity gating, format preview, advanced UI, storage settings, download queue/SSE, output file, desktop/mobile screenshots (1440 px / 390 px); no horizontal overflow or browser JavaScript errors.
- GitHub Actions includes Windows portable dependency setup/build and synthetic engine smoke, in addition to Windows/Linux unit tests; check PR CI run for result.
- NOT RUN: real user Windows desktop launch/update, native Windows process tree cancellation, real YouTube video/4K/8K/HDR/playlist download, actual account-restricted sources, external live site support. No guarantee for every URL.
- Windows setup uses x64 portable binaries, no global installation. First run relies on official release endpoints and registry; package-lock recorded.
- User acceptance: download ZIP, unzip, double-click Start.bat, test an authorized URL, verify saved file and pause/retry if needed.
