import './telemetry/tracing'; // debe ser el primer import
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { PROTO_DIR } from './auth/auth.client';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'profile.v1',
      protoPath: 'profile/v1/profile.proto',
      url: `0.0.0.0:${process.env.GRPC_PORT ?? 50055}`,
      loader: { includeDirs: [PROTO_DIR], longs: Number, defaults: true },
    },
  });
  await app.startAllMicroservices();
  await app.listen(Number(process.env.PORT ?? 3005), '0.0.0.0');
}
bootstrap();
