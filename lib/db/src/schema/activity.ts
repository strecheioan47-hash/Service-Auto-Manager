import { index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { workshopId } from "./tenant";

export const activityLogTable = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  actorEmail: text("actor_email").notNull(),
  actorName: text("actor_name"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
}, (t) => [index("activity_log_workshop_id_idx").on(t.workshopId)]);

export type ActivityLogEntry = typeof activityLogTable.$inferSelect;
