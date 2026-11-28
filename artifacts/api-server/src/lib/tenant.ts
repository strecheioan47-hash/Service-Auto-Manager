import type { Request } from "express";
import { and, eq } from "drizzle-orm";
import {
  appointmentsTable,
  baysTable,
  customersTable,
  db,
  estimatesTable,
  invoicesTable,
  partsInventoryTable,
  serviceVisitsTable,
  teamMembersTable,
  techniciansTable,
  vehiclesTable,
} from "@workspace/db";

/**
 * The workshop (tenant) of the signed-in team member. Every query in the API
 * must be filtered by this id; requireAuth guarantees it is set.
 */
export function workshopIdOf(req: Request): number {
  const id = req.teamMember?.workshopId;
  if (!id) throw new Error("Request has no workshop (requireAuth missing?)");
  return id;
}

type TenantTable =
  | typeof customersTable
  | typeof vehiclesTable
  | typeof techniciansTable
  | typeof baysTable
  | typeof serviceVisitsTable
  | typeof appointmentsTable
  | typeof estimatesTable
  | typeof invoicesTable
  | typeof partsInventoryTable
  | typeof teamMembersTable;

/**
 * True when the row `id` of `table` belongs to the workshop. A null/undefined
 * id (optional reference) is accepted. Used to reject references to another
 * workshop's records (e.g. creating a vehicle for someone else's customer).
 */
export async function belongsToWorkshop(
  table: TenantTable,
  id: number | null | undefined,
  workshopId: number,
): Promise<boolean> {
  if (id == null) return true;
  // The union of table types confuses drizzle's select typing; the columns used
  // (id, workshopId) exist on every member of the union.
  const t = table as typeof customersTable;
  const rows = await db
    .select({ id: t.id })
    .from(t)
    .where(and(eq(t.id, id), eq(t.workshopId, workshopId)))
    .limit(1);
  return rows.length > 0;
}

/** Checks several references at once; returns the first failing label or null. */
export async function firstForeignReference(
  workshopId: number,
  refs: [label: string, table: TenantTable, id: number | null | undefined][],
): Promise<string | null> {
  for (const [label, table, id] of refs) {
    if (!(await belongsToWorkshop(table, id, workshopId))) return label;
  }
  return null;
}
