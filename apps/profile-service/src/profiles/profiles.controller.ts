import { BadRequestException, Body, Controller, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { AuthClient } from '../auth/auth.client';
import type { Avatar } from '../cosmetics/catalog';
import { ProfilesService } from './profiles.service';

@Controller('api/profile')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService, private readonly auth: AuthClient) {}

  @Get('cosmetics')
  cosmetics() {
    return this.profiles.catalog();
  }

  @Get('me')
  async me(@Headers('authorization') authz?: string) {
    return this.profiles.me(await this.auth.fromHeader(authz));
  }

  @Patch('me')
  async patch(@Headers('authorization') authz: string | undefined, @Body() body: { avatar?: Partial<Avatar> }) {
    if (!body?.avatar || typeof body.avatar !== 'object') throw new BadRequestException('avatar requerido');
    return this.profiles.updateAvatar(await this.auth.fromHeader(authz), body.avatar);
  }

  @Post('me/cosmetics/:id/unlock')
  async unlock(@Headers('authorization') authz: string | undefined, @Param('id') id: string) {
    return this.profiles.unlock(await this.auth.fromHeader(authz, 'access'), id);
  }

  /** El invitado que se acaba de registrar trae sus monedas: Bearer = estudiante, body = su guestToken anterior. */
  @Post('migrate')
  async migrate(@Headers('authorization') authz: string | undefined, @Body() body: { guestToken?: string }) {
    if (!body?.guestToken) throw new BadRequestException('guestToken requerido');
    const [student, guest] = await Promise.all([
      this.auth.fromHeader(authz, 'access'), this.auth.validate(body.guestToken, 'guest'),
    ]);
    return this.profiles.migrate(student, guest);
  }
}
