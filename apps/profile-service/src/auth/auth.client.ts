import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import CircuitBreaker from 'opossum';
import { join } from 'path';
import { Gauge } from 'prom-client';
import type { Identity } from '../profiles/profiles.service';

// src/ y dist/ están a la misma profundidad: ambos llegan a <repo>/proto.
export const PROTO_DIR = join(__dirname, '../../../../proto');

const breakerState = new Gauge({ name: 'circuit_breaker_state', help: '0=closed 1=open 2=half_open', labelNames: ['name'] });

/** Valida tokens contra auth-service por gRPC (ValidateToken): profile-service no conoce el secreto JWT. */
@Injectable()
export class AuthClient {
  private client: any;
  // >50% de fallos de disponibilidad en la ventana de 10 s (mín. 3 llamadas) abre 15 s: con auth caído, 503 al instante.
  // Un token inválido (401) es una respuesta válida de auth: no cuenta como fallo.
  readonly breaker = new CircuitBreaker((token: string, scope: string) => this.call(token, scope), {
    timeout: false, resetTimeout: 15000, volumeThreshold: 3, errorThresholdPercentage: 50,
    errorFilter: (e) => e instanceof UnauthorizedException,
  });

  constructor() {
    breakerState.set({ name: 'auth-service' }, 0);
    this.breaker.on('open', () => breakerState.set({ name: 'auth-service' }, 1));
    this.breaker.on('halfOpen', () => breakerState.set({ name: 'auth-service' }, 2));
    this.breaker.on('close', () => breakerState.set({ name: 'auth-service' }, 0));
  }

  private stub() {
    if (!this.client) {
      const def = protoLoader.loadSync('auth/v1/auth.proto', { includeDirs: [PROTO_DIR], enums: String, defaults: true });
      const pkg = grpc.loadPackageDefinition(def) as any;
      this.client = new pkg.auth.v1.AuthService(process.env.AUTH_GRPC_URL ?? 'auth-service:50051', grpc.credentials.createInsecure());
    }
    return this.client;
  }

  async validate(token: string, expectedScope = ''): Promise<Identity> {
    try {
      return await this.breaker.fire(token, expectedScope);
    } catch (e) {
      if (this.breaker.opened) throw new ServiceUnavailableException('auth-service no disponible (circuito abierto)');
      throw e;
    }
  }

  /** @internal llamada gRPC real; la usa el breaker. */
  call(token: string, expectedScope: string): Promise<Identity> {
    return new Promise((resolve, reject) => {
      this.stub().ValidateToken({ token, expectedScope }, { deadline: Date.now() + 2000 }, (err: grpc.ServiceError | null, res: any) => {
        if (err) return reject(new ServiceUnavailableException(`auth-service no disponible: ${err.code}`));
        if (!res.valid) return reject(new UnauthorizedException(res.errorCode || 'token inválido'));
        resolve({ id: res.user.id, name: res.user.fullName, role: String(res.user.role).replace('ROLE_', '') as Identity['role'] });
      });
    });
  }

  fromHeader(header: string | undefined, expectedScope = ''): Promise<Identity> {
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('falta Bearer token');
    return this.validate(header.slice(7), expectedScope);
  }
}
