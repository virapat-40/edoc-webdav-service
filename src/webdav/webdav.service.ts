import * as fs from "fs";
import * as path from "path";
import * as WebDAV from "webdav-server";
import { env } from "../config/env";
import { getMimeType, processUpload } from "../upload/upload.service";

// PhysicalFileSystem on disk is used instead of VirtualFileSystem:
// - avoids RAM pressure for large scanner files
// - no dependency on VirtualFileSystem internal APIs
// - standard fs operations for directory creation
const TEMP_DIR = path.join(
  process.env.TMPDIR || "/tmp",
  "edoc-webdav-shared"
);

fs.mkdirSync(TEMP_DIR, { recursive: true });

const userManager = new WebDAV.v2.SimpleUserManager();
const user = userManager.addUser(env.WEBDAV_USERNAME, env.WEBDAV_PASSWORD, false);

const privilegeManager = new WebDAV.v2.SimplePathPrivilegeManager();
privilegeManager.setRights(user, "/", ["all"]);

const pfs = new WebDAV.v2.PhysicalFileSystem(TEMP_DIR);

export const webdavServer = new WebDAV.v2.WebDAVServer({
  httpAuthentication: new WebDAV.v2.HTTPBasicAuthentication(
    userManager,
    "edoc-webdav"
  ),
  privilegeManager,
  requireAuthentification: true,
});

webdavServer.setFileSystem("/shared_folder", pfs, (success) => {
  if (success) {
    console.log(`[WebDAV] Mounted PhysicalFileSystem at /shared_folder (${TEMP_DIR})`);
  } else {
    console.error("[WebDAV] Failed to mount filesystem at /shared_folder");
  }
});

// afterRequest fires after PUT is fully completed (PhysicalFileSystem write is atomic)
webdavServer.afterRequest((arg, next) => {
  if (arg.request.method !== "PUT") return next();

  // arg.requested.uri = /shared_folder/{folderName}/{filename}
  const parts = arg.requested.uri.split("/").filter(Boolean);

  // Expect: ['shared_folder', folderName, filename]
  if (parts.length < 3 || parts[0] !== "shared_folder") return next();

  const folderName = parts[1];
  const filename = parts[parts.length - 1];

  // PhysicalFileSystem writes to TEMP_DIR/{folderName}/{filename}
  const physicalPath = path.join(TEMP_DIR, ...parts.slice(1));

  if (!fs.existsSync(physicalPath)) {
    console.error("[WebDAV] File not found after PUT:", physicalPath);
    return next();
  }

  const content = fs.readFileSync(physicalPath);
  const mimeType = getMimeType(filename);

  processUpload(folderName, filename, content, mimeType)
    .then(() => {
      try {
        fs.unlinkSync(physicalPath);
        console.log(`[WebDAV] Deleted temp file: ${physicalPath}`);
      } catch (err) {
        console.error("[WebDAV] Failed to delete temp file:", err);
      }
    })
    .catch((err) => {
      console.error("[WebDAV] Upload pipeline error:", err);
    });

  next();
});

export const createSharedFolder = (folderName: string): void => {
  const dirPath = path.join(TEMP_DIR, folderName);
  fs.mkdirSync(dirPath, { recursive: true });
  console.log(`[WebDAV] Created shared folder on disk: ${dirPath}`);
};
