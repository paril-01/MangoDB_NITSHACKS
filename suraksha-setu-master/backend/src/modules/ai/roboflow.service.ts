import { Injectable } from '@nestjs/common';
import fetch from 'node-fetch';

@Injectable()
export class RoboflowService {
  private apiUrl = 'https://serverless.roboflow.com';

  private getKey() {
    const key = process.env.ROBOFLOW_API_KEY || 'J3LjWOxdR2FB8pPMqCPY';
    return key;
  }

  private getModelId() {
    return process.env.ROBOFLOW_MODEL_ID || 'setu-tuhi8/2';
  }

  async classifyByUrl(imageUrl: string) {
    const apiKey = this.getKey();
    const modelId = this.getModelId();
    const url = `${this.apiUrl}/${modelId}?api_key=${apiKey}&image=${encodeURIComponent(imageUrl)}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Roboflow error ${res.status}`);
    }
    return await res.json();
  }

  async classifyByBuffer(buffer: Buffer) {
    const apiKey = this.getKey();
    const modelId = this.getModelId();
    const url = `${this.apiUrl}/${modelId}?api_key=${apiKey}`;
    const res = await fetch(url, { method: 'POST', body: buffer, headers: { 'Content-Type': 'application/octet-stream' } });
    if (!res.ok) throw new Error(`Roboflow error ${res.status}`);
    return await res.json();
  }
}
