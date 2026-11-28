import { eq } from "drizzle-orm";
import { db, workshopSettingsTable, type WorkshopSettings } from "@workspace/db";

export async function getOrCreateWorkshopSettings(): Promise<WorkshopSettings> {
  const [row] = await db
    .select()
    .from(workshopSettingsTable)
    .where(eq(workshopSettingsTable.id, 1));
  if (row) return row;

  const [created] = await db
    .insert(workshopSettingsTable)
    .values({ id: 1 })
    .returning();
  if (!created) throw new Error("Workshop settings could not be created");
  return created;
}
