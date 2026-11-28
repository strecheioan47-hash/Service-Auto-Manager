import { desc, eq, sql } from "drizzle-orm";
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

function appointmentsQuery() {
  return db
    .select(appointmentSelect)
    .from(appointmentsTable)
    .innerJoin(customersTable, eq(appointmentsTable.customerId, customersTable.id))
    .leftJoin(vehiclesTable, eq(appointmentsTable.vehicleId, vehiclesTable.id))
    .leftJoin(techniciansTable, eq(appointmentsTable.technicianId, techniciansTable.id));
}

router.get("/appointments", async (_req, res): Promise<void> => {
  const rows = await appointmentsQuery().orderBy(desc(appointmentsTable.scheduledAt));
  res.json(ListAppointmentsResponse.parse(rows));
});

router.post("/appointments", async (req, res): Promise<void> => {
  const parsed = CreateAppointmentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [appointment] = await db
    .insert(appointmentsTable)
    .values({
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

  const [row] = await appointmentsQuery().where(eq(appointmentsTable.id, appointment.id));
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

  const [updated] = await db
    .update(appointmentsTable)
    .set(body.data)
    .where(eq(appointmentsTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Appointment not found" });
    return;
  }

  const [row] = await appointmentsQuery().where(eq(appointmentsTable.id, updated.id));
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
    .where(eq(appointmentsTable.id, params.data.id))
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
