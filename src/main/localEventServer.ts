import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LocalEventRequest, LocalEventResponse } from '../shared/types';

interface LocalEventServerOptions {
  onEvent: (event: LocalEventRequest) => LocalEventResponse;
}

export class LocalEventServer {
  private server: http.Server | undefined;
  private portValue: number | undefined;
  private token: string | undefined;

  constructor(private readonly options: LocalEventServerOptions) {}

  start(preferredPort = 47637) {
    if (this.server) {
      return;
    }

    this.token = crypto.randomBytes(24).toString('hex');
    process.env.DESKTOP_BUDDY_EVENT_TOKEN = this.token;

    this.server = http.createServer((request, response) => {
      if (request.method !== 'POST' || request.url !== '/event') {
        response.writeHead(404, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ ok: false, message: 'Not found' }));
        return;
      }

      const authHeader = request.headers['authorization'];
      if (!authHeader || authHeader !== `Bearer ${this.token}`) {
        response.writeHead(401, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ ok: false, message: 'Unauthorized' }));
        return;
      }

      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => {
        body += chunk;
        if (body.length > 8192) {
          response.writeHead(413, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ ok: false, message: 'Payload too large' }));
          request.destroy();
        }
      });
      request.on('end', () => {
        if (body.length > 8192) return;
        try {
          const parsed = JSON.parse(body) as LocalEventRequest;
          const result = this.options.onEvent(parsed);
          response.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify(result));
        } catch (error) {
          response.writeHead(400, { 'Content-Type': 'application/json' });
          response.end(
            JSON.stringify({ ok: false, message: error instanceof Error ? error.message : 'Invalid request' })
          );
        }
      });
    });

    const listen = (port: number) => {
      this.server?.listen(port, '127.0.0.1', () => {
        const address = this.server?.address() as AddressInfo | null;
        this.portValue = address?.port;
        if (this.portValue) {
          process.env.DESKTOP_BUDDY_EVENT_PORT = String(this.portValue);
        }
      });
    };

    this.server.once('error', () => {
      if (!this.portValue) {
        this.server?.close();
        this.server = undefined;
        this.start(0);
      }
    });

    listen(preferredPort);
  }

  stop() {
    this.server?.close();
    this.server = undefined;
    this.portValue = undefined;
    this.token = undefined;
  }

  port() {
    return this.portValue;
  }
}
