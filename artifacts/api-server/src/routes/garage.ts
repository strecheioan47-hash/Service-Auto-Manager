import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  AddServiceVisitPhotoBody,
  AddServiceVisitPhotoParams,
  AddServiceVisitPhotoResponse,
  CreateCustomerBody,
  CreateCustomerResponse,
  CreateServiceVisitBody,
  CreateServiceVisitResponse,
  CreateVehicleBody,
  CreateVehicleResponse,
  DeleteCustomerParams,
  UpdateCustomerBody,
  UpdateCustomerParams,
  UpdateCustomerResponse,
  DeleteVehicleParams,
  GetCustomerShareLinkParams,
  GetCustomerShareLinkResponse,
  GetDashboardResponse,
  GetVehicleParams,
  GetVehicleResponse,
  ListCustomersResponse,
  ListServiceVisitPhotosParams,
  ListServiceVisitPhotosResponse,
  ListServiceVisitsResponse,
  ListVehiclesQueryParams,
  ListVehiclesResponse,
  RemoveServiceVisitPhotoParams,
  AddVehiclePhotoBody,
  AddVehiclePhotoParams,
  AddVehiclePhotoResponse,
  ListVehiclePhotosParams,
  ListVehiclePhotosResponse,
  RemoveVehiclePhotoParams,
  SendRemindersResponse,
  UpdateServiceVisitBody,
  UpdateServiceVisitParams,
  UpdateServiceVisitResponse,
  UpdateVehicleBody,
  UpdateVehicleParams,
  UpdateVehicleResponse,
} from "@workspace/api-zod";
import {
  appointmentsTable,
  customersTable,
  db,
  serviceVisitItemsTable,
  serviceVisitPhotosTable,
  serviceVisitsTable,
  techniciansTable,
  tiresTable,
  vehiclePhotosTable,
  vehiclesTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { getWorkshopSettings } from "../lib/workshopSettings";
import { firstForeignReference, workshopIdOf } from "../lib/tenant";
import { defaultChecklist, withChecklistLabels } from "../lib/checklist";
import { sendEmail } from "../lib/email";
import { randomUUID } from "node:crypto";

const router: IRouter = Router();
router.use(requireAuth);

const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);
const DAY_MS = 24 * 60 * 60 * 1000;

const vehicleSelect = {
  id: vehiclesTable.id,
  customerId: vehiclesTable.customerId,
  customerName: customersTable.name,
  technicianId: vehiclesTable.technicianId,
  technicianName: techniciansTable.name,
  make: vehiclesTable.make,
  model: vehiclesTable.model,
  year: vehiclesTable.year,
  plate: vehiclesTable.plate,
  vin: vehiclesTable.vin,
  mileage: vehiclesTable.mileage,
  fuel: vehiclesTable.fuel,
  status: vehiclesTable.status,
  issue: vehiclesTable.issue,
  estimatedCost: vehiclesTable.estimatedCost,
  nextServiceDate: vehiclesTable.nextServiceDate,
  nextServiceMileage: vehiclesTable.nextServiceMileage,
  itpExpiry: vehiclesTable.itpExpiry,
  rcaExpiry: vehiclesTable.rcaExpiry,
  vignetteExpiry: vehiclesTable.vignetteExpiry,
};

const visitSelect = {
  id: serviceVisitsTable.id,
  vehicleId: serviceVisitsTable.vehicleId,
  vehicleLabel: sql<string>`${vehiclesTable.make} || ' ' || ${vehiclesTable.model}`,
  customerName: customersTable.name,
  technicianId: serviceVisitsTable.technicianId,
  technicianName: techniciansTable.name,
  issue: serviceVisitsTable.issue,
  status: serviceVisitsTable.status,
  date: serviceVisitsTable.serviceDate,
  total: serviceVisitsTable.total,
  laborHours: serviceVisitsTable.laborHours,
  checklist: serviceVisitsTable.checklist,
};

function vehiclesWithTechnicianQuery(workshopId: number, ...conditions: (SQL | undefined)[]) {
  return db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .leftJoin(techniciansTable, eq(vehiclesTable.technicianId, techniciansTable.id))
    .where(and(eq(vehiclesTable.workshopId, workshopId), ...conditions));
}

function visitsWithTechnicianQuery(workshopId: number, ...conditions: (SQL | undefined)[]) {
  return db
    .select(visitSelect)
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .leftJoin(techniciansTable, eq(serviceVisitsTable.technicianId, techniciansTable.id))
    .where(and(eq(serviceVisitsTable.workshopId, workshopId), ...conditions));
}

