import {
  ADMIN_PERMISSIONS,
  type AdminPermission,
} from '../common/enums/admin-permission.enum.js';
import type { JwtPayload } from './strategies/jwt.strategy.js';

export interface AccessHolder {
  isOwnerAdmin?: boolean | null;
  permissions?: AdminPermission[] | null;
}

export function effectivePermissions(holder: AccessHolder): AdminPermission[] {
  if (holder.isOwnerAdmin === true) return [...ADMIN_PERMISSIONS];

  const granted = holder.permissions ?? [];
  return ADMIN_PERMISSIONS.filter((permission) => granted.includes(permission));
}

export function hasPermission(
  holder: AccessHolder,
  permission: AdminPermission,
): boolean {
  return effectivePermissions(holder).includes(permission);
}

interface IdentitySource {
  id: string;
  email: string;
  role: JwtPayload['role'];
  isOwnerAdmin?: boolean | null;
  permissions?: AdminPermission[] | null;
  employeeId?: unknown;
}

function idOf(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  const candidate = value as { toString?: () => string };
  return typeof candidate.toString === 'function' ? candidate.toString() : null;
}

export function identityOf(user: IdentitySource): JwtPayload {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isOwnerAdmin: user.isOwnerAdmin === true,
    permissions: effectivePermissions(user),
    employeeId: idOf(user.employeeId),
  };
}
