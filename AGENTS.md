# DeepMedia agent handoff
- Start with PROJECT_STATE.md and PROJECT_MAP.md. Read only target modules; vendor/yt-dlp is independent upstream. Never scan its entire tree unless fixing an upstream integration issue.
- Keep the upstream CLI intact; use typed argument arrays without shell interpolation. Do not add arbitrary command execution or arbitrary argument API.
- Retain localhost binding, Host/Origin checks, per-process mutation token, JSON body limit, strict input validation and safe logs. Never add remote listening or upload real downloads, cookies, tokens, runtime, or user data.
- Before changing UI/engine/queue, read the matching source and tests. Run npm run check; use the synthetic real-smoke test if engine behavior changes. Never claim Windows/YouTube tests that were not run.
- Keep README.md, PROJECT_STATE.md, ROADMAP.md, DECISIONS.md, SECURITY.md and CHANGELOG.md updated for actual changes. Work in a focused branch; only merge on explicit current authorization and successful applicable validation.
- Avoid redundant packages, global state libraries, databases, cloud deployment, and third-party downloads. No modification of official yt-dlp submodule.
