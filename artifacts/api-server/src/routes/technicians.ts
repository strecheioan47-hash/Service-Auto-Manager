import { eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateTechnicianBody,
  CreateTechnicianResponse,
  DeleteTechnicianParams,
  ListTechniciansResponse,
  UpdateTechnicianBody,
  UpdateTechnicianParams,
  UpdateTechnicianResponse,
} from "@workspace/api-zod";
import { db, techniciansTable, vehiclesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

const technicianSelect = {
  id: techniciansTable.id,
  name: techniciansTable.name,
  phone: techniciansTable.phone,
  specialization: techniciansTable.specialization,
  active: techniciansTable.active,
  activeVehicleCount: sql<number>`count(${vehiclesTable.id})::int`,
};

function techniciansWithLoadQuery() {
  return db
    .select(technicianSelect)
    .from(techniciansTable)
    .leftJoin(
      vehiclesTable,
      sql`${vehiclesTable.technicianId} = ${techniciansTable.id} and ${vehiclesTable.status} not in ('ready', 'completed')`,
    )
    .groupBy(techniciansTable.id);
}

router.get("/technicians", async (_req, res): Promise<void> => {
  const rows = await techniciansWithLoadQuery().orderBy(techniciansTable.name);
  res.json(ListTechniciansResponse.parse(rows));
});

router.post("/technicians", async (req, res): Promise<void> => {
  const parsed = CreateTechnicianBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [technician] = await db.insert(techniciansTable).values(parsed.data).returning();
  if (!technician) {
    res.status(500).json({ error: "Technician could not be created" });
    return;
  }
  res.status(201).json(CreateTechnicianResponse.parse({ ...technician, activeVehicleCount: 0 }));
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

  const [updated] = await db
    .update(techniciansTable)
    .set(body.data)
    .where(eq(techniciansTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Technician not found" });
    return;
  }

  const [row] = await techniciansWithLoadQuery().where(eq(techniciansTable.id, updated.id));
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
    .where(eq(techniciansTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Technician not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
