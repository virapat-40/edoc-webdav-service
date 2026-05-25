import amqp from "amqplib";
import { env } from "../config/env";

let channel: amqp.Channel | null = null;
let isConnecting = false;

export const connectRabbitMQ = async (retries = 5, delay = 5000): Promise<amqp.Channel | null> => {
  if (channel) return channel;
  if (isConnecting && retries > 1) return null;

  isConnecting = true;

  for (let i = 0; i < retries; i++) {
    try {
      console.log(`[WebDAVService] Connecting to RabbitMQ (Attempt ${i + 1}/${retries})...`);
      const connection = await amqp.connect(env.RABBITMQ_URL);
      channel = await connection.createChannel();

      console.log("[WebDAVService] RabbitMQ Connected successfully");

      connection.on("close", () => {
        console.error("[WebDAVService] RabbitMQ connection closed");
        channel = null;
        isConnecting = false;
      });

      connection.on("error", (err) => {
        console.error("[WebDAVService] RabbitMQ connection error", err);
        channel = null;
        isConnecting = false;
      });

      channel.on("error", (err) => {
        console.error("[WebDAVService] RabbitMQ channel error", err);
        channel = null;
      });

      channel.on("close", () => {
        console.warn("[WebDAVService] RabbitMQ channel closed");
        channel = null;
      });

      isConnecting = false;
      return channel;
    } catch (error) {
      console.error(
        `[WebDAVService] Failed to connect to RabbitMQ (Attempt ${i + 1}/${retries})`,
        error
      );
      if (i < retries - 1) {
        await new Promise((res) => setTimeout(res, delay));
      }
    }
  }

  console.error("[WebDAVService] All RabbitMQ connection attempts failed");
  isConnecting = false;
  return null;
};

export const publishToQueue = async (
  queue: string,
  message: unknown,
  retries = 3
): Promise<boolean> => {
  for (let i = 0; i < retries; i++) {
    try {
      let ch = channel;
      if (!ch) {
        ch = await connectRabbitMQ(1, 0);
      }

      if (ch) {
        await ch.assertQueue(queue, { durable: true });
        ch.sendToQueue(queue, Buffer.from(JSON.stringify(message)), {
          persistent: true,
        });
        console.log(`[WebDAVService] Published message to ${queue}`);
        return true;
      } else {
        console.warn(
          `[WebDAVService] RabbitMQ not available (attempt ${i + 1}/${retries})`
        );
      }
    } catch (error) {
      console.error(
        `[WebDAVService] Error publishing to queue ${queue} (attempt ${i + 1}/${retries})`,
        error
      );
    }

    if (i < retries - 1) {
      await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
    }
  }

  console.error(
    `[WebDAVService] All retries exhausted for queue: ${queue}. Message dropped.`
  );
  return false;
};
