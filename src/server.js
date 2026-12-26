const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = Number(process.env.PORT) || 10000;
const API_BASE_URL = (process.env.API_BASE_URL || "https://m1-7x07.onrender.com").replace(/\/+$/, "");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || "Workshop";
const ALLOWED_FOLDERS = new Set(["Mods", "ModImages", "Saves", "SaveImages"]);

// Accept either the repository-root manifest.json or a legacy data/manifest.json.
const manifestCandidates = [
  process.env.MANIFEST_PATH,
  path.resolve(__dirname, "../manifest.json"),
  path.resolve(__dirname, "../data/manifest.json"),
  path.resolve(__dirname, "manifest.json")
].filter(Boolean);

function findManifestPath() {
  return manifestCandidates.find((candidate) => fs.existsSync(candidate));
}

function readManifest() {
  const file = findManifestPath();
  if (!file) throw new Error(`Manifest not found. Checked: ${manifestCandidates.join(", ")}`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ name: "Melon Sandbox Workshop API", status: "online", apiBaseUrl: API_BASE_URL });
});

app.get("/health", (_req, res) => {
  let manifestStatus = "ok";
  try { readManifest(); } catch (_error) { manifestStatus = "error"; }
  const storageConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
  res.status(manifestStatus === "ok" ? 200 : 503).json({
    status: manifestStatus === "ok" ? "ok" : "degraded",
    manifest: manifestStatus,
    storageConfigured,
    bucket: SUPABASE_BUCKET
  });
});

app.get("/api/content/manifest/current", (_req, res) => {
  try {
    const manifest = readManifest();
    res.set("Cache-Control", "no-store, no-cache, must-revalidate");
    res.json(manifest);
  } catch (error) {
    console.error("Manifest read failed:", error.message);
    res.status(500).json({ error: "Could not load Workshop manifest" });
  }
});

app.get("/api/content/manifest/current/version", (_req, res) => {
  try {
    const manifest = readManifest();
    res.set("Cache-Control", "no-store, no-cache, must-revalidate");
    res.json({ manifestId: manifest.manifestId, version: manifest.version });
  } catch (error) {
    console.error("Manifest version read failed:", error.message);
    res.status(500).json({ error: "Could not load Workshop manifest version" });
  }
});

async function serveStorageObject(req, res) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: "Supabase Storage is not configured" });
  }

  const folder = req.params.folder;
  const filename = req.params.filename;
  if (!ALLOWED_FOLDERS.has(folder)) return res.status(404).json({ error: "Folder not found" });
  if (!filename || filename === "." || filename === ".." || /[\\/\u0000-\u001f]/.test(filename)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const objectPath = `${folder}/${encodeURIComponent(filename)}`;
  const storageUrl = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(SUPABASE_BUCKET)}/${objectPath}`;

  try {
    const upstream = await fetch(storageUrl, {
      method: "GET",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
      },
      signal: AbortSignal.timeout(60000)
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      console.error(`Supabase object request failed (${upstream.status}) for ${objectPath}: ${detail.slice(0, 500)}`);
      if (upstream.status === 404) return res.status(404).json({ error: "Workshop file not found" });
      return res.status(502).json({ error: "Storage provider could not return the Workshop file" });
    }

    const bytes = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type") ||
      (folder.endsWith("Images") ? "image/png" : "application/octet-stream");

    res.status(200);
    res.set("Content-Type", contentType);
    res.set("Content-Length", String(bytes.length));
    res.set("Cache-Control", folder.endsWith("Images") ? "public, max-age=86400" : "public, max-age=3600");
    res.set("X-Content-Type-Options", "nosniff");
    if (req.method === "HEAD") return res.end();
    return res.send(bytes);
  } catch (error) {
    console.error("Storage proxy failed:", error);
    if (error.name === "TimeoutError") return res.status(504).json({ error: "Storage request timed out" });
    return res.status(502).json({ error: "Storage request failed" });
  }
}

// Routes used by the manifest's absolute contentURL/iconURL fields.
for (const folder of ALLOWED_FOLDERS) {
  const folderHandler = (req, res) => {
    req.params.folder = folder;
    return serveStorageObject(req, res);
  };
  app.get(`/${folder}/:filename`, folderHandler);
  app.head(`/${folder}/:filename`, folderHandler);
}

// Backward-compatible route for clients that use /storage/:folder/:filename.
app.get("/storage/:folder/:filename", serveStorageObject);
app.head("/storage/:folder/:filename", serveStorageObject);

app.use((req, res) => res.status(404).json({ error: "Workshop API route not found", path: req.path }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Workshop API listening on 0.0.0.0:${PORT}`);
  console.log(`Manifest candidates: ${manifestCandidates.join(" | ")}`);
  console.log(`Supabase bucket: ${SUPABASE_BUCKET}`);
});
