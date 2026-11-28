import type { Request } from "express";
import { activityLogTable, db } from "@workspace/db";

export async function logActivity(
  req: Request,
  params: { action: string; entityType: string; entityId?: number | null; description: string },
): Promise<void> {
  const actor = req.teamMember;
  if (!actor) return;
  try {
    await db.insert(activityLogTable).values({
      workshopId: actor.workshopId,
      actorEmail: actor.email ?? actor.username ?? "",
      actorName: actor.name ?? actor.username ?? actor.email,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      description: params.description,
    });
  } catch (err) {
    req.log.error({ err }, "Could not write activity log entry");
  }
}
