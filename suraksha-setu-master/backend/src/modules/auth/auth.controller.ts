import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthService } from './auth.service';

class RegisterDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MinLength(1)
  password!: string;
  @IsOptional()
  @IsIn(['citizen', 'officer', 'admin'])
  role?: 'citizen' | 'officer' | 'admin';
}

class LoginDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MinLength(1)
  password!: string;
}

class ConfirmDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MinLength(1)
  code!: string;
}

class ConfirmTokenDto {
  @IsString()
  @MinLength(1)
  token!: string;
}

class ResendDto {
  @IsEmail()
  email!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post('register')
  @ApiBody({ schema: { properties: { email: { type: 'string' }, password: { type: 'string' }, role: { type: 'string', enum: ['citizen', 'officer', 'admin'] } } } })
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, id: { type: 'string' }, email: { type: 'string' }, role: { type: 'string' }, confirm: { type: 'object', properties: { code: { type: 'string' }, expires: { type: 'string', format: 'date-time' }, token: { type: 'string' } } } } } })
  register(@Body() body: RegisterDto, @Req() req: any) {
    if (!rateLimit('auth:register', req)) return { ok: false, error: 'rate_limited' } as any;
    return this.auth.register(body);
  }

  @Post('login')
  @ApiBody({ schema: { properties: { email: { type: 'string' }, password: { type: 'string' } } } })
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, token: { type: 'string' }, error: { type: 'string' } } } })
  login(@Body() body: LoginDto, @Req() req: any) {
    if (!rateLimit('auth:login', req)) return { ok: false, error: 'rate_limited' } as any;
    return this.auth.login(body);
  }

  @Post('confirm')
  @ApiBody({ schema: { properties: { email: { type: 'string' }, code: { type: 'string' } } } })
  confirm(@Body() body: ConfirmDto, @Req() req: any) {
    if (!rateLimit('auth:confirm', req)) return { ok: false, error: 'rate_limited' } as any;
    return this.auth.confirmEmail(body);
  }

  @Post('confirm/token')
  @ApiBody({ schema: { properties: { token: { type: 'string' } } } })
  confirmByToken(@Body() body: ConfirmTokenDto, @Req() req: any) {
    if (!rateLimit('auth:confirmToken', req)) return { ok: false, error: 'rate_limited' } as any;
    return this.auth.confirmEmailByToken(body);
  }

  @Post('confirm/resend')
  @ApiBody({ schema: { properties: { email: { type: 'string' } } } })
  resend(@Body() body: ResendDto, @Req() req: any) {
    if (!rateLimit('auth:resend', req)) return { ok: false, error: 'rate_limited' } as any;
    return this.auth.resendConfirmation(body);
  }
}

// Very lightweight in-memory rate limiter by IP+key. For production, use Redis-based limiter.
const buckets = new Map<string, { count: number; reset: number }>();
function rateLimit(key: string, req: any, limit = 30, windowMs = 60_000) {
  const ip = (req?.ip || req?.connection?.remoteAddress || 'unknown') as string;
  const now = Date.now();
  const bkey = `${key}:${ip}`;
  const b = buckets.get(bkey);
  if (!b || b.reset < now) {
    buckets.set(bkey, { count: 1, reset: now + windowMs });
    return true;
  }
  if (b.count >= limit) return false;
  b.count++;
  return true;
}
