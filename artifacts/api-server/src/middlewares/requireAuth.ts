import { getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
import { resolveTeamMember } from "../lib/resolveTeamMember";

export const requireAuth: RequestHandler = async (req, res, next) => {
  // Several routers each mount requireAuth; resolve the member only once.
  if (req.teamMember) {
    next();
    return;
  }
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "Autentificarea este necesară." });
    return;
  }

  try {
    req.teamMember = await resolveTeamMember(auth.userId);
  } catch (err) {
    req.log.error({ err }, "Could not resolve team member");
    res.status(500).json({ error: "Nu s-a putut identifica rolul utilizatorului." });
    return;
  }

  if (!req.teamMember.active) {
    req.teamMember = undefined;
    res.status(403).json({ error: "Contul tău a fost dezactivat de administratorul atelierului.", code: "account_disabled" });
    return;
  }

  next();
};