const crossWorkshop = (label: string) => ({ error: `Referință invalidă: ${label} nu aparține atelierului tău.` });

async function getServiceVisitItems(visitId: number) {
  const items = await db
    .select({
      id: serviceVisitItemsTable.id,
      type: serviceVisitItemsTable.type,
      description: serviceVisitItemsTable.description,
      quantity: serviceVisitItemsTable.quantity,
      unitPrice: serviceVisitItemsTable.unitPrice,
      total: serviceVisitItemsTable.total,
    })
    .from(serviceVisitItemsTable)
    .where(eq(serviceVisitItemsTable.serviceVisitId, visitId))
    .orderBy(serviceVisitItemsTable.id);
  return items.map((item) => ({
    ...item,
    quantity: asMoney(item.quantity),
    unitPrice: asMoney(item.unitPrice),
    total: asMoney(item.total),
  }));
}

async function withVisitItems<
  T extends { id: number; total: string | number; laborHours: string | number; checklist: { key: string; checked: boolean }[] | null },
>(visit: T) {
  return {
    ...visit,
    total: asMoney(visit.total),
    laborHours: asMoney(visit.laborHours),
    checklist: withChecklistLabels(visit.checklist),
    items: await getServiceVisitItems(visit.id),
  };
}

router.get("/dashboard", requirePermission("dashboard"), async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  const vehicles = await vehiclesWithTechnicianQuery(wid);
  const rawVisits = await visitsWithTechnicianQuery(wid)
    .orderBy(desc(serviceVisitsTable.serviceDate))
    .limit(5);
  const recentVisits = await Promise.all(rawVisits.map((visit) => withVisitItems(visit)));

  const workshopSettings = await getWorkshopSettings(wid);
  const now = Date.now();
  const reminderThreshold = now + workshopSettings.reminderDays * DAY_MS;
  const upcomingServices = vehicles
    .map((vehicle) => {
      const dateDue = vehicle.nextServiceDate ? new Date(vehicle.nextServiceDate).getTime() <= reminderThreshold : false;
      const mileageDue =
        vehicle.nextServiceMileage != null && vehicle.nextServiceMileage - vehicle.mileage <= workshopSettings.reminderMileage;
      if (!dateDue && !mileageDue) return null;
      return {
        vehicleId: vehicle.id,
        vehicleLabel: `${vehicle.make} ${vehicle.model}`,
        plate: vehicle.plate,
        customerName: vehicle.customerName,
        customerPhone: "",
        dueDate: vehicle.nextServiceDate,
        dueMileage: vehicle.nextServiceMileage,
        reason: dateDue ? ("date" as const) : ("mileage" as const),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .slice(0, 8);

  const customerPhones = await db
    .select({ id: customersTable.id, phone: customersTable.phone })
    .from(customersTable)
    .where(eq(customersTable.workshopId, wid));
  const phoneByCustomer = new Map(customerPhones.map((c) => [c.id, c.phone]));
  const vehicleCustomer = new Map(vehicles.map((v) => [v.id, v.customerId]));
  for (const reminder of upcomingServices) {
    const customerId = vehicleCustomer.get(reminder.vehicleId);
    reminder.customerPhone = (customerId != null ? phoneByCustomer.get(customerId) : undefined) ?? "";
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  const todayAppointments = await db
    .select({
      id: appointmentsTable.id,
      customerId: appointmentsTable.customerId,
      customerName: customersTable.name,
      vehicleId: appointmentsTable.vehicleId,
      vehicleLabel: sql<string | null>`case when ${vehiclesTable.id} is null then null else ${vehiclesTable.make} || ' ' || ${vehiclesTable.model} end`,
      technicianId: appointmentsTable.technicianId,
      technicianName: techniciansTable.name,
      scheduledAt: appointmentsTable.scheduledAt,
      reason: appointmentsTable.reason,
      status: appointmentsTable.status,
      notes: appointmentsTable.notes,
    })
    .from(appointmentsTable)
    .innerJoin(customersTable, eq(appointmentsTable.customerId, customersTable.id))
    .leftJoin(vehiclesTable, eq(appointmentsTable.vehicleId, vehiclesTable.id))
    .leftJoin(techniciansTable, eq(appointmentsTable.technicianId, techniciansTable.id))
    .where(and(eq(appointmentsTable.workshopId, wid), sql`${appointmentsTable.scheduledAt} >= ${todayStart.toISOString()}`, sql`${appointmentsTable.scheduledAt} <= ${todayEnd.toISOString()}`))
    .orderBy(appointmentsTable.scheduledAt);

  const data = {
    totalVehicles: vehicles.length,
    inService: vehicles.filter((vehicle) => vehicle.status === "in_service").length,
    readyForPickup: vehicles.filter((vehicle) => vehicle.status === "ready").length,
    openIssues: vehicles.filter((vehicle) => vehicle.issue != null && vehicle.issue !== "").length,
    monthlyRevenue: recentVisits.reduce((total, visit) => total + visit.total, 0),
    recentVisits,
    upcomingServices,
    todayAppointments,
  };

  req.log.info({ totalVehicles: data.totalVehicles }, "Dashboard loaded");
  res.json(GetDashboardResponse.parse(data));
});

router.post("/reminders/send", requirePermission("dashboard"), async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  const vehicles = await vehiclesWithTechnicianQuery(wid);
  const workshopSettings = await getWorkshopSettings(wid);
  const now = Date.now();
  const reminderThreshold = now + workshopSettings.reminderDays * DAY_MS;
  const due = vehicles.filter((vehicle) => {
    const dateDue = vehicle.nextServiceDate ? new Date(vehicle.nextServiceDate).getTime() <= reminderThreshold : false;
    const mileageDue =
      vehicle.nextServiceMileage != null && vehicle.nextServiceMileage - vehicle.mileage <= workshopSettings.reminderMileage;
    return dateDue || mileageDue;
  });

  const customerRows = await db
    .select({ id: customersTable.id, name: customersTable.name, email: customersTable.email })
    .from(customersTable)
    .where(eq(customersTable.workshopId, wid));
  const customerById = new Map(customerRows.map((customer) => [customer.id, customer]));

  let sent = 0;
  let skippedNoEmail = 0;
  for (const vehicle of due) {
    const customer = customerById.get(vehicle.customerId);
    if (!customer?.email) {
      skippedNoEmail += 1;
      continue;
    }
    const ok = await sendEmail(
      customer.email,
      `Reminder revizie · ${vehicle.make} ${vehicle.model}`,
      `<p>Bună, ${customer.name},</p><p>Autovehiculul tău <strong>${vehicle.make} ${vehicle.model}</strong> (${vehicle.plate}) se apropie de data sau kilometrajul de revizie.</p><p>Te așteptăm la <strong>${workshopSettings.name}</strong>.</p>`,
    );
    if (ok) sent += 1;
    else skippedNoEmail += 1;
  }

  await logActivity(req, {
    action: "sent",
    entityType: "reminder",
    entityId: null,
    description: `A trimis remindere de revizie (${sent} din ${due.length} trimise)`,
  });

  res.json(SendRemindersResponse.parse({ total: due.length, sent, skippedNoEmail }));
});

router.get("/vehicles", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const query = ListVehiclesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { search, status } = query.data;
  const filters = [];
  if (search) {
    filters.push(
      or(
        ilike(vehiclesTable.make, `%${search}%`),
        ilike(vehiclesTable.model, `%${search}%`),
        ilike(vehiclesTable.plate, `%${search}%`),
        ilike(vehiclesTable.vin, `%${search}%`),
        ilike(customersTable.name, `%${search}%`),
      ),
    );
  }
  if (status && status !== "all") filters.push(eq(vehiclesTable.status, status));

  const rows = await vehiclesWithTechnicianQuery(workshopIdOf(req), ...filters).orderBy(desc(vehiclesTable.id));

  const data = rows.map((vehicle) => ({
    ...vehicle,
    estimatedCost: asMoney(vehicle.estimatedCost),
    lastVisit: null,
  }));
  res.json(ListVehiclesResponse.parse(data));
});

router.post("/vehicles", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const parsed = CreateVehicleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  const foreign = await firstForeignReference(wid, [
    ["clientul", customersTable, parsed.data.customerId],
    ["tehnicianul", techniciansTable, parsed.data.technicianId],
  ]);
  if (foreign) {
    res.status(400).json(crossWorkshop(foreign));
    return;
  }
  const [vehicle] = await db.insert(vehiclesTable).values({
    ...parsed.data,
    workshopId: wid,
    estimatedCost: String(parsed.data.estimatedCost),
  }).returning();
  if (!vehicle) {
    res.status(500).json({ error: "Vehicle could not be created" });
    return;
  }

  await logActivity(req, {
    action: "created",
    entityType: "vehicle",
    entityId: vehicle.id,
    description: `A adăugat autovehiculul ${vehicle.make} ${vehicle.model} (${vehicle.plate})`,
  });

  const [row] = await vehiclesWithTechnicianQuery(wid, eq(vehiclesTable.id, vehicle.id));
  const data = { ...row, estimatedCost: asMoney(row?.estimatedCost), lastVisit: null };
  res.status(201).json(CreateVehicleResponse.parse(data));
});

