import { createInsertSchema } from "drizzle-zod";
import {
  date,
  integer,
  numeric,
  pgTable,
  serial,
  text,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const customersTable = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
});

export const vehiclesTable = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customersTable.id, { onDelete: "cascade" }),
  make: text("make").notNull(),
  model: text("model").notNull(),
  year: integer("year").notNull(),
  plate: text("plate").notNull(),
  vin: text("vin").notNull(),
  mileage: integer("mileage").notNull(),
  fuel: text("fuel").notNull(),
  status: text("status").notNull().default("in_service"),
  issue: text("issue"),
  estimatedCost: numeric("estimated_cost", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
});

export const serviceVisitsTable = pgTable("service_visits", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id, { onDelete: "cascade" }),
  issue: text("issue").notNull(),
  status: text("status").notNull().default("in_service"),
  serviceDate: date("service_date", { mode: "string" }).notNull(),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
});

export const insertCustomerSchema = createInsertSchema(customersTable).omit({
  id: true,
});
export const insertVehicleSchema = createInsertSchema(vehiclesTable).omit({
  id: true,
});
export const insertServiceVisitSchema = createInsertSchema(
  serviceVisitsTable,
).omit({ id: true });

export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Customer = typeof customersTable.$inferSelect;
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehiclesTable.$inferSelect;
export type InsertServiceVisit = z.infer<typeof insertServiceVisitSchema>;
export type ServiceVisit = typeof serviceVisitsTable.$inferSelect;