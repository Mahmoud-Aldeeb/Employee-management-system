import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminPermission } from '../../common/enums/admin-permission.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { hasPermission } from '../admin-access.js';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator.js';
import type { JwtPayload } from '../strategies/jwt.strategy.js';

const DENIED = 'Your admin account does not have permission to do this.';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AdminPermission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    if (!user) throw new ForbiddenException('Sign in to continue');
    if (user.role !== Role.ADMIN) throw new ForbiddenException(DENIED);

    const allowed = required.every((permission) =>
      hasPermission(user, permission),
    );
    if (!allowed) throw new ForbiddenException(DENIED);

    return true;
  }
}
