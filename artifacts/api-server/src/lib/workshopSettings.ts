import { eq } from "drizzle-orm";
import { db, workshopSettingsTable, type WorkshopSettings } from "@workspace/db";

/** Settings row of a workshop. Each workshop gets its row when it is created. */
export async function getWorkshopSettings(workshopId: number): Promise<WorkshopSettings> {
  const [row] = await db
    .select()
    .from(workshopSettingsTable)
    .where(eq(workshopSettingsTable.id, workshopId));
  if (!row) throw new Error(`Workshop ${workshopId} has no settings row`);
  return row;
}
