import { Router } from "express";
import path from "path";
import fs from "fs";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const MEDIA_DIR = path.join(DATA_DIR, "media");

const MIME: Record<string, string> = {
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png":  "image/png",
  ".webp": "image/webp",
  ".gif":  "image/gif",
  ".ogg":  "audio/ogg",
  ".mp3":  "audio/mpeg",
  ".mp4":  "video/mp4",
  ".pdf":  "application/pdf",
};

const router = Router();

router.get("/media/:filename", (req, res): void => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(MEDIA_DIR, filename);

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "Mídia não encontrada" });
    return;
  }

  const ext = path.extname(filename).toLowerCase();
  res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
  res.setHeader("Cache-Control", "public, max-age=86400");
  fs.createReadStream(filePath).pipe(res as any);
});

export default router;
