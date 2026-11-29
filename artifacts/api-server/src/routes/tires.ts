import { and, asc, desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  AddVehicleTireRecordBody,
  AddVehicleTireRecordParams,
  AddVehicleTireRecordResponse,
  CreateTireBody,
  CreateTireResponse,
  CreateTireServiceBody,
  CreateTireServiceResponse,
  DeleteTireParams,
  DeleteTireServiceParams,
  DeleteVehicleTireRecordParams,
  ListLatestTireRecordsResponse,
  ListTireServicesResponse,
  ListTiresResponse,
  ListVehicleTireRecordsParams,
  ListVehicleTireRecordsResponse,
  UpdateTireBody,
  UpdateTireParams,
  UpdateTireResponse,
  UpdateTireServiceBody,
  UpdateTireServiceParams,
  UpdateTireServiceResponse,
} from "@workspace/api-zod";
import {
  customersTable,
  db,
  tireServicesTable,
  tiresTable,
  vehiclesTable,
  vehicleTireRecordsTable,
  workshopSettingsTable,
  type Tire,
  type TireService,
  type TireWheel,
  type VehicleTireRecord,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use(["/tires", "/tire-services", "/tire-records"], requirePermission("inventory"));

const num = (v: string | number | null | undefined) => (v == null ? null : Number(v));
const trimOrNull = (v: string | null | undefined) => {
  const s = v?.trim();
  return s ? s : null;
};

export const tireSize = (t: Pick<Tire, "width" | "profile" | "rim" | "loadSpeed">) =>
  `${t.width}/${t.profile} R${t.rim}${t.loadSpeed ? ` ${t.loadSpeed}` : ""}`;

function serializeTire(t: Tire) {
  return { ...t, treadMm: num(t.treadMm), unitPrice: Number(t.unitPrice) };
}

function serializeService(s: TireService) {
  return { ...s, price: Number(s.price) };
}

function serializeRecord(r: VehicleTireRecord) {
  return {
    id: r.id,
    vehicleId: r.vehicleId,
    date: r.recordDate,
    mileage: r.mileage,
    kind: r.kind,
    season: r.season,
    note: r.note,
    wheels: r.wheels ?? [],
  };
}

// ---------------------------------------------------------------- stock

router.get("/tires", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(tiresTable)
    .where(eq(tiresTable.workshopId, workshopIdOf(req)))
    .orderBy(asc(tiresTable.rim), asc(tiresTable.width), asc(tiresTable.profile), asc(tiresTable.brand));
  res.json(ListTiresResponse.parse(rows.map(serializeTire)));
});

function tireValues(data: ReturnType<typeof CreateTireBody.parse>) {
  return {
    width: data.width,
    profile: data.profile,
    rim: data.rim,
    loadSpeed: trimOrNull(data.loadSpeed)?.toUpperCase() ?? null,
    brand: data.brand.trim(),
    model: trimOrNull(data.model),
    season: data.season,
    condition: data.condition,
    dot: trimOrNull(data.dot),
    treadMm: data.treadMm == null ? null : String(data.treadMm),
    quantity: data.quantity,
    reorderThreshold: data.reorderThreshold,
    unitPrice: String(data.unitPrice),
  };
}

