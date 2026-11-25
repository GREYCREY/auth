import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { InternalAccountService } from '../../internal/account/account.service.js';

import { SignInDto } from './dto/sign-in.dto.js';
import { JwtDto, RefreshJwtDto } from './dto/jwt.dto.js';
import { ConfigService } from '@nestjs/config';
import { REDIS_TOKEN } from '../../config/redis/redis.constant.js';
import { Redis } from 'ioredis';

@Injectable()
export class AuthService {
  constructor(
    @Inject(REDIS_TOKEN)
    private readonly redis: Redis,
    private readonly accountServiceInternal: InternalAccountService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(params: SignInDto): Promise<JwtDto> {
    const isPasswordCorrect =
      await this.accountServiceInternal.verification(params);

    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    const { login } = params;
    return this.issueTokens(login, await this.resolveUserId(login));
  }

  private async resolveUserId(login: string): Promise<string> {
    const cached = await this.redis.get(login);
    if (cached) return cached;

    const { items } = await this.accountServiceInternal.GetUsersByFilter({
      logins: [login],
    });
    const { userId } = items[0];
    await this.redis.set(login, userId);
    return userId;
  }

  async refreshToken(params: RefreshJwtDto): Promise<JwtDto> {
    let jwtPayload: {
      userId: string;
      login: string;
    };

    try {
      jwtPayload = this.jwtService.verify(params.refresh, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
        algorithms: [this.config.get('JWT_ALG') ?? 'HS256'],
      });
    } catch (error: unknown) {
      throw new UnauthorizedException();
    }

    const { items: users } = await this.accountServiceInternal.GetUsersByFilter(
      {
        userIds: [jwtPayload.userId],
      },
    );

    if (!users.length) {
      throw new NotFoundException('user not found');
    }

    const { login, userId } = users[0];
    return this.issueTokens(login, userId);
  }

  private issueTokens(login: string, userId: string): JwtDto {
    const payload = { login, userId };
    const access = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      algorithm: this.config.get('JWT_ALG'),
      expiresIn: this.config.get('JWT_ACCESS_EXP'),
    });

    const refresh = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      algorithm: this.config.get('JWT_ALG'),
      expiresIn: this.config.get('JWT_REFRESH_EXP'),
    });

    return {
      access,
      refresh,
    };
  }
}
