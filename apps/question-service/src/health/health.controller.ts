import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: process.env.OTEL_SERVICE_NAME ?? 'question-service' };
  }
}
