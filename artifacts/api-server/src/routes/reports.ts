import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { GetReportsOverviewResponse } from "@workspace/api-zod";
import { customersTable, db, serviceVisitsTable, techniciansTable, vehiclesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);
router.use("/reports", requirePermission("reports"));

const asMoney = (value: string | number | null | undefined) => Number(value ?? 0);

router.get("/reports/overview", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      total: serviceVisitsTable.total,
      date: serviceVisitsTable.serviceDate,
      issue: serviceVisitsTable.issue,
      technicianId: serviceVisitsTable.technicianId,
      technicianName: techniciansTable.name,
      customerId: vehiclesTable.customerId,
      customerName: customersTable.name,
    })
    .from(serviceVisitsTable)
    .innerJoin(vehiclesTable, eq(serviceVisitsTable.vehicleId, vehiclesTable.id))
    .innerJoin(customersTable, eq(vehiclesTable.customerId, customersTable.id))
    .leftJoin(techniciansTable, eq(serviceVisitsTable.technicianId, techniciansTable.id))
    .where(eq(serviceVisitsTable.workshopId, workshopIdOf(req)));

  const visits = rows.map((row) => ({ ...row, total: asMoney(row.total) }));

  const totalRevenue = visits.reduce((sum, v) => sum + v.total, 0);
  const totalVisits = visits.length;
  const avgTicket = totalVisits ? totalRevenue / totalVisits : 0;
  const activeCustomers = new Set(visits.map((v) => v.customerId)).size;

  const now = new Date();
  const months: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("ro-RO", { month: "short", year: "2-digit" }),
    });
  }
  const monthlyRevenue = months.map(({ key, label }) => ({
    month: label,
    total: visits
      .filter((v) => v.date.slice(0, 7) === key)
      .reduce((sum, v) => sum + v.total, 0),
  }));

  const issueCounts = new Map<string, number>();
  for (const v of visits) {
    if (!v.issue) continue;
    issueCounts.set(v.issue, (issueCounts.get(v.issue) ?? 0) + 1);
  }
  const topIssues = [...issueCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([issue, count]) => ({ issue, count }));

  const customerStats = new Map<number, { customerName: string; visitCount: number; totalSpent: number }>();
  for (const v of visits) {
    const entry = customerStats.get(v.customerId) ?? {
      customerName: v.customerName,
      visitCount: 0,
      totalSpent: 0,
    };
    entry.visitCount += 1;
    entry.totalSpent += v.total;
    customerStats.set(v.customerId, entry);
  }
  const topCustomers = [...customerStats.entries()]
    .sort((a, b) => b[1].totalSpent - a[1].totalSpent)
    .slice(0, 5)
    .map(([customerId, stats]) => ({ customerId, ...stats }));

  const technicianStats = new Map<number, { technicianName: string; visitCount: number; totalRevenue: number }>();
  for (const v of visits) {
    if (v.technicianId == null || !v.technicianName) continue;
    const entry = technicianStats.get(v.technicianId) ?? {
      technicianName: v.technicianName,
      visitCount: 0,
      totalRevenue: 0,
    };
    entry.visitCount += 1;
    entry.totalRevenue += v.total;
    technicianStats.set(v.technicianId, entry);
  }
  const technicianPerformance = [...technicianStats.entries()]
    .sort((a, b) => b[1].totalRevenue - a[1].totalRevenue)
    .map(([technicianId, stats]) => ({ technicianId, ...stats }));

  const data = {
    totalRevenue,
    totalVisits,
    avgTicket,
    activeCustomers,
    monthlyRevenue,
    topIssues,
    topCustomers,
    technicianPerformance,
  };
  res.json(GetReportsOverviewResponse.parse(data));
});

export default router;
