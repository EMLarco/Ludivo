import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { join } from 'path';
import type { Identity } from '../profiles/profiles.service';

// src/ y dist/ están a la misma profundidad: ambos llegan a <repo>/proto.
export const PROTO_DIR = join(__dirname, '../../../../proto');

/** Valida tokens contra auth-service por gRPC (ValidateToken): profile-service no conoce el secreto JWT. */
@Injectable()
export class AuthClient {
  private client: any;

  private stub() {
    if (!this.client) {
      const def = protoLoader.loadSync('auth/v1/auth.proto', { includeDirs: [PROTO_DIR], enums: String, defaults: true });
      const pkg = grpc.loadPackageDefinition(def) as any;
      this.client = new pkg.auth.v1.AuthService(process.env.AUTH_GRPC_URL ?? 'auth-service:50051', grpc.credentials.createInsecure());
    }
    return this.client;
  }

  validate(token: string, expectedScope = ''): Promise<Identity> {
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
