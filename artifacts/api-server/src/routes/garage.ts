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
import { db, customersTable, serviceVisitsTable, vehiclesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);

const vehicleSelect = {
  id: vehiclesTable.id,
  customerId: vehiclesTable.customerId,
  customerName: customersTable.name,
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
};

const visitSelect = {
  id: serviceVisitsTable.id,
  vehicleId: serviceVisitsTable.vehicleId,
  vehicleLabel: sql<string>`${vehiclesTable.make} || ' ' || ${vehiclesTable.model}`,
  customerName: customersTable.name,
  issue: serviceVisitsTable.issue,
  status: serviceVisitsTable.status,
  date: serviceVisitsTable.serviceDate,
  total: serviceVisitsTable.total,
};

router.get("/dashboard", async (req, res): Promise<void> => {
  const vehicles = await db.select().from(vehiclesTable);
  const visits = await db
    .select(visitSelect)
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .orderBy(desc(serviceVisitsTable.serviceDate))
    .limit(5);

  const data = {
    totalVehicles: vehicles.length,
    inService: vehicles.filter((vehicle) => vehicle.status === "in_service").length,
    readyForPickup: vehicles.filter((vehicle) => vehicle.status === "ready").length,
    openIssues: vehicles.filter((vehicle) => vehicle.issue != null && vehicle.issue !== "").length,
    monthlyRevenue: visits.reduce((total, visit) => total + asMoney(visit.total), 0),
    recentVisits: visits.map((visit) => ({ ...visit, total: asMoney(visit.total) })),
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

  const rows = await db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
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

  const [row] = await db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(vehiclesTable.id, vehicle.id));
  const data = { ...row, estimatedCost: asMoney(row?.estimatedCost), lastVisit: null };
  res.status(201).json(CreateVehicleResponse.parse(data));
});

router.get("/vehicles/:id", async (req, res): Promise<void> => {
  const params = GetVehicleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [vehicle] = await db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(vehiclesTable.id, params.data.id));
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

  const [vehicle] = await db
    .select(vehicleSelect)
    .from(vehiclesTable)
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(vehiclesTable.id, updated.id));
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
  const rows = await db
    .select(visitSelect)
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .orderBy(desc(serviceVisitsTable.serviceDate), desc(serviceVisitsTable.id));
  res.json(ListServiceVisitsResponse.parse(rows.map((visit) => ({ ...visit, total: asMoney(visit.total) }))));
});

router.post("/service-visits", async (req, res): Promise<void> => {
  const parsed = CreateServiceVisitBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [visit] = await db.insert(serviceVisitsTable).values({
    ...parsed.data,
    total: String(parsed.data.total),
    serviceDate: parsed.data.date,
  }).returning();
  if (!visit) {
    res.status(500).json({ error: "Service visit could not be created" });
    return;
  }
  const [row] = await db
    .select(visitSelect)
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(serviceVisitsTable.id, visit.id));
  res.status(201).json(CreateServiceVisitResponse.parse({ ...row, total: asMoney(row?.total) }));
});

export default router;