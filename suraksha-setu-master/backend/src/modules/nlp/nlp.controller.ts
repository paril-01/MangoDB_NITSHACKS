import { Body, Controller, Get, Post } from '@nestjs/common';

@Controller('nlp')
export class NlpController {
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post('translate')
  async translate(@Body() body: { text: string; source?: string; target: string }) {
    const key = process.env.SARVAM_API_KEY;
    const { text, source = 'auto', target } = body || ({} as any);
    if (!text || !target) return { ok: false, error: 'text and target are required' };
    if (!key) return { ok: false, error: 'sarvam_key_missing' };
    try {
      const res = await fetch('https://api.sarvam.ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ text, source_language: source, target_language: target }),
      } as any);
      if (!res.ok) return { ok: false, error: `sarvam_${res.status}` };
      const data = await res.json();
      const translated = data?.translated_text || data?.translation || text;
      return { ok: true, provider: 'sarvam', source, target, translated };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'sarvam_error' };
    }
  }
}
