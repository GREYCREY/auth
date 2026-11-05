import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { InternalAccountService } from '../../internal/account/account.service.js';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';

describe('AuthService', () => {
  let service: AuthService;
  const redis = { get: vi.fn(), set: vi.fn() };
  const account = { verification: vi.fn(), GetUsersByFilter: vi.fn() };
  const env: Record<string, string> = {
    JWT_ALG: 'HS256',
    JWT_ACCESS_SECRET: 'access',
    JWT_ACCESS_EXP: '1h',
    JWT_REFRESH_SECRET: 'refresh',
    JWT_REFRESH_EXP: '24h',
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        JwtService,
        { provide: REDIS_TOKEN, useValue: redis },
        { provide: InternalAccountService, useValue: account },
        { provide: ConfigService, useValue: { get: (k: string) => env[k] } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('rejects a wrong password', async () => {
    account.verification.mockResolvedValue(false);
    await expect(service.login({ login: 'ivan', password: 'bad' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('takes userId from Account on cache miss and caches it in Redis', async () => {
    account.verification.mockResolvedValue(true);
    redis.get.mockResolvedValue(null);
    account.GetUsersByFilter.mockResolvedValue({ items: [{ userId: 'u1' }], total: 1 });

    const tokens = await service.login({ login: 'ivan', password: '123' });

    expect(redis.set).toHaveBeenCalledWith('ivan', 'u1');
    expect(tokens.access).toBeTruthy();
    expect(tokens.refresh).toBeTruthy();
  });
});
