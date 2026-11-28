export const ROLES = ["admin", "mecanic", "receptie"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSION_AREAS = [
  "dashboard",
  "vehicles",
  "customers",
  "technicians",
  "appointments",
  "serviceVisits",
  "billing",
  "reports",
  "settings",
  "team",
  "inventory",
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number];

export const PERMISSION_MATRIX: Record<Role, Record<PermissionArea, boolean>> = {
  admin: {
    dashboard: true,
    vehicles: true,
    customers: true,
    technicians: true,
    appointments: true,
    serviceVisits: true,
    billing: true,
    reports: true,
    settings: true,
    team: true,
    inventory: true,
  },
  mecanic: {
    dashboard: true,
    vehicles: true,
    customers: false,
    technicians: false,
    appointments: false,
    serviceVisits: true,
    billing: false,
    reports: false,
    settings: false,
    team: false,
    inventory: true,
  },
  receptie: {
    dashboard: true,
    vehicles: true,
    customers: true,
    technicians: false,
    appointments: true,
    serviceVisits: false,
    billing: true,
    reports: false,
    settings: false,
    team: false,
    inventory: false,
  },
};

export function hasPermission(role: string, area: PermissionArea): boolean {
  const matrix = PERMISSION_MATRIX[role as Role];
  return matrix ? matrix[area] : false;
}
