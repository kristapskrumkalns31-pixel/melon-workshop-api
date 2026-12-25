# Melon Sandbox Workshop API — corrected deployment package

This repository serves the Workshop manifest and the ten content files and ten icons stored in Supabase Storage.

## Required Render environment

Set these values in the Render service (the bucket name is case-sensitive):

- `SUPABASE_URL`: your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: service-role key (server only; never put it in the APK or GitHub)
- `SUPABASE_BUCKET`: `Workshop`
- `ADMIN_TOKEN`: a long random upload token
- `STORAGE_DIR`: `/var/data/workshop` (provided by `render.yaml`)
- `MANIFEST_PATH`: `/opt/render/project/src/manifest.json` (provided by `render.yaml`)

If `SUPABASE_BUCKET` already exists in Render's Environment settings, change it there to exactly `Workshop`; editing `render.yaml` alone may not override a manually configured value.

## Required Supabase objects

Keep the existing bucket named exactly `Workshop` and these prefixes: `Mods/`, `ModImages/`, `Saves/`, `SaveImages/`. Do not rename or move the existing objects.

## Manifest and exact sizes

`manifest.json` is version 6. Each `fileSize` is the exact number of bytes in the `.melmod` or `.melsave` content file, not decimal KB and not the icon size. The APK's HTTP content writer checks the downloaded byte count against this value.

| Item | Exact bytes |
|---|---:|
| Nef gun | 59,331 |
| Shark | 43,008 |
| Cactus | 28,897 |
| Firefly | 32,010 |
| Logger | 22,477 |
| Dunkleosteus | 753,531 |
| 12 cylinder engine | 342,927 |
| Axitcatz gen 2 | 453,335 |
| Typhoon K AC | 414,689 |
| Lighthouse | 775,444 |

The manifest uses root-relative URLs such as `/Mods/nef-gun.melmod` and `/ModImages/aez5.png`, which the patched game resolves against `https://melon-workshop-api.onrender.com`. The server also supports `/storage/:folder/:filename` for clients using that route form.

## Routes

- `GET /health`
- `GET /api/content/manifest/current`
- `GET /api/content/manifest/current/version`
- `GET /Mods/:filename`, `/ModImages/:filename`, `/Saves/:filename`, `/SaveImages/:filename`
- `GET /storage/:folder/:filename`
- `PUT /admin/upload?folder=...&filename=...` (requires `X-Admin-Token`)

## Upload/update flow

1. Keep the four existing Supabase prefixes and all current object names unchanged.
2. Replace the repository files with this project package.
3. Set `SUPABASE_BUCKET=Workshop` in Render Environment.
4. Deploy and wait for Render to show `Live`.
5. Verify `/health`, the manifest, and each file URL before testing the game.

The server reads the local persistent Render disk first and uses Supabase as fallback. A successful Supabase download is cached to the persistent disk.

## Security

Never commit `.env`, the Supabase service-role key, or `ADMIN_TOKEN`. The `.env.example` contains placeholders only.
