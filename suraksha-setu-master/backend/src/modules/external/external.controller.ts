import { Controller, Get, Query } from '@nestjs/common';

@Controller('external')
export class ExternalController {
  // NOAA weather alert mock
  @Get('noaa/alerts')
  async noaaAlerts(@Query('bbox') bbox?: string) {
    const now = new Date().toISOString();
    return {
      ok: true,
      source: 'mock-noaa',
      bbox: bbox || null,
      items: [
        { id: 'n1', type: 'flood', severity: 'moderate', issuedAt: now },
        { id: 'n2', type: 'storm', severity: 'minor', issuedAt: now },
      ],
    };
  }

  // USGS quake mock
  @Get('usgs/quakes')
  async usgsQuakes(@Query('since') since?: string) {
    const base = since ? new Date(since).toISOString() : new Date().toISOString();
    return {
      ok: true,
      source: 'mock-usgs',
      items: [
        { id: 'q1', mag: 3.2, depthKm: 10.5, time: base, lat: 12.91, lng: 77.6 },
        { id: 'q2', mag: 4.1, depthKm: 5.2, time: base, lat: 12.99, lng: 77.55 },
      ],
    };
  }
}