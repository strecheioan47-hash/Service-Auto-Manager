import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import JSZip from "jszip";
import {
  customersTable,
  db,
  estimateItemsTable,
  estimatesTable,
  invoicesTable,
  serviceVisitItemsTable,
  serviceVisitPhotosTable,
  serviceVisitsTable,
  techniciansTable,
  vehiclePhotosTable,
  vehiclesTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { logActivity } from "../lib/logActivity";
import { getWorkshopSettings } from "../lib/workshopSettings";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);

const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** File/folder-safe ASCII name: "Mihai Popescu" → "Mihai-Popescu", "B 42 SAM" → "B-42-SAM". */
const safeName = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "fara-nume";

const statusLabels: Record<string, string> = {
  received: "Recepționat", diagnosis: "În diagnoză", awaiting_approval: "Așteaptă aprobare", in_service: "În lucru",
  waiting_parts: "Așteaptă piese", quality_check: "Control calitate", ready: "Gata de ridicare", completed: "Finalizat",
  draft: "Ciornă", sent: "Trimis", approved: "Aprobat", rejected: "Respins", invoiced: "Facturat", issued: "Emisă", paid: "Achitată",
};

function decodeDataUrl(dataUrl: string): { data: Buffer; ext: string } | null {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/s.exec(dataUrl);
  if (!m) return null;
  return { data: Buffer.from(m[2]!, "base64"), ext: m[1] === "png" ? "png" : m[1] === "webp" ? "webp" : "jpg" };
}