router.post("/tires", async (req, res): Promise<void> => {
  const parsed = CreateTireBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [tire] = await db
    .insert(tiresTable)
    .values({ ...tireValues(parsed.data), workshopId: workshopIdOf(req) })
    .returning();
  if (!tire) {
    res.status(500).json({ error: "Tire could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "tire",
    entityId: tire.id,
    description: `A adăugat în stoc anvelope ${tire.brand} ${tireSize(tire)} (${tire.quantity} buc.)`,
  });
  res.status(201).json(CreateTireResponse.parse(serializeTire(tire)));
});

router.patch("/tires/:id", async (req, res): Promise<void> => {
  const params = UpdateTireParams.safeParse(req.params);
  const body = UpdateTireBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  const [tire] = await db
    .update(tiresTable)
    .set(tireValues(body.data))
    .where(and(eq(tiresTable.id, params.data.id), eq(tiresTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!tire) {
    res.status(404).json({ error: "Tire not found" });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "tire",
    entityId: tire.id,
    description: `A actualizat anvelopele ${tire.brand} ${tireSize(tire)} din stoc`,
  });
  res.json(UpdateTireResponse.parse(serializeTire(tire)));
});

router.delete("/tires/:id", async (req, res): Promise<void> => {
  const params = DeleteTireParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [tire] = await db
    .delete(tiresTable)
    .where(and(eq(tiresTable.id, params.data.id), eq(tiresTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!tire) {
    res.status(404).json({ error: "Tire not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "tire",
    entityId: tire.id,
    description: `A șters din stoc anvelopele ${tire.brand} ${tireSize(tire)}`,
  });
  res.sendStatus(204);
});

// ---------------------------------------------------------------- tyre-shop price list

const DEFAULT_SERVICES: Record<string, string[]> = {
  ro: [
    "Montaj + echilibrare (set 4 roți)",
    "Schimb sezonier roți complete (set 4)",
    "Montaj / demontaj anvelopă (buc.)",
    "Echilibrare roată (buc.)",
    "Reparație pană",
    "Valvă nouă (buc.)",
  ],
  en: [
    "Fitting + balancing (set of 4)",
    "Seasonal swap of complete wheels (set of 4)",
    "Tyre fitting / removal (each)",
    "Wheel balancing (each)",
    "Puncture repair",
    "New valve (each)",
  ],
  it: [
    "Montaggio + equilibratura (treno 4 gomme)",
    "Cambio stagionale ruote complete (treno 4)",
    "Montaggio / smontaggio pneumatico (cad.)",
    "Equilibratura ruota (cad.)",
    "Riparazione foratura",
    "Valvola nuova (cad.)",
  ],
};
const DEFAULT_PRICES: Record<string, number[]> = {
  RON: [160, 80, 20, 15, 40, 5],
  EUR: [40, 20, 6, 5, 12, 2],
  GBP: [40, 20, 6, 5, 12, 2],
};

/** Creates the default price list once per workshop, in its language and currency. */
async function ensureDefaultServices(workshopId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const [ws] = await tx
      .select()
      .from(workshopSettingsTable)
      .where(eq(workshopSettingsTable.id, workshopId))
      .for("update");
    if (!ws || ws.tireServicesSeeded) return;
    const names = DEFAULT_SERVICES[ws.locale] ?? DEFAULT_SERVICES.ro!;
    const prices = DEFAULT_PRICES[ws.currency] ?? DEFAULT_PRICES.EUR!;
    await tx.insert(tireServicesTable).values(
      names.map((name, i) => ({ workshopId, name, price: String(prices[i] ?? 0), sortOrder: i + 1 })),
    );
    await tx
      .update(workshopSettingsTable)
      .set({ tireServicesSeeded: true })
      .where(eq(workshopSettingsTable.id, workshopId));
  });
}

router.get("/tire-services", async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  await ensureDefaultServices(wid);
  const rows = await db
    .select()
    .from(tireServicesTable)
    .where(eq(tireServicesTable.workshopId, wid))
    .orderBy(asc(tireServicesTable.sortOrder), asc(tireServicesTable.id));
  res.json(ListTireServicesResponse.parse(rows.map(serializeService)));
});

router.post("/tire-services", async (req, res): Promise<void> => {
  const parsed = CreateTireServiceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  const [{ next } = { next: 1 }] = await db
    .select({ next: sql<number>`coalesce(max(${tireServicesTable.sortOrder}), 0) + 1` })
    .from(tireServicesTable)
    .where(eq(tireServicesTable.workshopId, wid));
  const [row] = await db
    .insert(tireServicesTable)
    .values({ workshopId: wid, name: parsed.data.name.trim(), price: String(parsed.data.price), sortOrder: Number(next) })
    .returning();
  if (!row) {
    res.status(500).json({ error: "Service could not be created" });
    return;
  }
  res.status(201).json(CreateTireServiceResponse.parse(serializeService(row)));
});

router.patch("/tire-services/:id", async (req, res): Promise<void> => {
  const params = UpdateTireServiceParams.safeParse(req.params);
  const body = UpdateTireServiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  const [row] = await db
    .update(tireServicesTable)
    .set({ name: body.data.name.trim(), price: String(body.data.price) })
    .where(and(eq(tireServicesTable.id, params.data.id), eq(tireServicesTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Service not found" });
    return;
  }
  res.json(UpdateTireServiceResponse.parse(serializeService(row)));
});

router.delete("/tire-services/:id", async (req, res): Promise<void> => {
  const params = DeleteTireServiceParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await db
    .delete(tireServicesTable)
    .where(and(eq(tireServicesTable.id, params.data.id), eq(tireServicesTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Service not found" });
    return;
  }
  res.sendStatus(204);
});

// ---------------------------------------------------------------- tyre sheets

router.get("/tire-records/latest", async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  const rows = await db
    .selectDistinctOn([vehicleTireRecordsTable.vehicleId], {
      record: vehicleTireRecordsTable,
      make: vehiclesTable.make,
      model: vehiclesTable.model,
      plate: vehiclesTable.plate,
      customerName: customersTable.name,
    })
    .from(vehicleTireRecordsTable)
    .innerJoin(vehiclesTable, eq(vehicleTireRecordsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(vehicleTireRecordsTable.workshopId, wid))
    .orderBy(vehicleTireRecordsTable.vehicleId, desc(vehicleTireRecordsTable.recordDate), desc(vehicleTireRecordsTable.id));
  res.json(
    ListLatestTireRecordsResponse.parse(
      rows.map((r) => ({
        vehicleId: r.record.vehicleId,
        vehicleLabel: `${r.make} ${r.model}`,
        plate: r.plate,
        customerName: r.customerName,
        record: serializeRecord(r.record),
      })),
    ),
  );
});

async function vehicleOf(vehicleId: number, workshopId: number) {
  const [v] = await db
    .select({ id: vehiclesTable.id, make: vehiclesTable.make, model: vehiclesTable.model, plate: vehiclesTable.plate })
    .from(vehiclesTable)
    .where(and(eq(vehiclesTable.id, vehicleId), eq(vehiclesTable.workshopId, workshopId)));
  return v;
}

router.get("/vehicles/:id/tire-records", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = ListVehicleTireRecordsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  if (!(await vehicleOf(params.data.id, wid))) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  const rows = await db
    .select()
    .from(vehicleTireRecordsTable)
    .where(and(eq(vehicleTireRecordsTable.vehicleId, params.data.id), eq(vehicleTireRecordsTable.workshopId, wid)))
    .orderBy(desc(vehicleTireRecordsTable.recordDate), desc(vehicleTireRecordsTable.id));
  res.json(ListVehicleTireRecordsResponse.parse(rows.map(serializeRecord)));
});

router.post("/vehicles/:id/tire-records", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = AddVehicleTireRecordParams.safeParse(req.params);
  const body = AddVehicleTireRecordBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  const wid = workshopIdOf(req);
  const vehicle = await vehicleOf(params.data.id, wid);
  if (!vehicle) {
    res.status(404).json({ error: "Vehicle not found" });
    return;
  }
  const season = body.data.season && ["summer", "winter", "all_season"].includes(body.data.season) ? body.data.season : null;
  const wheels: TireWheel[] = body.data.wheels.map((w) => ({
    position: w.position,
    size: w.size.trim(),
    brand: trimOrNull(w.brand),
    dot: trimOrNull(w.dot),
    treadMm: w.treadMm ?? null,
    pressureBar: w.pressureBar ?? null,
  }));
  const [record] = await db
    .insert(vehicleTireRecordsTable)
    .values({
      workshopId: wid,
      vehicleId: vehicle.id,
      recordDate: body.data.date.slice(0, 10),
      mileage: body.data.mileage ?? null,
      kind: body.data.kind,
      season,
      note: trimOrNull(body.data.note),
      wheels,
    })
    .returning();
  if (!record) {
    res.status(500).json({ error: "Record could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "vehicleTireRecord",
    entityId: record.id,
    description:
      record.kind === "mounted"
        ? `A notat anvelopele montate pe ${vehicle.make} ${vehicle.model} (${vehicle.plate})`
        : `A verificat anvelopele la ${vehicle.make} ${vehicle.model} (${vehicle.plate})`,
  });
  res.status(201).json(AddVehicleTireRecordResponse.parse(serializeRecord(record)));
});

router.delete("/vehicle-tire-records/:recordId", requirePermission("vehicles"), async (req, res): Promise<void> => {
  const params = DeleteVehicleTireRecordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await db
    .delete(vehicleTireRecordsTable)
    .where(and(eq(vehicleTireRecordsTable.id, params.data.recordId), eq(vehicleTireRecordsTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
