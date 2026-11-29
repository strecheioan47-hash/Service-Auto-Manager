import { createInsertSchema } from "drizzle-zod";
import { boolean, integer, pgTable, serial, text } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const workshopSettingsTable = pgTable("workshop_settings", {
  // One row per workshop (tenant). Also the workshop id referenced by every
  // business table through workshop_id.
  id: serial("id").primaryKey(),
  locale: text("locale").notNull().default("ro"),
  currency: text("currency").notNull().default("RON"),
  name: text("name").notNull().default("Tuscia Motors"),
  address: text("address"),
  phone: text("phone"),
  taxId: text("tax_id"),
  openTime: text("open_time").notNull().default("08:00"),
  closeTime: text("close_time").notNull().default("18:00"),
  vatRate: integer("vat_rate").notNull().default(21),
  reminderDays: integer("reminder_days").notNull().default(30),
  reminderMileage: integer("reminder_mileage").notNull().default(1000),
  themeColor: text("theme_color").notNull().default("turquoise"),
  // false until the admin finishes the first-run setup wizard.
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  // Workshop logo (resized image as a data URL), shown on estimates and invoices.
  logoDataUrl: text("logo_data_url"),
  // true once the default tyre-shop price list was created (so deleting every
  // entry does not bring the defaults back).
  tireServicesSeeded: boolean("tire_services_seeded").notNull().default(false),
});

export const insertWorkshopSettingsSchema = createInsertSchema(
  workshopSettingsTable,
).omit({ id: true });

export type InsertWorkshopSettings = z.infer<typeof insertWorkshopSettingsSchema>;
export type WorkshopSettings = typeof workshopSettingsTable.$inferSelect;
