import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AdminPermission } from '../../common/enums/admin-permission.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { UsersService } from '../../users/users.service.js';
import { identityOf } from '../admin-access.js';

export interface JwtPayload {
  id: string;
  email: string;
  role: Role;
  permissions: AdminPermission[];
  isOwnerAdmin: boolean;
  employeeId: string | null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req?.cookies?.access_token ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /**
   * The account is read on every request so that a role, permission or
   * deactivation change takes effect at once instead of waiting for the access
   * token to expire. The deactivation flag sits on the account itself, so this
   * costs no query beyond the one already made here.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.users.findById(payload.id);
    if (!user || user.accessRevoked === true) {
      throw new UnauthorizedException();
    }

    return identityOf(user);
  }
}
