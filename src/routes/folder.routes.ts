import { Router, Response } from "express";
import { AuthRequest, authenticateToken } from "../middleware/auth.middleware";
import { createSharedFolder } from "../webdav/webdav.service";
import { createMinioPrefix } from "../minio/minio.service";

const router = Router();

router.post(
  "/",
  authenticateToken,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { folderName } = req.body as { folderName?: string };

    if (!folderName || typeof folderName !== "string" || !folderName.trim()) {
      res.status(400).json({ message: "folderName is required" });
      return;
    }

    // Strip characters unsafe for filesystem and WebDAV paths
    const sanitized = folderName.trim().replace(/[/\\:*?"<>|]/g, "");

    if (!sanitized) {
      res.status(400).json({ message: "Invalid folder name" });
      return;
    }

    try {
      await Promise.all([
        new Promise<void>((resolve) => {
          createSharedFolder(sanitized);
          resolve();
        }),
        createMinioPrefix(`shared_folder/${sanitized}`),
      ]);

      res.status(201).json({
        message: "Shared folder created",
        folderName: sanitized,
      });
    } catch (err) {
      console.error("[Folders] Failed to create shared folder:", err);
      res.status(500).json({ message: "Failed to create shared folder" });
    }
  }
);

export default router;
