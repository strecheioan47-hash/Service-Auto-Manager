import os from "node:os";
import { and, asc, eq, gte, inArray, lte, notInArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { DownloadBackupResponse, GetNetworkInfoResponse, ListNotificationsResponse } from "@workspace/api-zod";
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
  tireServicesTable,
  tiresTable,
  vehicleTireRecordsTable,
  vehiclePhotosTable,
  vehiclesTable,
  workshopSettingsTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { hasPermission } from "../lib/permissions";
import { logActivity } from "../lib/logActivity";
import { getWorkshopSettings } from "../lib/workshopSettings";
import { workshopIdOf } from "../lib/tenant";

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
    | "service_due"
    | "document_expiring";
  severity: "info" | "warning";
  title: string;
  detail: string;
  href: string;
};

router.get("/notifications", async (req, res): Promise<void> => {
  const role = req.teamMember?.role;
  const can = (area: Parameters<typeof hasPermission>[1]) => !!role && hasPermission(role, area);
  const wid = workshopIdOf(req);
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
          eq(appointmentsTable.workshopId, wid),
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
      .where(and(eq(vehiclesTable.workshopId, wid), inArray(vehiclesTable.status, ["ready", "awaiting_approval", "waiting_parts"])));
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

    // Car documents (ITP, RCA, vignette) expired or expiring within the reminder window.
    const settings = await getWorkshopSettings(wid);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const withDocs = await db
      .select({
        id: vehiclesTable.id,
        make: vehiclesTable.make,
        model: vehiclesTable.model,
        plate: vehiclesTable.plate,
        customerName: customersTable.name,
        itpExpiry: vehiclesTable.itpExpiry,
        rcaExpiry: vehiclesTable.rcaExpiry,
        vignetteExpiry: vehiclesTable.vignetteExpiry,
      })
      .from(vehiclesTable)
      .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
      .where(eq(vehiclesTable.workshopId, wid));
    const docs = [
      ["itpExpiry", "ITP expirat", "ITP expiră în curând"],
      ["rcaExpiry", "RCA expirat", "RCA expiră în curând"],
      ["vignetteExpiry", "Rovinieta expirată", "Rovinieta expiră în curând"],
    ] as const;
    for (const v of withDocs) {
      for (const [field, expiredTitle, soonTitle] of docs) {
        const value = v[field];
        if (!value) continue;
        const days = Math.round((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / DAY_MS);
        if (days > settings.reminderDays) continue;
        const when = days < 0 ? `a expirat pe ${new Date(value).toLocaleDateString("ro-RO")}` : days === 0 ? "expiră azi" : `expiră în ${days} ${days === 1 ? "zi" : "zile"}`;
        items.push({
          id: `document-${field}-${v.id}-${value}`,
          kind: "document_expiring",
          severity: days <= 7 ? "warning" : "info",
          title: days < 0 ? expiredTitle : soonTitle,
          detail: `${v.make} ${v.model} (${v.plate}) · ${v.customerName} · ${when}`,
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
      .where(and(eq(estimatesTable.workshopId, wid), eq(estimatesTable.status, "sent")));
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
    const parts = await db.select().from(partsInventoryTable).where(eq(partsInventoryTable.workshopId, wid));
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
    const tires = await db.select().from(tiresTable).where(eq(tiresTable.workshopId, wid));
    for (const t of tires.filter((tire) => tire.quantity <= tire.reorderThreshold)) {
      items.push({
        id: `low-tires-${t.id}-${t.quantity}`,
        kind: "low_stock",
        severity: "warning",
        title: t.quantity === 0 ? "Anvelope epuizate" : "Stoc scăzut de anvelope",
        detail: `${t.brand} ${t.width}/${t.profile} R${t.rim} · ${t.quantity} buc. rămase (minim ${t.reorderThreshold})`,
        href: "/tires",
      });
    }
  }

  if (can("dashboard")) {
    const settings = await getWorkshopSettings(wid);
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
      .from(vehiclesTable)
      .where(eq(vehiclesTable.workshopId, wid));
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

// Addresses of this PC on the local network, so a tablet on the same Wi-Fi can
// open the app (shown as a QR code in Settings). Virtual adapters are skipped.
router.get("/network-info", requirePermission("settings"), (req, res): void => {
  const port = req.socket.localPort ?? Number(process.env["PORT"] ?? 3000);
  const ranked: { url: string; score: number }[] = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (/vethernet|virtualbox|vmware|hyper-v|wsl|docker|loopback|bluetooth/i.test(name)) continue;
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      const score = /wi-?fi|wlan|wireless/i.test(name) ? 0 : /ethernet|eth/i.test(name) ? 1 : 2;
      ranked.push({ url: `http://${a.address}:${port}`, score });
    }
  }
  ranked.sort((a, b) => a.score - b.score);
  res.json(GetNetworkInfoResponse.parse({ urls: ranked.map((r) => r.url) }));
});

router.get("/backup", requirePermission("settings"), async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  const visitIds = db.select({ id: serviceVisitsTable.id }).from(serviceVisitsTable).where(eq(serviceVisitsTable.workshopId, wid));
  const estimateIds = db.select({ id: estimatesTable.id }).from(estimatesTable).where(eq(estimatesTable.workshopId, wid));
  const tables = {
    workshop_settings: await db.select().from(workshopSettingsTable).where(eq(workshopSettingsTable.id, wid)),
    team_members: await db.select().from(teamMembersTable).where(eq(teamMembersTable.workshopId, wid)),
    customers: await db.select().from(customersTable).where(eq(customersTable.workshopId, wid)),
    bays: await db.select().from(baysTable).where(eq(baysTable.workshopId, wid)),
    technicians: await db.select().from(techniciansTable).where(eq(techniciansTable.workshopId, wid)),
    vehicles: await db.select().from(vehiclesTable).where(eq(vehiclesTable.workshopId, wid)),
    service_visits: await db.select().from(serviceVisitsTable).where(eq(serviceVisitsTable.workshopId, wid)),
    service_visit_items: await db.select().from(serviceVisitItemsTable).where(inArray(serviceVisitItemsTable.serviceVisitId, visitIds)),
    service_visit_photos: await db.select().from(serviceVisitPhotosTable).where(inArray(serviceVisitPhotosTable.serviceVisitId, visitIds)),
    vehicle_photos: await db.select().from(vehiclePhotosTable).where(eq(vehiclePhotosTable.workshopId, wid)),
    appointments: await db.select().from(appointmentsTable).where(eq(appointmentsTable.workshopId, wid)),
    estimates: await db.select().from(estimatesTable).where(eq(estimatesTable.workshopId, wid)),
    estimate_items: await db.select().from(estimateItemsTable).where(inArray(estimateItemsTable.estimateId, estimateIds)),
    invoices: await db.select().from(invoicesTable).where(eq(invoicesTable.workshopId, wid)),
    parts_inventory: await db.select().from(partsInventoryTable).where(eq(partsInventoryTable.workshopId, wid)),
    tires: await db.select().from(tiresTable).where(eq(tiresTable.workshopId, wid)),
    tire_services: await db.select().from(tireServicesTable).where(eq(tireServicesTable.workshopId, wid)),
    vehicle_tire_records: await db.select().from(vehicleTireRecordsTable).where(eq(vehicleTireRecordsTable.workshopId, wid)),
    activity_log: await db.select().from(activityLogTable).where(eq(activityLogTable.workshopId, wid)),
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
