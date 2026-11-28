import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreatePartBody,
  CreatePartResponse,
  DeletePartParams,
  ListPartsResponse,
  UpdatePartBody,
  UpdatePartParams,
  UpdatePartResponse,
} from "@workspace/api-zod";
import { db, partsInventoryTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use("/inventory", requirePermission("inventory"));

const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);

function serializePart(part: typeof partsInventoryTable.$inferSelect) {
  return { ...part, unitPrice: asMoney(part.unitPrice) };
}

router.get("/inventory", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(partsInventoryTable)
    .where(eq(partsInventoryTable.workshopId, workshopIdOf(req)))
    .orderBy(partsInventoryTable.name);
  res.json(ListPartsResponse.parse(rows.map(serializePart)));
});

router.post("/inventory", async (req, res): Promise<void> => {
  const parsed = CreatePartBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [part] = await db
    .insert(partsInventoryTable)
    .values({ ...parsed.data, workshopId: workshopIdOf(req), unitPrice: String(parsed.data.unitPrice) })
    .returning();
  if (!part) {
    res.status(500).json({ error: "Part could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "part",
    entityId: part.id,
    description: `A adăugat piesa ${part.name} în stoc`,
  });
  res.status(201).json(CreatePartResponse.parse(serializePart(part)));
});

router.patch("/inventory/:id", async (req, res): Promise<void> => {
  const params = UpdatePartParams.safeParse(req.params);
  const body = UpdatePartBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const { unitPrice, ...rest } = body.data;
  const [updated] = await db
    .update(partsInventoryTable)
    .set({ ...rest, ...(unitPrice !== undefined ? { unitPrice: String(unitPrice) } : {}) })
    .where(and(eq(partsInventoryTable.id, params.data.id), eq(partsInventoryTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Part not found" });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "part",
    entityId: updated.id,
    description: `A actualizat piesa ${updated.name} din stoc`,
  });
  res.json(UpdatePartResponse.parse(serializePart(updated)));
});

router.delete("/inventory/:id", async (req, res): Promise<void> => {
  const params = DeletePartParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(partsInventoryTable)
    .where(and(eq(partsInventoryTable.id, params.data.id), eq(partsInventoryTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Part not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "part",
    entityId: deleted.id,
    description: `A șters piesa ${deleted.name} din stoc`,
  });
  res.sendStatus(204);
});

export default router;
