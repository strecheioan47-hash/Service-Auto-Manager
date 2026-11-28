import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { GetPublicPortalParams, GetPublicPortalResponse } from "@workspace/api-zod";
import { customersTable, db, serviceVisitsTable, vehiclesTable } from "@workspace/db";
import { getWorkshopSettings } from "../lib/workshopSettings";

const router: IRouter = Router();

const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);

router.get("/public/portal/:token", async (req, res): Promise<void> => {
  const params = GetPublicPortalParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.shareToken, params.data.token));
  if (!customer) {
    res.status(404).json({ error: "Portal not found" });
    return;
  }

  const vehicles = await db
    .select()
    .from(vehiclesTable)
    .where(eq(vehiclesTable.customerId, customer.id));

  const vehiclesWithVisits = await Promise.all(
    vehicles.map(async (vehicle) => {
      const visits = await db
        .select({
          date: serviceVisitsTable.serviceDate,
          issue: serviceVisitsTable.issue,
          status: serviceVisitsTable.status,
          total: serviceVisitsTable.total,
        })
        .from(serviceVisitsTable)
        .where(eq(serviceVisitsTable.vehicleId, vehicle.id))
        .orderBy(desc(serviceVisitsTable.serviceDate));
      return {
        id: vehicle.id,
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        plate: vehicle.plate,
        status: vehicle.status,
        mileage: vehicle.mileage,
        nextServiceDate: vehicle.nextServiceDate,
        nextServiceMileage: vehicle.nextServiceMileage,
        visits: visits.map((visit) => ({ ...visit, total: asMoney(visit.total) })),
      };
    }),
  );

  const workshopSettings = await getWorkshopSettings(customer.workshopId);
  res.json(
    GetPublicPortalResponse.parse({
      customerName: customer.name,
      workshopName: workshopSettings.name,
      currency: workshopSettings.currency,
      locale: workshopSettings.locale,
      vehicles: vehiclesWithVisits,
    }),
  );
});

export default router;
