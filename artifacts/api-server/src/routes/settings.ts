import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { GetSettingsResponse, UpdateSettingsBody, UpdateSettingsResponse } from "@workspace/api-zod";
import { db, workshopSettingsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { getOrCreateWorkshopSettings } from "../lib/workshopSettings";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/settings", async (_req, res): Promise<void> => {
  const settings = await getOrCreateWorkshopSettings();
  res.json(GetSettingsResponse.parse(settings));
});

router.patch("/settings", requirePermission("settings"), async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  await getOrCreateWorkshopSettings();
  const [updated] = await db
    .update(workshopSettingsTable)
    .set(parsed.data)
    .where(eq(workshopSettingsTable.id, 1))
    .returning();
  await logActivity(req, {
    action: "updated",
    entityType: "settings",
    entityId: null,
    description: "A actualizat setările atelierului",
  });
  res.json(UpdateSettingsResponse.parse(updated));
});

export default router;
