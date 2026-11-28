import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { serviceVisitsTable } from "./garage";

export const serviceVisitPhotosTable = pgTable("service_visit_photos", {
  id: serial("id").primaryKey(),
  serviceVisitId: integer("service_visit_id")
    .notNull()
    .references(() => serviceVisitsTable.id, { onDelete: "cascade" }),
  dataUrl: text("data_url").notNull(),
  caption: text("caption"),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
});

export type ServiceVisitPhoto = typeof serviceVisitPhotosTable.$inferSelect;
