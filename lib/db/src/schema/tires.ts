import { date, index, integer, jsonb, numeric, pgTable, serial, text } from "drizzle-orm/pg-core";
import { vehiclesTable } from "./garage";
import { workshopId } from "./tenant";

/** Tyres the workshop sells (new or second-hand), e.g. 205/55 R16 91V. */
export const tiresTable = pgTable(
  "tires",
  {
    id: serial("id").primaryKey(),
    workshopId: workshopId(),
    width: integer("width").notNull(),
    profile: integer("profile").notNull(),
    rim: integer("rim").notNull(),
    loadSpeed: text("load_speed"),
    brand: text("brand").notNull(),
    model: text("model"),
    season: text("season").notNull().default("summer"),
    condition: text("condition").notNull().default("new"),
    dot: text("dot"),
    treadMm: numeric("tread_mm", { precision: 4, scale: 1 }),
    quantity: integer("quantity").notNull().default(0),
    reorderThreshold: integer("reorder_threshold").notNull().default(4),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull().default("0"),
  },
  (t) => [index("tires_workshop_id_idx").on(t.workshopId)],
);

export type Tire = typeof tiresTable.$inferSelect;

/** Price list of quick tyre-shop jobs (mounting, balancing, puncture repair...). */
export const tireServicesTable = pgTable(
  "tire_services",
  {
    id: serial("id").primaryKey(),
    workshopId: workshopId(),
    name: text("name").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull().default("0"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("tire_services_workshop_id_idx").on(t.workshopId)],
);

export type TireService = typeof tireServicesTable.$inferSelect;

export type TireWheel = {
  position: "FL" | "FR" | "RL" | "RR" | "SPARE";
  size: string;
  brand: string | null;
  dot: string | null;
  treadMm: number | null;
  pressureBar: number | null;
};

/**
 * The tyre sheet of a vehicle: every mounting / inspection is one record with
 * the state of each wheel. The newest record is what the car has on now.
 */
export const vehicleTireRecordsTable = pgTable(
  "vehicle_tire_records",
  {
    id: serial("id").primaryKey(),
    workshopId: workshopId(),
    vehicleId: integer("vehicle_id")
      .notNull()
      .references(() => vehiclesTable.id, { onDelete: "cascade" }),
    recordDate: date("record_date", { mode: "string" }).notNull(),
    mileage: integer("mileage"),
    kind: text("kind").notNull().default("check"),
    season: text("season"),
    note: text("note"),
    wheels: jsonb("wheels").$type<TireWheel[]>().notNull().default([]),
  },
  (t) => [
    index("vehicle_tire_records_workshop_id_idx").on(t.workshopId),
    index("vehicle_tire_records_vehicle_id_idx").on(t.vehicleId),
  ],
);

export type VehicleTireRecord = typeof vehicleTireRecordsTable.$inferSelect;
