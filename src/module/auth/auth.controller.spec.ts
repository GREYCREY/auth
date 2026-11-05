import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController', () => {
  let controller: AuthController;
  const authService = { login: vi.fn(), refreshToken: vi.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should return tokens from AuthService.login', async () => {
    authService.login.mockResolvedValue({ access: 'a', refresh: 'r' });
    await expect(controller.login({ login: 'ivan', password: '123' })).resolves.toEqual({
      access: 'a',
      refresh: 'r',
    });
  });
});
