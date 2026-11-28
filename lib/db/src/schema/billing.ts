import { createInsertSchema } from "drizzle-zod";
import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { workshopId } from "./tenant";
import { z } from "zod/v4";
import { vehiclesTable } from "./garage";

export const estimatesTable = pgTable("estimates", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id, { onDelete: "cascade" }),
  issue: text("issue").notNull(),
  status: text("status").notNull().default("draft"),
  estimateDate: date("estimate_date", { mode: "string" }).notNull(),
  notes: text("notes"),
  subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull().default("0"),
  vat: numeric("vat", { precision: 10, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
  signatureDataUrl: text("signature_data_url"),
  signedAt: timestamp("signed_at", { mode: "string" }),
}, (t) => [index("estimates_workshop_id_idx").on(t.workshopId)]);

export const estimateItemsTable = pgTable("estimate_items", {
  id: serial("id").primaryKey(),
  estimateId: integer("estimate_id")
    .notNull()
    .references(() => estimatesTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  description: text("description").notNull(),
  quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull().default("1"),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
});

export const invoicesTable = pgTable("invoices", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  estimateId: integer("estimate_id")
    .notNull()
    .references(() => estimatesTable.id, { onDelete: "cascade" }),
  invoiceNumber: text("invoice_number").notNull(),
  status: text("status").notNull().default("draft"),
  issueDate: date("issue_date", { mode: "string" }).notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull().default("0"),
  vat: numeric("vat", { precision: 10, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull().default("0"),
}, (t) => [index("invoices_workshop_id_idx").on(t.workshopId)]);

export const insertEstimateSchema = createInsertSchema(estimatesTable).omit({
  id: true,
});
export const insertEstimateItemSchema = createInsertSchema(estimateItemsTable).omit({
  id: true,
});
export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({
  id: true,
});

export type InsertEstimate = z.infer<typeof insertEstimateSchema>;
export type Estimate = typeof estimatesTable.$inferSelect;
export type InsertEstimateItem = z.infer<typeof insertEstimateItemSchema>;
export type EstimateItem = typeof estimateItemsTable.$inferSelect;
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;