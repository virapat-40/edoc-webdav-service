import { app } from "./app";
import { env } from "./config/env";
import { connectRabbitMQ } from "./rabbitmq/rabbitmq.service";
import { ensureBucket } from "./minio/minio.service";

const startServer = async () => {
  try {
    await ensureBucket();
    console.log("[Server] MinIO bucket ready");
  } catch (err) {
    console.error("[Server] Failed to initialize MinIO bucket:", err);
  }

  try {
    await connectRabbitMQ();
  } catch (err) {
    console.error("[Server] RabbitMQ connection failed:", err);
  }

  app.listen(env.PORT, () => {
    console.log(`[Server] edoc-webdav-service listening on port ${env.PORT}`);
    console.log(
      `[Server] WebDAV endpoint: http://localhost:${env.PORT}/webdav/shared_folder/`
    );
    console.log(
      `[Server] REST  endpoint: POST http://localhost:${env.PORT}/folders`
    );
  });
};

startServer();