router.get("/vehicles/:id", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = GetVehicleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [vehicle] = await vehiclesWithTechnicianQuery(workshopIdOf(req), eq(vehiclesTable.id, params.data.id));
  if (!vehicle) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  const [lastVisit] = await db
    .select({ date: serviceVisitsTable.serviceDate })
    .from(serviceVisitsTable)
    .where(eq(serviceVisitsTable.vehicleId, params.data.id))
    .orderBy(desc(serviceVisitsTable.serviceDate))
    .limit(1);
  const data = { ...vehicle, estimatedCost: asMoney(vehicle.estimatedCost), lastVisit: lastVisit?.date ?? null };
  res.json(GetVehicleResponse.parse(data));
});

router.patch("/vehicles/:id", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = UpdateVehicleParams.safeParse(req.params);
  const body = UpdateVehicleBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  const foreign = await firstForeignReference(wid, [
    ["clientul", customersTable, body.data.customerId],
    ["tehnicianul", techniciansTable, body.data.technicianId],
  ]);
  if (foreign) {
    res.status(400).json(crossWorkshop(foreign));
    return;
  }
  const { estimatedCost, ...vehicleUpdate } = body.data;
  const [updated] = await db
    .update(vehiclesTable)
    .set({
      ...vehicleUpdate,
      ...(estimatedCost !== undefined
        ? { estimatedCost: String(estimatedCost) }
        : {}),
    })
    .where(and(eq(vehiclesTable.id, params.data.id), eq(vehiclesTable.workshopId, wid)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  await logActivity(req, {
    action: "updated",
    entityType: "vehicle",
    entityId: updated.id,
    description: `A actualizat fișa autovehiculului ${updated.make} ${updated.model} (${updated.plate})`,
  });

  const [vehicle] = await vehiclesWithTechnicianQuery(wid, eq(vehiclesTable.id, updated.id));
  const data = { ...vehicle, estimatedCost: asMoney(vehicle?.estimatedCost), lastVisit: null };
  res.json(UpdateVehicleResponse.parse(data));
});

router.delete("/vehicles/:id", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = DeleteVehicleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(vehiclesTable)
    .where(and(eq(vehiclesTable.id, params.data.id), eq(vehiclesTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "vehicle",
    entityId: deleted.id,
    description: `A șters autovehiculul ${deleted.make} ${deleted.model} (${deleted.plate})`,
  });
  res.sendStatus(204);
});

router.get("/customers", requirePermission("customers"), async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id: customersTable.id,
      name: customersTable.name,
      phone: customersTable.phone,
      email: customersTable.email,
      vehicleCount: sql<number>`count(${vehiclesTable.id})::int`,
    })
    .from(customersTable)
    .leftJoin(vehiclesTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(customersTable.workshopId, workshopIdOf(req)))
    .groupBy(customersTable.id)
    .orderBy(customersTable.name);
  res.json(ListCustomersResponse.parse(rows));
});

