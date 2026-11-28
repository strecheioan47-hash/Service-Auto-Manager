import { and, desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateEstimateBody,
  CreateEstimateResponse,
  CreateInvoiceFromEstimateParams,
  CreateInvoiceFromEstimateResponse,
  GetEstimateParams,
  GetEstimateResponse,
  ListEstimatesResponse,
  ListInvoicesResponse,
  UpdateInvoiceBody,
  UpdateInvoiceParams,
  UpdateInvoiceResponse,
  UpdateEstimateBody,
  UpdateEstimateParams,
  UpdateEstimateResponse,
} from "@workspace/api-zod";
import {
  customersTable,
  db,
  estimateItemsTable,
  estimatesTable,
  invoicesTable,
  vehiclesTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { getWorkshopSettings } from "../lib/workshopSettings";
import { firstForeignReference, workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use("/estimates", requirePermission("billing"));
router.use("/invoices", requirePermission("billing"));
const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);

const estimateBaseSelect = {
  id: estimatesTable.id,
  vehicleId: estimatesTable.vehicleId,
  vehicleLabel: sql<string>`${vehiclesTable.make} || ' ' || ${vehiclesTable.model}`,
  plate: vehiclesTable.plate,
  customerName: customersTable.name,
  issue: estimatesTable.issue,
  status: estimatesTable.status,
  date: estimatesTable.estimateDate,
  notes: estimatesTable.notes,
  subtotal: estimatesTable.subtotal,
  vat: estimatesTable.vat,
  total: estimatesTable.total,
  signatureDataUrl: estimatesTable.signatureDataUrl,
  signedAt: estimatesTable.signedAt,
};

const invoiceSelect = {
  id: invoicesTable.id,
  estimateId: invoicesTable.estimateId,
  invoiceNumber: invoicesTable.invoiceNumber,
  vehicleLabel: sql<string>`${vehiclesTable.make} || ' ' || ${vehiclesTable.model}`,
  customerName: customersTable.name,
  status: invoicesTable.status,
  issueDate: invoicesTable.issueDate,
  dueDate: invoicesTable.dueDate,
  subtotal: invoicesTable.subtotal,
  vat: invoicesTable.vat,
  total: invoicesTable.total,
};

async function getEstimateRecord(id: number, workshopId: number) {
  const [estimate] = await db
    .select(estimateBaseSelect)
    .from(estimatesTable)
    .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(and(eq(estimatesTable.id, id), eq(estimatesTable.workshopId, workshopId)));
  if (!estimate) return undefined;

  const items = await db
    .select({
      id: estimateItemsTable.id,
      type: estimateItemsTable.type,
      description: estimateItemsTable.description,
      quantity: estimateItemsTable.quantity,
      unitPrice: estimateItemsTable.unitPrice,
      total: estimateItemsTable.total,
    })
    .from(estimateItemsTable)
    .where(eq(estimateItemsTable.estimateId, id))
    .orderBy(estimateItemsTable.id);

  return {
    ...estimate,
    subtotal: asMoney(estimate.subtotal),
    vat: asMoney(estimate.vat),
    total: asMoney(estimate.total),
    items: items.map((item) => ({
      ...item,
      quantity: asMoney(item.quantity),
      unitPrice: asMoney(item.unitPrice),
      total: asMoney(item.total),
    })),
  };
}

router.get("/estimates", async (req, res): Promise<void> => {
  const wid = workshopIdOf(req);
  const estimates = await db
    .select(estimateBaseSelect)
    .from(estimatesTable)
    .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(estimatesTable.workshopId, wid))
    .orderBy(desc(estimatesTable.id));

  const data = await Promise.all(
    estimates.map(async (estimate) => {
      const record = await getEstimateRecord(estimate.id, wid);
      return record;
    }),
  );
  res.json(ListEstimatesResponse.parse(data.filter(Boolean)));
});

router.post("/estimates", async (req, res): Promise<void> => {
  const parsed = CreateEstimateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const lineItems = parsed.data.items.map((item) => ({
    ...item,
    total: item.quantity * item.unitPrice,
  }));
  const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
  const wid = workshopIdOf(req);
  if (await firstForeignReference(wid, [["autovehiculul", vehiclesTable, parsed.data.vehicleId]])) {
    res.status(400).json({ error: "Referință invalidă: autovehiculul nu aparține atelierului tău." });
    return;
  }
  const workshopSettings = await getWorkshopSettings(wid);
  const vat = Math.round(subtotal * (workshopSettings.vatRate / 100) * 100) / 100;
  const total = subtotal + vat;
  const [estimate] = await db
    .insert(estimatesTable)
    .values({
      workshopId: wid,
      vehicleId: parsed.data.vehicleId,
      issue: parsed.data.issue,
      status: parsed.data.status,
      estimateDate: parsed.data.date,
      notes: parsed.data.notes ?? null,
      subtotal: String(subtotal),
      vat: String(vat),
      total: String(total),
    })
    .returning();

  if (!estimate) {
    res.status(500).json({ error: "Estimate could not be created" });
    return;
  }

  await db.insert(estimateItemsTable).values(
    lineItems.map((item) => ({
      estimateId: estimate.id,
      type: item.type,
      description: item.description,
      quantity: String(item.quantity),
      unitPrice: String(item.unitPrice),
      total: String(item.total),
    })),
  );

  const record = await getEstimateRecord(estimate.id, wid);
  await logActivity(req, {
    action: "created",
    entityType: "estimate",
    entityId: estimate.id,
    description: `A creat devizul DV-${String(estimate.id).padStart(4, "0")} pentru ${record?.customerName ?? ""}`,
  });
  res.status(201).json(CreateEstimateResponse.parse(record));
});

