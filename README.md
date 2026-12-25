# Melon Sandbox Workshop API

## Architecture
- Game reads the manifest from Render.
- Game downloads content and images from the four Render routes.
- Render persistent disk is the primary file source.
- Supabase Storage bucket `workshop` is an optional mirror/fallback.
- If Supabase is temporarily unavailable, already-uploaded files on the Render disk continue to work.

## Exact object prefixes
`Mods/`, `ModImages/`, `Saves/`, `SaveImages/`

## Supabase setup
1. Create a private Storage bucket named `workshop`.
2. Do not put the service-role key in the APK or any client app.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Render environment variables.
4. Set a long random `ADMIN_TOKEN`.
5. Deploy with the persistent disk configured by `render.yaml`.

## Upload a file
Use raw bytes, not multipart form data:
```bash
curl -X PUT \
  -H "X-Admin-Token: YOUR_ADMIN_TOKEN" \
  --data-binary "@Nef gun.melmod" \
  "https://YOUR-RENDER-SERVICE.onrender.com/admin/upload?folder=Mods&filename=nef-gun.melmod"
```
Repeat for all 20 assets. Images go in `ModImages` or `SaveImages`.

## Manifest
Edit `manifest.json` to add correct authors and descriptions. The manifest `fileSize` values must be the exact content-file byte counts returned by the storage route (not decimal KB values). The corrected manifest in this package uses the verified byte counts for all 10 listed mods and saves. Icon sizes are not represented by these `fileSize` fields.

## API routes
- `GET /health`
- `GET /api/content/manifest/current`
- `GET /api/content/manifest/current/version`
- `GET /Mods/:filename`
- `GET /ModImages/:filename`
- `GET /Saves/:filename`
- `GET /SaveImages/:filename`
- `PUT /admin/upload?folder=...&filename=...` (requires X-Admin-Token)

Important: the game-side APK still needs patching to request the Render manifest and use these Render file URLs. This server project alone does not modify the APK.
