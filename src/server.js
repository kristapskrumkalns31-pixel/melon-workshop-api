const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const manifestPath = path.join(
  __dirname,
  "../data/manifest.json"
);

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY;

const SUPABASE_BUCKET = "Workshop";

const allowedFolders = [
  "Mods",
  "ModImages",
  "Saves",
  "SaveImages"
];

app.use(cors());
app.use(express.json());

function getManifest() {
  return JSON.parse(
    fs.readFileSync(manifestPath, "utf8")
  );
}

app.get("/", (req, res) => {
  res.json({
    name: "Melon Sandbox Workshop API",
    status: "online"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Full manifest
app.get("/api/content/manifest/current", (req, res) => {
  try {
    res.json(getManifest());
  } catch (error) {
    console.error("Manifest error:", error);
    res.status(500).json({
      error: "Could not load manifest"
    });
  }
});

// Manifest version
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

// Supabase file download
app.get("/storage/:folder/:filename", async (req, res) => {
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({
        error: "Supabase environment variables are missing"
      });
    }

    const { folder, filename } = req.params;

    if (!allowedFolders.includes(folder)) {
      return res.status(404).json({
        error: "Folder not found"
      });
    }

    if (
      !filename ||
      filename.includes("/") ||
      filename.includes("\\") ||
      filename === "." ||
      filename === ".."
    ) {
      return res.status(400).json({
        error: "Invalid filename"
      });
    }

    const filePath =
      `${folder}/${encodeURIComponent(filename)}`;

    const storageUrl =
      `${SUPABASE_URL}/storage/v1/object/` +
      `${SUPABASE_BUCKET}/${filePath}`;

    const response = await fetch(storageUrl, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
      }
    });

    if (!response.ok) {
      console.error(
        "Supabase error:",
        response.status,
        await response.text()
      );

      return res.status(
        response.status === 404 ? 404 : 502
      ).json({
        error: "Could not retrieve file from storage"
      });
    }

    const buffer = Buffer.from(
      await response.arrayBuffer()
    );

    res.setHeader(
      "Content-Type",
      response.headers.get("content-type") ||
      "application/octet-stream"
    );

    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Cache-Control",
      "public, max-age=3600"
    );

    return res.status(200).send(buffer);

  } catch (error) {
    console.error("Storage error:", error);

    return res.status(500).json({
      error: "Storage request failed"
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Workshop API running on port ${PORT}`
  );
});
