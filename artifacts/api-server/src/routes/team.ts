import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetMeResponse,
  InviteTeamMemberBody,
  InviteTeamMemberResponse,
  ListActivityLogResponse,
  ListTeamMembersResponse,
  RemoveTeamMemberParams,
  UpdateTeamMemberBody,
  UpdateTeamMemberParams,
  UpdateTeamMemberResponse,
} from "@workspace/api-zod";
import { activityLogTable, db, teamMembersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { PERMISSION_MATRIX, type Role } from "../lib/permissions";
import { logActivity } from "../lib/logActivity";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/me", async (req, res): Promise<void> => {
  const member = req.teamMember!;
  const role = (member.role in PERMISSION_MATRIX ? member.role : "mecanic") as Role;
  const data = {
    id: member.id,
    email: member.email,
    name: member.name,
    role,
    permissions: PERMISSION_MATRIX[role],
  };
  res.json(GetMeResponse.parse(data));
});

router.get("/team", requirePermission("team"), async (_req, res): Promise<void> => {
  const rows = await db.select().from(teamMembersTable).orderBy(teamMembersTable.createdAt);
  res.json(ListTeamMembersResponse.parse(rows));
});

router.post("/team", requirePermission("team"), async (req, res): Promise<void> => {
  const parsed = InviteTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [member] = await db
    .insert(teamMembersTable)
    .values({ email: parsed.data.email, name: parsed.data.name ?? null, role: parsed.data.role })
    .returning();
  if (!member) {
    res.status(500).json({ error: "Team member could not be invited" });
    return;
  }
  await logActivity(req, {
    action: "invited",
    entityType: "teamMember",
    entityId: member.id,
    description: `A invitat ${member.email} ca ${member.role}`,
  });
  res.status(201).json(InviteTeamMemberResponse.parse(member));
});

router.patch("/team/:id", requirePermission("team"), async (req, res): Promise<void> => {
  const params = UpdateTeamMemberParams.safeParse(req.params);
  const body = UpdateTeamMemberBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [updated] = await db
    .update(teamMembersTable)
    .set(body.data)
    .where(eq(teamMembersTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "teamMember",
    entityId: updated.id,
    description: `A actualizat rolul lui ${updated.email} la ${updated.role}`,
  });
  res.json(UpdateTeamMemberResponse.parse(updated));
});

router.delete("/team/:id", requirePermission("team"), async (req, res): Promise<void> => {
  const params = RemoveTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(teamMembersTable)
    .where(eq(teamMembersTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  await logActivity(req, {
    action: "removed",
    entityType: "teamMember",
    entityId: deleted.id,
    description: `A eliminat din echipă pe ${deleted.email}`,
  });
  res.sendStatus(204);
});

router.get("/activity-log", requirePermission("reports"), async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(activityLogTable)
    .orderBy(desc(activityLogTable.createdAt))
    .limit(200);
  res.json(ListActivityLogResponse.parse(rows));
});

export default router;
