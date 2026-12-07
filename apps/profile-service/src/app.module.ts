import { Module } from '@nestjs/common';
import { AuthClient } from './auth/auth.client';
import { createPool, PG } from './db';
import { ProfileGrpcController } from './grpc/profile.grpc.controller';
import { HealthController } from './health/health.controller';
import { MetricsController } from './metrics/metrics.controller';
import { ProfilesController } from './profiles/profiles.controller';
import { ProfilesService } from './profiles/profiles.service';
import { GameFinishedConsumer } from './rabbitmq/game-finished.consumer';

@Module({
  controllers: [HealthController, MetricsController, ProfilesController, ProfileGrpcController],
  providers: [{ provide: PG, useFactory: createPool }, ProfilesService, AuthClient, GameFinishedConsumer],
})
export class AppModule {}
