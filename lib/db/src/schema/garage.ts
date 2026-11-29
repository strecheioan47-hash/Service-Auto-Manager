import { createInsertSchema } from "drizzle-zod";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { workshopId } from "./tenant";
import { tiresTable } from "./tires";
import { z } from "zod/v4";

export const customersTable = pgTable("customers", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
  shareToken: text("share_token"),
}, (t) => [index("customers_workshop_id_idx").on(t.workshopId)]);

export const baysTable = pgTable("bays", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  name: text("name").notNull(),
}, (t) => [index("bays_workshop_id_idx").on(t.workshopId)]);

export const techniciansTable = pgTable("technicians", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  name: text("name").notNull(),
  phone: text("phone"),
  specialization: text("specialization"),
  active: boolean("active").notNull().default(true),
  bayId: integer("bay_id").references(() => baysTable.id, { onDelete: "set null" }),
}, (t) => [index("technicians_workshop_id_idx").on(t.workshopId)]);

export const vehiclesTable = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customersTable.id, { onDelete: "cascade" }),
  technicianId: integer("technician_id").references(() => techniciansTable.id, {
    onDelete: "set null",
  }),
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
  nextServiceDate: date("next_service_date", { mode: "string" }),
  nextServiceMileage: integer("next_service_mileage"),
  // Expiry dates of the car's documents, for reminders (Romania: ITP, RCA, rovinietă).
  itpExpiry: date("itp_expiry", { mode: "string" }),
  rcaExpiry: date("rca_expiry", { mode: "string" }),
  vignetteExpiry: date("vignette_expiry", { mode: "string" }),
}, (t) => [index("vehicles_workshop_id_idx").on(t.workshopId)]);

export type ChecklistItem = { key: string; checked: boolean };

export const serviceVisitsTable = pgTable("service_visits", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id, { onDelete: "cascade" }),
  technicianId: integer("technician_id").references(() => techniciansTable.id, {
    onDelete: "set null",
  }),
  issue: text("issue").notNull(),
  status: text("status").notNull().default("in_service"),
  serviceDate: date("service_date", { mode: "string" }).notNull(),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
  laborHours: numeric("labor_hours", { precision: 6, scale: 2 }).notNull().default("0"),
  checklist: jsonb("checklist").$type<ChecklistItem[]>().notNull().default([]),
}, (t) => [index("service_visits_workshop_id_idx").on(t.workshopId)]);

export const serviceVisitItemsTable = pgTable("service_visit_items", {
  id: serial("id").primaryKey(),
  serviceVisitId: integer("service_visit_id")
    .notNull()
    .references(() => serviceVisitsTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  description: text("description").notNull(),
  quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull().default("1"),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
  // Set when the line is a tyre taken from the tyre stock (stock was decreased).
  tireId: integer("tire_id").references(() => tiresTable.id, { onDelete: "set null" }),
});

export const appointmentsTable = pgTable("appointments", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customersTable.id, { onDelete: "cascade" }),
  vehicleId: integer("vehicle_id").references(() => vehiclesTable.id, {
    onDelete: "set null",
  }),
  technicianId: integer("technician_id").references(() => techniciansTable.id, {
    onDelete: "set null",
  }),
  scheduledAt: timestamp("scheduled_at", { mode: "string" }).notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("scheduled"),
  notes: text("notes"),
}, (t) => [index("appointments_workshop_id_idx").on(t.workshopId)]);

export const insertCustomerSchema = createInsertSchema(customersTable).omit({
  id: true,
});
export const insertBaySchema = createInsertSchema(baysTable).omit({
  id: true,
});
export const insertTechnicianSchema = createInsertSchema(techniciansTable).omit({
  id: true,
});
export const insertVehicleSchema = createInsertSchema(vehiclesTable).omit({
  id: true,
});
export const insertServiceVisitSchema = createInsertSchema(
  serviceVisitsTable,
).omit({ id: true });
export const insertServiceVisitItemSchema = createInsertSchema(
  serviceVisitItemsTable,
).omit({ id: true });
export const insertAppointmentSchema = createInsertSchema(appointmentsTable).omit({
  id: true,
});

export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Customer = typeof customersTable.$inferSelect;
export type InsertBay = z.infer<typeof insertBaySchema>;
export type Bay = typeof baysTable.$inferSelect;
export type InsertTechnician = z.infer<typeof insertTechnicianSchema>;
export type Technician = typeof techniciansTable.$inferSelect;
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehiclesTable.$inferSelect;
export type InsertServiceVisit = z.infer<typeof insertServiceVisitSchema>;
export type ServiceVisit = typeof serviceVisitsTable.$inferSelect;
export type InsertServiceVisitItem = z.infer<typeof insertServiceVisitItemSchema>;
export type ServiceVisitItem = typeof serviceVisitItemsTable.$inferSelect;
export type InsertAppointment = z.infer<typeof insertAppointmentSchema>;
export type Appointment = typeof appointmentsTable.$inferSelect;
