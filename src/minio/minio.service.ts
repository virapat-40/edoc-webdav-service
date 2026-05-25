import { Client } from "minio";
import { env } from "../config/env";

export const minioClient = new Client({
  endPoint: env.MINIO_ENDPOINT,
  port: env.MINIO_PORT,
  useSSL: false,
  accessKey: env.MINIO_ACCESS_KEY,
  secretKey: env.MINIO_SECRET_KEY,
});

export const ensureBucket = async (): Promise<void> => {
  const exists = await minioClient.bucketExists(env.MINIO_BUCKET);
  if (!exists) {
    await minioClient.makeBucket(env.MINIO_BUCKET, "");
    console.log(`[Minio] Created bucket: ${env.MINIO_BUCKET}`);
  }
};

export const uploadToMinio = async (
  key: string,
  content: Buffer,
  mimeType: string,
  retries = 3
): Promise<void> => {
  for (let i = 0; i < retries; i++) {
    try {
      await minioClient.putObject(env.MINIO_BUCKET, key, content, content.length, {
        "Content-Type": mimeType,
      });
      console.log(`[Minio] Uploaded: ${key}`);
      return;
    } catch (err) {
      console.error(`[Minio] Upload failed (attempt ${i + 1}/${retries}):`, err);
      if (i < retries - 1) {
        await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
      } else {
        throw err;
      }
    }
  }
};

export const createMinioPrefix = async (folderPath: string): Promise<void> => {
  const key = `${folderPath}/.keep`;
  await minioClient.putObject(env.MINIO_BUCKET, key, Buffer.from(""), 0);
  console.log(`[Minio] Created prefix: ${folderPath}/`);
};
