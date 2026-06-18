import "dotenv/config";

import { lt } from "drizzle-orm";

import { db, analyticsEvents, fileAssets, notifications } from "@tfn/db";
import { buildEmailTemplate, createResend, sendEmail } from "@tfn/integrations";
import { createRedisConnection, createWorker, queueNames, type EmailJob, type MatchRecomputeJob, type NotificationJob } from "@tfn/queue";

import { env } from "../config/env.js";

const connection = createRedisConnection(env.REDIS_URL);
const resend = createResend(env.RESEND_API_KEY);

connection.on("error", (error) => {
  console.debug("redis_connection_error", error);
});

try {
  await connection.connect();
  await connection.ping();
} catch (error) {
  await connection.disconnect();
  console.error(
    `Redis is required but not reachable at ${env.REDIS_URL}. Start it with "docker compose up -d redis" or set REDIS_URL to an Upstash Redis URL.`,
  );
  console.error(error);
  process.exit(1);
}

createWorker<EmailJob>(
  queueNames.email,
  async (job) => {
    await sendEmail(resend, {
      from: env.RESEND_FROM_EMAIL,
      to: job.data.to,
      subject: job.data.subject,
      html: buildEmailTemplate(job.data.template, job.data.data),
    });
  },
  connection,
);

createWorker<NotificationJob>(
  queueNames.notifications,
  async (job) => {
    await db.insert(notifications).values({
      userId: job.data.userId,
      type: job.data.type as "welcome",
      title: job.data.title,
      body: job.data.body,
      metadata: job.data.metadata ?? {},
    });
  },
  connection,
);

createWorker<MatchRecomputeJob>(
  queueNames.matchRecompute,
  async (job) => {
    await connection.publish("matches:recompute", JSON.stringify(job.data));
  },
  connection,
);

createWorker<Record<string, unknown>>(
  queueNames.analytics,
  async (job) => {
    await db.insert(analyticsEvents).values({
      actorId: typeof job.data.actorId === "string" ? job.data.actorId : undefined,
      subjectUserId: typeof job.data.subjectUserId === "string" ? job.data.subjectUserId : undefined,
      projectId: typeof job.data.projectId === "string" ? job.data.projectId : undefined,
      type: typeof job.data.type === "string" ? job.data.type : job.name,
      metadata: job.data,
    });
  },
  connection,
);

createWorker<Record<string, unknown>>(
  queueNames.fileCleanup,
  async () => {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db.delete(fileAssets).where(lt(fileAssets.createdAt, cutoff));
  },
  connection,
);

console.log("TFN workers running.");