router.get("/estimates/:id", async (req, res): Promise<void> => {
  const params = GetEstimateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const record = await getEstimateRecord(params.data.id, workshopIdOf(req));
  if (!record) {
    res.status(404).json({ error: "Estimate not found" });
    return;
  }
  res.json(GetEstimateResponse.parse(record));
});

router.patch("/estimates/:id", async (req, res): Promise<void> => {
  const params = UpdateEstimateParams.safeParse(req.params);
  const body = UpdateEstimateBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wid = workshopIdOf(req);
  const [updated] = await db
    .update(estimatesTable)
    .set({
      status: body.data.status,
      ...(body.data.signatureDataUrl !== undefined
        ? { signatureDataUrl: body.data.signatureDataUrl, signedAt: body.data.signatureDataUrl ? new Date().toISOString() : null }
        : {}),
    })
    .where(and(eq(estimatesTable.id, params.data.id), eq(estimatesTable.workshopId, wid)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Estimate not found" });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "estimate",
    entityId: updated.id,
    description: `A schimbat statusul devizului DV-${String(updated.id).padStart(4, "0")} în ${updated.status}`,
  });
  res.json(UpdateEstimateResponse.parse(await getEstimateRecord(updated.id, wid)));
});

router.post("/estimates/:id/invoice", async (req, res): Promise<void> => {
  const params = CreateInvoiceFromEstimateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  const estimate = await getEstimateRecord(params.data.id, wid);
  if (!estimate) {
    res.status(404).json({ error: "Estimate not found" });
    return;
  }

  const issueDate = new Date().toISOString().slice(0, 10);
  const due = new Date();
  due.setDate(due.getDate() + 30);
  const dueDate = due.toISOString().slice(0, 10);
  const year = new Date().getFullYear();
  // Invoice numbers run per workshop and per year (FA-2026-0001, 0002, …).
  // The advisory lock keeps two simultaneous invoices from getting the same number.
  const invoice = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('invoice-number'), ${wid})`);
    const [already] = await tx.select({ id: invoicesTable.id }).from(invoicesTable).where(eq(invoicesTable.estimateId, estimate.id));
    if (already) return "duplicate" as const;
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(invoicesTable)
      .where(and(eq(invoicesTable.workshopId, wid), sql`extract(year from ${invoicesTable.issueDate}) = ${year}`));
    const [row] = await tx
      .insert(invoicesTable)
      .values({
        workshopId: wid,
        estimateId: estimate.id,
        invoiceNumber: `FA-${year}-${String(count + 1).padStart(4, "0")}`,
        status: "issued",
        issueDate,
        dueDate,
        subtotal: String(estimate.subtotal),
        vat: String(estimate.vat),
        total: String(estimate.total),
      })
      .returning();
    return row;
  });
  if (invoice === "duplicate") {
    res.status(409).json({ error: "Pentru acest deviz există deja o factură." });
    return;
  }

  if (!invoice) {
    res.status(500).json({ error: "Invoice could not be created" });
    return;
  }
  await db
    .update(estimatesTable)
    .set({ status: "invoiced" })
    .where(and(eq(estimatesTable.id, estimate.id), eq(estimatesTable.workshopId, wid)));

  await logActivity(req, {
    action: "created",
    entityType: "invoice",
    entityId: invoice.id,
    description: `A generat factura ${invoice.invoiceNumber} din devizul DV-${String(estimate.id).padStart(4, "0")}`,
  });

  const [record] = await db
    .select(invoiceSelect)
    .from(invoicesTable)
    .innerJoin(estimatesTable, eq(invoicesTable.estimateId, estimatesTable.id))
    .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(invoicesTable.id, invoice.id));
  res.status(201).json(
    CreateInvoiceFromEstimateResponse.parse({
      ...record,
      subtotal: asMoney(record?.subtotal),
      vat: asMoney(record?.vat),
      total: asMoney(record?.total),
    }),
  );
});

const invoiceStatusLabels: Record<string, string> = { draft: "ciornă", issued: "emisă", paid: "achitată" };

router.patch("/invoices/:id", async (req, res): Promise<void> => {
  const params = UpdateInvoiceParams.safeParse(req.params);
  const body = UpdateInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)?.message });
    return;
  }
  const [updated] = await db
    .update(invoicesTable)
    .set({ status: body.data.status })
    .where(and(eq(invoicesTable.id, params.data.id), eq(invoicesTable.workshopId, workshopIdOf(req))))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "invoice",
    entityId: updated.id,
    description: `A marcat factura ${updated.invoiceNumber} ca ${invoiceStatusLabels[updated.status] ?? updated.status}`,
  });
  const [record] = await db
    .select(invoiceSelect)
    .from(invoicesTable)
    .innerJoin(estimatesTable, eq(invoicesTable.estimateId, estimatesTable.id))
    .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(invoicesTable.id, updated.id));
  res.json(
    UpdateInvoiceResponse.parse({
      ...record,
      subtotal: asMoney(record?.subtotal),
      vat: asMoney(record?.vat),
      total: asMoney(record?.total),
    }),
  );
});

router.get("/invoices", async (req, res): Promise<void> => {
  const invoices = await db
    .select(invoiceSelect)
    .from(invoicesTable)
    .innerJoin(estimatesTable, eq(invoicesTable.estimateId, estimatesTable.id))
    .innerJoin(vehiclesTable, eq(estimatesTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .where(eq(invoicesTable.workshopId, workshopIdOf(req)))
    .orderBy(desc(invoicesTable.id));
  res.json(
    ListInvoicesResponse.parse(
      invoices.map((invoice) => ({
        ...invoice,
        subtotal: asMoney(invoice.subtotal),
        vat: asMoney(invoice.vat),
        total: asMoney(invoice.total),
      })),
    ),
  );
});

export default router;