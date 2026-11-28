import type { RequestHandler } from "express";
import { hasPermission, type PermissionArea } from "../lib/permissions";

export function requirePermission(area: PermissionArea): RequestHandler {
  return (req, res, next) => {
    const role = req.teamMember?.role;
    if (!role || !hasPermission(role, area)) {
      res.status(403).json({ error: "Nu ai permisiunea necesară pentru această acțiune." });
      return;
    }
    next();
  };
}
