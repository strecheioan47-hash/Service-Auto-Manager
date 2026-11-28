import { and, asc, eq, gte, inArray, lte, notInArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { DownloadBackupResponse, ListNotificationsResponse } from "@workspace/api-zod";
import {
  activityLogTable,
  appointmentsTable,
  baysTable,
  customersTable,
  db,
  estimateItemsTable,
  estimatesTable,
  invoicesTable,
  partsInventoryTable,
  serviceVisitItemsTable,
  serviceVisitPhotosTable,
  serviceVisitsTable,
  teamMembersTable,
  techniciansTable,
  vehiclesTable,
  workshopSettingsTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { hasPermission } from "../lib/permissions";
import { logActivity } from "../lib/logActivity";
import { getOrCreateWorkshopSettings } from "../lib/workshopSettings";

const router: IRouter = Router();
router.use(requireAuth);

const DAY_MS = 24 * 60 * 60 * 1000;

type Notification = {
  id: string;
  kind:
    | "appointment_today"
    | "vehicle_ready"
    | "awaiting_approval"
    | "waiting_parts"
    | "estimate_pending"
    | "low_stock"
    | "service_due";
  severity: "info" | "warning";
  title: string;
  detail: string;
  href: string;
};

router.get("/notifications", async (req, res): Promise<void> => {
  const role = req.teamMember?.role;
  const can = (area: Parameters<typeof hasPermission>[1]) => !!role && hasPermission(role, area);
  const items: Notification[] = [];

  if (can("appointments")) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const appointments = await db
      .select({
        id: appointmentsTable.id,
        scheduledAt: appointmentsTable.scheduledAt,
        reason: appointmentsTable.reason,
        customerName: customersTable.name,
      })
      .from(appointmentsTable)
      .innerJoin(customersTable, eq(appointmentsTable.customerId, customersTable.id))
      .where(
        and(
          gte(appointmentsTable.scheduledAt, toPgTimestamp(start)),
          lte(appointmentsTable.scheduledAt, toPgTimestamp(end)),
          notInArray(appointmentsTable.status, ["cancelled", "completed", "no_show"]),
        ),
      )
      .orderBy(asc(appointmentsTable.scheduledAt));
    for (const a of appointments) {
      const time = new Date(a.scheduledAt).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
      items.push({
        id: `appointment-${a.id}-${a.scheduledAt}`,
        kind: "appointment_today",
        severity: "info",
        title: "Programare azi",
        detail: `${time} · ${a.customerName} · ${a.reason}`,
        href: "/appointments",
      });
    }
  }

  if (can("vehicles")) {
    const vehicles = await db
      .select({
        id: vehiclesTable.id,
        make: vehiclesTable.make,
        model: vehiclesTable.model,
        plate: vehiclesTable.plate,
        status: vehiclesTable.status,
        customerName: customersTable.name,
      })
      .from(vehiclesTable)
      .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
      .where(inArray(vehiclesTable.status, ["ready", "awaiting_approval", "waiting_parts"]));
    for (const v of vehicles) {
      const label = `${v.make} ${v.model} (${v.plate})`;
      if (v.status === "ready") {
        items.push({
          id: `vehicle-ready-${v.id}`,
          kind: "vehicle_ready",
          severity: "info",
          title: "Mașină gata de ridicare",
          detail: `${label} · ${v.customerName}`,
          href: `/vehicles/${v.id}`,
        });
      } else if (v.status === "awaiting_approval") {
        items.push({
          id: `vehicle-approval-${v.id}`,
          kind: "awaiting_approval",
          severity: "warning",
          title: "Așteaptă aprobarea clientului",
          detail: `${label} · ${v.customerName}`,
          href: `/vehicles/${v.id}`,
        });
      } else {
        items.push({
          id: `vehicle-parts-${v.id}`,
          kind: "waiting_parts",
          severity: "warning",
          title: "Așteaptă piese",
          detail: `${label} · ${v.customerName}`,
          href: `/vehicles/${v.id}`,
        });
      }
    }
  }

  if (can("billing")) {
    const estimates = await db
      .select({
        id: estimatesTable.id,
        issue: estimatesTable.issue,
        make: vehiclesTable.make,
        model: vehiclesTable.model,
        plate: vehiclesTable.plate,
      })
      .from(estimatesTable)
      .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
      .where(eq(estimatesTable.status, "sent"));
    for (const e of estimates) {
      items.push({
        id: `estimate-sent-${e.id}`,
        kind: "estimate_pending",
        severity: "info",
        title: "Deviz trimis, fără răspuns",
        detail: `#${e.id} · ${e.make} ${e.model} (${e.plate}) · ${e.issue}`,
        href: "/estimates",
      });
    }
  }

  if (can("inventory")) {
    const parts = await db.select().from(partsInventoryTable);
    for (const p of parts.filter((part) => part.quantity <= part.reorderThreshold)) {
      items.push({
        id: `low-stock-${p.id}-${p.quantity}`,
        kind: "low_stock",
        severity: "warning",
        title: p.quantity === 0 ? "Piesă epuizată" : "Stoc scăzut",
        detail: `${p.name} · ${p.quantity} buc. rămase (minim ${p.reorderThreshold})`,
        href: "/inventory",
      });
    }
  }

  if (can("dashboard")) {
    const settings = await getOrCreateWorkshopSettings();
    const threshold = Date.now() + settings.reminderDays * DAY_MS;
    const vehicles = await db
      .select({
        id: vehiclesTable.id,
        make: vehiclesTable.make,
        model: vehiclesTable.model,
        plate: vehiclesTable.plate,
        mileage: vehiclesTable.mileage,
        nextServiceDate: vehiclesTable.nextServiceDate,
        nextServiceMileage: vehiclesTable.nextServiceMileage,
      })
      .from(vehiclesTable);
    for (const v of vehicles) {
      const dateDue = v.nextServiceDate ? new Date(v.nextServiceDate).getTime() <= threshold : false;
      const mileageDue = v.nextServiceMileage != null && v.nextServiceMileage - v.mileage <= settings.reminderMileage;
      if (!dateDue && !mileageDue) continue;
      items.push({
        id: `service-due-${v.id}-${v.nextServiceDate ?? ""}-${v.nextServiceMileage ?? ""}`,
        kind: "service_due",
        severity: "info",
        title: "Revizie scadentă în curând",
        detail: `${v.make} ${v.model} (${v.plate}) · ${
          dateDue && v.nextServiceDate
            ? `până la ${new Date(v.nextServiceDate).toLocaleDateString("ro-RO")}`
            : `la ${v.nextServiceMileage?.toLocaleString("ro-RO")} km`
        }`,
        href: `/vehicles/${v.id}`,
      });
    }
  }

  // Warnings first, then the rest in the order they were collected.
  items.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "warning" ? -1 : 1));
  res.json(ListNotificationsResponse.parse(items));
});

function toPgTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

router.get("/backup", requirePermission("settings"), async (req, res): Promise<void> => {
  const tables = {
    workshop_settings: await db.select().from(workshopSettingsTable),
    team_members: await db.select().from(teamMembersTable),
    customers: await db.select().from(customersTable),
    bays: await db.select().from(baysTable),
    technicians: await db.select().from(techniciansTable),
    vehicles: await db.select().from(vehiclesTable),
    service_visits: await db.select().from(serviceVisitsTable),
    service_visit_items: await db.select().from(serviceVisitItemsTable),
    service_visit_photos: await db.select().from(serviceVisitPhotosTable),
    appointments: await db.select().from(appointmentsTable),
    estimates: await db.select().from(estimatesTable),
    estimate_items: await db.select().from(estimateItemsTable),
    invoices: await db.select().from(invoicesTable),
    parts_inventory: await db.select().from(partsInventoryTable),
    activity_log: await db.select().from(activityLogTable),
  };
  await logActivity(req, {
    action: "exported",
    entityType: "backup",
    entityId: null,
    description: "A descărcat un backup complet al bazei de date",
  });
  res.json(
    DownloadBackupResponse.parse({
      app: "Tuscia Motors",
      version: 1,
      createdAt: new Date().toISOString(),
      tables,
    }),
  );
});

export default router;
