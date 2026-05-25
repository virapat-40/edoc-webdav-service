import express from "express";
import * as WebDAV from "webdav-server";
import { webdavServer } from "./webdav/webdav.service";
import folderRouter from "./routes/folder.routes";

export const app = express();

app.use(express.json());

// REST endpoints (JWT-protected)
app.use("/folders", folderRouter);

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "edoc-webdav-service" });
});

// WebDAV — mounted last so /folders REST route takes priority
// Scanner URL: http://host:8080/webdav/shared_folder/{folderName}/
app.use(WebDAV.v2.extensions.express("/webdav", webdavServer));
