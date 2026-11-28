import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { GetSettingsResponse, UpdateSettingsBody, UpdateSettingsResponse } from "@workspace/api-zod";
import { db, workshopSettingsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { getWorkshopSettings } from "../lib/workshopSettings";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/settings", async (req, res): Promise<void> => {
  const settings = await getWorkshopSettings(workshopIdOf(req));
  res.json(GetSettingsResponse.parse(settings));
});

router.patch("/settings", requirePermission("settings"), async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const logo = parsed.data.logoDataUrl;
  if (logo != null && (!/^data:image\/(png|jpeg|webp);base64,/.test(logo) || logo.length > 600_000)) {
    res.status(400).json({ error: "Logo-ul trebuie să fie o imagine PNG/JPG de cel mult ~400 KB." });
    return;
  }

  const [updated] = await db
    .update(workshopSettingsTable)
    .set(parsed.data)
    .where(eq(workshopSettingsTable.id, workshopIdOf(req)))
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
