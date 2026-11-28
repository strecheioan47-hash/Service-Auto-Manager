import { clerkClient } from "@clerk/express";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateTeamAccountBody,
  CreateTeamAccountResponse,
  GetMeResponse,
  InviteTeamMemberBody,
  InviteTeamMemberResponse,
  ListActivityLogResponse,
  ListTeamMembersResponse,
  RemoveTeamMemberParams,
  ResetTeamMemberPasswordBody,
  ResetTeamMemberPasswordParams,
  UpdateTeamMemberBody,
  UpdateTeamMemberParams,
  UpdateTeamMemberResponse,
} from "@workspace/api-zod";
import { activityLogTable, db, teamMembersTable, type TeamMember } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermission } from "../middlewares/requirePermission";
import { PERMISSION_MATRIX, type Role } from "../lib/permissions";
import { logActivity } from "../lib/logActivity";
import { workshopIdOf } from "../lib/tenant";

const router: IRouter = Router();
router.use(requireAuth);

const label = (m: Pick<TeamMember, "name" | "email" | "username">) => m.name ?? m.username ?? m.email ?? "membru";

/** Turns a Clerk API error into a short Romanian message for the admin. */
function clerkErrorMessage(err: unknown): string {
  const errors =
    (err as { errors?: { code?: string; message?: string; longMessage?: string; meta?: { paramName?: string } }[] })
      ?.errors ?? [];
  const first = errors[0];
  if (!first) return "Contul nu a putut fi creat. Încearcă din nou.";
  if (first.code === "form_identifier_exists") return "Acest nume de utilizator este deja folosit. Alege altul.";
  if (first.code === "form_password_pwned") return "Parola apare în liste de parole furate. Alege o parolă mai sigură.";
  if (first.code === "form_password_length_too_short") {
    const min = first.longMessage?.match(/(\d+)/)?.[1];
    return `Parola e prea scurtă: serviciul de login cere minim ${min ?? "15"} caractere. Apasă „Generează” pentru o parolă potrivită.`;
  }
  if (first.code?.startsWith("form_password")) return "Parola nu este suficient de sigură. Apasă „Generează” pentru o parolă potrivită.";
  if (first.meta?.paramName === "username" && first.code !== "form_identifier_exists")
    return "Numele de utilizator poate conține doar litere, cifre, „-” și „_”.";
  if (
    first.meta?.paramName === "email_address" ||
    first.message?.includes("email_address") ||
    first.longMessage?.includes("email_address")
  )
    return "Serviciul de login cere încă email pentru fiecare cont. Activează „Username” și fă emailul opțional în panoul Clerk, sau invită muncitorul pe email.";
  return first.longMessage ?? first.message ?? "Contul nu a putut fi creat.";
}

async function activeAdminCount(workshopId: number, exceptId?: number): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(teamMembersTable)
    .where(
      and(
        eq(teamMembersTable.workshopId, workshopId),
        eq(teamMembersTable.role, "admin"),
        eq(teamMembersTable.active, true),
        exceptId != null ? ne(teamMembersTable.id, exceptId) : undefined,
      ),
    );
  return row?.count ?? 0;
}

router.get("/me", async (req, res): Promise<void> => {
  const member = req.teamMember!;
  const role = (member.role in PERMISSION_MATRIX ? member.role : "mecanic") as Role;
  const data = {
    id: member.id,
    email: member.email,
    username: member.username,
    name: member.name,
    role,
    permissions: PERMISSION_MATRIX[role],
  };
  res.json(GetMeResponse.parse(data));
});

router.get("/team", requirePermission("team"), async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.workshopId, workshopIdOf(req)))
    .orderBy(teamMembersTable.createdAt);
  res.json(ListTeamMembersResponse.parse(rows));
});

// Invite by email: the person signs up with that email and joins this workshop.
router.post("/team", requirePermission("team"), async (req, res): Promise<void> => {
  const parsed = InviteTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const [taken] = await db
    .select({ id: teamMembersTable.id })
    .from(teamMembersTable)
    .where(sql`lower(${teamMembersTable.email}) = ${email}`);
  if (taken) {
    res.status(409).json({ error: "Această adresă de email are deja un cont în aplicație." });
    return;
  }
  const [member] = await db
    .insert(teamMembersTable)
    .values({ workshopId: workshopIdOf(req), email, name: parsed.data.name ?? null, role: parsed.data.role })
    .returning();
  if (!member) {
    res.status(500).json({ error: "Team member could not be invited" });
    return;
  }
  await logActivity(req, {
    action: "invited",
    entityType: "teamMember",
    entityId: member.id,
    description: `A invitat ${member.email} ca ${member.role}`,
  });
  res.status(201).json(InviteTeamMemberResponse.parse(member));
});

