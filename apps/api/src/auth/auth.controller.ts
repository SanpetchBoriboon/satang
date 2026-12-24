import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthGuard } from './auth.guard';
import { GoogleLoginDto, LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() input: RegisterDto, @Req() req: Request) {
    const user = await this.auth.register(input);
    await this.startSession(req, user.id);
    return user;
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() input: LoginDto, @Req() req: Request) {
    const user = await this.auth.login(input);
    await this.startSession(req, user.id);
    return user;
  }

  @Post('google')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async google(@Body() input: GoogleLoginDto, @Req() req: Request) {
    const user = await this.auth.loginWithGoogle(input);
    await this.startSession(req, user.id);
    return user;
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() req: Request) {
    return this.auth.findUser(req.session.userId!);
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  async logout(@Req() req: Request) {
    await new Promise<void>((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()));
    return { ok: true };
  }

  private async startSession(req: Request, userId: string) {
    await new Promise<void>((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
    req.session.userId = userId;
    await new Promise<void>((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
  }
}