router.post("/customers", requirePermission("customers"), async (req, res): Promise<void> => {
  const parsed = CreateCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [customer] = await db.insert(customersTable).values({ ...parsed.data, workshopId: workshopIdOf(req) }).returning();
  if (!customer) {
    res.status(500).json({ error: "Customer could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "customer",
    entityId: customer.id,
    description: `A adăugat clientul ${customer.name}`,
  });
  res.status(201).json(CreateCustomerResponse.parse({ ...customer, vehicleCount: 0 }));
});

router.patch("/customers/:id", requirePermission("customers"), async (req, res): Promise<void> => {
  const params = UpdateCustomerParams.safeParse(req.params);
  const body = UpdateCustomerBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  const [customer] = await db
    .update(customersTable)
    .set({ name: body.data.name, phone: body.data.phone, email: body.data.email ?? null })
    .where(and(eq(customersTable.id, params.data.id), eq(customersTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  const [{ vehicleCount }] = await db
    .select({ vehicleCount: sql<number>`count(*)::int` })
    .from(vehiclesTable)
    .where(eq(vehiclesTable.customerId, customer.id));
  await logActivity(req, {
    action: "updated",
    entityType: "customer",
    entityId: customer.id,
    description: `A actualizat datele clientului ${customer.name}`,
  });
  res.json(UpdateCustomerResponse.parse({ ...customer, vehicleCount }));
});

// Vehicles, visits, estimates, invoices and appointments of the customer are
// removed with it (ON DELETE CASCADE in the schema).
router.delete("/customers/:id", requirePermission("customers"), async (req, res): Promise<void> => {
  const params = DeleteCustomerParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [customer] = await db
    .delete(customersTable)
    .where(and(eq(customersTable.id, params.data.id), eq(customersTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "customer",
    entityId: customer.id,
    description: `A șters clientul ${customer.name} (cu autovehiculele și istoricul lor)`,
  });
  res.sendStatus(204);
});

router.post("/customers/:id/share-link", requirePermission("customers"), async (req, res): Promise<void> => {
  const params = GetCustomerShareLinkParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, params.data.id), eq(customersTable.workshopId, workshopIdOf(req))));
  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  let token = customer.shareToken;
  if (!token) {
    token = randomUUID();
    await db.update(customersTable).set({ shareToken: token }).where(eq(customersTable.id, customer.id));
  }
  res.json(GetCustomerShareLinkResponse.parse({ token }));
});

router.get("/service-visits", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const rows = await visitsWithTechnicianQuery(workshopIdOf(req)).orderBy(
    desc(serviceVisitsTable.serviceDate),
    desc(serviceVisitsTable.id),
  );
  const data = await Promise.all(rows.map((visit) => withVisitItems(visit)));
  res.json(ListServiceVisitsResponse.parse(data));
});

router.post("/service-visits", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const parsed = CreateServiceVisitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const lineItems = parsed.data.items.map((item) => ({
    ...item,
    total: item.quantity * item.unitPrice,
  }));
  const total = lineItems.reduce((sum, item) => sum + item.total, 0);

  const wid = workshopIdOf(req);
  const foreign = await firstForeignReference(wid, [
    ["autovehiculul", vehiclesTable, parsed.data.vehicleId],
    ["tehnicianul", techniciansTable, parsed.data.technicianId],
  ]);
  if (foreign) {
    res.status(400).json(crossWorkshop(foreign));
    return;
  }

  // Tyres taken from the tyre stock: whole pieces only, summed per tyre.
  const tireNeeds = new Map<number, number>();
  for (const item of lineItems) {
    if (item.tireId == null) continue;
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      res.status(400).json({ error: "Anvelopele din stoc se pun pe fișă doar în bucăți întregi." });
      return;
    }
    tireNeeds.set(item.tireId, (tireNeeds.get(item.tireId) ?? 0) + item.quantity);
  }

  class StockError extends Error {}
  let visit: typeof serviceVisitsTable.$inferSelect | undefined;
  try {
    visit = await db.transaction(async (tx) => {
      for (const [tireId, needed] of tireNeeds) {
        // Atomic check-and-decrease: fails if another tyre of the same stock was
        // sold meanwhile or the tyre belongs to another workshop.
        const [left] = await tx
          .update(tiresTable)
          .set({ quantity: sql`${tiresTable.quantity} - ${needed}` })
          .where(and(eq(tiresTable.id, tireId), eq(tiresTable.workshopId, wid), sql`${tiresTable.quantity} >= ${needed}`))
          .returning({ id: tiresTable.id });
        if (!left) {
          const [tire] = await tx
            .select()
            .from(tiresTable)
            .where(and(eq(tiresTable.id, tireId), eq(tiresTable.workshopId, wid)));
          throw new StockError(
            tire
              ? `Stoc insuficient: ${tire.brand} ${tire.width}/${tire.profile} R${tire.rim} — mai sunt ${tire.quantity} buc., ai cerut ${needed}.`
              : "Anvelopa aleasă nu mai există în stoc.",
          );
        }
      }
      const [created] = await tx.insert(serviceVisitsTable).values({
        workshopId: wid,
        vehicleId: parsed.data.vehicleId,
        technicianId: parsed.data.technicianId ?? null,
        issue: parsed.data.issue,
        status: parsed.data.status,
        serviceDate: parsed.data.date,
        total: String(total),
        laborHours: String(parsed.data.laborHours ?? 0),
        checklist: defaultChecklist(),
      }).returning();
      if (!created) throw new Error("Service visit could not be created");
      await tx.insert(serviceVisitItemsTable).values(
        lineItems.map((item) => ({
          serviceVisitId: created.id,
          type: item.type,
          description: item.description,
          quantity: String(item.quantity),
          unitPrice: String(item.unitPrice),
          total: String(item.total),
          tireId: item.tireId ?? null,
        })),
      );
      return created;
    });
  } catch (err) {
    if (err instanceof StockError) {
      res.status(409).json({ error: err.message, code: "tire_stock" });
      return;
    }
    throw err;
  }
  if (!visit) {
    res.status(500).json({ error: "Service visit could not be created" });
    return;
  }

  const [row] = await visitsWithTechnicianQuery(wid, eq(serviceVisitsTable.id, visit.id));
  if (!row) {
    res.status(500).json({ error: "Service visit could not be loaded" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "serviceVisit",
    entityId: visit.id,
    description: `A adăugat o vizită de service pentru ${row.vehicleLabel} (${row.customerName})`,
  });
  res.status(201).json(CreateServiceVisitResponse.parse(await withVisitItems(row)));
});

