import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateAppointmentBody,
  CreateAppointmentResponse,
  DeleteAppointmentParams,
  ListAppointmentsResponse,
  UpdateAppointmentBody,
  UpdateAppointmentParams,
  UpdateAppointmentResponse,
} from "@workspace/api-zod";
import { appointmentsTable, customersTable, db, techniciansTable, vehiclesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { firstForeignReference, workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use("/appointments", requirePermission("appointments"));

const appointmentSelect = {
  id: appointmentsTable.id,
  customerId: appointmentsTable.customerId,
  customerName: customersTable.name,
  vehicleId: appointmentsTable.vehicleId,
  vehicleLabel: sql<
    string | null
  >`case when ${vehiclesTable.id} is null then null else ${vehiclesTable.make} || ' ' || ${vehiclesTable.model} end`,
  technicianId: appointmentsTable.technicianId,
  technicianName: techniciansTable.name,
  scheduledAt: appointmentsTable.scheduledAt,
  reason: appointmentsTable.reason,
  status: appointmentsTable.status,
  notes: appointmentsTable.notes,
};

function appointmentsQuery(workshopId: number, ...conditions: (SQL | undefined)[]) {
  return db
    .select(appointmentSelect)
    .from(appointmentsTable)
    .innerJoin(customersTable, eq(appointmentsTable.customerId, customersTable.id))
    .leftJoin(vehiclesTable, eq(appointmentsTable.vehicleId, vehiclesTable.id))
    .leftJoin(techniciansTable, eq(appointmentsTable.technicianId, techniciansTable.id))
    .where(and(eq(appointmentsTable.workshopId, workshopId), ...conditions));
}

async function checkReferences(
  workshopId: number,
  data: { customerId?: number | null; vehicleId?: number | null; technicianId?: number | null },
): Promise<string | null> {
  const foreign = await firstForeignReference(workshopId, [
    ["clientul", customersTable, data.customerId],
    ["autovehiculul", vehiclesTable, data.vehicleId],
    ["tehnicianul", techniciansTable, data.technicianId],
  ]);
  return foreign ? `Referință invalidă: ${foreign} nu aparține atelierului tău.` : null;
}

router.get("/appointments", async (req, res): Promise<void> => {
  const rows = await appointmentsQuery(workshopIdOf(req)).orderBy(desc(appointmentsTable.scheduledAt));
  res.json(ListAppointmentsResponse.parse(rows));
});

router.post("/appointments", async (req, res): Promise<void> => {
  const parsed = CreateAppointmentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  const invalid = await checkReferences(wid, parsed.data);
  if (invalid) {
    res.status(400).json({ error: invalid });
    return;
  }
  const [appointment] = await db
    .insert(appointmentsTable)
    .values({
      workshopId: wid,
      customerId: parsed.data.customerId,
      vehicleId: parsed.data.vehicleId ?? null,
      technicianId: parsed.data.technicianId ?? null,
      scheduledAt: parsed.data.scheduledAt,
      reason: parsed.data.reason,
      status: parsed.data.status ?? "scheduled",
      notes: parsed.data.notes ?? null,
    })
    .returning();
  if (!appointment) {
    res.status(500).json({ error: "Appointment could not be created" });
    return;
  }

  const [row] = await appointmentsQuery(wid, eq(appointmentsTable.id, appointment.id));
  await logActivity(req, {
    action: "created",
    entityType: "appointment",
    entityId: appointment.id,
    description: `A creat o programare pentru ${row?.customerName ?? ""}`,
  });
  res.status(201).json(CreateAppointmentResponse.parse(row));
});

router.patch("/appointments/:id", async (req, res): Promise<void> => {
  const params = UpdateAppointmentParams.safeParse(req.params);
  const body = UpdateAppointmentBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  const invalid = await checkReferences(wid, body.data);
  if (invalid) {
    res.status(400).json({ error: invalid });
    return;
  }
  const [updated] = await db
    .update(appointmentsTable)
    .set(body.data)
    .where(and(eq(appointmentsTable.id, params.data.id), eq(appointmentsTable.workshopId, wid)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Appointment not found" });
    return;
  }

  const [row] = await appointmentsQuery(wid, eq(appointmentsTable.id, updated.id));
  await logActivity(req, {
    action: "updated",
    entityType: "appointment",
    entityId: updated.id,
    description: `A actualizat programarea lui ${row?.customerName ?? ""} (status: ${updated.status})`,
  });
  res.json(UpdateAppointmentResponse.parse(row));
});

router.delete("/appointments/:id", async (req, res): Promise<void> => {
  const params = DeleteAppointmentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(appointmentsTable)
    .where(and(eq(appointmentsTable.id, params.data.id), eq(appointmentsTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Appointment not found" });
    return;
  }
  await logActivity(req, {
    action: "deleted",
    entityType: "appointment",
    entityId: deleted.id,
    description: "A șters o programare",
  });
  res.sendStatus(204);
});

export default router;
