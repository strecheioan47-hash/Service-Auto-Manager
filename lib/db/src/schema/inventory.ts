import { createInsertSchema } from "drizzle-zod";
import { integer, numeric, pgTable, serial, text } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const partsInventoryTable = pgTable("parts_inventory", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sku: text("sku"),
  quantity: integer("quantity").notNull().default(0),
  reorderThreshold: integer("reorder_threshold").notNull().default(5),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull().default("0"),
});

export const insertPartInventorySchema = createInsertSchema(partsInventoryTable).omit({
  id: true,
});

export type InsertPartInventory = z.infer<typeof insertPartInventorySchema>;
export type PartInventory = typeof partsInventoryTable.$inferSelect;
