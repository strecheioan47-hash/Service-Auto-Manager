import { createInsertSchema } from "drizzle-zod";
import { boolean, index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { workshopId } from "./tenant";
import { z } from "zod/v4";

export const teamMembersTable = pgTable("team_members", {
  id: serial("id").primaryKey(),
  workshopId: workshopId(),
  clerkUserId: text("clerk_user_id").unique(),
  // Email-invited members have an email; accounts created by the admin with a
  // username + password (mechanics often have no email) have a username instead.
  email: text("email").unique(),
  username: text("username").unique(),
  // true when the admin created the login (username + password) from the app.
  managed: boolean("managed").notNull().default(false),
  name: text("name"),
  role: text("role").notNull().default("mecanic"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { mode: "string" }).notNull().defaultNow(),
}, (t) => [index("team_members_workshop_id_idx").on(t.workshopId)]);

export const insertTeamMemberSchema = createInsertSchema(teamMembersTable).omit({
  id: true,
  createdAt: true,
});

export type InsertTeamMember = z.infer<typeof insertTeamMemberSchema>;
export type TeamMember = typeof teamMembersTable.$inferSelect;
