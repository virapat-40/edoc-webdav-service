import { env } from "../config/env";
import { uploadToMinio } from "../minio/minio.service";
import { publishToQueue } from "../rabbitmq/rabbitmq.service";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/tiff",
  "image/bmp",
]);

export const getMimeType = (filename: string): string => {
  const ext = filename.toLowerCase().split(".").pop() || "";
  const mimeMap: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    tiff: "image/tiff",
    tif: "image/tiff",
    bmp: "image/bmp",
  };
  return mimeMap[ext] || "application/octet-stream";
};

export const processUpload = async (
  folderName: string,
  filename: string,
  content: Buffer,
  mimeType: string
): Promise<void> => {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    console.warn(
      `[Upload] Unsupported mime type "${mimeType}" for file "${filename}" — skipped`
    );
    return;
  }

  const timestamp = Date.now();
  const storageKey = `shared_folder/${folderName}/${timestamp}_${filename}`;

  try {
    await uploadToMinio(storageKey, content, mimeType);
  } catch (err) {
    console.error(`[Upload] MinIO upload failed for "${filename}":`, err);
    return;
  }

  const message = {
    event: "FILE_UPLOADED",
    storage_key: storageKey,
    storage_bucket: env.MINIO_BUCKET,
    original_name: filename,
    size_bytes: content.length,
    mime_type: mimeType,
    uploaded_at: new Date().toISOString(),
    tenant_id: env.SYSTEM_TENANT_ID,
    org_id: env.SYSTEM_ORG_ID,
    user_id: env.SYSTEM_USER_ID,
    folder_id: null,
  };

  const published = await publishToQueue(env.RABBITMQ_QUEUE, message);
  if (!published) {
    console.error(`[Upload] RabbitMQ publish failed for storage_key: ${storageKey}`);
  }
};
