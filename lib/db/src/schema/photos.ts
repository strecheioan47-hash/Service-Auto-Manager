import { index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { serviceVisitsTable, vehiclesTable } from "./garage";
import { workshopId } from "./tenant";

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

// Photos attached directly to a vehicle (condition at drop-off, damage, odometer…),
// independent of any service visit.
export const vehiclePhotosTable = pgTable(
  "vehicle_photos",
  {
    id: serial("id").primaryKey(),
    workshopId: workshopId(),
    vehicleId: integer("vehicle_id")
      .notNull()
      .references(() => vehiclesTable.id, { onDelete: "cascade" }),
    dataUrl: text("data_url").notNull(),
    caption: text("caption"),
    createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
  },
  (t) => [index("vehicle_photos_workshop_id_idx").on(t.workshopId), index("vehicle_photos_vehicle_id_idx").on(t.vehicleId)],
);

export type VehiclePhoto = typeof vehiclePhotosTable.$inferSelect;