router.patch("/service-visits/:id", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const params = UpdateServiceVisitParams.safeParse(req.params);
  const body = UpdateServiceVisitBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  const foreign = await firstForeignReference(wid, [["tehnicianul", techniciansTable, body.data.technicianId]]);
  if (foreign) {
    res.status(400).json(crossWorkshop(foreign));
    return;
  }

  // Read-modify-write inside one transaction with a row lock: two checklist
  // ticks sent close together would otherwise both read the old checklist and
  // the second save would silently undo the first.
  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(serviceVisitsTable)
      .where(and(eq(serviceVisitsTable.id, params.data.id), eq(serviceVisitsTable.workshopId, wid)))
      .for("update");
    if (!existing) return undefined;

    const updates: Partial<typeof serviceVisitsTable.$inferInsert> = {};
    if (body.data.technicianId !== undefined) updates.technicianId = body.data.technicianId;
    if (body.data.status !== undefined) updates.status = body.data.status;
    if (body.data.laborHours !== undefined) updates.laborHours = String(body.data.laborHours);
    if (body.data.checklist !== undefined) {
      const current = existing.checklist && existing.checklist.length ? existing.checklist : defaultChecklist();
      const byKey = new Map(current.map((item) => [item.key, item.checked]));
      for (const change of body.data.checklist) byKey.set(change.key, change.checked);
      updates.checklist = Array.from(byKey.entries()).map(([key, checked]) => ({ key, checked }));
    }
    if (Object.keys(updates).length === 0) return existing;

    const [row] = await tx
      .update(serviceVisitsTable)
      .set(updates)
      .where(and(eq(serviceVisitsTable.id, params.data.id), eq(serviceVisitsTable.workshopId, wid)))
      .returning();
    return row;
  });
  if (!updated) {
    res.status(404).json({ error: "Service visit not found" });
    return;
  }

  await logActivity(req, {
    action: "updated",
    entityType: "serviceVisit",
    entityId: updated.id,
    description: "A actualizat o vizită de service",
  });

  const [row] = await visitsWithTechnicianQuery(wid, eq(serviceVisitsTable.id, updated.id));
  if (!row) {
    res.status(500).json({ error: "Service visit could not be loaded" });
    return;
  }
  res.json(UpdateServiceVisitResponse.parse(await withVisitItems(row)));
});

