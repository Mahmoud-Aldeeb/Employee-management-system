import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { JwtPayload } from '../strategies/jwt.strategy.js';

const OWNER_ONLY = 'Only the company owner can do this.';

/**
 * What the company owner keeps for itself is checked here and not through a
 * permission, so an owner can never hand it to another admin: permissions are
 * granted from a fixed list, and this is not on it.
 */
@Injectable()
export class OwnerAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    if (!user) throw new ForbiddenException('Sign in to continue');
    if (user.role !== Role.ADMIN || user.isOwnerAdmin !== true) {
      throw new ForbiddenException(OWNER_ONLY);
    }
    return true;
  }
}
