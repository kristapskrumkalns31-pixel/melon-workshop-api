app.get("/api/content/manifest/current/version", (req, res) => {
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
});
