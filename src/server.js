const express = require("express");
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY;

const SUPABASE_BUCKET = "Workshop";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing Supabase environment variables.");
  process.exit(1);
}

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY
);

const path = require("path");
const fs = require("fs");

const MANIFEST_PATH = path.join(
  __dirname,
  "..",
  "data",
  "manifest.json"
);

function getManifest() {
  const raw = fs.readFileSync(MANIFEST_PATH, "utf8");
  return JSON.parse(raw);
}

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "melon-workshop-api"
  });
});

// Current manifest
app.get("/api/content/manifest/current", (req, res) => {
  try {
    const manifest = getManifest();
    res.json(manifest);
  } catch (error) {
    console.error("Manifest error:", error);
    res.status(500).json({
      error: "Could not load manifest"
    });
  }
});

// Current manifest version
app.get(
  "/api/content/manifest/current/version",
  (req, res) => {
    try {
      const manifest = getManifest();

      res.json({
        manifestId: manifest.manifestId,
        version: manifest.version
      });
    } catch (error) {
      console.error("Manifest version error:", error);
      res.status(500).json({
        error: "Could not load manifest version"
      });
    }
  }
);

// Download files from Supabase Storage
app.get(
  "/storage/:folder/:filename",
  async (req, res) => {
    try {
      const folder = req.params.folder;
      const filename = req.params.filename;

      const allowedFolders = [
        "Mods",
        "ModImages",
        "Saves",
        "SaveImages"
      ];

      if (!allowedFolders.includes(folder)) {
        return res.status(400).json({
          error: "Invalid storage folder"
        });
      }

      if (
        filename.includes("/") ||
        filename.includes("\\") ||
        filename === "." ||
        filename === ".."
      ) {
        return res.status(400).json({
          error: "Invalid filename"
        });
      }

      const storagePath = `${folder}/${filename}`;

      const { data, error } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .download(storagePath);

      if (error) {
        console.error("Supabase download error:", error);
        return res.status(404).json({
          error: "File not found"
        });
      }

      const buffer = Buffer.from(
        await data.arrayBuffer()
      );

      res.setHeader("Content-Length", buffer.length);
      res.setHeader(
        "Content-Type",
        "application/octet-stream"
      );
      res.setHeader(
        "Cache-Control",
        "public, max-age=3600"
      );

      res.status(200).send(buffer);
    } catch (error) {
      console.error("Storage route error:", error);
      res.status(500).json({
        error: "Storage download failed"
      });
    }
  }
);

app.listen(PORT, () => {
  console.log(
    `Melon Workshop API running on port ${PORT}`
  );
});
