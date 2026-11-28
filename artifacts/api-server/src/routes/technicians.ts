import { and, eq, sql, type SQL } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateBayBody,
  CreateBayResponse,
  CreateTechnicianBody,
  CreateTechnicianResponse,
  DeleteBayParams,
  DeleteTechnicianParams,
  ListBaysResponse,
  ListTechniciansResponse,
  UpdateTechnicianBody,
  UpdateTechnicianParams,
  UpdateTechnicianResponse,
} from "@workspace/api-zod";
import { baysTable, db, techniciansTable, vehiclesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { firstForeignReference, workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use("/technicians", requirePermission("technicians"));
router.use("/bays", requirePermission("technicians"));

const technicianSelect = {
  id: techniciansTable.id,
  name: techniciansTable.name,
  phone: techniciansTable.phone,
  specialization: techniciansTable.specialization,
  active: techniciansTable.active,
  bayId: techniciansTable.bayId,
  bayName: baysTable.name,
  activeVehicleCount: sql<number>`count(${vehiclesTable.id})::int`,
};

function techniciansWithLoadQuery(workshopId: number, ...conditions: (SQL | undefined)[]) {
  return db
    .select(technicianSelect)
    .from(techniciansTable)
    .leftJoin(baysTable, eq(techniciansTable.bayId, baysTable.id))
    .leftJoin(
      vehiclesTable,
      sql`${vehiclesTable.technicianId} = ${techniciansTable.id} and ${vehiclesTable.status} not in ('ready', 'completed')`,
    )
    .where(and(eq(techniciansTable.workshopId, workshopId), ...conditions))
    .groupBy(techniciansTable.id, baysTable.name);
}

const invalidBay = { error: "Referință invalidă: puntea nu aparține atelierului tău." };

router.get("/bays", async (req, res): Promise<void> => {
  const rows = await db.select().from(baysTable).where(eq(baysTable.workshopId, workshopIdOf(req))).orderBy(baysTable.name);
  res.json(ListBaysResponse.parse(rows));
});

router.post("/bays", async (req, res): Promise<void> => {
  const parsed = CreateBayBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [bay] = await db.insert(baysTable).values({ ...parsed.data, workshopId: workshopIdOf(req) }).returning();
  if (!bay) {
    res.status(500).json({ error: "Bay could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "bay",
    entityId: bay.id,
    description: `A adăugat puntea ${bay.name}`,
  });
  res.status(201).json(CreateBayResponse.parse(bay));
});

router.delete("/bays/:id", async (req, res): Promise<void> => {
  const params = DeleteBayParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(baysTable)
    .where(and(eq(baysTable.id, params.data.id), eq(baysTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Bay not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "bay",
    entityId: deleted.id,
    description: `A șters puntea ${deleted.name}`,
  });
  res.sendStatus(204);
});

router.get("/technicians", async (req, res): Promise<void> => {
  const rows = await techniciansWithLoadQuery(workshopIdOf(req)).orderBy(techniciansTable.name);
  res.json(ListTechniciansResponse.parse(rows));
});

router.post("/technicians", async (req, res): Promise<void> => {
  const parsed = CreateTechnicianBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  if (await firstForeignReference(wid, [["puntea", baysTable, parsed.data.bayId]])) {
    res.status(400).json(invalidBay);
    return;
  }
  const [technician] = await db.insert(techniciansTable).values({ ...parsed.data, workshopId: wid }).returning();
  if (!technician) {
    res.status(500).json({ error: "Technician could not be created" });
    return;
  }
  await logActivity(req, {
    action: "created",
    entityType: "technician",
    entityId: technician.id,
    description: `A adăugat tehnicianul ${technician.name}`,
  });
  const [row] = await techniciansWithLoadQuery(wid, eq(techniciansTable.id, technician.id));
  res.status(201).json(CreateTechnicianResponse.parse(row));
});

router.patch("/technicians/:id", async (req, res): Promise<void> => {
  const params = UpdateTechnicianParams.safeParse(req.params);
  const body = UpdateTechnicianBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  if (await firstForeignReference(wid, [["puntea", baysTable, body.data.bayId]])) {
    res.status(400).json(invalidBay);
    return;
  }
  const [updated] = await db
    .update(techniciansTable)
    .set(body.data)
    .where(and(eq(techniciansTable.id, params.data.id), eq(techniciansTable.workshopId, wid)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Technician not found" });
    return;
  }

  await logActivity(req, {
    action: "updated",
    entityType: "technician",
    entityId: updated.id,
    description: `A actualizat datele tehnicianului ${updated.name}`,
  });

  const [row] = await techniciansWithLoadQuery(wid, eq(techniciansTable.id, updated.id));
  res.json(UpdateTechnicianResponse.parse(row));
});

router.delete("/technicians/:id", async (req, res): Promise<void> => {
  const params = DeleteTechnicianParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(techniciansTable)
    .where(and(eq(techniciansTable.id, params.data.id), eq(techniciansTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Technician not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "technician",
    entityId: deleted.id,
    description: `A șters tehnicianul ${deleted.name}`,
  });
  res.sendStatus(204);
});

export default router;
