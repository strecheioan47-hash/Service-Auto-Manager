import { clerkClient } from "@clerk/express";
import { eq, isNull, sql } from "drizzle-orm";
import { db, teamMembersTable, type TeamMember } from "@workspace/db";

async function getClerkEmail(clerkUserId: string): Promise<string> {
  const user = await clerkClient.users.getUser(clerkUserId);
  const email =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ??
    user.emailAddresses[0]?.emailAddress;
  if (!email) throw new Error("Clerk user has no email address");
  return email;
}

/**
 * Resolves (and lazily provisions) the team_members row for a signed-in Clerk
 * user. The very first person ever to sign in becomes the workshop's admin;
 * everyone after that starts as "mecanic" unless an admin already invited
 * their email with a specific role (in which case that invite is claimed).
 */
export async function resolveTeamMember(clerkUserId: string): Promise<TeamMember> {
  const [existing] = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.clerkUserId, clerkUserId));
  if (existing) return existing;

  const email = await getClerkEmail(clerkUserId);

  const [invited] = await db
    .select()
    .from(teamMembersTable)
    .where(sql`lower(${teamMembersTable.email}) = lower(${email}) and ${isNull(teamMembersTable.clerkUserId)}`);
  if (invited) {
    const [claimed] = await db
      .update(teamMembersTable)
      .set({ clerkUserId })
      .where(eq(teamMembersTable.id, invited.id))
      .returning();
    if (claimed) return claimed;
  }

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(teamMembersTable);
  const role = count === 0 ? "admin" : "mecanic";

  const [created] = await db
    .insert(teamMembersTable)
    .values({ clerkUserId, email, role })
    .onConflictDoUpdate({
      target: teamMembersTable.email,
      set: { clerkUserId },
    })
    .returning();
  if (!created) throw new Error("Team member could not be provisioned");
  return created;
}