// Everything about one customer in a ZIP: printable history (istoric.html) + photos as files.
router.get("/customers/:id/export", requirePermission("customers"), async (req, res): Promise<void> => {
  const id = Number(req.params["id"]);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Client invalid" });
    return;
  }
  const wid = workshopIdOf(req);
  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, id), eq(customersTable.workshopId, wid)));
  if (!customer) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  const settings = await getWorkshopSettings(wid);
  const money = (v: string | number | null | undefined) =>
    new Intl.NumberFormat("ro-RO", { style: "currency", currency: settings.currency, minimumFractionDigits: 2 }).format(Number(v ?? 0));
  const date = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString("ro-RO") : "—");

  const vehicles = await db
    .select({ v: vehiclesTable, technicianName: techniciansTable.name })
    .from(vehiclesTable)
    .leftJoin(techniciansTable, eq(vehiclesTable.technicianId, techniciansTable.id))
    .where(and(eq(vehiclesTable.customerId, id), eq(vehiclesTable.workshopId, wid)))
    .orderBy(asc(vehiclesTable.id));
  const vehicleIds = vehicles.map((x) => x.v.id);
  const none = [-1];

  const visits = await db
    .select({ s: serviceVisitsTable, technicianName: techniciansTable.name })
    .from(serviceVisitsTable)
    .leftJoin(techniciansTable, eq(serviceVisitsTable.technicianId, techniciansTable.id))
    .where(and(eq(serviceVisitsTable.workshopId, wid), inArray(serviceVisitsTable.vehicleId, vehicleIds.length ? vehicleIds : none)))
    .orderBy(desc(serviceVisitsTable.serviceDate), desc(serviceVisitsTable.id));
  const visitIds = visits.map((x) => x.s.id);
  const visitItems = await db
    .select()
    .from(serviceVisitItemsTable)
    .where(inArray(serviceVisitItemsTable.serviceVisitId, visitIds.length ? visitIds : none))
    .orderBy(asc(serviceVisitItemsTable.id));

  const estimates = await db
    .select()
    .from(estimatesTable)
    .where(and(eq(estimatesTable.workshopId, wid), inArray(estimatesTable.vehicleId, vehicleIds.length ? vehicleIds : none)))
    .orderBy(desc(estimatesTable.estimateDate), desc(estimatesTable.id));
  const estimateIds = estimates.map((e) => e.id);
  const estimateItems = await db
    .select()
    .from(estimateItemsTable)
    .where(inArray(estimateItemsTable.estimateId, estimateIds.length ? estimateIds : none))
    .orderBy(asc(estimateItemsTable.id));
  const invoices = await db
    .select()
    .from(invoicesTable)
    .where(and(eq(invoicesTable.workshopId, wid), inArray(invoicesTable.estimateId, estimateIds.length ? estimateIds : none)));

  const vehiclePhotos = await db
    .select()
    .from(vehiclePhotosTable)
    .where(and(eq(vehiclePhotosTable.workshopId, wid), inArray(vehiclePhotosTable.vehicleId, vehicleIds.length ? vehicleIds : none)))
    .orderBy(asc(vehiclePhotosTable.createdAt));
  const visitPhotos = await db
    .select()
    .from(serviceVisitPhotosTable)
    .where(inArray(serviceVisitPhotosTable.serviceVisitId, visitIds.length ? visitIds : none))
    .orderBy(asc(serviceVisitPhotosTable.createdAt));

  // ---- photos as files: poze/<plate>/<date>_<source>_<n>.<ext>
  const zip = new JSZip();
  const photoCount = new Map<number, number>();
  const folderOf = new Map(vehicles.map(({ v }) => [v.id, `poze/${safeName(v.plate)}_${safeName(`${v.make} ${v.model}`)}`]));
  const visitVehicle = new Map(visits.map(({ s }) => [s.id, s.vehicleId]));
  const addPhoto = (vehicleId: number | undefined, createdAt: string, label: string, dataUrl: string) => {
    if (vehicleId == null) return;
    const decoded = decodeDataUrl(dataUrl);
    if (!decoded) return;
    const n = (photoCount.get(vehicleId) ?? 0) + 1;
    photoCount.set(vehicleId, n);
    zip.file(`${folderOf.get(vehicleId)}/${createdAt.slice(0, 10)}_${label}_${String(n).padStart(3, "0")}.${decoded.ext}`, decoded.data);
  };
  for (const p of vehiclePhotos) addPhoto(p.vehicleId, p.createdAt, "fisa", p.dataUrl);
  for (const p of visitPhotos) addPhoto(visitVehicle.get(p.serviceVisitId), p.createdAt, `vizita-${p.serviceVisitId}`, p.dataUrl);

  // ---- printable history
  const itemsTable = (rows: { description: string; type: string; quantity: string; unitPrice: string; total: string }[]) =>
    rows.length
      ? `<table><thead><tr><th>Descriere</th><th>Tip</th><th class="num">Cant.</th><th class="num">Preț unitar</th><th class="num">Total</th></tr></thead><tbody>${rows
          .map((i) => `<tr><td>${esc(i.description)}</td><td>${i.type === "part" ? "Piesă" : "Manoperă"}</td><td class="num">${Number(i.quantity)}</td><td class="num">${money(i.unitPrice)}</td><td class="num">${money(i.total)}</td></tr>`)
          .join("")}</tbody></table>`
      : "";
  const vehicleSections = vehicles
    .map(({ v, technicianName }) => {
      const vVisits = visits.filter((x) => x.s.vehicleId === v.id);
      const vEstimates = estimates.filter((e) => e.vehicleId === v.id);
      const photos = photoCount.get(v.id) ?? 0;
      return `<section class="vehicle">
        <h2>${esc(v.make)} ${esc(v.model)} <span class="plate">${esc(v.plate)}</span></h2>
        <div class="grid">
          <div><b>An</b>${esc(v.year)}</div><div><b>VIN</b>${esc(v.vin)}</div><div><b>Kilometraj</b>${esc(v.mileage)} km</div>
          <div><b>Combustibil</b>${esc(v.fuel)}</div><div><b>Status</b>${esc(statusLabels[v.status] ?? v.status)}</div><div><b>Tehnician</b>${esc(technicianName ?? "—")}</div>
          <div><b>ITP până la</b>${date(v.itpExpiry)}</div><div><b>RCA până la</b>${date(v.rcaExpiry)}</div><div><b>Rovinieta până la</b>${date(v.vignetteExpiry)}</div>
          <div><b>Revizie următoare</b>${date(v.nextServiceDate)}${v.nextServiceMileage ? ` / ${esc(v.nextServiceMileage)} km` : ""}</div>
          <div><b>Poze</b>${photos ? `${photos} (folderul ${esc(folderOf.get(v.id))})` : "—"}</div>
        </div>
        ${v.issue ? `<p class="note"><b>Problemă raportată:</b> ${esc(v.issue)}</p>` : ""}
        <h3>Vizite de service (${vVisits.length})</h3>
        ${vVisits.length ? vVisits.map(({ s, technicianName: tn }) => `<div class="entry">
            <div class="entry-head"><b>${date(s.serviceDate)}</b> · ${esc(s.issue)} <span class="badge">${esc(statusLabels[s.status] ?? s.status)}</span><span class="total">${money(s.total)}</span></div>
            <div class="muted">Tehnician: ${esc(tn ?? "—")}${Number(s.laborHours) ? ` · Ore manoperă: ${Number(s.laborHours)}` : ""}</div>
            ${itemsTable(visitItems.filter((i) => i.serviceVisitId === s.id))}
          </div>`).join("") : `<p class="muted">Nicio vizită.</p>`}
        <h3>Devize și facturi (${vEstimates.length})</h3>
        ${vEstimates.length ? vEstimates.map((e) => {
          const inv = invoices.find((i) => i.estimateId === e.id);
          return `<div class="entry">
            <div class="entry-head"><b>Deviz DV-${String(e.id).padStart(4, "0")}</b> · ${date(e.estimateDate)} · ${esc(e.issue)} <span class="badge">${esc(statusLabels[e.status] ?? e.status)}</span><span class="total">${money(e.total)}</span></div>
            ${inv ? `<div class="muted">Factura ${esc(inv.invoiceNumber)} · emisă ${date(inv.issueDate)} · ${esc(statusLabels[inv.status] ?? inv.status)}</div>` : ""}
            ${e.signedAt ? `<div class="muted">Semnat electronic de client · ${date(e.signedAt)}</div>` : ""}
            ${itemsTable(estimateItems.filter((i) => i.estimateId === e.id))}
            <div class="sums">Subtotal ${money(e.subtotal)} · TVA ${money(e.vat)} · <b>Total ${money(e.total)}</b></div>
          </div>`;
        }).join("") : `<p class="muted">Niciun deviz.</p>`}
      </section>`;
    })
    .join("");

  const totalSpent = visits.reduce((sum, x) => sum + Number(x.s.total), 0);
  const logo = settings.logoDataUrl?.startsWith("data:image/") ? `<img class="logo" src="${esc(settings.logoDataUrl)}" alt="" />` : "";
  const contact = [settings.address, settings.phone, settings.taxId ? `CUI ${settings.taxId}` : null].filter(Boolean).join(" · ");
  const html = `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8" /><title>Istoric ${esc(customer.name)}</title><style>
    body { font-family: Arial, sans-serif; color: #1f2430; margin: 0; padding: 32px 40px; font-size: 13px; line-height: 1.5; }
    header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1f2430; padding-bottom: 14px; margin-bottom: 20px; }
    .logo { max-height: 54px; max-width: 140px; object-fit: contain; }
    header h1 { margin: 0; font-size: 20px; } header small { color: #6b7280; display: block; }
    .client { background: #f5f6f8; padding: 14px 16px; margin-bottom: 24px; display: flex; gap: 32px; flex-wrap: wrap; }
    .client b, .grid b { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; }
    .vehicle { border-top: 1px solid #d0d4dc; padding-top: 16px; margin-top: 24px; page-break-inside: avoid; }
    .vehicle h2 { margin: 0 0 10px; font-size: 17px; } .plate { font: 600 12px monospace; background: #1f2430; color: #fff; padding: 3px 7px; margin-left: 6px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 18px; margin-bottom: 10px; }
    h3 { font-size: 13px; margin: 18px 0 8px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
    .entry { border: 1px solid #e2e5ea; padding: 10px 12px; margin-bottom: 10px; }
    .entry-head { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; } .total { margin-left: auto; font-weight: 700; }
    .badge { font-size: 10px; background: #eef0f3; padding: 2px 6px; } .muted { color: #6b7280; font-size: 12px; }
    .note { background: #fff7e6; padding: 8px 10px; } .sums { text-align: right; font-size: 12px; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; } th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #eceef2; font-size: 12px; }
    th { font-size: 10px; text-transform: uppercase; color: #6b7280; } .num { text-align: right; }
    footer { margin-top: 32px; color: #9aa1ac; font-size: 10px; text-align: center; }
    @page { size: A4; margin: 14mm; } @media print { body { padding: 0; } }
  </style></head><body>
    <header>${logo}<div><h1>${esc(settings.name)}</h1><small>${esc(contact)}</small></div></header>
    <h1 style="font-size:22px;margin:0 0 12px">Istoric client</h1>
    <div class="client">
      <div><b>Client</b>${esc(customer.name)}</div><div><b>Telefon</b>${esc(customer.phone)}</div><div><b>Email</b>${esc(customer.email ?? "—")}</div>
      <div><b>Mașini</b>${vehicles.length}</div><div><b>Vizite</b>${visits.length}</div><div><b>Total lucrări</b>${money(totalSpent)}</div>
    </div>
    ${vehicleSections || `<p class="muted">Clientul nu are mașini înregistrate.</p>`}
    <footer>Generat din ${esc(settings.name)} pe ${new Date().toLocaleString("ro-RO")}</footer>
  </body></html>`;
  zip.file("istoric.html", html);
  zip.file(
    "CITESTE-MA.txt",
    `Istoric ${customer.name}\r\n\r\nistoric.html - deschide-l cu dublu-click (se deschide in browser); se poate printa sau salva ca PDF.\r\npoze\\        - pozele fiecarei masini, in cate un folder (numar inmatriculare + marca/model).\r\n`,
  );

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const fileName = `istoric-${safeName(customer.name)}-${new Date().toISOString().slice(0, 10)}.zip`;
  await logActivity(req, {
    action: "exported",
    entityType: "customer",
    entityId: customer.id,
    description: `A descărcat istoricul și pozele clientului ${customer.name}`,
  });
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(buffer);
});

export default router;
