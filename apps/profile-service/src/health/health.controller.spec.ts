import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('responde status ok con el nombre del servicio', () => {
    expect(controller.check()).toEqual({ status: 'ok', service: 'profile-service' });
  });
});

describe('stubs gRPC generados (buf + ts-proto)', () => {
  it('exponen el contrato ProfileService', async () => {
    const { PROFILE_V1_PACKAGE_NAME, PROFILE_SERVICE_NAME } = await import('../generated/profile/v1/profile');
    expect([PROFILE_V1_PACKAGE_NAME, PROFILE_SERVICE_NAME]).toEqual(['profile.v1', 'ProfileService']);
  });
});