async function visitInWorkshop(visitId: number, workshopId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: serviceVisitsTable.id })
    .from(serviceVisitsTable)
    .where(and(eq(serviceVisitsTable.id, visitId), eq(serviceVisitsTable.workshopId, workshopId)));
  return !!row;
}

router.get("/service-visits/:id/photos", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const params = ListServiceVisitPhotosParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!(await visitInWorkshop(params.data.id, workshopIdOf(req)))) {
    res.status(404).json({ error: "Service visit not found" });
    return;
  }
  const rows = await db
    .select()
    .from(serviceVisitPhotosTable)
    .where(eq(serviceVisitPhotosTable.serviceVisitId, params.data.id))
    .orderBy(desc(serviceVisitPhotosTable.createdAt));
  res.json(ListServiceVisitPhotosResponse.parse(rows));
});

router.post("/service-visits/:id/photos", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const params = AddServiceVisitPhotoParams.safeParse(req.params);
  const body = AddServiceVisitPhotoBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!(await visitInWorkshop(params.data.id, workshopIdOf(req)))) {
    res.status(404).json({ error: "Service visit not found" });
    return;
  }
  const [photo] = await db
    .insert(serviceVisitPhotosTable)
    .values({
      serviceVisitId: params.data.id,
      dataUrl: body.data.dataUrl,
      caption: body.data.caption ?? null,
    })
    .returning();
  if (!photo) {
    res.status(500).json({ error: "Photo could not be saved" });
    return;
  }
  res.status(201).json(AddServiceVisitPhotoResponse.parse(photo));
});

