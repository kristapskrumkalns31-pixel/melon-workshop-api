import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR || path.join(ROOT, "storage"));
const MANIFEST_PATH = path.resolve(process.env.MANIFEST_PATH || path.join(ROOT, "manifest.json"));
const PORT = Number(process.env.PORT || 3000);
const BUCKET = process.env.SUPABASE_BUCKET || "Workshop";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : null;

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(morgan("combined"));
app.use(express.json({ limit: "2mb" }));

const allowedFolders = new Set(["Mods", "ModImages", "Saves", "SaveImages"]);
const mimeFor = (file) => file.toLowerCase().endsWith(".png") ? "image/png" :
  file.toLowerCase().endsWith(".jpg") || file.toLowerCase().endsWith(".jpeg") ? "image/jpeg" :
  "application/octet-stream";

function safeObjectPath(folder, filename) {
  if (!allowedFolders.has(folder) || !filename || filename !== path.basename(filename) ||
      filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    const err = new Error("Invalid storage path"); err.status = 400; throw err;
  }
  return { object: `${folder}/${filename}`, local: path.join(STORAGE_ROOT, folder, filename) };
}
async function readManifest() {
  const raw = await fs.readFile(MANIFEST_PATH, "utf8");
  const data = JSON.parse(raw);
  if (!data.manifestId || !Number.isInteger(data.version) ||
      !Array.isArray(data.mods) || !Array.isArray(data.saves)) {
    throw new Error("Manifest schema invalid: manifestId, integer version, mods[] and saves[] required");
  }
  return data;
}
async function localFirstOrSupabase(folder, filename) {
  const { object, local } = safeObjectPath(folder, filename);
  try {
    const stat = await fs.stat(local);
    if (stat.isFile()) return { streamPath: local, object };
  } catch {}
  if (!supabase) {
    const err = new Error("File not found on Render storage and Supabase is not configured");
    err.status = 404; throw err;
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(object);
  if (error) {
    const err = new Error(`File unavailable in Render storage and Supabase: ${error.message}`);
    err.status = 404; throw err;
  }
  const buffer = Buffer.from(await data.arrayBuffer());
  // Cache a successful upstream download on persistent Render storage.
  await fs.mkdir(path.dirname(local), { recursive: true });
  await fs.writeFile(local, buffer);
  return { streamPath: local, object };
}

app.get("/health", async (_req, res) => {
  let manifestOk = false;
  try { await readManifest(); manifestOk = true; } catch {}
  res.status(manifestOk ? 200 : 503).json({
    ok: manifestOk, manifest: manifestOk ? "valid" : "invalid",
    supabaseConfigured: Boolean(supabase), bucket: BUCKET
  });
});

app.get("/api/content/manifest/current", async (_req, res, next) => {
  try {
    const data = await readManifest();
    res.set("Cache-Control", "no-store").json(data);
  } catch (e) { next(e); }
});
app.get("/api/content/manifest/current/version", async (_req, res, next) => {
  try {
    const { manifestId, version } = await readManifest();
    res.set("Cache-Control", "no-store").json({ manifestId, version });
  } catch (e) { next(e); }
});

// Public file routes. Render persistent storage is checked first; Supabase is fallback.
// The root form is used by this game's manifest. The /storage form is also
// supported for clients configured with the explicit storage prefix.
async function serveStorageFile(req, res, next) {
  try {
    const { folder, filename } = req.params;
    if (!allowedFolders.has(folder)) return res.status(404).json({ error: "Not found" });
    const { streamPath } = await localFirstOrSupabase(folder, filename);
    const stat = await fs.stat(streamPath);
    res.set({
      "Content-Type": mimeFor(filename),
      "Content-Length": String(stat.size),
      "Cache-Control": "public, max-age=3600",
      "X-Content-Length-Bytes": String(stat.size)
    });
    res.sendFile(streamPath);
  } catch (e) { next(e); }
}
app.get("/:folder/:filename", serveStorageFile);
app.get("/storage/:folder/:filename", serveStorageFile);

// Admin upload: stores a file on Render's persistent disk and mirrors it to Supabase.
// Send raw file bytes with X-Admin-Token and ?folder=Mods&filename=name.melmod
app.put("/admin/upload", express.raw({ type: "*/*", limit: "100mb" }), async (req, res, next) => {
  try {
    if (!process.env.ADMIN_TOKEN || req.get("X-Admin-Token") !== process.env.ADMIN_TOKEN)
      return res.status(401).json({ error: "Unauthorized" });
    const folder = String(req.query.folder || "");
    const filename = String(req.query.filename || "");
    const { object, local } = safeObjectPath(folder, filename);
    if (!Buffer.isBuffer(req.body) || req.body.length === 0)
      return res.status(400).json({ error: "Request body must contain the file bytes" });
    await fs.mkdir(path.dirname(local), { recursive: true });
    await fs.writeFile(local, req.body);
    let mirrored = false, mirrorError = null;
    if (supabase) {
      const { error } = await supabase.storage.from(BUCKET).upload(object, req.body, {
        contentType: mimeFor(filename), upsert: true
      });
      mirrored = !error;
      mirrorError = error?.message || null;
    }
    res.json({
      ok: true, folder, filename, bytes: req.body.length,
      sha256: crypto.createHash("sha256").update(req.body).digest("hex"),
      renderStored: true, supabaseMirrored: mirrored, supabaseError: mirrorError
    });
  } catch (e) { next(e); }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

await fs.mkdir(STORAGE_ROOT, { recursive: true });
app.listen(PORT, () => console.log(`Melon Workshop API listening on ${PORT}`));
