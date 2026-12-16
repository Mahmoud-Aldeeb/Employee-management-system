import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import {
  JwtStrategy,
  type JwtPayload,
} from '../src/auth/strategies/jwt.strategy.js';
import { Role } from '../src/common/enums/role.enum.js';
import type { UsersService } from '../src/users/users.service.js';

const payload: JwtPayload = {
  id: '507f1f77bcf86cd799439011',
  email: 'someone@test.local',
  role: Role.EMPLOYEE,
  permissions: [],
  isOwnerAdmin: false,
  employeeId: null,
};

const account = {
  id: payload.id,
  email: payload.email,
  role: Role.EMPLOYEE,
  permissions: [],
  isOwnerAdmin: false,
  employeeId: null,
};

/**
 * The account lookup is the only thing the strategy may reach for, so the fake
 * users service offers findById and nothing else: any other call would fail.
 */
function strategyFor(user: Record<string, unknown> | null) {
  const findById = vi.fn().mockResolvedValue(user);
  const users = { findById } as unknown as UsersService;
  const config = {
    getOrThrow: () => 'unit-test-secret-0123456789-abcdefghij',
  } as unknown as ConfigService;

  return { strategy: new JwtStrategy(config, users), findById };
}

describe('JwtStrategy', () => {
  it('reads the account once and decides from it alone', async () => {
    const { strategy, findById } = strategyFor({ ...account });

    await expect(strategy.validate(payload)).resolves.toMatchObject({
      id: payload.id,
    });
    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(payload.id);
  });

  it('refuses an account whose access was revoked', async () => {
    const { strategy, findById } = strategyFor({
      ...account,
      accessRevoked: true,
    });

    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(findById).toHaveBeenCalledTimes(1);
  });

  it('lets an account through when the flag is absent from an older document', async () => {
    const { strategy } = strategyFor({ ...account });

    await expect(strategy.validate(payload)).resolves.toMatchObject({
      id: payload.id,
    });
  });

  it('refuses a token for an account that no longer exists', async () => {
    const { strategy } = strategyFor(null);

    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('takes no dependency it would have to query', () => {
    // Config and the users service only: there is no employee service here, so
    // the flag has to come from the account read that already happens.
    expect(JwtStrategy.length).toBe(2);
  });
});
