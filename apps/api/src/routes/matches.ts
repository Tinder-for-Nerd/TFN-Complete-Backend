import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { freelancers, matchSignals, projects, startups } from "@tfn/db";
import { matchSignalSchema } from "@tfn/shared";

import { env } from "../config/env.js";
import { computeFitScore } from "../services/matching.js";
import { parseBody, parseQuery } from "../utils/validation.js";

export async function matchesRoutes(app: FastifyInstance) {
  app.get("/feed", { preHandler: app.requireAuth }, async (request) => {
    const query = parseQuery(
      z.object({
        projectId: z.string().uuid().optional(),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      }),
      request.query,
    );

    const cacheKey = `match-feed:${request.user!.id}:${query.projectId ?? "auto"}:${query.limit}`;
    const cached = await app.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as unknown;
    }

    const project = query.projectId
      ? (await app.db.select().from(projects).where(eq(projects.id, query.projectId)).limit(1))[0]
      : await findLatestProjectForStartup(app, request.user!.id);

    if (!project) {
      return { project: null, items: [] };
    }

    const candidates = await app.db.select().from(freelancers).limit(200);
    const items = candidates
      .map((freelancer) => ({
        freelancer,
        fit: computeFitScore(project, freelancer),
      }))
      .sort((a, b) => b.fit.score - a.fit.score)
      .slice(0, query.limit);

    const payload = { project, items };
    await app.redis.set(cacheKey, JSON.stringify(payload), "EX", env.MATCH_FEED_CACHE_TTL_SECONDS);
    return payload;
  });

  app.post("/signals", { preHandler: app.requireAuth }, async (request, reply) => {
    const body = parseBody(matchSignalSchema, request.body);
    const [signal] = await app.db
      .insert(matchSignals)
      .values({
        userId: request.user!.id,
        projectId: body.projectId,
        freelancerId: body.freelancerId,
        signal: body.signal,
        weight: body.weight,
      })
      .returning();
    await app.queues.matchRecompute.add("signal_recorded", { userId: request.user!.id, projectId: body.projectId });
    return reply.code(201).send(signal);
  });
}

async function findLatestProjectForStartup(app: FastifyInstance, userId: string) {
  const [startup] = await app.db.select().from(startups).where(eq(startups.userId, userId)).limit(1);
  if (!startup) return null;
  const [project] = await app.db
    .select()
    .from(projects)
    .where(eq(projects.startupId, startup.id))
    .orderBy(desc(projects.createdAt))
    .limit(1);
  return project ?? null;
}