// Username + password login created directly by the admin (no email needed).
router.post("/team/accounts", requirePermission("team"), async (req, res): Promise<void> => {
  const parsed = CreateTeamAccountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Completează numele, utilizatorul (minim 3 caractere) și parola (minim 8 caractere)." });
    return;
  }
  const username = parsed.data.username.trim().toLowerCase();
  const [firstName, ...rest] = parsed.data.name.trim().split(/\s+/);
  let clerkUserId: string;
  try {
    const user = await clerkClient.users.createUser({
      username,
      password: parsed.data.password,
      firstName,
      lastName: rest.join(" ") || undefined,
    });
    clerkUserId = user.id;
  } catch (err) {
    req.log.warn({ err }, "Clerk createUser failed");
    res.status(400).json({ error: clerkErrorMessage(err) });
    return;
  }
  try {
    const [member] = await db
      .insert(teamMembersTable)
      .values({
        workshopId: workshopIdOf(req),
        clerkUserId,
        username,
        name: parsed.data.name.trim(),
        role: parsed.data.role,
        managed: true,
      })
      .returning();
    if (!member) throw new Error("insert returned nothing");
    await logActivity(req, {
      action: "created",
      entityType: "teamMember",
      entityId: member.id,
      description: `A creat contul ${member.username} (${member.name}) ca ${member.role}`,
    });
    res.status(201).json(CreateTeamAccountResponse.parse(member));
  } catch (err) {
    // Keep Clerk and the database consistent.
    await clerkClient.users.deleteUser(clerkUserId).catch(() => {});
    req.log.error({ err }, "Team account insert failed");
    res.status(400).json({ error: "Acest nume de utilizator este deja folosit. Alege altul." });
  }
});

router.post("/team/:id/password", requirePermission("team"), async (req, res): Promise<void> => {
  const params = ResetTeamMemberPasswordParams.safeParse(req.params);
  const body = ResetTeamMemberPasswordBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Parola trebuie să aibă minim 8 caractere." });
    return;
  }
  const [member] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.id, params.data.id), eq(teamMembersTable.workshopId, workshopIdOf(req))));
  if (!member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  if (!member.managed || !member.clerkUserId) {
    res.status(400).json({
      error: "Parola se poate schimba doar pentru conturile create de tine. Membrul invitat pe email își schimbă singur parola.",
    });
    return;
  }
  try {
    await clerkClient.users.updateUser(member.clerkUserId, { password: body.data.password, signOutOfOtherSessions: true });
  } catch (err) {
    res.status(400).json({ error: clerkErrorMessage(err) });
    return;
  }
  await logActivity(req, {
    action: "updated",
    entityType: "teamMember",
    entityId: member.id,
    description: `A resetat parola contului ${label(member)}`,
  });
  res.sendStatus(204);
});

router.patch("/team/:id", requirePermission("team"), async (req, res): Promise<void> => {
  const params = UpdateTeamMemberParams.safeParse(req.params);
  const body = UpdateTeamMemberBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  if (params.data.id === req.teamMember!.id && body.data.active === false) {
    res.status(400).json({ error: "Nu îți poți dezactiva propriul cont." });
    return;
  }
  const losesAdmin = (body.data.role !== undefined && body.data.role !== "admin") || body.data.active === false;
  if (losesAdmin) {
    const [target] = await db
      .select()
      .from(teamMembersTable)
      .where(and(eq(teamMembersTable.id, params.data.id), eq(teamMembersTable.workshopId, wid)));
    if (target?.role === "admin" && target.active && (await activeAdminCount(wid, target.id)) === 0) {
      res.status(400).json({ error: "Atelierul trebuie să aibă cel puțin un administrator activ." });
      return;
    }
  }
  const [updated] = await db
    .update(teamMembersTable)
    .set(body.data)
    .where(and(eq(teamMembersTable.id, params.data.id), eq(teamMembersTable.workshopId, wid)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  const what =
    body.data.active !== undefined
      ? `A ${updated.active ? "reactivat" : "dezactivat"} contul lui ${label(updated)}`
      : `A actualizat rolul lui ${label(updated)} la ${updated.role}`;
  await logActivity(req, { action: "updated", entityType: "teamMember", entityId: updated.id, description: what });
  res.json(UpdateTeamMemberResponse.parse(updated));
});

router.delete("/team/:id", requirePermission("team"), async (req, res): Promise<void> => {
  const params = RemoveTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const wid = workshopIdOf(req);
  if (params.data.id === req.teamMember!.id) {
    res.status(400).json({ error: "Nu te poți elimina pe tine din echipă." });
    return;
  }
  const [target] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.id, params.data.id), eq(teamMembersTable.workshopId, wid)));
  if (!target) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  if (target.role === "admin" && target.active && (await activeAdminCount(wid, target.id)) === 0) {
    res.status(400).json({ error: "Atelierul trebuie să aibă cel puțin un administrator activ." });
    return;
  }
  await db.delete(teamMembersTable).where(eq(teamMembersTable.id, target.id));
  // Logins the admin created belong to the workshop: remove them from Clerk too.
  if (target.managed && target.clerkUserId) {
    await clerkClient.users.deleteUser(target.clerkUserId).catch((err) => req.log.warn({ err }, "Clerk deleteUser failed"));
  }
  await logActivity(req, {
    action: "removed",
    entityType: "teamMember",
    entityId: target.id,
    description: `A eliminat din echipă pe ${label(target)}`,
  });
  res.sendStatus(204);
});

router.get("/activity-log", requirePermission("reports"), async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(activityLogTable)
    .where(eq(activityLogTable.workshopId, workshopIdOf(req)))
    .orderBy(desc(activityLogTable.createdAt))
    .limit(200);
  res.json(ListActivityLogResponse.parse(rows));
});

export default router;