router.delete("/service-visit-photos/:photoId", requirePermission("serviceVisits"), async (req, res): Promise<void> => {
  const params = RemoveServiceVisitPhotoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(serviceVisitPhotosTable)
    .where(
      and(
        eq(serviceVisitPhotosTable.id, params.data.photoId),
        inArray(
          serviceVisitPhotosTable.serviceVisitId,
          db.select({ id: serviceVisitsTable.id }).from(serviceVisitsTable).where(eq(serviceVisitsTable.workshopId, workshopIdOf(req))),
        ),
      ),
    )
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }
  res.sendStatus(204);
});

// ---- Photos on the vehicle page: own photos + photos from the vehicle's visits ----
async function vehicleInWorkshop(vehicleId: number, workshopId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: vehiclesTable.id })
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, vehicleId), eq(vehiclesTable.workshopId, workshopId)));
  return !!row;
}

router.get("/vehicles/:id/photos", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = ListVehiclePhotosParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  if (!(await vehicleInWorkshop(params.data.id, wid))) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  const own = await db
    .select()
    .from(vehiclePhotosTable)
    .where(and(eq(vehiclePhotosTable.vehicleId, params.data.id), eq(vehiclePhotosTable.workshopId, wid)));
  const fromVisits = await db
    .select({
      id: serviceVisitPhotosTable.id,
      visitId: serviceVisitsTable.id,
      visitIssue: serviceVisitsTable.issue,
      dataUrl: serviceVisitPhotosTable.dataUrl,
      caption: serviceVisitPhotosTable.caption,
      createdAt: serviceVisitPhotosTable.createdAt,
    })
    .from(serviceVisitPhotosTable)
    .innerJoin(serviceVisitsTable, eq(serviceVisitPhotosTable.serviceVisitId, serviceVisitsTable.id))
    .where(and(eq(serviceVisitsTable.vehicleId, params.data.id), eq(serviceVisitsTable.workshopId, wid)));
  const photos = [
    ...own.map((p) => ({ id: p.id, source: "vehicle" as const, visitId: null, visitIssue: null, dataUrl: p.dataUrl, caption: p.caption, createdAt: p.createdAt })),
    ...fromVisits.map((p) => ({ ...p, source: "visit" as const })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(ListVehiclePhotosResponse.parse(photos));
});

router.post("/vehicles/:id/photos", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = AddVehiclePhotoParams.safeParse(req.params);
  const body = AddVehiclePhotoBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  if (!body.data.dataUrl.startsWith("data:image/")) {
    res.status(400).json({ error: "Fișierul trimis nu este o imagine." });
    return;
  }
  const wid = workshopIdOf(req);
  if (!(await vehicleInWorkshop(params.data.id, wid))) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  const [photo] = await db
    .insert(vehiclePhotosTable)
    .values({ workshopId: wid, vehicleId: params.data.id, dataUrl: body.data.dataUrl, caption: body.data.caption ?? null })
    .returning();
  if (!photo) {
    res.status(500).json({ error: "Photo could not be saved" });
    return;
  }
  res.status(201).json(
    AddVehiclePhotoResponse.parse({ id: photo.id, source: "vehicle", visitId: null, visitIssue: null, dataUrl: photo.dataUrl, caption: photo.caption, createdAt: photo.createdAt }),
  );
});

router.delete("/vehicle-photos/:photoId", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = RemoveVehiclePhotoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(vehiclePhotosTable)
    .where(and(eq(vehiclePhotosTable.id, params.data.photoId), eq(vehiclePhotosTable.workshopId, workshopIdOf(req))))
    .returning({ id: vehiclePhotosTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
