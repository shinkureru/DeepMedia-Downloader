# Decisions
- Use React/Vite/TypeScript + Bootstrap 5, Express, local JSON, SSE; no cloud services, Redux or database.
- Use portable official release executables, keep pinned upstream source submodule for traceability; runtime version evolves independently.
- First-run Windows setup obtains Node.js 24 LTS and official GitHub release assets, verifies hashes, installs pinned npm packages; no system installs.
- Do not expose all native command flags via HTTP; full official CLI is available via Engine.bat. GUI offers common operations and validated advanced options.
- Single concurrent job, explicit pause via process termination and source-dependent resume; no claim of universal resume or exact playlist total progress.
- Do not auto-recode in video mode; audio conversion explicitly selected.
- First delivery combines phases in one PR and one tracking issue to reduce administrative/token overhead.
- No project-wide open-source license chosen without owner input; upstream component terms retained.
