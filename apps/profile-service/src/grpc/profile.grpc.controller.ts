import { Controller, HttpException } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import {
  AwardCoinsRequest, AwardCoinsResponse, GetProfileRequest, ProfileResponse, ProfileServiceController,
  ProfileServiceControllerMethods,
} from '../generated/profile/v1/profile';
import { ProfilesService } from '../profiles/profiles.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rpc = (code: status, message: string) => new RpcException({ code, message });

/** gRPC para game-service: avatar del jugador y crédito de monedas. */
@Controller()
@ProfileServiceControllerMethods()
export class ProfileGrpcController implements ProfileServiceController {
  constructor(private readonly profiles: ProfilesService) {}

  async getProfile({ userId }: GetProfileRequest): Promise<ProfileResponse> {
    if (!UUID.test(userId)) throw rpc(status.INVALID_ARGUMENT, 'user_id no es UUID');
    const p = await this.profiles.find(userId);
    if (!p) throw rpc(status.NOT_FOUND, 'perfil no existe');
    return { profile: { id: p.id, displayName: p.displayName, avatar: p.avatar, coins: p.coins } };
  }

  async awardCoins(req: AwardCoinsRequest): Promise<AwardCoinsResponse> {
    if (!UUID.test(req.profileId)) throw rpc(status.INVALID_ARGUMENT, 'profile_id no es UUID');
    try {
      return { newBalance: await this.profiles.awardCoins(req.profileId, Number(req.amount), req.origin, req.referenceId) };
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 400) throw rpc(status.INVALID_ARGUMENT, e.message);
      throw e;
    }
  }
}
