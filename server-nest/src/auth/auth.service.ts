import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { sha256 } from '../common/utils/sha256.js';
import { Role } from '../common/enums/role.enum.js';
import { isDemoEmail } from '../demo/demo.constants.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UsersService } from '../users/users.service.js';
import { ACCESS_TTL_S, REFRESH_TTL_S } from './auth.constants.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import type { JwtPayload } from './strategies/jwt.strategy.js';
import { AuditAction } from '../audit/audit.types.js';
import { identityOf } from './admin-access.js';
import { AuditService } from '../audit/audit.service.js';

interface RefreshPayload extends JwtPayload {
  sid: string;
}

const DEMO_SESSION_LIMIT = 200;

const refreshExpiry = () => new Date(Date.now() + REFRESH_TTL_S * 1000);

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto, userAgent?: string) {
    const user = await this.users.findByEmailWithPassword(dto.email);
    const valid = user
      ? await bcrypt.compare(dto.password, user.password)
      : false;
    // One answer for a wrong password, an email that has no account and an
    // account whose access was revoked, so the response never says whether the
    // address exists or why it was refused. The account role is not checked
    // here either: a mismatch used to answer 403 and confirm a correct
    // password. What a signed-in account may do is decided per route.
    if (!user || !valid || user.accessRevoked === true) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const identity = identityOf(user);
    const tokens = await this.openSession(identity, userAgent);
    if (user.role === Role.ADMIN) {
      await this.audit.recordBestEffort({
        action: AuditAction.ADMIN_LOGIN,
        actor: identity,
      });
    }
    return tokens;
  }

  async openSession(identity: JwtPayload, userAgent?: string) {
    const sid = randomUUID();
    const tokens = await this.signTokens(identity, sid);
    await this.sessions.create({
      sid,
      userId: identity.id,
      tokenHash: sha256(tokens.refreshToken),
      expiresAt: refreshExpiry(),
      userAgent,
      maxSessions: isDemoEmail(identity.email) ? DEMO_SESSION_LIMIT : undefined,
    });
    return { ...tokens, payload: identity };
  }

  async refresh(refreshToken?: string) {
    if (!refreshToken) throw new UnauthorizedException();

    const payload = await this.verifyRefreshToken(refreshToken);
    const session = await this.sessions.findActive(payload.sid);
    const currentHash = sha256(refreshToken);
    if (
      !session ||
      String(session.userId) !== payload.id ||
      session.tokenHash !== currentHash
    ) {
      throw new UnauthorizedException();
    }

    const user = await this.users.findById(payload.id);
    if (!user) throw new UnauthorizedException();

    const identity = identityOf(user);
    const tokens = await this.signTokens(identity, payload.sid);
    const rotated = await this.sessions.rotate(
      payload.sid,
      currentHash,
      sha256(tokens.refreshToken),
      refreshExpiry(),
    );
    if (!rotated) throw new UnauthorizedException();

    return { ...tokens, payload: identity };
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) return;
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        ignoreExpiration: true,
      });
      if (typeof payload.sid === 'string')
        await this.sessions.revoke(payload.sid);
    } catch {
      return;
    }
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    userAgent?: string,
  ) {
    const user = await this.users.findByIdWithPassword(userId);
    if (!user) throw new NotFoundException('User not found');
    if (isDemoEmail(user.email)) {
      throw new ForbiddenException(
        'Demo accounts cannot change their password',
      );
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.password);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    await this.users.updatePassword(
      userId,
      await bcrypt.hash(dto.newPassword, 10),
    );
    await this.sessions.revokeAllForUser(userId);

    const identity = identityOf(user);
    const tokens = await this.openSession(identity, userAgent);
    if (user.role === Role.ADMIN) {
      await this.audit.recordBestEffort({
        action: AuditAction.PASSWORD_CHANGED,
        actor: identity,
        targetId: user.id,
        targetLabel: user.email,
      });
    }
    return tokens;
  }

  private async signTokens(identity: JwtPayload, sid: string) {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(identity, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        expiresIn: ACCESS_TTL_S,
      }),
      this.jwt.signAsync(
        { ...identity, sid },
        {
          secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
          expiresIn: REFRESH_TTL_S,
          jwtid: randomUUID(),
        },
      ),
    ]);
    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(token: string) {
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      if (typeof payload.sid !== 'string') throw new UnauthorizedException();
      return payload;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
