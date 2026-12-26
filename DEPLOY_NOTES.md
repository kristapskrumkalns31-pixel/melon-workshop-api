# Melon Sandbox Workshop API - Experiment 1 backend patch

This patch keeps the current Render service and Supabase project. It does not modify the APK.

## Files to replace in GitHub
- `src/server.js`
- `manifest.json` (repository root)
- `package.json`

Keep your existing Render service settings and secrets. Do not commit `.env` or the Supabase service-role key.

## Render environment
- `SUPABASE_URL`: your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: service-role key (server-side secret only)
- `SUPABASE_BUCKET`: `Workshop`
- `API_BASE_URL`: `https://m1-7x07.onrender.com`

Remove a stale `MANIFEST_PATH` value if it points to a file that does not exist. The server now checks the repository-root `manifest.json` by default and supports the legacy `data/manifest.json` location as a fallback.

## Required Supabase object names
- `Mods/Nef gun.melmod`
- `Mods/Shark.melmod`
- `Mods/Cactus.melmod`
- `Mods/Firefly.melmod`
- `Mods/Logger.melmod`
- `ModImages/aez1.png` through `ModImages/aez5.png`
- `Saves/Dunkleosteus.melsave`
- `Saves/12 cylinder engine.melsave`
- `Saves/Axitcatz gen 2.melsave`
- `Saves/Typhoon K AC.melsave`
- `Saves/Lighthouse.melsave`
- `SaveImages/aeb1.png` through `SaveImages/aeb5.png`

## Routes
- `GET /health`
- `GET /api/content/manifest/current`
- `GET /api/content/manifest/current/version`
- `GET /Mods/:filename`, `/ModImages/:filename`, `/Saves/:filename`, `/SaveImages/:filename`
- Backward-compatible `GET /storage/:folder/:filename`

The manifest is set to version 7 and expires 2030-01-01. All manifest file and icon URLs use `https://m1-7x07.onrender.com`.
