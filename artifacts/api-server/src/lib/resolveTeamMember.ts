import { clerkClient } from "@clerk/express";
import { eq, sql } from "drizzle-orm";
import { db, teamMembersTable, workshopSettingsTable, type TeamMember } from "@workspace/db";

async function getClerkProfile(clerkUserId: string): Promise<{ email: string | null; name: string | null; username: string | null }> {
  const user = await clerkClient.users.getUser(clerkUserId);
  const email =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    null;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;
  return { email, name, username: user.username ?? null };
}

/**
 * Resolves (and lazily provisions) the team_members row for a signed-in Clerk
 * user:
 *  - already linked → that member;
 *  - an admin invited this email → the invite is claimed (joins that workshop);
 *  - otherwise this is a new customer of the product: a brand-new, empty
 *    workshop is created and the person becomes its administrator.
 * Accounts that an admin creates with username + password are linked at
 * creation time, so they always hit the first case.
 */
export async function resolveTeamMember(clerkUserId: string): Promise<TeamMember> {
  const [existing] = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.clerkUserId, clerkUserId));
  if (existing) return existing;

  const { email, name, username } = await getClerkProfile(clerkUserId);

  return db.transaction(async (tx) => {
    // Serialize concurrent first requests of the same user (a page fires several
    // API calls at once) so only one workshop gets created.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${clerkUserId}))`);
    const [again] = await tx.select().from(teamMembersTable).where(eq(teamMembersTable.clerkUserId, clerkUserId));
    if (again) return again;

    if (email) {
      // Invite (or a member whose Clerk account was recreated with the same email).
      const [byEmail] = await tx
        .select()
        .from(teamMembersTable)
        .where(sql`lower(${teamMembersTable.email}) = lower(${email})`);
      if (byEmail) {
        const [claimed] = await tx
          .update(teamMembersTable)
          .set({ clerkUserId, name: byEmail.name ?? name })
          .where(eq(teamMembersTable.id, byEmail.id))
          .returning();
        if (claimed) return claimed;
      }
    }

    const [workshop] = await tx
      .insert(workshopSettingsTable)
      .values({ name: "Atelierul meu" })
      .returning({ id: workshopSettingsTable.id });
    if (!workshop) throw new Error("Workshop could not be created");
    const [created] = await tx
      .insert(teamMembersTable)
      .values({ workshopId: workshop.id, clerkUserId, email, name, username, role: "admin" })
      .returning();
    if (!created) throw new Error("Team member could not be provisioned");
    return created;
  });
}
