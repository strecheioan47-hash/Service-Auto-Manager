import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateCustomerBody,
  CreateCustomerResponse,
  CreateServiceVisitBody,
  CreateServiceVisitResponse,
  CreateVehicleBody,
  CreateVehicleResponse,
  DeleteVehicleParams,
  GetDashboardResponse,
  GetVehicleParams,
  GetVehicleResponse,
  ListCustomersResponse,
  ListServiceVisitsResponse,
  ListVehiclesQueryParams,
  ListVehiclesResponse,
  UpdateVehicleBody,
  UpdateVehicleParams,
  UpdateVehicleResponse,
} from "@workspace/api-zod";
import {
  appointmentsTable,
  customersTable,
  db,
  serviceVisitItemsTable,
  serviceVisitsTable,
  techniciansTable,
  vehiclesTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";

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
};

function vehiclesWithTechnicianQuery() {
  return db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .leftJoin(techniciansTable, eq(vehiclesTable.technicianId, techniciansTable.id));
}

function visitsWithTechnicianQuery() {
  return db
    .select(visitSelect)
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .leftJoin(techniciansTable, eq(serviceVisitsTable.technicianId, techniciansTable.id));
}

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

async function withVisitItems<T extends { id: number; total: string | number }>(visit: T) {
  return { ...visit, total: asMoney(visit.total), items: await getServiceVisitItems(visit.id) };
}

router.get("/dashboard", async (req, res): Promise<void> => {
  const vehicles = await vehiclesWithTechnicianQuery();
  const rawVisits = await visitsWithTechnicianQuery()
    .orderBy(desc(serviceVisitsTable.serviceDate))
    .limit(5);
  const recentVisits = await Promise.all(rawVisits.map((visit) => withVisitItems(visit)));

  const now = Date.now();
  const in30Days = now + 30 * DAY_MS;
  const upcomingServices = vehicles
    .map((vehicle) => {
      const dateDue = vehicle.nextServiceDate ? new Date(vehicle.nextServiceDate).getTime() <= in30Days : false;
      const mileageDue =
        vehicle.nextServiceMileage != null && vehicle.nextServiceMileage - vehicle.mileage <= 1000;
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
    .from(customersTable);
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
    .where(and(sql`${appointmentsTable.scheduledAt} >= ${todayStart.toISOString()}`, sql`${appointmentsTable.scheduledAt} <= ${todayEnd.toISOString()}`))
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

router.get("/vehicles", async (req, res): Promise<void> => {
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

  const rows = await vehiclesWithTechnicianQuery()
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(vehiclesTable.id));

  const data = rows.map((vehicle) => ({
    ...vehicle,
    estimatedCost: asMoney(vehicle.estimatedCost),
    lastVisit: null,
  }));
  res.json(ListVehiclesResponse.parse(data));
});

router.post("/vehicles", async (req, res): Promise<void> => {
  const parsed = CreateVehicleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [vehicle] = await db.insert(vehiclesTable).values({
    ...parsed.data,
    estimatedCost: String(parsed.data.estimatedCost),
  }).returning();
  if (!vehicle) {
    res.status(500).json({ error: "Vehicle could not be created" });
    return;
  }

  const [row] = await vehiclesWithTechnicianQuery().where(eq(vehiclesTable.id, vehicle.id));
  const data = { ...row, estimatedCost: asMoney(row?.estimatedCost), lastVisit: null };
  res.status(201).json(CreateVehicleResponse.parse(data));
});

router.get("/vehicles/:id", async (req, res): Promise<void> => {
  const params = GetVehicleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [vehicle] = await vehiclesWithTechnicianQuery().where(eq(vehiclesTable.id, params.data.id));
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

router.patch("/vehicles/:id", async (req, res): Promise<void> => {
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

  const { estimatedCost, ...vehicleUpdate } = body.data;
  const [updated] = await db
    .update(vehiclesTable)
    .set({
      ...vehicleUpdate,
      ...(estimatedCost !== undefined
        ? { estimatedCost: String(estimatedCost) }
        : {}),
    })
    .where(eq(vehiclesTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }

  const [vehicle] = await vehiclesWithTechnicianQuery().where(eq(vehiclesTable.id, updated.id));
  const data = { ...vehicle, estimatedCost: asMoney(vehicle?.estimatedCost), lastVisit: null };
  res.json(UpdateVehicleResponse.parse(data));
});

router.delete("/vehicles/:id", async (req, res): Promise<void> => {
  const params = DeleteVehicleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(vehiclesTable)
    .where(eq(vehiclesTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/customers", async (_req, res): Promise<void> => {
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
    .groupBy(customersTable.id)
    .orderBy(customersTable.name);
  res.json(ListCustomersResponse.parse(rows));
});

router.post("/customers", async (req, res): Promise<void> => {
  const parsed = CreateCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [customer] = await db.insert(customersTable).values(parsed.data).returning();
  if (!customer) {
    res.status(500).json({ error: "Customer could not be created" });
    return;
  }
  res.status(201).json(CreateCustomerResponse.parse({ ...customer, vehicleCount: 0 }));
});

router.get("/service-visits", async (_req, res): Promise<void> => {
  const rows = await visitsWithTechnicianQuery().orderBy(
    desc(serviceVisitsTable.serviceDate),
    desc(serviceVisitsTable.id),
  );
  const data = await Promise.all(rows.map((visit) => withVisitItems(visit)));
  res.json(ListServiceVisitsResponse.parse(data));
});

router.post("/service-visits", async (req, res): Promise<void> => {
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

  const [visit] = await db.insert(serviceVisitsTable).values({
    vehicleId: parsed.data.vehicleId,
    technicianId: parsed.data.technicianId ?? null,
    issue: parsed.data.issue,
    status: parsed.data.status,
    serviceDate: parsed.data.date,
    total: String(total),
  }).returning();
  if (!visit) {
    res.status(500).json({ error: "Service visit could not be created" });
    return;
  }

  await db.insert(serviceVisitItemsTable).values(
    lineItems.map((item) => ({
      serviceVisitId: visit.id,
      type: item.type,
      description: item.description,
      quantity: String(item.quantity),
      unitPrice: String(item.unitPrice),
      total: String(item.total),
    })),
  );

  const [row] = await visitsWithTechnicianQuery().where(eq(serviceVisitsTable.id, visit.id));
  if (!row) {
    res.status(500).json({ error: "Service visit could not be loaded" });
    return;
  }
  res.status(201).json(CreateServiceVisitResponse.parse(await withVisitItems(row)));
});

export default router;
