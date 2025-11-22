import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOkResponse, ApiBody } from '@nestjs/swagger';
import { IsArray, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { IncidentService } from './incident.service';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import { Roles } from '../auth/roles.decorator';

class CreateIncidentDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsArray()
  mediaUrls?: string[];
}

@ApiTags('incidents')
@ApiBearerAuth()
@Controller('incidents')
export class IncidentController {
  constructor(private readonly incidents: IncidentService) {}
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('citizen', 'officer', 'admin')
  @ApiBody({ type: CreateIncidentDto })
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, incident: { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string', nullable: true }, description: { type: 'string', nullable: true }, lat: { type: 'number', nullable: true }, lng: { type: 'number', nullable: true }, mediaUrls: { type: 'array', items: { type: 'string' } } } } } } })
  async create(@Body() body: CreateIncidentDto, @Req() req: any) {
    const userId = req?.user?.sub;
    const created = await this.incidents.create({ ...body, userId });
    const io = req?.app?.get?.('io');
    try {
      io?.emit?.('incident.created', created);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn('emit incident.created failed:', (err as Error)?.message);
      }
    }
    return { ok: true, incident: created };
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('officer', 'admin')
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string' }, description: { type: 'string' }, lat: { type: 'number', nullable: true }, lng: { type: 'number', nullable: true }, createdAt: { type: 'string', format: 'date-time' } } } } } } })
  async list(@Req() req: any, @Query('page') page = '1', @Query('limit') limitQ = '100'): Promise<{ ok: true; items: any[]; page: number; limit: number }> {
    const role = req?.user?.role;
    const userId = req?.user?.sub;
    const p = Math.max(1, parseInt(String(page), 10) || 1);
    const lim = Math.max(1, Math.min(200, parseInt(String(limitQ), 10) || 100));
    const items = await this.incidents.list(lim, { role, userId, page: p });
    return { ok: true, items, page: p, limit: lim };
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('citizen')
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string' }, description: { type: 'string' }, lat: { type: 'number', nullable: true }, lng: { type: 'number', nullable: true }, createdAt: { type: 'string', format: 'date-time' } } } } } } })
  async mine(@Req() req: any, @Query('page') page = '1', @Query('limit') limitQ = '100'): Promise<{ ok: true; items: any[]; page: number; limit: number }> {
    const userId = req?.user?.sub;
    const p = Math.max(1, parseInt(String(page), 10) || 1);
    const lim = Math.max(1, Math.min(200, parseInt(String(limitQ), 10) || 100));
    const items = await this.incidents.list(lim, { userId, role: 'citizen', page: p });
    return { ok: true, items, page: p, limit: lim };
  }
}
