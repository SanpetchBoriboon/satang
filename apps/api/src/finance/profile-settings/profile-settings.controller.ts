import { Body, Controller, Get, Headers, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { ProfileSettingsService } from './profile-settings.service';

@Controller('finance/profile-settings')
@UseGuards(AuthGuard)
export class ProfileSettingsController {
  constructor(private readonly settings: ProfileSettingsService) {}

  @Get()
  get(@Req() req: Request) {
    return this.settings.profileSettings(req.session.userId!);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.settings.createProfileSettings(req.session.userId!, body);
  }

  @Put()
  update(@Req() req: Request, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.settings.updateProfileSettings(req.session.userId!, version, body);
  }
}
