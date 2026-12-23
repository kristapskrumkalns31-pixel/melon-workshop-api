
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const manifestPath = path.join(__dirname, "../data/manifest.json");

app.use(cors());
app.use(express.json());

function getManifest() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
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

app.get("/api/content/manifest/current", (req, res) => {
  try {
    res.json(getManifest());
  } catch (error) {
    console.error("Manifest error:", error);
    res.status(500).json({ error: "Could not load manifest" });
  }
});

app.get("/api/content/manifest/current/version", (req, res) => {
  try {
    res.json(getManifest().version);
  } catch (error) {
    console.error("Manifest version error:", error);
    res.status(500).json({ error: "Could not load manifest version" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Workshop API running on port ${PORT}`);
});
