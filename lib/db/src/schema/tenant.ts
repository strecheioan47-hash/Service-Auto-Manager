import { integer } from "drizzle-orm/pg-core";
import { workshopSettingsTable } from "./settings";

/**
 * Every business table belongs to exactly one workshop (tenant). The workshop
 * row is `workshop_settings`; deleting it removes all of that workshop's data.
 * API routes must always filter by the signed-in member's workshopId.
 */
export const workshopId = () =>
  integer("workshop_id")
    .notNull()
    .references(() => workshopSettingsTable.id, { onDelete: "cascade" });
