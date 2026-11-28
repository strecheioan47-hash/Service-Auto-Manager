import { createContext, useContext } from 'react';
import type * as React from 'react';
import { getGetMeQueryKey, useGetMe } from '@workspace/api-client-react';
import type { Me, Permissions } from '@workspace/api-client-react';

export type PermissionArea = keyof Permissions;

const NO_ACCESS: Permissions = {
  dashboard: false,
  vehicles: false,
  customers: false,
  technicians: false,
  appointments: false,
  serviceVisits: false,
  billing: false,
  reports: false,
  settings: false,
  team: false,
  inventory: false
};

interface PermissionsContextValue {
  me: Me | undefined;
  role: string;
  permissions: Permissions;
  can: (area: PermissionArea) => boolean;
  isLoaded: boolean;
  isError: boolean;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({ children }: { children: React.ReactNode }) {
  const query = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const permissions = query.data?.permissions ?? NO_ACCESS;

  const value: PermissionsContextValue = {
    me: query.data,
    role: query.data?.role ?? 'mecanic',
    permissions,
    can: (area) => Boolean(permissions[area]),
    isLoaded: !query.isLoading,
    isError: query.isError
  };

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext);
  if (!ctx) throw new Error('usePermissions must be used within a PermissionsProvider');
  return ctx;
}
